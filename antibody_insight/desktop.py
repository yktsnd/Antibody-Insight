"""Local desktop bridge. File access is scoped to the open project and native pickers."""
import json
import os
import sqlite3
from copy import deepcopy
from pathlib import Path
from threading import Lock, RLock, local
from uuid import uuid4

import webview

from . import imports, project, references, structures

BASE = Path(__file__).resolve().parent
EXAMPLES = BASE.parent / "examples"
PANE_LABELS = {"antibodies": "Antibodies", "sequences": "Sequences",
               "plots": "Plots", "structures": "Structures"}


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
        self._reference_comparison = None
        self._reference_version = 0
        self._windows = {}
        self._window_panes = {"main": None}
        self._pane_windows = {}
        self._window_views = {}
        self._window_context = local()
        self._view_revision = 0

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
        project.summary(file)
        self._close_pane_windows()
        with self._lock:
            self._session = uuid4().hex
            self._path, self._pending, self._inspected, self._alignment = file, None, None, None
            self._comparison = None
            self._reference_comparison = None
            self._reference_version += 1
            self._region_comparisons.clear()
            self._window_views = {"main": self._read_view()}
            self._view_revision += 1
            return self.current()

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

    def _broadcast_view(self, session, state):
        with self._lock:
            self._view_revision += 1
            revision = self._view_revision
            recipients = list(self._windows.items())
        message = json.dumps({"session": session, "revision": revision, "state": state},
                             ensure_ascii=True, allow_nan=False)
        script = "window.dispatchEvent(new CustomEvent('ai-shared-view', {detail:" + message + "}));"
        for _, window in recipients:
            try:
                window.evaluate_js(script)
            except Exception:
                # A window may be closing while another pane is being updated.
                pass

    def _broadcast_project_change(self, session):
        source_id = getattr(self._window_context, "window_id", "main")
        with self._lock:
            recipients = [(key, window) for key, window in self._windows.items() if key != source_id]
        message = json.dumps({"session": session}, ensure_ascii=True)
        script = "window.dispatchEvent(new CustomEvent('ai-project-changed', {detail:" + message + "}));"
        for _, window in recipients:
            try:
                window.evaluate_js(script)
            except Exception:
                pass

    def _set_open_pane(self, session, pane, opened):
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
        self._broadcast_view(session, state)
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
        window = webview.create_window(
            PANE_LABELS[pane] + " · Antibody Insight", url,
            js_api=WindowAPI(self, window_id), width=1050, height=760, min_size=(650, 480), server=server)
        if window is None:
            raise RuntimeError("The pane window could not be opened.")
        self._windows[window_id] = window
        self._window_panes[window_id] = pane
        self._pane_windows[pane] = window_id
        window.events.closed += lambda: self._pane_closed(window_id)
        return window_id

    def _close_pane_windows(self):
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
        self._broadcast_view(session, state)

    def _main_closed(self):
        self._close_pane_windows()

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

    def sequence_properties(self,session,component,start,end,position):
        from .properties import inspect
        with self._lock:
            self._check(session)
            detail=self._inspected
            if not detail or detail["id"]!=component:
                detail=project.component_detail(self._path,component)
        value=inspect(detail,start,end,position)
        with self._lock:
            self._check(session)
        return value

    def hydropathy_scale(self,session):
        from .properties import residue_hydropathy
        with self._lock:
            self._check(session)
        return residue_hydropathy()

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
                elif mapping:
                    raw = db.execute("SELECT bytes FROM source WHERE hash=?", (row["hash"],)).fetchone()[0]
                    detail = project.component_detail(self._path,component)
                    checked = structures.parse_coordinates(raw,row["filename"],detail)
                    positions = checked["mappings"].get(row["chain"],[])
                else:
                    positions = []
                return dict(dict(row), mapping=positions)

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
        else:
            packet = imports.parse_file(path, kind)
            if packet["mode"] == "sequence":
                output = dict(records=[dict(candidate=r["candidate"], component=r["component"],
                            kind=r["kind"], size=len(r["sequence"]), features=len(r["features"]),
                            sequence=r["sequence"], annotations=[{
                                "label":f["label"], "type":f["type"], "parts":f["parts"],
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
                else:
                    bindings = options.get("bindings")
                    if bindings is not None and len(bindings) != len(packet["records"]):
                        raise ValueError("Every record needs a confirmed assignment.")
                    project.commit(self._path,packet,bindings)
            except sqlite3.IntegrityError as error:
                raise ValueError("A component label or imported observation already exists. No rows were saved.") from error
            self._pending = None
            self._comparison = None
            self._reference_comparison = None
            self._comparison_version += 1
            self._reference_version += 1
            result = self.current()
        self._broadcast_project_change(session)
        return result

    def compare_metrics(self,session,x_axis,y_axis):
        from .comparison import compare
        with self._lock:
            self._check(session)
            path=self._path
            self._comparison_version+=1
            version=self._comparison_version
        result=compare(path,x_axis,y_axis)
        with self._lock:
            self._check(session)
            token=uuid4().hex
            if version==self._comparison_version:
                self._comparison=token,result
            return dict(token=token,**{k:v for k,v in result.items() if k!="records"})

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

    def reference_details(self, session, token):
        with self._lock:
            self._check(session)
            if not self._reference_comparison or self._reference_comparison[0] != token:
                raise ValueError("Refresh the reference comparison before opening its details.")
            return self._reference_comparison[1]

    def export_reference_comparison(self, session, token):
        with self._lock:
            self._check(session)
            if not self._reference_comparison or self._reference_comparison[0] != token:
                raise ValueError("Refresh the reference comparison before exporting.")
            result = self._reference_comparison[1]
        dest = self._choose(True, ("Excel workbook (*.xlsx)",), "Reference distribution comparison.xlsx")
        return dest is not None and self._write_export(session, dest, references.workbook(result), {".xlsx"})

    def export_plot(self,session,image):
        return self._write_image(session,image,"Plot.png")

    def export_structure_image(self,session,image):
        return self._write_image(session,image,"Structure.png")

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

    def save_view(self, session, state):
        if not isinstance(state, dict):
            raise ValueError("Invalid workspace view.")
        window_id = getattr(self._window_context, "window_id", "main")
        with self._lock:
            self._check(session)
            current = self._read_view()
            baseline = self._window_views.get(window_id, current)
            merged = merge_view_changes(baseline, state, current)
            changed = merged != current
            if changed:
                self._write_view(merged)
            self._window_views[window_id] = deepcopy(state)
            notify = changed or state != merged
        if notify:
            self._broadcast_view(session, merged)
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
        with self._lock:
            self._check(session)
            project.restore_bookmark(self._path,name)
            result = self.current()
        self._broadcast_view(session,result["state"])
        return result

    def export_fasta(self, session, keys):
        with self._lock:
            self._check(session)
            data = project.fasta(self._path,keys)
        return self._write_fasta(session,data,"sequences.fasta")

    def export_peptide(self, session, component, feature, region):
        with self._lock:
            self._check(session)
            data = project.mature_fasta(self._path, component, feature, region)
        return self._write_fasta(session,data,"mature-peptide.fasta")

    def _write_fasta(self, session, data, name):
        dest = self._choose(True, ("FASTA (*.fasta)",), name)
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


def launch(initial=None):
    desktop = Desktop(initial)
    window = webview.create_window("Antibody Insight",str(BASE/"ui/index.html"),
                                   js_api=WindowAPI(desktop, "main"),width=1250,height=830,min_size=(800,580))
    desktop._windows["main"] = window
    window.events.closed += desktop._main_closed
    webview.start(gui="edgechromium" if os.name == "nt" else None, private_mode=True)
