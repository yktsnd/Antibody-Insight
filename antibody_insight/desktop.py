"""Local desktop bridge. File access is scoped to the open project and native pickers."""
import base64
import binascii
import json
import hashlib
import os
import re
import sqlite3
import tempfile
import time
from copy import deepcopy
from pathlib import Path
from threading import Lock, RLock, Timer, local
from uuid import uuid4

import webview

from . import design as design_data, imports, library as library_data, project, references, structures

BASE = Path(__file__).resolve().parent
EXAMPLES = BASE.parent / "examples"
PANE_LABELS = {"antibodies": "Antibodies", "sequences": "Sequences",
               "plots": "Plots", "structures": "Structures"}


def metric_feature_options(detail):
    from . import codon_metrics

    options = codon_metrics.feature_options(detail)
    for option in options:
        feature = detail.get("features", [])[option["index"]]
        available = bool(feature.get("coding") and feature.get("translation"))
        option["rna_available"] = available
        option["rna_reason"] = "" if available else (
            "This CDS has no verified translation for RNA folding."
        )
    return options


def merge_view_changes(base, updated, current):
    """Apply only changes made since a window last saw the shared view."""
    if not isinstance(base, dict) or not isinstance(updated, dict):
        return deepcopy(updated) if updated != base else deepcopy(current)
    result = deepcopy(current) if isinstance(current, dict) else {}
    for key in base.keys() | updated.keys():
        if key not in updated:
            if key in result and result[key] == base.get(key):
                result.pop(key)
        elif key not in base:
            result[key] = deepcopy(updated[key])
        elif updated[key] != base[key]:
            result[key] = merge_view_changes(base[key], updated[key], result.get(key))
    return result


class Desktop:
    def __init__(self, initial=None):
        self._path = Path(initial) if initial else None
        self._session = uuid4().hex
        self._pending = None
        self._inspected = None
        self._lock = RLock()
        self._alignment_lock = Lock()
        self._alignment = None
        self._region_comparisons = {}
        self._comparison = None
        self._comparison_version = 0
        self._reference_dir = references.library_dir()
        self._library_path = None
        self._library_pending = {}
        self._library_error = ""
        self._library_preference = self._reference_dir.parent / "library.json"
        try:
            if self._library_preference.is_file():
                saved_path = json.loads(self._library_preference.read_text(encoding="utf-8")).get("path")
                if isinstance(saved_path, str) and Path(saved_path).is_file():
                    self._library_path = library_data.open_library(saved_path)
        except (OSError, ValueError, json.JSONDecodeError) as error:
            self._library_error = f"The last Library could not be opened: {error}"
        self._reference_comparison = None
        self._reference_version = 0
        self._windows = {}
        self._window_panes = {"main": None}
        self._pane_windows = {}
        self._pane_geometry_timers = {}
        self._window_views = {}
        self._window_context = local()
        self._view_revision = 0
        self._ai_mcp_bridge = None
        self._ai_workbook_pending = None
        self._aaindex_source = None

    def _check(self, session):
        if self._path is None or session != self._session:
            raise ValueError("Open the project again.")

    def _choose(self, save, types, name=""):
        window_id = getattr(self._window_context, "window_id", "main")
        window = self._windows.get(window_id) or self._windows.get("main") or webview.windows[0]
        result = window.create_file_dialog(
            webview.FileDialog.SAVE if save else webview.FileDialog.OPEN, file_types=types, save_filename=name)
        if not result:
            return None
        return Path(result if isinstance(result,str) else result[0])

    def current(self):
        with self._lock:
            if self._path is None:
                return None
            reference_catalogue = references.catalogue_status(EXAMPLES / "references", self._reference_dir)
            return dict(project.summary(self._path), session=self._session,
                        reference_distributions=reference_catalogue["items"],
                        reference_issues=reference_catalogue["issues"],
                        view_revision=self._view_revision)

    def ai_settings(self):
        from . import ai_assistant
        return ai_assistant.settings()

    def ai_models(self, endpoint):
        from . import ai_assistant
        return ai_assistant.available_models(endpoint)

    def ai_connect(self, endpoint, model):
        from . import ai_assistant
        config = ai_assistant.connect_model(endpoint, model)
        if self._ai_mcp_bridge is None:
            bridge = ai_assistant.MCPBridge(self)
            bridge.start()
            self._ai_mcp_bridge = bridge
        return dict(config, mcp_endpoint=self._ai_mcp_bridge.endpoint)

    def ai_chat(self, session, messages):
        from . import ai_assistant
        bridge = self._ai_mcp_bridge
        if bridge is None:
            raise ValueError("Connect the local model to start the MCP workspace link.")
        return ai_assistant.answer(self, session, messages, bridge.endpoint)

    def ai_open_workbook(self, session):
        """Select a local workbook for opt-in mapping with the connected local model."""
        with self._lock:
            self._check(session)
            self._pending = None
            if self._ai_mcp_bridge is None:
                raise ValueError("Connect a local model in Research assistant before mapping a workbook.")
        path = self._choose(False, ("Excel workbook (*.xlsx)",))
        if path is None:
            return None
        if path.stat().st_size > imports.LIMIT:
            raise ValueError("Workbook exceeds 24 MiB.")
        data = path.read_bytes()
        sheets = imports.workbook_sheet_names(data)
        if not sheets:
            raise ValueError("The selected workbook has no worksheets.")
        token = uuid4().hex
        self._ai_workbook_pending = dict(token=token, session=session, data=data, filename=path.name,
                                         sha=hashlib.sha256(data).hexdigest(), sheets=sheets)
        return dict(token=token, filename=path.name, sheets=sheets)

    def ai_suggest_workbook(self, session, token, sheet_name):
        from . import ai_assistant
        pending = self._ai_workbook_pending
        with self._lock:
            self._check(session)
            if not pending or pending["token"] != token or pending["session"] != session:
                raise ValueError("Choose the workbook again before mapping its columns.")
        if sheet_name not in pending["sheets"]:
            raise ValueError("Choose a worksheet from the selected workbook.")
        sample = imports.workbook_sample(pending["data"], sheet_name, limit=12)
        proposal = ai_assistant.suggest_workbook_mapping(sheet_name, sample)
        return dict(proposal, sample=sample, filename=pending["filename"], sheet=sheet_name,
                    sha=pending["sha"])

    def ai_cancel_workbook(self, token):
        with self._lock:
            if self._ai_workbook_pending and self._ai_workbook_pending["token"] == token:
                self._ai_workbook_pending = None
                return True
        return False

    def ai_preview_workbook(self, session, token, sheet_name, header_row, mode, columns,
                            kind_default="", statistic_default=""):
        pending = self._ai_workbook_pending
        with self._lock:
            self._check(session)
            if not pending or pending["token"] != token or pending["session"] != session:
                raise ValueError("Choose the workbook again before reviewing mapped records.")
        packet = imports.mapped_workbook(pending["data"], pending["filename"], pending["sha"],
            sheet_name, header_row, mode, columns, kind_default, statistic_default)
        if mode == "sequence":
            records = [dict(row_no=row["row_no"], candidate=row["candidate"], component=row["component"], kind=row["kind"],
                            size=len(row["sequence"]), features=len(row["features"]),
                            sequence=row["sequence"], annotations=[]) for row in packet["records"]]
        else:
            records = packet["records"]
        output = dict(records=records, ai_mapping=dict(sheet=sheet_name, header_row=header_row,
            mode=mode, columns=columns, kind_default=kind_default,
            statistic_default=statistic_default, source_sha256=packet["sha"]))
        result = self._preview_result(session, packet, output)
        self._ai_workbook_pending = None
        return result

    def structure_examples(self):
        from .atlas import EXAMPLES
        return [dict(id=code, group=group, title=title)
                for code, (group, title, _) in EXAMPLES.items()]

    def open_example_as_project(self, example_id):
        from . import atlas
        if not isinstance(example_id, str) or example_id not in atlas.EXAMPLES:
            raise ValueError("Unknown structure example.")
        file = self._choose(True, ("Antibody Insight project (*.ais)",), example_id + ".ais")
        if file is None:
            return None
        atlas.create(file, example_id)
        return self._activate_project(file)

    def capture_workspace(self, session):
        """Capture the main WebView only. No desktop or other windows."""
        with self._lock:
            self._check(session)
            if getattr(self._window_context, "window_id", "main") != "main" or self._pane_windows:
                raise ValueError("Dock the four panes in the main window first.")
            window = self._windows.get("main")
        if os.name != "nt" or window is None or not getattr(window, "native", None):
            raise ValueError("Observation cards require Windows WebView2.")
        from System import Action, Convert
        from System.IO import MemoryStream
        from Microsoft.Web.WebView2.Core import CoreWebView2CapturePreviewImageFormat
        form = window.native
        stream = MemoryStream()
        tasks = []

        def start():
            tasks.append(form.webview.CoreWebView2.CapturePreviewAsync(
                CoreWebView2CapturePreviewImageFormat.Png, stream))

        try:
            form.Invoke(Action(start))
            # The message loop must be free while Chromium completes the capture.
            if not tasks[0].Wait(15000):
                raise ValueError("Preview timed out. Try again when the workspace is ready.")
            with self._lock:
                self._check(session)
            return "data:image/png;base64," + Convert.ToBase64String(stream.ToArray())
        finally:
            stream.Dispose()

    def export_observation_card(self, session, image):
        return self._write_image(session, image, "Observation.png")

    def _snapshot_state(self, state, path, *, importing=False):
        from . import snapshot
        keys = []
        if isinstance(state, dict) and (state.get("referenceDistribution") or state.get("profileReferenceKey")):
            catalogue = references.catalogue_status(EXAMPLES / "references", self._reference_dir)
            keys = [item["key"] for item in catalogue["items"]]
        return snapshot.allowed_state(state, path, importing, reference_keys=keys)

    def export_snapshot(self, session, state_json):
        """Export a validated, limited view without project text or notes."""
        from . import snapshot
        with self._lock:
            self._check(session)
            path = self._path
            try:
                state = json.loads(state_json) if isinstance(state_json, str) else state_json
            except (TypeError, json.JSONDecodeError) as exc:
                raise ValueError("Invalid view state.") from exc
            validated = self._snapshot_state(state, path)
            document = {"schema": snapshot.schema_for(validated), "projectFingerprint": snapshot.project_fingerprint(path),
                        "state": validated}
        dest = self._choose(save=True, types=("Antibody Insight Snapshot (*.aisnap)",),
                            name="Workspace view.aisnap")
        if not dest:
            return None
        with self._lock:
            self._check(session)
        raw = json.dumps(document, ensure_ascii=False, indent=2, allow_nan=False).encode("utf-8")
        dest = Path(dest)
        if dest.suffix.lower() != ".aisnap":
            dest = dest.with_suffix(".aisnap")
        dest.write_bytes(raw)
        return str(dest)

    def import_snapshot(self, session):
        """Return validated view fields only after verifying the current project."""
        from . import snapshot
        with self._lock:
            self._check(session)
            path = self._path
        source = self._choose(save=False, types=("Antibody Insight Snapshot (*.aisnap)",))
        if not source:
            return None
        with Path(source).open("rb") as file:
            raw = file.read(1_000_001)
        if len(raw) > 1_000_000:
            raise ValueError("Snapshot file is too large.")
        try:
            document = json.loads(raw.decode("utf-8-sig"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("Invalid snapshot file.") from exc
        if not isinstance(document, dict) or document.get("schema") not in (snapshot.SCHEMA, snapshot.PCA_SCHEMA, snapshot.RANGE_SCHEMA, snapshot.OVERLAY_SCHEMA):
            raise ValueError("This file is not an Antibody Insight snapshot.")
        with self._lock:
            self._check(session)
            state = document.get("state")
            if not isinstance(state, dict) or snapshot.schema_for(state) != document["schema"]:
                raise ValueError("Invalid snapshot view type.")
            if document.get("projectFingerprint") != snapshot.project_fingerprint(path):
                raise ValueError("This snapshot belongs to a different or modified project.")
            return {"state": self._snapshot_state(document.get("state"), path, importing=True)}

    def open_project(self, mode):
        if mode not in {"open","new","example"}:
            raise ValueError("Unknown project action.")
        file = self._choose(mode != "open", ("Antibody Insight project (*.ais)",),
                            "Synthetic example.ais" if mode == "example" else "Research project.ais")
        if file is None:
            return None
        if mode != "open":
            project.create_project(file)
            if mode == "example":
                from .example import populate
                populate(file)
        return self._activate_project(file)

    def _activate_project(self, file):
        project.summary(file)
        self._close_pane_windows()
        with self._lock:
            self._session = uuid4().hex
            self._aaindex_source = None
            self._path, self._pending, self._inspected, self._alignment = file, None, None, None
            self._ai_workbook_pending = None
            self._comparison = None
            self._reference_comparison = None
            self._reference_version += 1
            self._region_comparisons.clear()
            self._window_views = {"main": self._read_view()}
            self._view_revision += 1
            return self.current()

    def open_library(self, mode):
        if getattr(self._window_context, "window_id", "main") != "main":
            raise ValueError("Open Library datasets from the main workspace.")
        if mode not in {"new", "open"}:
            raise ValueError("Unknown Library action.")
        suffixes = ("Antibody Insight Library (*.ail)",)
        path = self._choose(mode == "new", suffixes,
                            "Reusable parts.ail" if mode == "new" else "")
        if path is None:
            return None
        if path.suffix.lower() != ".ail":
            raise ValueError("Choose an Antibody Insight Library (.ail) file.")
        if mode == "new":
            library_data.create(path)
        else:
            library_data.open_library(path)
        self._library_path = path.resolve()
        self._library_error = ""
        self._library_pending.clear()
        self._library_preference.parent.mkdir(parents=True, exist_ok=True)
        self._library_preference.write_text(json.dumps({"path": str(self._library_path)}, ensure_ascii=False),
                                            encoding="utf-8")
        result = dict(library_data.summary(self._library_path), open=True)
        self._broadcast_project_change(self._session, pane="sequences")
        return result

    def library_summary(self, query="", category=None):
        if self._library_path is None:
            return dict(open=False, title="No Library open", count=0, parts=[], categories=[],
                        issue=self._library_error)
        return dict(library_data.summary(self._library_path, query, category), open=True)

    def library_part(self, part_id):
        if self._library_path is None:
            raise ValueError("Open a Library dataset first.")
        detail = library_data.detail(self._library_path, part_id)
        detail["size"] = len(detail["seq"])
        detail.pop("source_bytes", None)
        return detail

    def library_preview(self, fasta_kind="AA"):
        if self._library_path is None:
            raise ValueError("Create or open a Library dataset first.")
        if fasta_kind not in {"AA", "DNA"}:
            raise ValueError("Choose Protein (AA) or DNA for FASTA records.")
        path = self._choose(False, ("Sequence sources (*.fa;*.faa;*.fna;*.fasta;*.gb;*.gbk;*.genbank;*.dna;*.csv;*.tsv;*.xlsx)",))
        if path is None:
            return None
        packet = imports.parse_file(path, fasta_kind)
        if packet["mode"] != "sequence":
            raise ValueError("Register a sequence file; this record contains another data type.")
        token = uuid4().hex
        self._library_pending[token] = packet
        records = [dict(candidate=row["candidate"], component=row["component"], kind=row["kind"],
                        size=len(row["sequence"]), features=len(row["features"]), topology=row["topology"],
                        preview=row["sequence"][:48] + ("…" if len(row["sequence"]) > 48 else ""),
                        annotations=library_data.feature_options(row))
                   for row in packet["records"]]
        return dict(token=token, filename=packet["filename"], sha=packet["sha"], records=records)

    def library_add_preview(self, token, index, metadata, feature_index=None):
        if self._library_path is None:
            raise ValueError("Open a Library dataset first.")
        packet = self._library_pending.get(token)
        if packet is None:
            raise ValueError("Review the source file again before registering it.")
        part_id = library_data.add_packet(self._library_path, packet, index, metadata, feature_index)
        self._library_pending.pop(token, None)
        self._broadcast_project_change(self._session, pane="sequences")
        return part_id

    def library_register_component(self, session, component, metadata, feature_index=None):
        with self._lock:
            self._check(session)
            if self._library_path is None:
                raise ValueError("Create or open a Library dataset first.")
            detail = project.component_detail(self._path, component)
            with project.connection(self._path) as db:
                row = db.execute("SELECT bytes FROM source WHERE hash=?", (detail["hash"],)).fetchone()
                if row is None:
                    raise ValueError("The original component source is unavailable.")
                raw = bytes(row["bytes"])
            part_id = library_data.add_component(self._library_path, detail, raw, detail["filename"], metadata,
                                                 feature_index)
        self._broadcast_project_change(session, pane="sequences")
        return part_id

    def library_update(self, part_id, metadata):
        if self._library_path is None:
            raise ValueError("Open a Library dataset first.")
        detail = library_data.update(self._library_path, part_id, metadata)
        detail["size"] = len(detail["seq"])
        detail.pop("source_bytes", None)
        self._broadcast_project_change(self._session, pane="sequences")
        return detail

    def library_remove(self, part_id):
        if self._library_path is None:
            raise ValueError("Open a Library dataset first.")
        removed = library_data.remove(self._library_path, part_id)
        self._broadcast_project_change(self._session, pane="sequences")
        return removed

    def inspect_library_part(self, session, part_id):
        with self._lock:
            self._check(session)
            if self._library_path is None:
                raise ValueError("Open the Library that contains this comparison part.")
            detail = library_data.detail(self._library_path, part_id)
            detail.update(id="library:" + part_id, candidate=None, dataset="Library", size=len(detail["seq"]),
                          filename=detail["source_filename"], hash=detail["source_hash"],
                          imported=detail["source_imported"], structures=[])
            detail.pop("source_bytes", None)
            return detail

    def align_library(self, session, query, part_id):
        from .alignment import align_pair
        with self._lock:
            self._check(session)
            if self._library_path is None:
                raise ValueError("Open the Library that contains this comparison part.")
            query_detail = project.component_detail(self._path, query)
            part = library_data.detail(self._library_path, part_id)
            if query_detail["kind"] != part["kind"]:
                raise ValueError("Choose two sequences of the same molecule type.")
            path = self._path
        return align_pair(query_detail["seq"], part["seq"], query_detail["kind"])

    def library_use(self, session, part_id, candidate_id, component_label):
        with self._lock:
            self._check(session)
            if self._library_path is None:
                raise ValueError("Open a Library dataset first.")
            part = library_data.detail(self._library_path, part_id)
            with project.connection(self._path) as db:
                candidate = db.execute("SELECT id,label FROM candidate WHERE id=?", (candidate_id,)).fetchone()
            if candidate is None:
                raise ValueError("Choose a current Project candidate.")
            if not isinstance(component_label, str) or not component_label.strip():
                raise ValueError("Enter a Project component name.")
            packet = dict(mode="sequence", sha=part["source_hash"], raw=part["source_bytes"],
                          filename=part["source_filename"], records=[dict(
                              candidate=candidate["label"], component=component_label.strip(),
                              kind=part["kind"], sequence=part["seq"], features=part["features"],
                              topology=part["topology"])])
            try:
                component_id, = project.commit(self._path, packet, library_record=dict(
                    library_part=part_id, library_file=self._library_path.name, library_name=part["label"],
                    category=part["category"], source_hash=part["source_hash"], origin=part["origin"],
                    notes=part["notes"]))
            except sqlite3.IntegrityError as error:
                if error.sqlite_errorcode == sqlite3.SQLITE_CONSTRAINT_UNIQUE:
                    raise ValueError("That component name already exists for the chosen candidate. No rows were saved.") from error
                raise
            self._comparison = None
            self._reference_comparison = None
            self._comparison_version += 1
            self._reference_version += 1
            result = self.current()
        self._broadcast_project_change(session)
        return dict(project=result, component_id=component_id)

    def library_export_fasta(self, part_id):
        from urllib.parse import quote
        if self._library_path is None:
            raise ValueError("Open a Library dataset first.")
        part = library_data.detail(self._library_path, part_id)
        ext = ".faa" if part["kind"] == "AA" else ".fna"
        dest = self._choose(True, ("FASTA (*.fa;*.faa;*.fna;*.fasta)",), part["label"] + ext)
        if dest is None:
            return False
        header = (f">library_part={part_id} label={quote(part['label'], safe='')} "
                  f"category={quote(part['category'], safe='')} source_sha256={part['source_hash']}")
        data = (header + "\n" + "\n".join(part["seq"][i:i+80] for i in range(0,len(part["seq"]),80)) + "\n").encode("utf-8")
        if dest.suffix.lower() not in {".fa", ".faa", ".fna", ".fasta"} or dest.resolve() == self._library_path.resolve():
            raise ValueError("Choose a FASTA filename separate from the Library dataset.")
        self._write_local_file(dest, data)
        return True

    def design_source(self, session, source_id):
        with self._lock:
            self._check(session)
            if not isinstance(source_id, str):
                raise ValueError("Choose a Project component or Library part.")
            if source_id.startswith("library:"):
                if self._library_path is None:
                    raise ValueError("Open the Library that contains this part.")
                part = library_data.detail(self._library_path, source_id[8:])
                return dict(id=source_id, dataset="Library", candidate_label="", label=part["label"],
                            category=part["category"], kind=part["kind"], seq=part["seq"],
                            features=part["features"], topology=part["topology"],
                            filename=part["source_filename"], hash=part["source_hash"],
                            library_file=self._library_path.name, origin=part.get("origin", ""),
                            notes=part.get("notes", ""))
            detail = project.component_detail(self._path, source_id)
            with project.connection(self._path) as db:
                candidate = db.execute("SELECT label FROM candidate WHERE id=?", (detail["candidate"],)).fetchone()
            return dict(id=source_id, dataset="Project", candidate_id=detail["candidate"],
                        candidate_label=candidate[0] if candidate else "", label=detail["label"],
                        kind=detail["kind"], seq=detail["seq"], features=detail["features"],
                        topology=detail["topology"], filename=detail["filename"], hash=detail["hash"],
                        structures=detail["structures"])

    @staticmethod
    def _chain_pair_source_snapshot(source):
        sequence = source.get("seq")
        features = source.get("features")
        if (source.get("kind") not in {"AA", "DNA"} or not isinstance(sequence, str) or not sequence or
                not isinstance(features, list)):
            raise ValueError("Choose a non-empty Project component or Library part with exact annotations.")
        feature_bytes = json.dumps(features, ensure_ascii=False, sort_keys=True,
                                   separators=(",", ":"), allow_nan=False).encode("utf-8")
        snapshot = {key: source.get(key) for key in (
            "id", "dataset", "candidate_id", "candidate_label", "label", "category", "library_file",
            "origin", "notes", "filename", "hash", "kind", "topology")}
        snapshot.update(sequence_sha256=hashlib.sha256(sequence.encode("ascii")).hexdigest(),
                        features_sha256=hashlib.sha256(feature_bytes).hexdigest(),
                        length=len(sequence), feature_count=len(features))
        return snapshot

    def _prepare_chain_pair(self, session, heavy_source_id, light_source_id, candidate_label, intent):
        self._check(session)
        if not isinstance(candidate_label, str) or not candidate_label.strip() or len(candidate_label.strip()) > 200:
            raise ValueError("Enter a new candidate name (1–200 characters).")
        if not isinstance(intent, str) or not intent.strip() or len(intent.strip()) > 20_000:
            raise ValueError("Enter a design intent (1–20,000 characters).")
        candidate_label, intent = candidate_label.strip(), intent.strip()
        with project.connection(self._path) as db:
            if db.execute("SELECT 1 FROM candidate WHERE label=?", (candidate_label,)).fetchone():
                raise ValueError("That candidate name already exists. Choose a new candidate name.")
        heavy = self.design_source(session, heavy_source_id)
        light = self.design_source(session, light_source_id)
        if heavy["kind"] != light["kind"]:
            raise ValueError("Choose two chains of the same molecule type (both AA or both DNA).")
        heavy_snapshot = self._chain_pair_source_snapshot(heavy)
        light_snapshot = self._chain_pair_source_snapshot(light)
        warnings = []
        if heavy["id"] == light["id"]:
            warnings.append("The same source is assigned to both chain roles.")
        elif heavy["seq"] == light["seq"]:
            warnings.append("The two selected sources have identical sequences.")
        for role, source in (("Heavy", heavy), ("Light", light)):
            if any(feature.get("type") == "CDS" and feature.get("translation_issue")
                   for feature in source["features"]):
                warnings.append(f"{role} source has a CDS translation issue; review its annotation before use.")
        signature_data = dict(heavy=heavy_snapshot, light=light_snapshot,
                              candidate_label=candidate_label, intent=intent)
        signature = hashlib.sha256(json.dumps(signature_data, ensure_ascii=False, sort_keys=True,
            separators=(",", ":"), allow_nan=False).encode("utf-8")).hexdigest()
        return dict(heavy=heavy, light=light, heavy_source=heavy_snapshot, light_source=light_snapshot,
                    candidate_label=candidate_label, intent=intent, kind=heavy["kind"], warnings=warnings,
                    signature=signature)

    def design_chain_pair_preview(self, session, heavy_source_id, light_source_id, candidate_label, intent):
        with self._lock:
            pair = self._prepare_chain_pair(session, heavy_source_id, light_source_id, candidate_label, intent)
            def translations(source):
                return [dict(label=feature.get("label") or f"CDS {index + 1}",
                             translation=feature.get("translation", ""),
                             issue=feature.get("translation_issue", ""))
                        for index, feature in enumerate(source["features"]) if feature.get("type") == "CDS"]
            def annotations(source):
                return [dict(type=feature.get("type", "Feature"), label=feature.get("label", ""),
                             location=feature.get("location", ""))
                        for feature in source["features"]]
        return dict(candidate_label=pair["candidate_label"], intent=pair["intent"], kind=pair["kind"],
                    heavy=dict(pair["heavy_source"], sequence=pair["heavy"]["seq"],
                               feature_summary=annotations(pair["heavy"]),
                               cds_translations=translations(pair["heavy"])),
                    light=dict(pair["light_source"], sequence=pair["light"]["seq"],
                               feature_summary=annotations(pair["light"]),
                               cds_translations=translations(pair["light"])),
                    warnings=pair["warnings"], signature=pair["signature"])

    def design_chain_pair_commit(self, session, heavy_source_id, light_source_id, candidate_label, intent,
                                 preview_signature):
        from urllib.parse import quote

        with self._lock:
            pair = self._prepare_chain_pair(session, heavy_source_id, light_source_id, candidate_label, intent)
            if not isinstance(preview_signature, str) or preview_signature != pair["signature"]:
                raise ValueError("A source or pairing field changed after review. Preview the pair again.")
            pair_id = uuid4().hex
            heavy, light = pair["heavy"], pair["light"]
            records = []
            for role, source in (("Heavy", heavy), ("Light", light)):
                records.append(dict(candidate=pair["candidate_label"], component=role + " chain",
                                    kind=pair["kind"], sequence=source["seq"],
                                    features=source["features"], topology=source.get("topology")))
            raw_lines = []
            for role, source_snapshot, source in (("Heavy", pair["heavy_source"], heavy),
                                                  ("Light", pair["light_source"], light)):
                raw_lines.append(
                    f">chain={role.lower()} source={quote(str(source_snapshot['id']), safe='')} "
                    f"source_sha256={source_snapshot['hash']} sequence_sha256={source_snapshot['sequence_sha256']}\n"
                    + "\n".join(source["seq"][index:index + 80]
                                for index in range(0, len(source["seq"]), 80)))
            raw = ("\n".join(raw_lines) + "\n").encode("ascii")
            if len(raw) > 24 * 1024 * 1024:
                raise ValueError("The paired FASTA exceeds the 24 MiB local record limit.")
            packet = dict(mode="sequence", sha=hashlib.sha256(raw).hexdigest(), raw=raw,
                          filename="chain-pair-assembly.fasta", records=records)
            created = project.now()

            def history_record(role, source_snapshot, sequence, partner_snapshot):
                return dict(base_dataset=source_snapshot["dataset"],
                            base_candidate=source_snapshot.get("candidate_label", ""),
                            base_label=source_snapshot["label"], base_hash=source_snapshot["hash"],
                            base_sequence=sequence, kind=pair["kind"], created=created,
                            intent=pair["intent"], operations=[],
                            chain_pair=dict(pair_id=pair_id, role=role,
                                            candidate_label=pair["candidate_label"],
                                            source=source_snapshot, partner=partner_snapshot,
                                            warnings=pair["warnings"]))

            design_records = [history_record("Heavy", pair["heavy_source"], heavy["seq"], pair["light_source"]),
                              history_record("Light", pair["light_source"], light["seq"], pair["heavy_source"])]
            try:
                component_ids = project.commit(self._path, packet, design_records=design_records)
            except sqlite3.IntegrityError as error:
                if error.sqlite_errorcode == sqlite3.SQLITE_CONSTRAINT_UNIQUE:
                    raise ValueError("The candidate or a chain component already exists. No rows were saved.") from error
                raise
            self._comparison = None
            self._reference_comparison = None
            self._comparison_version += 1
            self._reference_version += 1
            response = dict(project=self.current(), pair_id=pair_id,
                            candidate_label=pair["candidate_label"], component_ids=component_ids,
                            warnings=pair["warnings"], kind=pair["kind"])
        self._broadcast_project_change(session)
        return response

    def _verify_design_cdr_sources(self, session, base, operations):
        if not isinstance(operations, list):
            return
        grafts = [(index, row) for index, row in enumerate(operations)
                  if isinstance(row, dict) and row.get("cdr_graft") is not None]
        if not grafts:
            return
        if not isinstance(base, dict) or base.get("kind") != "AA":
            raise ValueError("Numbered CDR grafts require an amino acid Design base.")
        self._check_design_base(session, base,
                                missing_library="Open the original Library before using this CDR graft.")
        for index, operation in grafts:
            graft = operation["cdr_graft"]
            donor_snapshot = graft.get("donor") if isinstance(graft, dict) else None
            if not isinstance(donor_snapshot, dict) or not isinstance(donor_snapshot.get("component_id"), str):
                raise ValueError("The numbered CDR donor source is unavailable.")
            donor = self.design_source(session, donor_snapshot["component_id"])
            if donor.get("dataset") != "Project" or donor.get("kind") != "AA":
                raise ValueError("A numbered CDR donor must be a registered Project amino acid sequence.")
            prefix = design_data.apply(base["seq"], base["kind"], base.get("features", []), operations[:index],
                                       topology=base.get("topology"))
            try:
                expected = design_data.numbered_cdr_graft(
                    prefix["sequence"], base, graft["target"]["domain_index"],
                    donor["seq"], donor, donor_snapshot["domain_index"],
                    graft["scheme"], graft["region"], operation.get("reason", ""))
            except (KeyError, TypeError) as error:
                raise ValueError("The saved numbered CDR graft metadata is incomplete.") from error
            if any(operation.get(key) != expected[key]
                   for key in ("type", "start", "end", "value", "reason", "cdr_graft")):
                raise ValueError("A CDR graft source, numbering result or residue range changed. Refresh the graft.")

    def _verify_design_library_sources(self, operations, expected_kind=None):
        if not isinstance(operations, list):
            return
        for operation in operations:
            if not isinstance(operation, dict) or operation.get("source") is None:
                continue
            source = operation["source"]
            if not isinstance(source, dict) or not isinstance(source.get("id"), str):
                raise ValueError("The Library part source reference is invalid.")
            if self._library_path is None:
                raise ValueError("Open the Library that supplied every inserted part before exporting or saving this Design.")
            detail = library_data.detail(self._library_path, source.get("id"))
            expected_sequence = operation.get("after", operation.get("value"))
            if (detail["source_hash"] != source.get("source_hash") or detail["seq"] != expected_sequence
                    or (expected_kind is not None and detail["kind"] != expected_kind)):
                raise ValueError("A Library part does not match the edit. Select the original same-type part before saving.")
            if ("source_features" in operation and operation["source_features"] != detail["features"]):
                raise ValueError("Library part annotations changed. Select the original Library part again before saving.")

    def design_cdr_graft_options(self, session, base, operations, donor_component, scheme="imgt"):
        with self._lock:
            self._check(session)
            if not isinstance(base, dict) or base.get("kind") != "AA":
                raise ValueError("Choose an amino acid sequence as the Design base for a CDR graft.")
            self._check_design_base(session, base,
                                    missing_library="Open the original Library before using this Design source.")
            self._verify_design_cdr_sources(session, base, operations)
            donor = self.design_source(session, donor_component)
            if donor.get("dataset") != "Project" or donor.get("kind") != "AA":
                raise ValueError("Choose a registered Project amino acid sequence as the CDR donor.")
            current = design_data.apply(base["seq"], base["kind"], base.get("features", []), operations,
                                        topology=base.get("topology"))["sequence"]
            target_numbering = design_data.numbered_cdr_regions(current, scheme)
            donor_numbering = design_data.numbered_cdr_regions(donor["seq"], scheme)
            return {"numbering_method": target_numbering["method"],
                    "target_sequence_sha256": hashlib.sha256(current.encode("ascii")).hexdigest(),
                    "donor_sequence_sha256": hashlib.sha256(donor["seq"].encode("ascii")).hexdigest(),
                    "target_domains": target_numbering["domains"], "donor_domains": donor_numbering["domains"]}

    def design_cdr_graft(self, session, base, operations, donor_component,
                         target_domain, donor_domain, scheme, region, reason=""):
        with self._lock:
            self._check(session)
            if not isinstance(base, dict) or base.get("kind") != "AA":
                raise ValueError("Choose an amino acid sequence as the Design base for a CDR graft.")
            self._check_design_base(session, base,
                                    missing_library="Open the original Library before using this Design source.")
            self._verify_design_cdr_sources(session, base, operations)
            donor = self.design_source(session, donor_component)
            if donor.get("dataset") != "Project" or donor.get("kind") != "AA":
                raise ValueError("Choose a registered Project amino acid sequence as the CDR donor.")
            current = design_data.apply(base["seq"], base["kind"], base.get("features", []), operations,
                                        topology=base.get("topology"))["sequence"]
            if not isinstance(reason, str) or not reason.strip():
                reason = (f"{scheme.upper()} {region.upper()} graft from "
                          f"{donor.get('candidate_label') or 'Project'} / {donor['label']}")
            return design_data.numbered_cdr_graft(current, base, target_domain, donor["seq"], donor,
                                                  donor_domain, scheme, region, reason)

    def _design_quality(self, result, base, candidate_id, exclude_component_id=None):
        with project.connection(self._path) as db:
            duplicate_count = 0
            duplicates = []
            if result["operations"]:
                criteria = (base["kind"], result["sequence"])
                exclusion = " AND id<>?" if isinstance(exclude_component_id, str) else ""
                count_parameters = criteria + ((exclude_component_id,) if exclusion else ())
                duplicate_count = db.execute(
                    "SELECT COUNT(*) FROM component WHERE kind=? AND seq=?" + exclusion,
                    count_parameters).fetchone()[0]
                duplicates = [dict(id=row["id"], label=row["label"], candidate=row["candidate_label"])
                    for row in db.execute("SELECT component.id,component.label,candidate.label AS candidate_label "
                                          "FROM component JOIN candidate ON candidate.id=component.candidate "
                                          "WHERE component.kind=? AND component.seq=?" +
                                          (" AND component.id<>?" if exclusion else "") +
                                          " ORDER BY candidate.label,component.label LIMIT 20",
                                          count_parameters)]
            candidate = db.execute("SELECT label FROM candidate WHERE id=?", (candidate_id,)).fetchone() if candidate_id else None
            proteins = list(db.execute("SELECT id,label,seq FROM component WHERE candidate=? AND kind='AA' ORDER BY label,id",
                                       (candidate_id,))) if candidate else []

        products = []
        for cds in result.get("cds", []):
            translation = cds.get("translation")
            if isinstance(translation, str):
                products.append((cds["label"] + " · full CDS", translation))
            for mature in cds.get("mature", []):
                if isinstance(mature.get("translation"), str):
                    products.append((cds["label"] + " · " + mature["label"], mature["translation"]))
        matches = []
        for protein in proteins:
            for product, translated in products:
                if protein["seq"] == translated:
                    matches.append(dict(component_id=protein["id"], component=protein["label"],
                                        product=product, length=len(translated)))
        return {"duplicates": duplicates, "duplicate_count": duplicate_count,
                "duplicates_truncated": duplicate_count > len(duplicates),
                "aa_candidate": candidate["label"] if candidate else None,
                "aa_component_count": len(proteins), "aa_matches": matches}

    def design_preview(self, session, base, operations, candidate_id=None, exclude_component_id=None):
        with self._lock:
            self._check(session)
            if not isinstance(base, dict) or not isinstance(base.get("seq"), str):
                raise ValueError("Choose a valid Design source.")
            self._verify_design_cdr_sources(session, base, operations)
            if self._library_path is not None and any(
                    isinstance(item, dict) and "source_features" in item for item in operations or []):
                self._verify_design_library_sources(operations, base.get("kind"))
            result = design_data.apply(base["seq"], base.get("kind"), base.get("features", []), operations,
                                       topology=base.get("topology"))
            if base.get("kind") == "DNA":
                from . import codon_metrics
                result["codon_options"] = codon_metrics.feature_options(
                    {"kind": "DNA", "seq": result["sequence"], "features": result["features"]})
            result.update(self._design_quality(result, base, candidate_id, exclude_component_id))
            return result

    def design_codon_candidate(self, session, base, operations, feature_index, host):
        with self._lock:
            self._check(session)
            self._check_design_base(session, base,
                                    missing_library="Open the original Library before using this Design source.")
            self._verify_design_cdr_sources(session, base, operations)
            current = design_data.apply(base["seq"], base["kind"], base.get("features", []), operations,
                                        topology=base.get("topology"))
            detail = {"id": base["id"], "kind": base["kind"], "seq": current["sequence"],
                      "features": current["features"], "filename": base["filename"], "hash": base["hash"]}
            from . import codon_metrics
            return codon_metrics.propose_cai_recode(detail, feature_index, host)

    def _check_design_base(self, session, base, *, missing_library):
        if not isinstance(base, dict) or base.get("dataset") not in {"Project", "Library"}:
            raise ValueError("Choose a Project or Library sequence as the Design base.")
        source_id = base.get("id")
        if base["dataset"] == "Library" and (self._library_path is None or
                                             not isinstance(source_id, str) or not source_id.startswith("library:")):
            raise ValueError(missing_library)
        actual = self.design_source(session, source_id)
        identity_fields = ("dataset", "kind", "seq", "hash", "features", "topology")
        if any(actual[field] != base.get(field) for field in identity_fields):
            raise ValueError("The Design source changed. Reopen it as the Design base.")

    def _prepare_design_batch(self, session, base, operations, definitions, candidate_id, component_prefix):
        self._check_design_base(session, base,
                                missing_library="Open the original Library before adopting this Design.")
        self._verify_design_cdr_sources(session, base, operations)
        self._verify_design_library_sources(operations, base.get("kind"))
        prepared = design_data.batch_variant_results(
            base["seq"], base["kind"], base.get("features", []), operations, definitions,
            topology=base.get("topology"))
        if not isinstance(candidate_id, str) or not candidate_id:
            raise ValueError("Choose a current Project candidate for these variants.")
        prefix = design_data._text(component_prefix, "component name", 200)
        if not prefix:
            raise ValueError("Enter a component name for these variants.")
        with project.connection(self._path) as db:
            candidate = db.execute("SELECT id,label FROM candidate WHERE id=?", (candidate_id,)).fetchone()
            existing_labels = ({row[0].casefold() for row in db.execute(
                "SELECT label FROM component WHERE candidate=?", (candidate_id,))} if candidate else set())
        if candidate is None:
            raise ValueError("Choose a current Project candidate.")

        sequence_bytes = len(base["seq"].encode("ascii"))
        if sequence_bytes * len(prepared["variants"]) > imports.LIMIT:
            raise ValueError("The batch's saved base-sequence history exceeds the 24 MiB Project limit.")
        batch_labels = set()
        first_by_sequence = {}
        for variant in prepared["variants"]:
            try:
                label = design_data._text(prefix + " · " + variant["name"], "variant component name", 200)
            except ValueError as error:
                raise ValueError("The component name and variant name must fit within 200 characters.") from error
            label_key = label.casefold()
            if label_key in batch_labels or label_key in existing_labels:
                raise ValueError(f"Variant component name {label!r} already exists for this candidate.")
            batch_labels.add(label_key)
            result = variant["result"]
            result.update(self._design_quality(result, base, candidate_id))
            result["component_label"] = label
            duplicate_of = first_by_sequence.get(result["sequence"])
            if duplicate_of is not None:
                result["batch_duplicate_of"] = duplicate_of
            else:
                first_by_sequence[result["sequence"]] = variant["name"]
            variant["component_label"] = label
        prepared["candidate"] = dict(candidate)
        prepared["component_prefix"] = prefix
        return prepared

    def design_batch_preview(self, session, base, operations, definitions, candidate_id, component_prefix):
        with self._lock:
            self._check(session)
            return self._prepare_design_batch(session, base, operations, definitions,
                                              candidate_id, component_prefix)

    def export_design_batch_fasta(self, session, base, operations, definitions, intent,
                                  candidate_id, component_prefix):
        from urllib.parse import quote

        with self._lock:
            self._check(session)
            prepared = self._prepare_design_batch(session, base, operations, definitions,
                                                  candidate_id, component_prefix)
            intent = design_data._text(intent, "intent", 20_000)
            ext = ".faa" if base["kind"] == "AA" else ".fna"
            dest = self._choose(True, ("FASTA (*.fa;*.faa;*.fna;*.fasta)",),
                                prepared["component_prefix"] + " variants" + ext)
            if dest is None:
                return False
            protected = {path.resolve() for path in (self._path, self._library_path) if path is not None}
            if dest.suffix.lower() not in {".fa", ".faa", ".fna", ".fasta"} or dest.resolve() in protected:
                raise ValueError("Choose a FASTA filename separate from the Project and Library datasets.")
            lines = []
            for variant in prepared["variants"]:
                result = variant["result"]
                mutations = quote(",".join(variant["mutations"]), safe="")
                header = (f">{quote(variant['component_label'], safe='')} type={base['kind']} "
                          f"candidate={quote(prepared['candidate']['label'], safe='')} "
                          f"variant={quote(variant['name'], safe='')} mutations={mutations} "
                          f"base={quote(base['label'], safe='')} base_source_sha256={base['hash']} "
                          f"operations={len(result['history_operations'])} intent={quote(intent, safe='')}")
                lines.append(header)
                lines.extend(result["sequence"][i:i+80] for i in range(0, len(result["sequence"]), 80))
            data = ("\n".join(lines) + "\n").encode("ascii")
            if len(data) > imports.LIMIT:
                raise ValueError("The combined variant FASTA exceeds the 24 MiB Project input limit.")
            self._write_local_file(dest, data)
            return True

    def design_batch_commit(self, session, base, operations, definitions, intent, candidate_id, component_prefix):
        from urllib.parse import quote

        with self._lock:
            prepared = self._prepare_design_batch(session, base, operations, definitions,
                                                  candidate_id, component_prefix)
            intent = design_data._text(intent, "intent", 20_000)
            if not intent:
                raise ValueError("Record the intent for these variants before adding them to the Project.")
            batch_id = uuid4().hex
            created = project.now()
            records = []
            histories = []
            for variant in prepared["variants"]:
                result = variant["result"]
                label = variant["component_label"]
                fasta_header = (f">{quote(label, safe='')} type={base['kind']} base={quote(base['label'], safe='')} "
                                f"base_source_sha256={base['hash']} operations="
                                f"{len(result['history_operations'])}")
                records.append(dict(candidate=prepared["candidate"]["label"], component=label,
                                     kind=base["kind"], sequence=result["sequence"],
                                     features=result["features"], topology=base.get("topology"),
                                     header=fasta_header))
                history_result = {**result, "operations": result["history_operations"]}
                validation = {key: result.get(key) for key in (
                    "duplicates", "duplicate_count", "duplicates_truncated", "aa_candidate",
                    "aa_component_count", "aa_matches", "cds", "frameshift_warnings", "annotation_warnings")}
                history = design_data.history_record(
                    None, base, history_result, intent, label, prepared["candidate"]["label"],
                    created, validation=validation)
                history["variant_batch"] = {
                    "id": batch_id, "component_prefix": prepared["component_prefix"],
                    "variant": variant["name"], "mutations": variant["mutations"],
                    "coordinate_basis": "displayed sequence after shared Design edits",
                    "shared_operation_count": len(prepared["baseline"]["operations"]),
                }
                histories.append(history)
            raw_lines = []
            for record in records:
                raw_lines.append(record.pop("header"))
                raw_lines.extend(record["sequence"][i:i+80] for i in range(0, len(record["sequence"]), 80))
            raw = ("\n".join(raw_lines) + "\n").encode("ascii")
            if len(raw) > imports.LIMIT:
                raise ValueError("The combined variant FASTA exceeds the 24 MiB Project input limit.")
            packet = dict(mode="sequence", sha=hashlib.sha256(raw).hexdigest(), raw=raw,
                          filename=prepared["component_prefix"] + " variants.fasta", records=records)
            try:
                component_ids = project.commit(self._path, packet, design_records=histories)
            except sqlite3.IntegrityError as error:
                if error.sqlite_errorcode == sqlite3.SQLITE_CONSTRAINT_UNIQUE:
                    raise ValueError("A variant component name already exists for the chosen candidate. No rows were saved.") from error
                raise
            self._comparison = None
            self._reference_comparison = None
            self._comparison_version += 1
            self._reference_version += 1
            response = dict(project=self.current(), batch_id=batch_id,
                            variants=[dict(component_id=component_id,
                                           component_label=variant["component_label"],
                                           name=variant["name"], mutations=variant["mutations"],
                                           sequence=variant["result"]["sequence"])
                                      for component_id, variant in zip(component_ids, prepared["variants"])])
        self._broadcast_project_change(session)
        return response

    def design_commit(self, session, base, operations, intent, candidate_id, component_label):
        from urllib.parse import quote
        import hashlib

        with self._lock:
            self._check_design_base(session, base,
                                    missing_library="Open the original Library before adopting this Design.")
            self._verify_design_cdr_sources(session, base, operations)
            result = design_data.apply(base["seq"], base["kind"], base.get("features", []), operations,
                                       topology=base.get("topology"))
            if not result["operations"]:
                raise ValueError("Apply at least one sequence change before adding a Design to the Project.")
            self._verify_design_library_sources(result["operations"], base["kind"])
            intent = design_data._text(intent, "intent", 20_000)
            label = design_data._text(component_label, "component name", 200)
            if not intent:
                raise ValueError("Record the intent for this Design before adding it to the Project.")
            if not label:
                raise ValueError("Enter a name for the designed component.")
            with project.connection(self._path) as db:
                candidate = db.execute("SELECT id,label FROM candidate WHERE id=?", (candidate_id,)).fetchone()
            if candidate is None:
                raise ValueError("Choose a current Project candidate.")
            fasta_header = (f">{quote(label, safe='')} type={base['kind']} base={quote(base['label'], safe='')} "
                            f"base_source_sha256={base['hash']} operations={len(result['operations'])}")
            raw = (fasta_header + "\n" + "\n".join(result["sequence"][i:i+80]
                    for i in range(0, len(result["sequence"]), 80)) + "\n").encode("ascii")
            packet = dict(mode="sequence", sha=hashlib.sha256(raw).hexdigest(), raw=raw,
                          filename=label + ".fasta", records=[dict(candidate=candidate["label"],
                          component=label, kind=base["kind"], sequence=result["sequence"],
                          features=result["features"], topology=base.get("topology"))])
            validation = self._design_quality(result, base, candidate_id)
            validation["frameshift_warnings"] = result["frameshift_warnings"]
            validation["annotation_warnings"] = result["annotation_warnings"]
            validation["cds"] = result["cds"]
            history = design_data.history_record(None, base, result, intent, label,
                                                  candidate["label"], project.now(), validation=validation)
            try:
                component_id, = project.commit(self._path, packet, design_record=history)
            except sqlite3.IntegrityError as error:
                if error.sqlite_errorcode == sqlite3.SQLITE_CONSTRAINT_UNIQUE:
                    raise ValueError("That component name already exists for the chosen candidate. No rows were saved.") from error
                raise
            result.update(validation)
            self._comparison = None
            self._reference_comparison = None
            self._comparison_version += 1
            self._reference_version += 1
            response = dict(project=self.current(), component_id=component_id, design=result)
        self._broadcast_project_change(session)
        return response

    def inspect_design_base(self, session, component):
        with self._lock:
            self._check(session)
            with project.connection(self._path) as db:
                row = db.execute("SELECT value FROM meta WHERE key='design_history'").fetchone()
            history = json.loads(row[0]) if row else []
            record = next((item for item in history if item.get("component") == component), None)
            if record is None or not isinstance(record.get("base_sequence"), str):
                raise ValueError("The saved Design base is unavailable.")
            return dict(id="design:" + component, dataset="Design base", candidate=None,
                        candidate_label=record.get("base_candidate", ""), label=record["base_label"],
                        kind=record["kind"], seq=record["base_sequence"], features=[], structures=[],
                        filename=record.get("base_label", "saved base sequence"), hash=record["base_hash"],
                        imported=record.get("created", ""))

    def align_design_base(self, session, query, component):
        from .alignment import align_pair
        with self._lock:
            self._check(session)
            query_detail = project.component_detail(self._path, query)
            row = self.inspect_design_base(session, component)
            if query_detail["kind"] != row["kind"]:
                raise ValueError("Choose two sequences of the same molecule type.")
        return align_pair(query_detail["seq"], row["seq"], row["kind"])

    def export_design_fasta(self, session, base, operations, intent, component_label):
        from urllib.parse import quote

        with self._lock:
            self._check(session)
            if not isinstance(base, dict) or base.get("dataset") not in {"Project", "Library"}:
                raise ValueError("Choose a Project or Library sequence as the Design base.")
            self._verify_design_cdr_sources(session, base, operations)
            result = design_data.apply(base["seq"], base["kind"], base.get("features", []), operations)
            label = design_data._text(component_label, "component name", 200)
            intent = design_data._text(intent, "intent", 20_000)
            if not label:
                raise ValueError("Enter a name for the designed sequence.")
            ext = ".faa" if base["kind"] == "AA" else ".fna"
            dest = self._choose(True, ("FASTA (*.fa;*.faa;*.fna;*.fasta)",), label + ext)
            if dest is None:
                return False
            header = (f">{quote(label, safe='')} type={base['kind']} base={quote(base['label'], safe='')} "
                      f"base_source_sha256={base['hash']} operations={len(result['operations'])} "
                      f"intent={quote(intent, safe='')}")
            data = (header + "\n" + "\n".join(result["sequence"][i:i+80]
                    for i in range(0, len(result["sequence"]), 80)) + "\n").encode("ascii")
            if dest.suffix.lower() not in {".fa", ".faa", ".fna", ".fasta"} or dest.resolve() == self._path.resolve():
                raise ValueError("Choose a FASTA filename separate from the Project.")
            self._write_local_file(dest, data)
            return True

    def export_design_chain_pair_fasta(self, session, pair_id):
        from urllib.parse import quote

        with self._lock:
            self._check(session)
            with project.connection(self._path) as db:
                history_row = db.execute("SELECT value FROM meta WHERE key='design_history'").fetchone()
            history = json.loads(history_row[0]) if history_row else []
            records = [row for row in history if row.get("chain_pair", {}).get("pair_id") == pair_id]
            if len(records) != 2 or {row.get("chain_pair", {}).get("role") for row in records} != {"Heavy", "Light"}:
                raise ValueError("The saved Heavy/Light pair is unavailable or incomplete.")
            records.sort(key=lambda row: 0 if row["chain_pair"]["role"] == "Heavy" else 1)
            kinds = {row.get("kind") for row in records}
            if len(kinds) != 1 or next(iter(kinds)) not in {"AA", "DNA"}:
                raise ValueError("The saved chain pair has inconsistent molecule types.")
            candidate_label = records[0]["chain_pair"].get("candidate_label", "")
            if not candidate_label or any(row["chain_pair"].get("candidate_label") != candidate_label
                                          for row in records):
                raise ValueError("The saved chain pair candidate is inconsistent.")
            output = []
            for record in records:
                detail = project.component_detail(self._path, record["component"])
                chain_pair = record["chain_pair"]
                source = chain_pair.get("source", {})
                sequence_hash = hashlib.sha256(detail["seq"].encode("ascii")).hexdigest()
                feature_bytes = json.dumps(detail["features"], ensure_ascii=False, sort_keys=True,
                                           separators=(",", ":"), allow_nan=False).encode("utf-8")
                feature_hash = hashlib.sha256(feature_bytes).hexdigest()
                if (detail["seq"] != record.get("base_sequence") or
                        sequence_hash != source.get("sequence_sha256") or
                        feature_hash != source.get("features_sha256") or detail["kind"] != record["kind"]):
                    raise ValueError("A saved chain or annotation changed. Paired FASTA export was stopped.")
                role = chain_pair["role"].lower()
                output.append((f">pair_id={quote(pair_id, safe='')} role={role} "
                               f"candidate={quote(candidate_label, safe='')} "
                               f"component={quote(detail['label'], safe='')} "
                               f"source={quote(str(source.get('id', '')), safe='')} "
                               f"source_sha256={source.get('hash', '')} "
                               f"sequence_sha256={sequence_hash}", detail["seq"]))
            ext = ".faa" if next(iter(kinds)) == "AA" else ".fna"
            dest = self._choose(True, ("FASTA (*.fa;*.faa;*.fna;*.fasta)",), candidate_label + ext)
            if dest is None:
                return False
            protected_paths = {path.resolve() for path in (self._path, self._library_path) if path is not None}
            if dest.suffix.lower() not in {".fa", ".faa", ".fna", ".fasta"} or dest.resolve() in protected_paths:
                raise ValueError("Choose a FASTA filename separate from the Project and Library datasets.")
            data = "\n".join(header + "\n" + "\n".join(sequence[index:index + 80]
                           for index in range(0, len(sequence), 80)) for header, sequence in output) + "\n"
            encoded = data.encode("ascii")
            if len(encoded) > 24 * 1024 * 1024:
                raise ValueError("The paired FASTA exceeds the 24 MiB local record limit.")
            self._write_local_file(dest, encoded)
            return True

    def export_design_genbank(self, session, base, operations, intent, component_label):
        with self._lock:
            self._check_design_base(session, base,
                                    missing_library="Open the Library that contains this Design source.")
            self._verify_design_cdr_sources(session, base, operations)
            self._verify_design_library_sources(operations, base.get("kind"))
            if base.get("kind") != "DNA":
                raise ValueError("GenBank export requires a DNA Design source.")
            result = design_data.apply(base["seq"], "DNA", base["features"], operations,
                                       topology=base.get("topology"))
            label = design_data._text(component_label, "component name", 200)
            intent = design_data._text(intent, "intent", 20_000)
            if not label or not intent:
                raise ValueError("Enter a component name and design intent before GenBank export.")
            data = design_data.genbank_bytes(base, result, label, intent)
            dest = self._choose(True, ("GenBank (*.gb;*.gbk;*.genbank)",), label + ".gb")
            if dest is None:
                return False
            protected_paths = {path.resolve() for path in (self._path, self._library_path) if path is not None}
            if dest.suffix.lower() not in {".gb", ".gbk", ".genbank"} or dest.resolve() in protected_paths:
                raise ValueError("Choose a GenBank filename separate from the Project and Library datasets.")
            self._write_local_file(dest, data)
            return True

    @staticmethod
    def _write_local_file(dest, data):
        import tempfile
        with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as file:
            temp = Path(file.name)
        try:
            temp.write_bytes(data)
            os.replace(temp, dest)
        finally:
            temp.unlink(missing_ok=True)

    def _read_view(self):
        if self._path is None:
            return {}
        with project.connection(self._path) as db:
            row = db.execute("SELECT value FROM meta WHERE key='view'").fetchone()
        return json.loads(row[0]) if row else {}

    def _write_view(self, state):
        with project.connection(self._path) as db:
            db.execute("INSERT OR REPLACE INTO meta VALUES('view',?)",
                       (json.dumps(state, allow_nan=False),))

    @staticmethod
    def _valid_pane_geometry(rectangle):
        if not isinstance(rectangle, dict):
            return None
        keys = ("x", "y", "width", "height")
        if any(type(rectangle.get(key)) is not int for key in keys):
            return None
        x, y, width, height = (rectangle[key] for key in keys)
        if (not -32768 <= x <= 32767 or not -32768 <= y <= 32767 or
                not 650 <= width <= 16384 or not 480 <= height <= 16384):
            return None
        return {key: rectangle[key] for key in keys}

    def _read_pane_geometry(self, pane):
        if self._path is None or pane not in PANE_LABELS:
            return None
        with project.connection(self._path) as db:
            row = db.execute("SELECT value FROM meta WHERE key='pane_geometry'").fetchone()
        if row is None:
            return None
        try:
            rectangles = json.loads(row[0])
        except (TypeError, json.JSONDecodeError):
            return None
        return self._valid_pane_geometry(rectangles.get(pane) if isinstance(rectangles, dict) else None)

    def _schedule_pane_geometry_save(self, window_id):
        with self._lock:
            if (self._path is None or window_id not in self._window_panes or
                    self._window_panes[window_id] not in PANE_LABELS):
                return
            pending = self._pane_geometry_timers.pop(window_id, None)
            if pending is not None:
                pending.cancel()
            timer = Timer(0.35, self._save_pane_geometry, args=(window_id,))
            timer.daemon = True
            self._pane_geometry_timers[window_id] = timer
            timer.start()

    def _save_pane_geometry(self, window_id):
        with self._lock:
            pending = self._pane_geometry_timers.pop(window_id, None)
            if pending is not None:
                pending.cancel()
            pane = self._window_panes.get(window_id)
            window = self._windows.get(window_id)
            if self._path is None or pane not in PANE_LABELS or window is None:
                return
            try:
                rectangle = self._valid_pane_geometry({
                    "x": window.x, "y": window.y, "width": window.width, "height": window.height})
            except Exception:
                return
            if rectangle is None:
                return
            with project.connection(self._path) as db:
                row = db.execute("SELECT value FROM meta WHERE key='pane_geometry'").fetchone()
                try:
                    rectangles = json.loads(row[0]) if row is not None else {}
                except (TypeError, json.JSONDecodeError):
                    rectangles = {}
                if not isinstance(rectangles, dict):
                    rectangles = {}
                if rectangles.get(pane) == rectangle:
                    return
                rectangles[pane] = rectangle
                db.execute("INSERT OR REPLACE INTO meta VALUES('pane_geometry',?)",
                           (json.dumps(rectangles, allow_nan=False),))

    def _broadcast_view(self, session, state, source_id=None):
        with self._lock:
            self._view_revision += 1
            revision = self._view_revision
            recipients = [(window_id, window) for window_id, window in self._windows.items()
                          if window_id != source_id]
        message = json.dumps({"session": session, "revision": revision, "state": state},
                             ensure_ascii=True, allow_nan=False)
        script = "window.dispatchEvent(new CustomEvent('ai-shared-view', {detail:" + message + "}));"
        for _, window in recipients:
            try:
                window.evaluate_js(script)
            except Exception:
                # A window may be closing while another pane is being updated.
                pass

    def _broadcast_project_change(self, session, *, pane=None):
        source_id = getattr(self._window_context, "window_id", "main")
        with self._lock:
            recipients = [window for key, window in self._windows.items()
                          if key != source_id and (pane is None or self._window_panes.get(key) == pane)]
        message = json.dumps({"session": session}, ensure_ascii=True)
        script = "window.dispatchEvent(new CustomEvent('ai-project-changed', {detail:" + message + "}));"
        for window in recipients:
            try:
                window.evaluate_js(script)
            except Exception:
                pass

    def _set_open_pane(self, session, pane, opened):
        source_id = getattr(self._window_context, "window_id", "main")
        with self._lock:
            self._check(session)
            state = self._read_view()
            presentation = state.setdefault("presentation", {})
            stored = presentation.get("poppedPanes", [])
            panes = [item for item in stored if isinstance(item, str) and item in PANE_LABELS] if isinstance(stored, list) else []
            if opened and pane not in panes:
                panes.append(pane)
            elif not opened:
                panes = [item for item in panes if item != pane]
            presentation["poppedPanes"] = panes
            self._write_view(state)
        self._broadcast_view(session, state, source_id)
        return state

    def _create_pane_window(self, pane):
        if pane not in PANE_LABELS or pane in self._pane_windows:
            return self._pane_windows.get(pane)
        window_id = uuid4().hex
        # Pass a filesystem path so pywebview serves the asset tree through its
        # loopback-only local server. File URLs do not participate in the
        # shared server used by windows created after startup on WebView2.
        url = str(BASE / "ui" / "index.html")
        server = webview.http.global_server
        if server is None or not server.is_running:
            raise RuntimeError("The local application server is not available.")
        geometry = self._read_pane_geometry(pane)
        geometry_options = geometry or {"width": 1050, "height": 760}
        window = webview.create_window(
            PANE_LABELS[pane] + " · Antibody Insight", url,
            js_api=WindowAPI(self, window_id), **geometry_options, min_size=(650, 480), server=server)
        if window is None:
            raise RuntimeError("The pane window could not be opened.")
        self._windows[window_id] = window
        self._window_panes[window_id] = pane
        self._pane_windows[pane] = window_id
        window.events.moved += lambda *_args: self._schedule_pane_geometry_save(window_id)
        window.events.resized += lambda *_args: self._schedule_pane_geometry_save(window_id)
        window.events.closed += lambda: self._pane_closed(window_id)
        return window_id

    def _close_pane_windows(self):
        with self._lock:
            window_ids = [window_id for window_id in self._window_panes
                          if window_id != "main" and window_id in self._windows]
        for window_id in window_ids:
            self._save_pane_geometry(window_id)
        with self._lock:
            windows = [self._windows.pop(window_id) for window_id in list(self._window_panes)
                       if window_id != "main" and window_id in self._windows]
            for window_id, pane in list(self._window_panes.items()):
                if window_id == "main":
                    continue
                self._window_panes.pop(window_id, None)
                self._window_views.pop(window_id, None)
                if self._pane_windows.get(pane) == window_id:
                    self._pane_windows.pop(pane, None)
        for window in windows:
            try:
                window.destroy()
            except Exception:
                pass

    def _pane_closed(self, window_id):
        self._save_pane_geometry(window_id)
        with self._lock:
            pane = self._window_panes.pop(window_id, None)
            self._windows.pop(window_id, None)
            self._window_views.pop(window_id, None)
            if pane is None or self._pane_windows.get(pane) != window_id:
                return
            self._pane_windows.pop(pane, None)
            if self._path is None:
                return
            state = self._read_view()
            presentation = state.get("presentation", {})
            panes = presentation.get("poppedPanes", [])
            if pane not in panes:
                return
            presentation["poppedPanes"] = [item for item in panes if item != pane]
            self._write_view(state)
            session = self._session
        self._broadcast_view(session, state, window_id)

    def _main_closed(self):
        if self._ai_mcp_bridge is not None:
            self._ai_mcp_bridge.stop()
            self._ai_mcp_bridge = None
        self._close_pane_windows()

    def explorer_available(self):
        return hasattr(self, "_explore")

    def explore(self, session=None, component=None, model=None, position=None):
        if not self.explorer_available():
            raise ValueError("Build the Windows workspace first.")
        selection = None
        if model is not None:
            data = self.coordinates(session, component, model)
            if type(position) is not int or not 1 <= position <= len(data["mapping"]):
                raise ValueError("Select a mapped position.")
            key = data["mapping"][position - 1]
            if not key:
                raise ValueError("No coordinates for this residue.")
            # Prefer the deposited PDB so that linked modifications survive the handoff.
            # For mmCIF use the same PDB representation displayed in the source viewer.
            pdb = data["display_pdb"]
            if Path(data["filename"]).suffix.lower() == ".pdb":
                with self._lock:
                    self._check(session)
                    with project.connection(self._path) as db:
                        source = db.execute("SELECT bytes FROM source WHERE hash=?",
                                            (data["hash"],)).fetchone()
                    if source and hashlib.sha256(source["bytes"]).hexdigest() == data["hash"]:
                        pdb = bytes(source["bytes"]).decode("ascii", errors="replace")
            selection = dict(pdb=pdb, chain=data["chain"],
                             residue=str(key[0]) + (key[1] or "").strip(),
                             name=Path(data["filename"]).stem + ".pdb")
        self._explore(selection)

    def attach_window(self):
        window_id = getattr(self._window_context, "window_id", "main")
        expected = self._window_panes.get(window_id)
        if window_id not in self._windows:
            raise ValueError("This Antibody Insight window is no longer available.")
        with self._lock:
            self._window_views[window_id] = self._read_view()
        result = self.current()
        if result is not None:
            result["window_id"] = window_id
            result["window_pane"] = expected
        return result

    def acknowledge_view(self, session, state):
        window_id = getattr(self._window_context, "window_id", "main")
        with self._lock:
            self._check(session)
            if window_id not in self._windows or not isinstance(state, dict):
                raise ValueError("This Antibody Insight window is no longer available.")
            self._window_views[window_id] = deepcopy(state)
        return True

    def open_pane_window(self, session, pane):
        window_id = getattr(self._window_context, "window_id", "main")
        if window_id != "main" or pane not in PANE_LABELS:
            raise ValueError("Open panes from the main workspace.")
        with self._lock:
            self._check(session)
            existing = self._pane_windows.get(pane)
            if existing:
                self._windows[existing].show()
                self._windows[existing].restore()
                return True
            self._create_pane_window(pane)
        self._set_open_pane(session, pane, True)
        return True

    def close_pane_window(self, session, pane=None):
        window_id = getattr(self._window_context, "window_id", "main")
        with self._lock:
            self._check(session)
            if window_id == "main":
                if pane not in PANE_LABELS:
                    raise ValueError("Choose a pane window to close.")
                target_id = self._pane_windows.get(pane)
            else:
                target_id = window_id
                actual = self._window_panes.get(window_id)
                if pane is not None and pane != actual:
                    raise ValueError("This window shows a different pane.")
                pane = actual
            window = self._windows.get(target_id) if target_id else None
        if not window or pane is None:
            return False
        self._set_open_pane(session, pane, False)
        window.destroy()
        return True

    def sync_pane_windows(self, session, panes):
        window_id = getattr(self._window_context, "window_id", "main")
        if (window_id != "main" or not isinstance(panes, list) or len(panes) > len(PANE_LABELS)
                or any(not isinstance(p, str) or p not in PANE_LABELS for p in panes)):
            raise ValueError("Invalid pane window layout.")
        with self._lock:
            self._check(session)
            desired = set(panes)
            remove = [(pane, self._pane_windows[pane]) for pane in self._pane_windows if pane not in desired]
        for pane, target_id in remove:
            self._save_pane_geometry(target_id)
            with self._lock:
                window = self._windows.pop(target_id, None)
                self._window_panes.pop(target_id, None)
                self._window_views.pop(target_id, None)
                if self._pane_windows.get(pane) == target_id:
                    self._pane_windows.pop(pane, None)
            if window:
                window.destroy()
        for pane in panes:
            with self._lock:
                if pane not in self._pane_windows:
                    self._create_pane_window(pane)
        return True

    def inspect(self, session, key):
        with self._lock:
            self._check(session)
            detail = project.component_detail(self._path,key)
            self._inspected = detail
            return detail

    def codons(self, session, component, feature, position, residue=None):
        with self._lock:
            self._check(session)
            if self._inspected is None or self._inspected["id"] != component:
                self._inspected = project.component_detail(self._path,component)
            return imports.coding_context(self._inspected,feature,position,residue)

    def codon_range(self, session, component, feature, start, end, active_position=None):
        with self._lock:
            self._check(session)
            if self._inspected is None or self._inspected["id"] != component:
                self._inspected = project.component_detail(self._path,component)
            return imports.coding_range_context(self._inspected,feature,start,end,active_position)

    def sequence_properties(self,session,component,start,end,position,ph=7.0):
        from .properties import inspect
        with self._lock:
            self._check(session)
            detail=self._inspected
            if not detail or detail["id"]!=component:
                detail=project.component_detail(self._path,component)
        value=inspect(detail,start,end,position,ph)
        with self._lock:
            self._check(session)
        return value

    def dna_sample_amount(self,session,component,start,end,mass_ng,volume_ul):
        from .properties import dna_sample_amount,inspect
        with self._lock:
            self._check(session)
            detail=self._inspected
            if not detail or detail["id"]!=component:
                detail=project.component_detail(self._path,component)
        if detail["kind"]!="DNA":
            raise ValueError("Sample amount estimates require a DNA sequence.")
        summary=inspect(detail,start,end,start)["summary"]
        if summary["ds_mass"] is None:
            raise ValueError("A complete, unambiguous DNA sequence is required for molecular mass.")
        result=dna_sample_amount(mass_ng,volume_ul,summary["ds_mass"])
        result.update(molecular_weight_da=summary["ds_mass"],start=start,end=end,
                      topology="circular" if summary["circular"] else "linear")
        with self._lock:
            self._check(session)
        return result

    def calculate_primer_tm(self,session,component,start,end,sodium_mM=50.0,primer_nM=250.0):
        from .properties import estimate_primer_tm
        with self._lock:
            self._check(session)
            detail=self._inspected
            if not detail or detail["id"]!=component:
                detail=project.component_detail(self._path,component)
        if detail["kind"]!="DNA":
            raise ValueError("Primer Tm requires a DNA sequence.")
        if (type(start) is not int or type(end) is not int or
                not 1<=start<=end<=len(detail["seq"])):
            raise ValueError("Select a DNA range inside the registered sequence.")
        result=estimate_primer_tm(detail["seq"][start-1:end],sodium_mM,primer_nM)
        result.update(start=start,end=end)
        with self._lock:
            self._check(session)
        return result

    def find_restriction_sites(self,session,component,enzyme_name):
        from .restriction_sites import find_restriction_sites
        with self._lock:
            self._check(session)
            detail=self._inspected
            if not detail or detail["id"]!=component:
                detail=project.component_detail(self._path,component)
        if detail["kind"]!="DNA":
            raise ValueError("Restriction-site search requires a DNA sequence.")
        topology=detail.get("topology") or "unknown"
        result=find_restriction_sites(detail["seq"],enzyme_name,topology)
        result["component"]=component
        with self._lock:
            self._check(session)
        return result

    def codon_metric_options(self,session,component):
        from . import codon_metrics
        with self._lock:
            self._check(session)
            detail=project.component_detail(self._path,component)
            with project.connection(self._path) as db:
                analyses=project.codon_analyses(db,component)
        result={"features":metric_feature_options(detail),"analyses":analyses}
        with self._lock:
            self._check(session)
        return result

    def calculate_codon_metrics(self,session,component,feature_index,host):
        from . import codon_metrics
        with self._lock:
            self._check(session)
            detail=project.component_detail(self._path,component)
            path=self._path
            identity=codon_metrics.analysis_identity(detail,feature_index,host)
            with project.connection(path) as db:
                cached=project.find_codon_analysis(db,identity)
            if cached is not None:
                return cached
        result=codon_metrics.calculate(detail,feature_index,host)
        with self._lock:
            self._check(session)
            if self._path!=path:
                raise ValueError("The project changed during codon analysis.")
            saved=project.commit_codon_analysis(path,component,result)
        return saved

    def rna_metric_options(self,session,component,analysis_id=""):
        if not isinstance(analysis_id,str):
            raise ValueError("The saved RNA analysis selection is invalid.")
        with self._lock:
            self._check(session)
            detail=project.component_detail(self._path,component)
            with project.connection(self._path) as db:
                analysis=project.rna_analysis(db,component,analysis_id) if analysis_id else None
        result={"features":metric_feature_options(detail),"analysis":analysis}
        with self._lock:
            self._check(session)
        return result

    def calculate_rna_metrics(self,session,component,feature_index,scope="whole",start=None,end=None):
        from . import rna_metrics
        with self._lock:
            self._check(session)
            detail=project.component_detail(self._path,component)
            path=self._path
            prepared=rna_metrics.prepare(detail,feature_index,scope,start,end)
            identity={key:prepared[key] for key in (
                "component","feature_index","region_key","input_sha256","rna_sequence_sha256",
                "parameters_sha256","method_version","software_version")}
            with project.connection(path) as db:
                cached=project.find_rna_analysis(db,identity)
            if cached is not None:
                return cached
        result=rna_metrics.calculate(detail,feature_index,scope,start,end,prepared)
        with self._lock:
            self._check(session)
            if self._path!=path:
                raise ValueError("The project changed during RNA analysis.")
            saved=project.commit_rna_analysis(path,component,result)
        return saved

    def hydropathy_scale(self,session):
        from .properties import residue_hydropathy
        with self._lock:
            self._check(session)
        return residue_hydropathy()

    def position_metrics(self,session,component,first,last,selected="",structure_id=None):
        if (type(first) is not int or type(last) is not int or first<1 or last<first
                or last-first>10000 or not isinstance(selected,str)
                or structure_id is not None and not isinstance(structure_id,str)):
            raise ValueError("Choose a valid sequence range for the external position track.")
        with self._lock:
            self._check(session)
            detail=project.component_detail(self._path,component)
            if last>len(detail["seq"]):
                raise ValueError("The selected track range is outside the registered sequence.")
            with project.connection(self._path) as db:
                return project.position_metrics(db,component,first,last,selected,structure_id)

    def protein_targets(self, session, dna_id, feature_index):
        with self._lock:
            self._check(session)
            dna = project.component_detail(self._path, dna_id)
            if type(feature_index) is not int or not 0 <= feature_index < len(dna["features"]):
                raise ValueError("Select a CDS annotation.")
            feature = dna["features"][feature_index]
            if dna["kind"] != "DNA" or not feature.get("coding"):
                return []
            regions = [(None,1,len(feature["translation"]))]
            regions.extend((r["feature_index"],r["start"],r["end"]) for r in feature.get("mature_regions",[]))
            matches = []
            with project.connection(self._path) as db:
                for region, start, end in regions:
                    sequence = feature["translation"][start-1:end]
                    candidates = db.execute("""SELECT id,label FROM component WHERE candidate=? AND kind='AA'
                                               AND seq=? ORDER BY rowid""",(dna["candidate"],sequence))
                    matches.extend(dict(dict(r),region=region,start=start,end=end) for r in candidates)
            return matches

    def register_cds_translation(self, session, dna_id, feature_index, component_label):
        """Register one exact, validated annotated CDS translation on its source candidate."""
        with self._lock:
            self._check(session)
            path = self._path
            dna = project.component_detail(path, dna_id)
            if dna["kind"] != "DNA":
                raise ValueError("Choose an annotated DNA component.")
            if type(feature_index) is not int or not 0 <= feature_index < len(dna["features"]):
                raise ValueError("Select a CDS annotation.")
            feature = dna["features"][feature_index]
            translation = feature.get("translation")
            if feature.get("type") != "CDS" or not feature.get("coding") or not isinstance(translation, str) or not translation:
                raise ValueError(feature.get("translation_issue") or "This CDS has no verified translation.")
            if not isinstance(component_label, str) or not component_label.strip() or len(component_label.strip()) > 120:
                raise ValueError("Enter a protein component name (1–120 characters).")
            component_label = component_label.strip()
            with project.connection(path) as db:
                candidate = db.execute("SELECT label FROM candidate WHERE id=?", (dna["candidate"],)).fetchone()
                source = db.execute("SELECT bytes FROM source WHERE hash=?", (dna["hash"],)).fetchone()
            if candidate is None or source is None:
                raise ValueError("The source candidate or original file is unavailable.")
            source_bytes = bytes(source["bytes"])
            if hashlib.sha256(source_bytes).hexdigest() != dna["hash"]:
                raise ValueError("The retained source file failed its SHA-256 check.")
            packet = dict(mode="sequence", sha=dna["hash"], raw=source_bytes,
                          filename=dna["filename"], records=[imports.record(
                              candidate["label"], component_label, "AA", translation)])
            derivation = dict(
                method="Validated annotated CDS translation",
                source_component=dna_id, source_candidate=dna["candidate"],
                source_candidate_label=candidate["label"], source_component_label=dna["label"],
                source_filename=dna["filename"], source_hash=dna["hash"],
                feature_index=feature_index, feature_label=feature["label"],
                feature_location=feature["location"], feature_parts=feature["parts"],
                coding=feature["coding"], translation_sha256=hashlib.sha256(
                    translation.encode("ascii")).hexdigest(), translation_length=len(translation))
            try:
                component_id, = project.commit(path, packet, sequence_derivation=derivation)
            except sqlite3.IntegrityError as error:
                if error.sqlite_errorcode == sqlite3.SQLITE_CONSTRAINT_UNIQUE:
                    raise ValueError("That component name already exists for this candidate. No rows were saved.") from error
                raise
            self._comparison = None
            self._reference_comparison = None
            self._comparison_version += 1
            self._reference_version += 1
            result = self.current()
        self._broadcast_project_change(session)
        return dict(project=result, component_id=component_id)

    def align(self, session, query, reference):
        from .alignment import align_pair
        key = (session,query,reference)
        with self._lock:
            self._check(session)
            if self._alignment and self._alignment[0] == key:
                return self._alignment[1]
            with project.connection(self._path) as db:
                rows = {r["id"]:r for r in db.execute("SELECT id,seq,kind FROM component WHERE id IN (?,?)",(query,reference))}
            if len(rows)!=2 or rows[query]["kind"] != rows[reference]["kind"]:
                raise ValueError("Select two distinct components of the same alphabet.")
        if not self._alignment_lock.acquire(blocking=False):
            raise ValueError("An alignment is running. Try again when it finishes.")
        try:
            result = align_pair(rows[query]["seq"],rows[reference]["seq"],rows[query]["kind"])
            with self._lock:
                self._check(session)
                self._alignment = (key,result)
            return result
        finally:
            self._alignment_lock.release()

    def align_stack(self, session, component):
        from .alignment import align_stack
        with self._lock:
            self._check(session)
            path = self._path
        base = project.component_detail(path, component)
        base_role = self._sequence_chain_role(base["label"], base["kind"])
        with project.connection(path) as db:
            rows = [dict(row) for row in db.execute(
                "SELECT id,candidate,label,kind FROM component ORDER BY rowid")]
            candidates = {row["id"]: row["label"] for row in db.execute("SELECT id,label FROM candidate")}
        comparable = []
        for row in rows:
            if row["kind"] != base["kind"]:
                continue
            role = self._sequence_chain_role(row["label"], row["kind"])
            if base_role or role:
                if role != base_role:
                    continue
            elif row["label"].strip().casefold() != base["label"].strip().casefold():
                continue
            comparable.append(row)
        if component not in {row["id"] for row in comparable} or len(comparable) < 3:
            raise ValueError("Stack comparison needs at least three same-type, comparable sequences.")
        comparable.sort(key=lambda row: (row["id"] != component, rows.index(row)))
        shown = comparable[:24]
        tracks = []
        for row in shown:
            detail = base if row["id"] == component else project.component_detail(path, row["id"])
            tracks.append(dict(id=row["id"], candidate=row["candidate"],
                               candidate_label=candidates.get(row["candidate"], ""), label=row["label"],
                               kind=row["kind"], sequence=detail["seq"]))
        if not self._alignment_lock.acquire(blocking=False):
            raise ValueError("An alignment is running. Try again when it finishes.")
        try:
            result = align_stack(tracks[0], tracks[1:])
            result["comparable_count"] = len(comparable)
            result["truncated"] = len(comparable) > len(shown)
            with self._lock:
                self._check(session)
            return result
        finally:
            self._alignment_lock.release()

    @staticmethod
    def _sequence_chain_role(label, kind):
        if kind != "AA":
            return None
        tokens = set(re.split(r"[^a-z0-9]+", label.casefold()))
        if tokens & {"heavy", "hc", "vh", "h"}:
            return "H"
        if tokens & {"light", "lc", "vl", "kappa", "lambda", "l"}:
            return "L"
        return None

    def compare_regions(self,session,choices):
        from .regions import MAX_ROWS, compare_regions, describe_region
        if not isinstance(choices,list) or not 2<=len(choices)<=MAX_ROWS:
            raise ValueError(f"Choose two to {MAX_ROWS} regions.")
        with self._lock:
            self._check(session)
            path=self._path
        if not self._alignment_lock.acquire(blocking=False):
            raise ValueError("An alignment is running. Try again when it finishes.")
        try:
            details={}
            rows=[]
            for choice in choices:
                if not isinstance(choice,dict) or not isinstance(choice.get("component"),str):
                    raise ValueError("Select a registered component for each region.")
                key=choice["component"]
                if key not in details:
                    details[key]=project.component_detail(path,key)
                rows.append(describe_region(details[key],choice))
            result=compare_regions(rows)
            with self._lock:
                self._check(session)
                token=uuid4().hex
                self._region_comparisons[rows[0]["kind"]]=token,result
            return dict(result,token=token)
        finally:
            self._alignment_lock.release()

    def export_regions(self,session,token):
        from .regions import workbook
        with self._lock:
            self._check(session)
            result=next((data for key,data in self._region_comparisons.values() if key==token),None)
            if result is None:
                raise ValueError("Refresh the region comparison before exporting.")
        dest=self._choose(True,("Excel workbook (*.xlsx)",),"Region comparison.xlsx")
        return dest is not None and self._write_export(session,dest,workbook(result),{".xlsx"})

    def coordinates(self, session, component, key):
        with self._lock:
            self._check(session)
            with project.connection(self._path) as db:
                row = db.execute("SELECT display_pdb,chain,mapping,filename,origin,hash FROM structure WHERE component=? AND id=?",
                                 (component,key)).fetchone()
                if row is None:
                    raise ValueError("The selected coordinates are unavailable.")
                mapping = json.loads(row["mapping"])
                if isinstance(mapping, dict):
                    positions = mapping["positions"]
                    coverage = mapping.get("coverage")
                    disulfides = mapping.get("disulfides")
                    glycans = mapping.get("glycans")
                    if disulfides is None or glycans is None:
                        source = db.execute("SELECT bytes FROM source WHERE hash=?", (row["hash"],)).fetchone()
                        if source is not None:
                            detail = project.component_detail(self._path, component)
                            checked = structures.parse_coordinates(bytes(source["bytes"]), row["filename"], detail)
                            if checked["sha"] == row["hash"] and checked["mappings"].get(row["chain"], []) == positions:
                                if disulfides is None:
                                    disulfides = checked.get("disulfides", {}).get(row["chain"], [])
                                if glycans is None:
                                    glycans = checked.get("glycans", {}).get(row["chain"], [])
                    disulfides = disulfides or []
                    glycans = glycans or []
                elif mapping:
                    raw = db.execute("SELECT bytes FROM source WHERE hash=?", (row["hash"],)).fetchone()[0]
                    detail = project.component_detail(self._path,component)
                    checked = structures.parse_coordinates(raw,row["filename"],detail)
                    positions = checked["mappings"].get(row["chain"],[])
                    coverage = checked.get("coverage",{}).get(row["chain"])
                    disulfides = checked.get("disulfides",{}).get(row["chain"],[])
                    glycans = checked.get("glycans",{}).get(row["chain"],[])
                else:
                    positions = []
                    coverage = None
                    disulfides = []
                    glycans = []
                if coverage is None and positions:
                    coverage = [1, len(positions)]
                return dict(dict(row), component=component, mapping=positions,
                            coverage=coverage, disulfides=disulfides, glycans=glycans)

    def interface_contacts(self, session, component, structure_id, partner_chain_id):
        with self._lock:
            self._check(session)
            path = self._path
            detail = project.component_detail(path, component)
            if detail["kind"] != "AA":
                raise ValueError("Interface proximity requires a protein component.")
            with project.connection(path) as db:
                row = db.execute("""SELECT s.hash,s.filename,s.chain,s.mapping,s.origin,src.bytes
                    FROM structure s JOIN source src ON src.hash=s.hash
                    WHERE s.id=? AND s.component=?""", (structure_id, component)).fetchone()
                if row is None:
                    raise ValueError("Select a registered structure for this protein component.")
                raw = bytes(row["bytes"])
                stored = json.loads(row["mapping"])
                positions = stored.get("positions", []) if isinstance(stored, dict) else stored
        if hashlib.sha256(raw).hexdigest() != row["hash"]:
            raise ValueError("The stored structure source failed its integrity check.")
        result = structures.interface_contacts(raw, row["filename"], detail["seq"], row["chain"],
                                               partner_chain_id, positions)
        result.update(component=component, structure_id=structure_id, structure_hash=row["hash"],
                      filename=row["filename"], origin=row["origin"])
        with self._lock:
            self._check(session)
            if self._path != path:
                raise ValueError("The project changed during interface proximity calculation.")
        return result

    def overlay(self,session,component,fixed_key,moving_component,moving_key,bounds=None):
        from .alignment import align_pair
        if fixed_key==moving_key:
            raise ValueError("Choose two different structures.")
        with self._lock:
            self._check(session)
            fixed=self.coordinates(session,component,fixed_key)
            moving=self.coordinates(session,moving_component,moving_key)
            with project.connection(self._path) as db:
                rows={r["id"]:r for r in db.execute("SELECT id,seq,kind FROM component WHERE id IN (?,?)",
                                                  (component,moving_component))}
        a,b=rows[component],rows[moving_component]
        if a["kind"]!="AA" or b["kind"]!="AA":
            raise ValueError("Superposition requires registered protein sequences.")
        if a["seq"]==b["seq"]:
            columns=[[i,i] for i in range(1,len(a["seq"])+1)]
        else:
            aligned=align_pair(a["seq"],b["seq"],"AA")
            if not aligned["unique"]:
                raise ValueError("Multiple optimal alignments prevent an unambiguous structure comparison.")
            columns=[pair for pair in aligned["columns"] if None not in pair]
        fit_columns=columns
        if bounds is not None:
            if (not isinstance(bounds,list) or len(bounds)!=2 or any(type(n) is not int for n in bounds)
                    or not 1<=bounds[0]<=bounds[1]<=len(a["seq"])):
                raise ValueError("Fit range must use valid positions on the displayed sequence.")
            fit_columns=[(i,j) for i,j in columns if bounds[0]<=i<=bounds[1]]
        result=structures.superpose(fixed,moving,fit_columns)
        with self._lock:
            self._check(session)
        return dict(result,moving=moving,correspondence=columns,fit_positions=len(fit_columns),bounds=bounds)

    def model_catalog(self,session):
        with self._lock:
            self._check(session)
            with project.connection(self._path) as db:
                return [dict(r) for r in db.execute(
                    "SELECT id,component,filename,chain,origin FROM structure WHERE chain<>'' ORDER BY rowid")]

    def numbered_domains(self,session,component,scheme="imgt"):
        from .numbering import domains
        with self._lock:
            self._check(session)
            with project.connection(self._path) as db:
                row=db.execute("SELECT kind,seq FROM component WHERE id=?",(component,)).fetchone()
        if row is None or row["kind"]!="AA":
            raise ValueError("Select a registered amino acid sequence.")
        if len(row["seq"])>10000:
            raise ValueError("Numbering supports records of up to 10,000 amino acids.")
        value=domains(row["seq"],scheme)
        with self._lock:
            self._check(session)
        return value

    def compare_domains(self,session,choices,scheme="imgt"):
        from .numbering import comparison
        if not isinstance(choices,list) or len(choices)<2:
            raise ValueError("Select two or more variable domains.")
        rows=[]
        seen=set()
        for choice in choices:
            component,idx=choice["component"],choice["domain"]
            if (not isinstance(component,str) or type(idx) is not int or idx<0
                    or (component,idx) in seen):
                raise ValueError("Choose distinct domains from registered proteins.")
            seen.add((component,idx))
            result=self.numbered_domains(session,component,scheme)["domains"]
            if idx>=len(result):
                raise ValueError("A selected domain is unavailable.")
            rows.append(result[idx])
        return comparison(rows)

    def structure_values(self,session,component,key):
        with self._lock:
            self._check(session)
            with project.connection(self._path) as db:
                if db.execute("SELECT 1 FROM structure WHERE id=? AND component=?",(key,component)).fetchone() is None:
                    raise ValueError("The selected coordinates are unavailable.")
                return project.structure_metrics(db,"WHERE s.id=? ORDER BY m.rowid",key)

    def calculate_sap(self,session,component,structure_id,context_chain_id=None):
        from . import sap as sap_calculator
        with self._lock:
            self._check(session)
            path=self._path
            detail=project.component_detail(path,component)
            if detail["kind"]!="AA":
                raise ValueError("SAP requires a registered protein component.")
            with project.connection(path) as db:
                row=db.execute("""SELECT s.hash,s.filename,s.chain,s.mapping,src.bytes
                    FROM structure s JOIN source src ON src.hash=s.hash
                    WHERE s.id=? AND s.component=?""",(structure_id,component)).fetchone()
                if row is None:
                    raise ValueError("Select a registered structure for this protein component.")
                sequence_hash=hashlib.sha256(detail["seq"].encode("ascii")).hexdigest()
                params=sap_calculator.parameters(context_chain_id)
                cached=project.get_sap_analysis(db,structure_id,row["hash"],sequence_hash,
                    sap_calculator.METHOD_VERSION,params["sha256"])
                if cached is not None:
                    return cached
                raw=bytes(row["bytes"])
                filename=row["filename"]
                chain_id=row["chain"]
                stored=json.loads(row["mapping"])
        checked=structures.parse_coordinates(raw,filename,detail)
        if checked["sha"]!=row["hash"]:
            raise ValueError("The stored structure source failed its integrity check.")
        pdb_chain_id=chain_id or " "
        mapping=checked["mappings"].get(pdb_chain_id)
        if mapping is None:
            raise ValueError("The selected chain no longer has an exact sequence mapping.")
        if context_chain_id is not None and context_chain_id not in checked["chains"]:
            raise ValueError("The selected SAP context chain is unavailable in this structure.")
        if isinstance(stored,dict):
            if stored.get("positions")!=mapping:
                raise ValueError("The stored residue mapping differs from the coordinate source.")
        elif stored!=mapping:
            raise ValueError("The stored residue mapping differs from the coordinate source.")
        result=sap_calculator.calculate(checked["display"],pdb_chain_id,detail["seq"],mapping,
                                        context_chain_id=context_chain_id)
        result["component_label"]=detail["label"]
        result["coordinate_scope"]=result["region"]
        result["target_chain"]=pdb_chain_id
        result["region"]=f"Mapped registered {detail['label']}"
        with self._lock:
            self._check(session)
            if self._path!=path:
                raise ValueError("The project changed during SAP calculation.")
            saved=project.commit_sap_analysis(path,structure_id,component,row["hash"],sequence_hash,
                sap_calculator.METHOD_VERSION,params["sha256"],filename,result)
        return saved

    def sap_values(self,session,component,structure_id,context_chain_id=None):
        with self._lock:
            self._check(session)
            with project.connection(self._path) as db:
                row=db.execute("""SELECT s.hash,c.seq FROM structure s JOIN component c ON c.id=s.component
                    WHERE s.id=? AND s.component=?""",(structure_id,component)).fetchone()
                if row is None:
                    raise ValueError("The selected coordinates are unavailable.")
                from . import sap as sap_calculator
                sequence_hash=hashlib.sha256(row["seq"].encode("ascii")).hexdigest()
                params=sap_calculator.parameters(context_chain_id)
                return project.get_sap_analysis(db,structure_id,row["hash"],sequence_hash,
                    sap_calculator.METHOD_VERSION,params["sha256"])

    def select_representative(self,session,component,key):
        with self._lock:
            self._check(session)
            project.set_representative(self._path,component,key)
            self._comparison = None
            self._reference_comparison = None
            self._comparison_version += 1
            self._reference_version += 1
            result = self.current()
        self._broadcast_project_change(session)
        return result

    def save_import_template(self, session, kind):
        with self._lock:
            self._check(session)
        names = {"sequence": "Sequence import template.xlsx",
                 "measurement": "Measurement import template.xlsx"}
        if kind not in names:
            raise ValueError("Choose the sequence or measurement import template.")
        data = imports.template_workbook(kind)
        dest = self._choose(True, ("Excel workbook (*.xlsx)",), names[kind])
        if dest is None:
            return False
        return self._write_export(session, dest, data, {".xlsx"})

    def preview(self, session, kind, component=None, structure=None):
        with self._lock:
            self._check(session)
            self._pending = None
        if kind == "Reference":
            path = self._choose(False, ("Antibody Insight reference (*.aipref.json;*.json)",))
        elif kind == "Structure":
            path = self._choose(False, ("Coordinates (*.pdb;*.cif;*.mmcif)",))
        else:
            path = self._choose(False, ("Sequence or table (*.fa;*.faa;*.fna;*.fasta;*.dna;*.gb;*.gbk;*.genbank;*.csv;*.tsv;*.xlsx)",))
        if path is None:
            return None
        if kind == "Reference":
            packet = references.parse_file(path)
            output = references.preview(packet)
        elif kind == "Structure":
            packet = structures.preview(path, self.inspect(session, component))
            packet["mode"] = "structure"
            output = dict(chains=list(packet["mappings"]), source_chains=packet["chains"])
        elif kind == "Position metrics":
            packet,output=self._position_metric_preview(session,component,imports.parse_file(path))
        elif kind == "Structure position metrics":
            packet,output=self._structure_position_metric_preview(session,component,structure,imports.parse_file(path))
        else:
            packet = imports.parse_file(path, kind)
            if packet["mode"] == "sequence":
                output = dict(records=[dict(candidate=r["candidate"], component=r["component"],
                            kind=r["kind"], size=len(r["sequence"]), features=len(r["features"]),
                            sequence=r["sequence"], annotations=[{
                                "label":f["label"], "type":f["type"], "parts":f["parts"],
                                "notes":f.get("qualifiers",{}).get("note",[]),
                                "translation":f.get("translation"), "issue":f.get("translation_issue"),
                                "coding":f.get("coding"),"snapgene_direction":f.get("snapgene_direction")
                            } for f in r["features"]]) for r in packet["records"]])
            else:
                output = dict(records=packet["records"])
            if packet["mode"]=="structure_metrics":
                target=self.coordinates(session,component,structure)
                packet["structure"]=structure
                output["target"]=dict(filename=target["filename"],chain=target["chain"],origin=target["origin"])
        return self._preview_result(session,packet,output)

    def preview_measurements(self, session, content):
        with self._lock:
            self._check(session)
            self._pending = None
        packet = imports.measurement_input(content)
        return self._preview_result(session,packet,dict(records=packet["records"]))

    def preview_position_metrics(self,session,component,content):
        with self._lock:
            self._check(session)
            self._pending=None
        packet=imports.position_metrics_input(content)
        packet,output=self._position_metric_preview(session,component,packet)
        return self._preview_result(session,packet,output)

    def preview_structure_position_metrics(self,session,component,structure,content):
        with self._lock:
            self._check(session)
            self._pending=None
        packet=imports.structure_position_metrics_input(content)
        packet,output=self._structure_position_metric_preview(session,component,structure,packet)
        return self._preview_result(session,packet,output)

    def _position_metric_preview(self,session,component,packet):
        if not component:
            raise ValueError("Select a registered sequence before importing a position track.")
        detail=self.inspect(session,component)
        if packet["mode"]!="position_metrics":
            raise ValueError("Use the position-track template headings for this file.")
        for row in packet["records"]:
            if row["position"]>len(detail["seq"]):
                raise ValueError(f"Row {row['row_no']}: position is outside the selected sequence.")
            if detail["seq"][row["position"]-1]!=row["symbol"]:
                raise ValueError(f"Row {row['row_no']}: sequence symbol does not match the selected component.")
        packet["component"]=component
        groups={}
        for row in packet["records"]:
            key=(row["metric"],row["unit"],row["conditions"],row["source"])
            group=groups.setdefault(key,{"metric":row["metric"],"unit":row["unit"],"conditions":row["conditions"],
                "source":row["source"],"first":row["position"],"last":row["position"],"rows":0,"missing":0})
            group["first"]=min(group["first"],row["position"])
            group["last"]=max(group["last"],row["position"])
            group["rows"]+=1
            group["missing"]+=row["value"] is None
        with project.connection(self._path) as db:
            candidate=db.execute("SELECT label FROM candidate WHERE id=?",(detail["candidate"],)).fetchone()
        if candidate is None:
            raise ValueError("The selected sequence candidate is unavailable.")
        output={"target":{"candidate":candidate["label"],"component":detail["label"],
                           "kind":detail["kind"],"length":len(detail["seq"])},"tracks":list(groups.values()),
                "records":packet["records"][:40],"record_count":len(packet["records"])}
        return packet,output

    def _structure_position_metric_preview(self,session,component,structure,packet):
        if not component or not structure:
            raise ValueError("Select a registered protein structure before importing structure position metrics.")
        if packet.get("mode")!="structure_position_metrics":
            raise ValueError("Use the structure position track headings for this file.")
        detail=self.inspect(session,component)
        if detail["kind"]!="AA":
            raise ValueError("Structure position metrics require a registered protein sequence.")
        target=self.coordinates(session,component,structure)
        if not target["chain"]:
            raise ValueError("The selected structure has no exact registered protein chain mapping.")
        with project.connection(self._path) as db:
            source=db.execute("SELECT bytes FROM source WHERE hash=?",(target["hash"],)).fetchone()
        if source is None:
            raise ValueError("The coordinate source for the selected structure is unavailable.")
        checked=structures.parse_coordinates(bytes(source["bytes"]),target["filename"],detail)
        mapping=checked["mappings"].get(target["chain"])
        if checked["sha"]!=target["hash"] or mapping is None or mapping!=target["mapping"]:
            raise ValueError("The registered structure no longer has its exact saved sequence mapping.")
        coordinate_positions={}
        for position,key in enumerate(mapping,1):
            if key:
                identity=(key[0],key[1] or "")
                if identity in coordinate_positions:
                    raise ValueError("The selected structure maps one author residue to multiple sequence positions.")
                coordinate_positions[identity]=position
        groups={}
        for row in packet["records"]:
            if row["chain"]!=target["chain"]:
                raise ValueError(f"Row {row['row_no']}: author chain does not match the selected structure.")
            position=coordinate_positions.get((row["residue_number"],row["insertion_code"]))
            if position is None:
                raise ValueError(f"Row {row['row_no']}: author residue is unmapped or absent from the selected structure.")
            if detail["seq"][position-1]!=row["symbol"]:
                raise ValueError(f"Row {row['row_no']}: residue symbol does not match the selected sequence mapping.")
            row["position"]=position
            key=(row["metric"],row["unit"],row["conditions"],row["source"])
            group=groups.setdefault(key,{"metric":row["metric"],"unit":row["unit"],"conditions":row["conditions"],
                "source":row["source"],"first":position,"last":position,"rows":0,"missing":0})
            group["first"]=min(group["first"],position)
            group["last"]=max(group["last"],position)
            group["rows"]+=1
            group["missing"]+=row["value"] is None
        with project.connection(self._path) as db:
            candidate=db.execute("SELECT label FROM candidate WHERE id=?",(detail["candidate"],)).fetchone()
        if candidate is None:
            raise ValueError("The selected sequence candidate is unavailable.")
        positions_json=json.dumps(mapping,separators=(",",":"),ensure_ascii=True)
        packet.update(component=component,structure=structure,chain=target["chain"],coordinate_hash=target["hash"],
                      mapping_sha256=hashlib.sha256(positions_json.encode("ascii")).hexdigest())
        output={"target":{"candidate":candidate["label"],"component":detail["label"],"kind":detail["kind"],
            "length":len(detail["seq"]),"structure":target["filename"],"chain":target["chain"].strip() or "(blank)",
            "origin":target["origin"],"coordinate_hash":target["hash"]},"tracks":list(groups.values()),
            "records":packet["records"][:40],"record_count":len(packet["records"])}
        return packet,output

    def preview_drop(self, session, filename, encoded_data, component=None, structure=None):
        """Preview a file dropped onto a workspace pane, bypassing the file chooser."""
        with self._lock:
            self._check(session)
            self._pending = None
        if not isinstance(filename, str) or not filename.strip():
            raise ValueError("The dropped file has no name.")
        # Browser File.name is a basename. The bridge can also be called directly,
        # so reject paths, Windows device names and alternate data streams here.
        from pathlib import PureWindowsPath
        if (len(filename) > 240 or filename != filename.strip() or filename.endswith(".")
                or re.search(r'[<>:"/\\|?*\x00-\x1f]', filename)
                or PureWindowsPath(filename).is_reserved()):
            raise ValueError("The dropped filename is invalid.")
        if not isinstance(encoded_data, str) or not encoded_data:
            raise ValueError("The dropped file could not be read.")
        if len(encoded_data) > 4 * ((imports.LIMIT + 2) // 3):
            raise ValueError("The dropped file exceeds the 24 MiB import limit.")
        try:
            data = base64.b64decode(encoded_data, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise ValueError("The dropped file could not be decoded.") from exc
        if len(data) > imports.LIMIT:
            raise ValueError("The dropped file exceeds the 24 MiB import limit.")
        ext = Path(filename).suffix.lower()
        if ext in {".pdb", ".ent", ".cif", ".mmcif"}:
            if not component:
                raise ValueError("Select a sequence before dropping a structure file.")
            detail = self.inspect(session, component)
            packet = structures.parse_coordinates(data, filename, detail)
            packet.update(mode="structure", filename=filename,
                          sha=hashlib.sha256(data).hexdigest(),
                          raw=data, component=component)
            output = dict(chains=list(packet["mappings"]),
                          source_chains=packet["chains"])
        elif ext in {".fa", ".faa", ".fna", ".fasta",
                     ".gb", ".gbk", ".genbank", ".dna",
                     ".csv", ".tsv", ".xlsx"}:
            with tempfile.TemporaryDirectory() as temp_dir:
                temp_path = Path(temp_dir) / filename
                temp_path.write_bytes(data)
                fasta_kind = {".faa": "AA", ".fna": "DNA"}.get(ext, "auto")
                packet = imports.parse_file(temp_path, fasta_kind)
            if packet["mode"] == "position_metrics":
                packet, output = self._position_metric_preview(session, component, packet)
            elif packet["mode"] == "structure_position_metrics":
                packet, output = self._structure_position_metric_preview(session, component, structure, packet)
            elif packet["mode"] == "structure_metrics":
                target = self.coordinates(session, component, structure)
                packet["structure"] = structure
                output = dict(records=packet["records"],
                              target=dict(filename=target["filename"], chain=target["chain"], origin=target["origin"]))
            elif packet["mode"] == "sequence":
                output = dict(records=[dict(
                    candidate=r["candidate"], component=r["component"],
                    kind=r["kind"], size=len(r["sequence"]),
                    features=len(r["features"]), sequence=r["sequence"],
                    annotations=[{
                        "label": f["label"], "type": f["type"],
                        "parts": f["parts"],
                        "notes": f.get("qualifiers", {}).get("note", []),
                        "translation": f.get("translation"),
                        "issue": f.get("translation_issue"),
                        "coding": f.get("coding"),
                        "snapgene_direction": f.get("snapgene_direction"),
                    } for f in r["features"]])
                    for r in packet["records"]])
            else:
                output = dict(records=packet["records"])
        elif ext == ".json":
            packet = references.parse_bytes(data, filename)
            output = references.preview(packet)
        else:
            raise ValueError(f"Unsupported file type: {ext}")
        return self._preview_result(session, packet, output)

    def _preview_result(self,session,packet,output):
        with self._lock:
            self._check(session)
            token = uuid4().hex
            self._pending = (token,packet)
            return dict(output, token=token, filename=packet["filename"], mode=packet["mode"])

    def accept(self, session, token, options):
        with self._lock:
            self._check(session)
            if not self._pending or self._pending[0] != token:
                raise ValueError("Preview the source again.")
            packet = self._pending[1]
            try:
                if packet["mode"] == "reference":
                    references.save(packet, self._reference_dir)
                elif packet["mode"] == "structure":
                    structures.save(self._path,packet,options.get("chain"),options["origin"])
                elif packet["mode"] == "structure_metrics":
                    project.commit_structure_metrics(self._path,packet,packet["structure"])
                elif packet["mode"] == "position_metrics":
                    project.commit_position_metrics(self._path,packet,packet["component"])
                elif packet["mode"] == "structure_position_metrics":
                    project.commit_structure_position_metrics(self._path,packet,packet["component"],packet["structure"])
                else:
                    bindings = options.get("bindings")
                    if bindings is not None and len(bindings) != len(packet["records"]):
                        raise ValueError("Every record needs a confirmed assignment.")
                    project.commit(self._path,packet,bindings)
            except sqlite3.IntegrityError as error:
                raise ValueError("A component label, imported observation, or position metric already exists. No rows were saved.") from error
            self._pending = None
            self._comparison = None
            self._reference_comparison = None
            self._comparison_version += 1
            self._reference_version += 1
            result = self.current()
        self._broadcast_project_change(session)
        return result

    def compare_metrics(self,session,x_axis,y_axis,candidate_ids=None):
        from .comparison import compare
        with self._lock:
            self._check(session)
            path=self._path
            self._comparison_version+=1
            version=self._comparison_version
        result=compare(path,x_axis,y_axis,candidate_ids)
        with self._lock:
            self._check(session)
            token=uuid4().hex
            if version==self._comparison_version:
                self._comparison=token,result
            return dict(token=token,**{k:v for k,v in result.items() if k!="records"})

    def calculate_feature_space(self,session,feature_axes,measured_axis=None,cluster_count=None):
        from . import feature_space
        with self._lock:
            self._check(session)
            path=self._path
        result=feature_space.calculate(path,feature_axes,measured_axis,cluster_count)
        with self._lock:
            self._check(session)
            return result

    def load_aaindex_source(self,session,file_name,encoded_file):
        from . import aaindex
        with self._lock:
            self._check(session)
        if not isinstance(file_name,str) or not file_name.strip():
            raise ValueError("Choose a local AAindex1 file.")
        if not isinstance(encoded_file,str) or len(encoded_file)>7*1024*1024:
            raise ValueError("Choose an AAindex1 file no larger than 5 MiB.")
        try:
            data=base64.b64decode(encoded_file,validate=True)
        except (binascii.Error,ValueError) as exc:
            raise ValueError("The selected AAindex1 file could not be read.") from exc
        result=aaindex.parse_source(data,Path(file_name).name)
        with self._lock:
            self._check(session)
            self._aaindex_source=dict(session=session,**result)
        return dict(file_name=result["file_name"],source_sha256=result["source_sha256"],
                    entries=[{key:entry[key] for key in ("accession","description","reference_id","authors","title","journal","comment")}
                             for entry in result["entries"]],issues=result["issues"])

    def calculate_cdr_feature(self,session,scheme,chain_type,region,feature="hydropathy",pH=7.0,residue="A",
                              aaindex_source_sha256=None,aaindex_accession=None,aggregation="mean"):
        from . import cdr_features
        aaindex_entry=None
        if feature=="aaindex":
            with self._lock:
                self._check(session)
                source=self._aaindex_source
                if (not source or source.get("session")!=session
                        or source.get("source_sha256")!=aaindex_source_sha256):
                    raise ValueError("Load the same local AAindex1 source before calculating this feature.")
                aaindex_entry=next((dict(entry,source_sha256=source["source_sha256"],
                                         file_name=source["file_name"])
                                    for entry in source["entries"]
                                    if entry["accession"]==aaindex_accession),None)
            if aaindex_entry is None:
                raise ValueError("Select one available AAindex1 entry.")
        cdr_features.validate(scheme,chain_type,region,feature,pH,residue,aaindex_entry,aggregation)
        definition=cdr_features.feature_definition(feature,pH,residue,aaindex_entry,aggregation)
        with self._lock:
            self._check(session)
            path=self._path
        overview=project.summary(path)
        candidate_labels={row["id"]:row["label"] for row in overview["candidates"]}
        results_by_candidate={key:[] for key in candidate_labels}
        missing_reasons={key:[] for key in candidate_labels}
        calculated=reused=0
        for component in overview["components"]:
            detail=project.component_detail(path,component["id"])
            sources=[]
            if detail["kind"]=="AA":
                sources.append(("protein",-1,detail["seq"],detail["label"]+" · amino acid sequence"))
            elif detail["kind"]=="DNA":
                for index,cds_feature in enumerate(detail["features"]):
                    translation=cds_feature.get("translation")
                    if cds_feature.get("type")=="CDS" and cds_feature.get("coding") and isinstance(translation,str) and translation:
                        label=cds_feature.get("label") or f"CDS {index+1}"
                        sources.append(("cds",index,translation,detail["label"]+" · CDS "+label))
            if not sources:
                continue
            for source_kind,feature_index,source_sequence,input_label in sources:
                try:
                    sequence=cdr_features.normalize_protein_sequence(source_sequence)
                except ValueError as exc:
                    missing_reasons[detail["candidate"]].append(str(exc))
                    continue
                identity=dict(component=detail["id"],source_kind=source_kind,feature_index=feature_index,
                    input_sha256=cdr_features.sequence_digest(sequence),scheme=scheme,chain_type=chain_type,
                    region=region,metric=definition["metric"],method_version=definition["method_version"],
                    software_version=f"Immunum {cdr_features.immunum_version}; Biopython {cdr_features.biopython_version}")
                saved=project.find_sequence_region_analysis(path,identity)
                if saved is None:
                    saved=cdr_features.calculate(sequence,scheme,chain_type,region,feature,pH,residue,
                                                 aaindex_entry,aggregation)
                    saved.update(identity)
                    saved["input_label"]=input_label
                    saved=project.commit_sequence_region_analysis(path,identity,saved)
                    if saved.get("reused"):
                        reused+=1
                    else:
                        calculated+=1
                else:
                    reused+=1
                for domain in saved.get("domains",[]):
                    results_by_candidate[detail["candidate"]].append((domain,saved))
                reason=saved.get("missing_reason","")
                if reason:
                    missing_reasons[detail["candidate"]].append(reason)
                missing_reasons[detail["candidate"]].extend(
                    domain["missing_reason"] for domain in saved.get("domains",[]) if domain.get("missing_reason"))

        usable=[]
        missing=[]
        for candidate,entries in results_by_candidate.items():
            unique={}
            for domain,payload in entries:
                unique.setdefault(domain["domain_sequence_sha256"],domain)
            if len(unique)==1 and next(iter(unique.values())).get("value") is not None:
                usable.append(candidate)
            else:
                missing.append(dict(candidate=candidate,label=candidate_labels[candidate],
                    reason=("Multiple distinct numbered domains for the selected chain type" if len(unique)>1 else
                            "; ".join(dict.fromkeys(missing_reasons[candidate])) or
                            "No complete numbered domain for the selected chain type")))

        with self._lock:
            self._check(session)
            current=self.current()
        self._broadcast_project_change(session)
        return dict(project=current,metric=definition["metric"],unit=definition["unit"],feature=feature,
            pH=definition["pH"],residue=definition.get("residue"),scheme=scheme,chain_type=chain_type,region=region,calculated_analyses=calculated,
            reused_analyses=reused,usable_candidates=len(usable),missing_candidates=missing)

    def export_comparison(self,session,token):
        from .comparison import workbook
        with self._lock:
            self._check(session)
            if not self._comparison or self._comparison[0]!=token:
                raise ValueError("Reopen the comparison before exporting.")
            result=self._comparison[1]
        dest=self._choose(True,("Excel workbook (*.xlsx)",),"Candidate comparison.xlsx")
        if dest is None:
            return False
        data=workbook(result)
        return self._write_export(session,dest,data,{".xlsx"})

    def compare_reference(self, session, key, axis, include_condition_mismatch=False):
        with self._lock:
            self._check(session)
            self._reference_version += 1
            version = self._reference_version
            path = self._path
        result = references.compare(path, key, axis, include_condition_mismatch,
                                    EXAMPLES / "references", self._reference_dir)
        with self._lock:
            self._check(session)
            token = uuid4().hex
            if version == self._reference_version:
                self._reference_comparison = token, result
            return dict(token=token, **{key:value for key,value in result.items() if key!="members"})

    def reference_profile(self, session, key):
        with self._lock:
            self._check(session)
        return references.profile(key, EXAMPLES / "references", self._reference_dir)

    def reference_details(self, session, token):
        with self._lock:
            self._check(session)
            if not self._reference_comparison or self._reference_comparison[0] != token:
                raise ValueError("Refresh the reference comparison before opening its details.")
            return self._reference_comparison[1]

    def temporary_percentile(self, session, token, value):
        """Use the active distribution without adding a measurement or sending its records."""
        import math
        if type(value) not in (float, int) or not math.isfinite(value):
            raise ValueError("Enter a finite value.")
        result = self.reference_details(session, token)
        if not result["conditions_match"]:
            return None
        values = sorted(m["value"] for m in result["members"] if m["value"] is not None)
        match = references.classify_reference_value(values, value)
        return match["percentile"] if match else None

    def export_reference_comparison(self, session, token):
        with self._lock:
            self._check(session)
            if not self._reference_comparison or self._reference_comparison[0] != token:
                raise ValueError("Refresh the reference comparison before exporting.")
            result = self._reference_comparison[1]
        dest = self._choose(True, ("Excel workbook (*.xlsx)",), "Reference distribution comparison.xlsx")
        return dest is not None and self._write_export(session, dest, references.workbook(result), {".xlsx"})

    def export_reference_package(self, session, token):
        with self._lock:
            result = self.reference_details(session, token)
            key = result["reference"]["key"]
            filename = result["reference"]["hash"] + ".aipref.json"
        dest = self._choose(True, ("Antibody Insight reference (*.aipref.json)",), filename)
        if dest is None:
            return False
        with self._lock:
            self.reference_details(session, token)
            if not dest.name.lower().endswith(".aipref.json") or dest.resolve().is_relative_to(self._reference_dir.resolve()):
                raise ValueError("Save a .aipref.json file outside the local reference library.")
            data = references.package_bytes(key, self._reference_dir)
            return self._write_export(session, dest, data, {".json"})

    def export_plot(self,session,image):
        return self._write_image(session,image,"Plot.png")

    def export_structure_image(self,session,image):
        return self._write_image(session,image,"Structure.png")

    def export_sequence_svg(self,session,image):
        import re
        import xml.etree.ElementTree as ET
        with self._lock:
            self._check(session)
        if (not isinstance(image,str) or len(image)>16*1024*1024 or
                re.search(r"<!\s*(?:DOCTYPE|ENTITY)|<\s*(?:script|foreignObject)\b",image,re.IGNORECASE)):
            raise ValueError("Choose a safe sequence SVG generated by Antibody Insight.")
        try:
            root=ET.fromstring(image)
        except ET.ParseError as error:
            raise ValueError("Choose a valid sequence SVG.") from error
        namespace="{http://www.w3.org/2000/svg}"
        if root.tag!=namespace+"svg" or not root.attrib.get("viewBox"):
            raise ValueError("Choose a valid sequence SVG.")
        allowed={
            namespace+"svg":{"width","height","viewBox"},
            namespace+"title":set(),namespace+"desc":set(),
            namespace+"rect":{"x","y","width","height","rx","fill"},
            namespace+"text":{"x","y","fill","font-family","font-size","font-weight","text-anchor"}
        }
        elements=list(root.iter())
        if len(elements)>5000:
            raise ValueError("The sequence SVG contains too many drawing elements.")
        for element in elements:
            attributes=allowed.get(element.tag)
            if attributes is None or any(name not in attributes for name in element.attrib):
                raise ValueError("The sequence SVG contains unsupported drawing content.")
            if any("url(" in value.lower() for value in element.attrib.values()):
                raise ValueError("External SVG resources are not allowed.")
        dest=self._choose(True,("SVG image (*.svg)",),"Sequence.svg")
        return dest is not None and self._write_export(session,dest,image.encode("utf-8"),{".svg"})

    def _write_image(self,session,image,name):
        import base64
        with self._lock:
            self._check(session)
        prefix="data:image/png;base64,"
        if not isinstance(image,str) or len(image)>32*1024*1024 or not image.startswith(prefix):
            raise ValueError("The image is unavailable.")
        data=base64.b64decode(image[len(prefix):],validate=True)
        if not data.startswith(b"\x89PNG\r\n\x1a\n") or data[-8:-4]!=b"IEND":
            raise ValueError("Invalid plot image.")
        dest=self._choose(True,("PNG image (*.png)",),name)
        return dest is not None and self._write_export(session,dest,data,{".png"})

    def save_candidate_metadata(self, session, candidate, metadata):
        with self._lock:
            self._check(session)
            project.save_candidate_metadata(self._path, candidate, metadata)
            result = self.current()
        self._broadcast_project_change(session)
        return result

    def save_view(self, session, state, force_fields=None):
        if not isinstance(state, dict):
            raise ValueError("Invalid workspace view.")
        force_fields = [] if force_fields is None else force_fields
        allowed_force_fields = {"position", "sequenceRange", "alignmentWindow", "codingLink", "featureSelection"}
        if (not isinstance(force_fields, (list, tuple)) or
                any(not isinstance(key, str) or key not in allowed_force_fields for key in force_fields)):
            raise ValueError("Invalid forced workspace fields.")
        window_id = getattr(self._window_context, "window_id", "main")
        with self._lock:
            self._check(session)
            current = self._read_view()
            baseline = self._window_views.get(window_id, current)
            merged = merge_view_changes(baseline, state, current)
            # A direct residue action may choose a value equal to this window's
            # stale baseline while the shared project already contains a newer
            # value. Preserve the user's explicit choice when the component
            # still matches; never apply a residue to a different candidate.
            if state.get("component") == current.get("component"):
                for key in force_fields:
                    if key in state:
                        merged[key] = deepcopy(state[key])
                    else:
                        merged.pop(key, None)
            changed = merged != current
            if changed:
                self._write_view(merged)
            self._window_views[window_id] = deepcopy(state)
            notify = changed or state != merged
        if notify:
            self._broadcast_view(session, merged, window_id)
            return True
        return True

    def bookmarks(self,session):
        with self._lock:
            self._check(session)
            return project.bookmark_names(self._path)

    def add_bookmark(self,session,name,state):
        with self._lock:
            self._check(session)
            project.add_bookmark(self._path,name,state)
            return project.bookmark_names(self._path)

    def open_bookmark(self,session,name):
        source_id = getattr(self._window_context, "window_id", "main")
        with self._lock:
            self._check(session)
            project.restore_bookmark(self._path,name)
            result = self.current()
        self._broadcast_view(session,result["state"],source_id)
        return result

    def export_fasta(self, session, keys):
        with self._lock:
            self._check(session)
            data = project.fasta(self._path,keys)
        return self._write_fasta(session,data,"sequences.fasta")

    def export_data_csv(self, session):
        with self._lock:
            self._check(session)
            data = project.results_csv(self._path)
        dest = self._choose(True, ("CSV file (*.csv)",), "Project results.csv")
        return dest is not None and self._write_export(session, dest, data.encode("utf-8-sig"), {".csv"})

    def export_peptide(self, session, component, feature, region):
        with self._lock:
            self._check(session)
            data = project.mature_fasta(self._path, component, feature, region)
        return self._write_fasta(session,data,"mature-peptide.fasta")

    def _write_fasta(self, session, data, name):
        dest = self._choose(True, ("FASTA (*.fa;*.faa;*.fna;*.fasta)",), name)
        if dest is None:
            return False
        return self._write_export(session,dest,data.encode("utf-8"),{".fa",".fasta",".fna",".faa"})

    def _write_export(self,session,dest,data,suffixes):
        with self._lock:
            self._check(session)
            if dest.suffix.lower() not in suffixes or dest.resolve() == self._path.resolve():
                raise ValueError("Choose a filename with a supported export extension.")
            import tempfile
            with tempfile.NamedTemporaryFile(dir=dest.parent,delete=False) as f:
                temp = Path(f.name)
            try:
                temp.write_bytes(data)
                os.replace(temp,dest)
            finally:
                temp.unlink(missing_ok=True)
        return True


class WindowAPI:
    """Expose the shared desktop bridge with the calling native window context."""

    def __init__(self, desktop, window_id):
        self._desktop = desktop
        self._window_id = window_id
        self._methods = tuple(name for name in dir(desktop)
                              if not name.startswith("_") and callable(getattr(desktop, name)))

    def __dir__(self):
        return list(self._methods)

    def __getattr__(self, name):
        if name not in self._methods:
            raise AttributeError(name)

        def dispatch(*args):
            previous = getattr(self._desktop._window_context, "window_id", None)
            self._desktop._window_context.window_id = self._window_id
            try:
                return getattr(self._desktop, name)(*args)
            finally:
                if previous is None:
                    del self._desktop._window_context.window_id
                else:
                    self._desktop._window_context.window_id = previous

        dispatch.__name__ = name
        return dispatch


def create_project_window(desktop):
    window = webview.create_window("Antibody Insight",str(BASE/"ui/index.html"),
                                   js_api=WindowAPI(desktop, "main"),width=1250,height=830,min_size=(800,580))
    desktop._windows["main"] = window
    window.events.closed += desktop._main_closed
    return window


def launch(initial=None):
    if os.name == "nt":
        from . import explorer
        if (explorer.SITE / "index.html").is_file():
            return explorer.run(initial)
    create_project_window(Desktop(initial))
    storage_path = os.environ.get("ANTIBODY_INSIGHT_WEBVIEW_STORAGE_PATH")
    temporary_storage = None
    if not storage_path:
        temporary_storage = tempfile.TemporaryDirectory(prefix="antibody-insight-webview-")
        storage_path = temporary_storage.name
    try:
        webview.start(gui="edgechromium" if os.name == "nt" else None, private_mode=True,
                      icon=str(BASE/"ui/antibody-insight.ico") if os.name == "nt" else None,
                      storage_path=storage_path)
    finally:
        if temporary_storage is not None:
            for attempt in range(12):
                try:
                    temporary_storage.cleanup()
                    break
                except PermissionError:
                    if attempt == 11:
                        raise
                    time.sleep(0.25)
