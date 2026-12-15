"""Replay the published bH1 SnAggR measurements and structures in the Windows GUI.

The four local mmCIF files are supplied by the caller. No source data is bundled
with the app or fetched by this replay.
"""
import argparse
import csv
import hashlib
import io
import json
import math
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlparse

from Bio.Data.PDBData import protein_letters_3to1
from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import imports, project, sap, structures
from desktop_replay import run
from sap_independent_reference import direct_reference


ARTICLE = "https://doi.org/10.1080/19420862.2019.1632114"
TABLE = ARTICLE + " (Table 2; SnAggR dataset)"
RCSB = "https://files.rcsb.org/download/"
METRIC = "AUC dimer fraction"
SAP_METRIC = "SAP positive atom-score sum (explicit chain context)"
UNIT = "%"
CONDITIONS = ("Sedimentation-velocity analytical ultracentrifugation; Fab dimer fraction at 1 mg/mL, "
              "as reported for the SnAggR dataset.")

# These four sequence variants are the four crystallized entries in Table 1.
# The small measurements are reported as facts from Table 2, not model targets.
CASES = (
    {"label": "bH1-Fab H33W-H98M-H99M-L30bS", "pdb": "6MXR", "h98": "M", "l30b": "S", "dimer_percent": 86.1},
    {"label": "bH1-Fab H33W-H98F-H99M-L30bS", "pdb": "6MXS", "h98": "F", "l30b": "S", "dimer_percent": 93.0},
    {"label": "bH1-Fab H33W-H98M-H99M-L30bR", "pdb": "6MY4", "h98": "M", "l30b": "R", "dimer_percent": 89.2},
    {"label": "bH1-Fab H33W-H98F-H99M-L30bR", "pdb": "6MY5", "h98": "F", "l30b": "R", "dimer_percent": 93.5},
)


def chains_from_cif(raw, filename):
    """Return the deposited heavy/light polymer sequences and exact author-chain IDs."""
    data = MMCIF2Dict(io.StringIO(raw.decode("utf-8")))
    asym_entities = dict(zip(data.get("_struct_asym.id", []), data.get("_struct_asym.entity_id", []), strict=True))
    atom_columns = [data.get("_atom_site." + field, []) for field in
                    ("group_PDB", "label_asym_id", "label_entity_id", "auth_asym_id")]
    if not atom_columns or len({len(column) for column in atom_columns}) != 1:
        raise ValueError(f"{filename} has an incomplete atom-to-chain table.")
    entities_by_author = {}
    for group, label, entity, author in zip(*atom_columns, strict=True):
        if group == "ATOM" and author in {"H", "L"}:
            if asym_entities.get(label) != entity:
                raise ValueError(f"{filename} maps label chain {label} to inconsistent entities.")
            entities_by_author.setdefault(author, set()).add(asym_entities[label])

    polymers = {}
    for entity, number, monomer in zip(data.get("_entity_poly_seq.entity_id", []),
                                       data.get("_entity_poly_seq.num", []),
                                       data.get("_entity_poly_seq.mon_id", []), strict=True):
        if monomer in protein_letters_3to1:
            positions = polymers.setdefault(entity, {})
            index = int(number)
            if index in positions:
                raise ValueError(f"{filename} has duplicate polymer position {index}.")
            positions[index] = protein_letters_3to1[monomer]

    result = {}
    for author in ("H", "L"):
        entities = entities_by_author.get(author, set())
        if len(entities) != 1:
            raise ValueError(f"{filename} does not identify one deposited {author} polymer: {entities}.")
        entity = next(iter(entities))
        positions = polymers.get(entity, {})
        if not positions or set(positions) != set(range(1, len(positions) + 1)):
            raise ValueError(f"{filename} has an incomplete deposited {author} sequence.")
        sequence = "".join(positions[index] for index in range(1, len(positions) + 1))
        imports.sequence(sequence, "AA")
        result[author] = {"entity": entity, "sequence": sequence}
    return result


def author_position_index(mapping, author_number, insertion=""):
    key = [author_number, insertion]
    return next((index for index, observed in enumerate(mapping, 1) if observed == key), None)


def build_project(path, public_data):
    project.create_project(path)
    raw_by_pdb = {}
    sequences = {}
    coordinates = []
    mapping_evidence = []
    source_rows = []

    for case in CASES:
        pdb = case["pdb"]
        coordinate_path = public_data / f"{pdb}.cif"
        raw = coordinate_path.read_bytes()
        if not raw or len(raw) > imports.LIMIT:
            raise ValueError(f"Supply a valid local coordinate file within the app's 24 MiB limit: {coordinate_path}")
        raw_by_pdb[pdb] = raw
        chains = chains_from_cif(raw, coordinate_path.name)
        sequences[pdb] = chains
        source_sha = hashlib.sha256(raw).hexdigest()
        records = [
            imports.record(case["label"], "Fab heavy-chain construct (His-tagged)", "AA", chains["H"]["sequence"]),
            imports.record(case["label"], "Fab light chain", "AA", chains["L"]["sequence"]),
        ]
        project.commit(path, {"mode": "sequence", "records": records,
                              "filename": coordinate_path.name, "sha": source_sha, "raw": raw})

    current = project.summary(path)
    candidate_ids = {row["label"]: row["id"] for row in current["candidates"]}
    component_ids = {(next(c["label"] for c in current["candidates"] if c["id"] == item["candidate"]), item["label"]): item["id"]
                     for item in current["components"]}

    for case in CASES:
        pdb, label = case["pdb"], case["label"]
        for author, component_label in (("H", "Fab heavy-chain construct (His-tagged)"),
                                        ("L", "Fab light chain")):
            component_id = component_ids[(label, component_label)]
            component = project.component_detail(path, component_id)
            packet = structures.parse_coordinates(raw_by_pdb[pdb], f"{pdb}.cif", component)
            if author not in packet["mappings"]:
                raise AssertionError(f"{pdb} author chain {author} does not exactly map to {label} {component_label}.")
            mapping = packet["mappings"][author]
            if author == "H":
                h98_position = 102
                if component["seq"][h98_position - 1] != case["h98"] or mapping[h98_position - 1] != [98, ""]:
                    raise AssertionError(f"{pdb} H98 is not exactly sequence position 102 / author residue 98.")
                h33_index = author_position_index(mapping, 33)
                h99_index = author_position_index(mapping, 99)
                if not h33_index or not h99_index or component["seq"][h33_index - 1] != "W" or component["seq"][h99_index - 1] != "M":
                    raise AssertionError(f"{pdb} does not match the paper-reported H33W/H99M substitutions.")
            else:
                l30b_position = 32
                if component["seq"][l30b_position - 1] != case["l30b"] or mapping[l30b_position - 1] != [30, "B"]:
                    raise AssertionError(f"{pdb} L30b is not exactly sequence position 32 / author residue 30B.")
            structures.save(path, packet, author, "Experimental")
            structure_id = project.component_detail(path, component_id)["structures"][-1]["id"]
            with project.connection(path) as db:
                stored = db.execute("SELECT hash,mapping,chain FROM structure WHERE id=?", (structure_id,)).fetchone()
            saved_mapping = json.loads(stored["mapping"])["positions"]
            if saved_mapping != mapping or stored["chain"] != author or stored["hash"] != hashlib.sha256(raw_by_pdb[pdb]).hexdigest():
                raise AssertionError(f"The saved {pdb} {author} mapping or coordinate identity changed.")
            coordinates.append({"candidate": label, "pdb": pdb, "author_chain": author,
                                "component": component_label, "structure_id": structure_id,
                                "coordinate_sha256": stored["hash"], "mapped_positions": sum(key is not None for key in mapping)})
            mapping_evidence.append({"candidate": label, "pdb": pdb, "author_chain": author,
                                     "sequence_sha256": hashlib.sha256(component["seq"].encode("ascii")).hexdigest(),
                                     "sequence_length": len(component["seq"]), "mapping_exact": True,
                                     "selected_mutation": ({"sequence_position": 102, "residue": case["h98"], "author_residue": "98"}
                                                           if author == "H" else
                                                           {"sequence_position": 32, "residue": case["l30b"], "author_residue": "30B"})})

        source_rows.append({"candidate": label, "metric": METRIC, "value": case["dimer_percent"], "unit": UNIT,
                            "kind": "Reference measured", "sample": "Study variant; preparation ID not reported",
                            "conditions": CONDITIONS, "source": TABLE, "event_time": "",
                            "replicate_set": "", "statistic": "Reported", "error_type": "", "error": "", "n": ""})

    csv_buffer = io.StringIO(newline="")
    writer = csv.DictWriter(csv_buffer, fieldnames=imports.MEASUREMENT_COLUMNS)
    writer.writeheader()
    writer.writerows(source_rows)
    observation_bytes = csv_buffer.getvalue().encode("utf-8")
    mode, records = imports.structured(observation_bytes, ".csv")
    measurement_packet = {"mode": mode, "records": records, "filename": "snaggr-table2.csv",
                          "sha": hashlib.sha256(observation_bytes).hexdigest(), "raw": observation_bytes}
    project.commit(path, measurement_packet)

    snapshot = project.summary(path)
    observed = {row["candidate"]: row for row in snapshot["observations"] if row["metric"] == METRIC}
    if len(observed) != len(CASES):
        raise AssertionError(f"Expected four candidate-linked measured values, got {len(observed)}.")
    for case in CASES:
        row = observed[candidate_ids[case["label"]]]
        if (row["value"], row["unit"], row["kind"], row["conditions"], row["source"]) != (
                case["dimer_percent"], UNIT, "Reference measured", CONDITIONS, TABLE):
            raise AssertionError(f"The imported reported value or provenance changed: {row}")

    return {"candidate_ids": candidate_ids, "component_ids": component_ids,
            "coordinate_sources": {case["pdb"]: {"url": RCSB + case["pdb"] + ".cif",
                                                  "sha256": hashlib.sha256(raw_by_pdb[case["pdb"]]).hexdigest(),
                                                  "bytes": len(raw_by_pdb[case["pdb"]])} for case in CASES},
            "coordinates": coordinates, "sequence_residue_mappings": mapping_evidence,
            "measurements": [{"candidate": case["label"], "AUC_dimer_fraction_percent": case["dimer_percent"],
                              "pdb": case["pdb"]} for case in CASES],
            "candidate_count": len(snapshot["candidates"]), "component_count": len(snapshot["components"]),
            "observation_count": len(snapshot["observations"])}


def drawn_series(page, chart):
    """Wait for Plotly to finish drawing the expected marks, not just its input data."""
    # Both bar and scatter traces have .point nodes; their actual SVG layers differ.
    marks = page.locator("#plot .barlayer .point path" if chart == "bar"
                         else "#plot .scatterlayer .points path.point")
    expect(marks).to_have_count(len(CASES), timeout=30000)
    expect(page.locator("#exportPlot")).to_be_enabled(timeout=30000)
    expect(page.locator("#plot .point")).to_have_count(len(CASES))
    trace = page.locator("#plot").evaluate("""plot => {
        const [t] = plot.data;
        return {type:t.type, mode:t.mode, x:t.x, y:t.y, customdata:t.customdata,
            uncertainty:plot.data.some(s => s.error_y?.visible || s.error_x?.visible)};
    }""")
    if (trace["type"] != chart or (chart == "scatter" and trace.get("mode") != "markers")
            or any(len(trace[key]) != len(CASES) for key in ("x", "y", "customdata"))):
        raise AssertionError(f"Expected one {chart} mark per study variant: {trace}")
    if trace["uncertainty"]:
        raise AssertionError("The Plot displays error bars for records with no reported error.")
    return marks, trace


def select_reported_bars(page, setup):
    # Each variant has two chains. Start on a different candidate's heavy
    # chain so the first measured bar can select its counterpart, not guess.
    label = CASES[-1]["label"]
    chain = "Fab heavy-chain construct (His-tagged)"
    anchor = setup["component_ids"][(label, chain)]
    page.locator(f'#tree .part[data-key="{anchor}"]').click()
    expect(page.locator("#identity")).to_contain_text(label + " / " + chain)
    page.locator("#metric").select_option(label=f"{METRIC} · {UNIT}")
    page.locator("#plotStyleBar").click()
    return reported_bars(page, setup["candidate_ids"])


def reported_bars(page, candidate_ids):
    """Observe the current plot without repairing state on return or reopen."""
    label = f"{METRIC} · {UNIT}"
    bar = page.locator("#plotStyleBar")
    expect(bar).to_be_visible()
    expect(bar).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#metric option:checked")).to_have_text(label)
    expect(page.locator("#axisContext")).to_have_text(f"Y {label}")
    expect(page.locator("#measureView option:checked")).to_contain_text("SD if reported")
    expect(page.locator("#plotInfo")).to_contain_text(f"{len(CASES)} summary values")
    _, trace = drawn_series(page, "bar")
    plotted = [{"id": row[0], "label": row[2], "value": value}
               for row, value in zip(trace["customdata"], trace["y"], strict=True)]
    expected = {case["label"]: (candidate_ids[case["label"]], case["dimer_percent"]) for case in CASES}
    if ({row["label"]: (row["id"], row["value"]) for row in plotted} != expected
            or trace["x"] != [row["id"] for row in plotted]
            or any("Reported value" not in row[3] or "n=unknown" not in row[3] for row in trace["customdata"])):
        raise AssertionError(f"The bars no longer match the reported study records: {trace}")
    return plotted


def paired_scatter(page):
    # Choosing a numeric X axis draws a scatter plot without a separate style toggle.
    expect(page.locator("#axisContext > span")).to_have_text(
        [f"Y {SAP_METRIC} · SAP score", f"X {METRIC} · {UNIT}"], timeout=30000)
    expect(page.locator("#plotInfo")).to_contain_text(f"{len(CASES)} paired candidates", timeout=30000)
    _, trace = drawn_series(page, "scatter")
    return trace


def select_plot_candidate(page, case, setup, chart="bar"):
    candidate_id = setup["candidate_ids"][case["label"]]
    row = page.locator(f'#tree .candidate[data-key="{candidate_id}"]')
    marks, trace = drawn_series(page, chart)
    # Resolve the ID on the current draw; a prior point index can now belong to another candidate.
    indices = [i for i, data in enumerate(trace["customdata"]) if data[0] == candidate_id]
    if len(indices) != 1 or trace["customdata"][indices[0]][2] != case["label"]:
        raise AssertionError(f"The {chart} does not identify exactly one mark for {case['label']}.")
    # The study scatter targets the heavy chain; a candidate-only bar
    # preserves the selected chain. Use the imported IDs, not the mark, as the oracle.
    chain = "Fab heavy-chain construct (His-tagged)"
    if chart == "bar":
        current = page.locator('#tree .part[aria-current="true"]').get_attribute("data-key")
        chain = next(name for (_, name), key in setup["component_ids"].items() if key == current)
    target = setup["component_ids"][(case["label"], chain)]
    point = marks.nth(indices[0])
    point.scroll_into_view_if_needed()
    bounds = point.bounding_box()
    if not bounds or bounds["width"] <= 0 or bounds["height"] <= 0:
        raise AssertionError(f"The measured plot point is not visible for {case['label']}")
    # Plotly's overlay handles the click. Wait for the actual hover target
    # before clicking so a rapid second selection cannot use the prior mark.
    x = bounds["x"] + bounds["width"] / 2
    y = bounds["y"] + bounds["height"] / 2
    page.mouse.move(x, y)
    hover = page.locator("#plot .hoverlayer .hovertext")
    expect(hover).to_contain_text(case["label"])
    expect(hover).to_contain_text(f"{case['dimer_percent']:g}")
    page.mouse.click(x, y)
    expect(row).to_have_attribute("data-selected", "true")
    expect(row.locator(f'.part[data-key="{target}"]')).to_have_attribute("aria-current", "true")
    expect(page.locator("#identity")).to_contain_text(case["label"] + " / " + chain)
    expect(marks).to_have_count(len(CASES))


def verify_context_sap_independently(path, public_data, setup, gui_results):
    """Cross-check the saved GUI values with a direct, unbinned formula pass."""
    independent = {}
    saved_by_candidate = {
        row["candidate"]: row["value"]
        for row in project.summary(path)["observations"]
        if row["metric"] == SAP_METRIC and row["kind"] == "Structure computed"
    }
    for case in CASES:
        label, pdb = case["label"], case["pdb"]
        coordinate_path = public_data / f"{pdb}.cif"
        raw = coordinate_path.read_bytes()
        coordinate_hash = hashlib.sha256(raw).hexdigest()
        expected_hash = setup["coordinate_sources"][pdb]["sha256"]
        if coordinate_hash != expected_hash:
            raise ValueError(f"Unexpected public coordinate bytes for {pdb}: {coordinate_hash}")

        component_id = setup["component_ids"][(label, "Fab heavy-chain construct (His-tagged)")]
        detail = project.component_detail(path, component_id)
        packet = structures.parse_coordinates(raw, coordinate_path.name, detail)
        mapping = packet["mappings"].get("H")
        light_component_id = setup["component_ids"][(label, "Fab light chain")]
        light_detail = project.component_detail(path, light_component_id)
        light_packet = structures.parse_coordinates(raw, coordinate_path.name, light_detail)
        context_mapping = light_packet["mappings"].get("L")
        if mapping is None or context_mapping is None:
            raise AssertionError(f"The deposited H/L chains are not exactly mapped to their own components for {label}.")
        production = sap.calculate(packet["display"], "H", detail["seq"], mapping,
                                   context_chain_id="L")
        reference = direct_reference(packet["display"], "H", detail["seq"], mapping,
                                     context_chain_id="L")
        gui = gui_results["context_SAP_by_candidate"][label]

        total_difference = abs(production["value"] - reference["value"])
        if (total_difference > 1e-10
                or production["mapped_positions"] != reference["mapped_positions"]
                or production["scored_positions"] != reference["scored_positions"]
                or production["incomplete_sidechains"] != reference["incomplete_sidechains"]
                or production["context_incomplete_sidechains"] != reference["context_incomplete_sidechains"]
                or len(production["residues"]) != len(reference["residues"])):
            raise AssertionError(f"The direct SAP reference differs for {label}: {total_difference}")

        residue_differences = []
        for actual, expected in zip(production["residues"], reference["residues"], strict=True):
            if (actual["position"], actual["symbol"]) != (expected["position"], expected["symbol"]):
                raise AssertionError(f"The SAP residue correspondence differs for {label}.")
            if actual["value"] is None or expected["value"] is None:
                if actual["value"] is not None or expected["value"] is not None:
                    raise AssertionError(f"An unscored SAP residue was imputed for {label}.")
            else:
                residue_differences.append(abs(actual["value"] - expected["value"]))
        max_residue_difference = max(residue_differences, default=0.0)
        if max_residue_difference > 1e-12:
            raise AssertionError(f"The direct per-residue SAP reference differs for {label}.")

        saved_total = saved_by_candidate.get(setup["candidate_ids"][label])
        if (not math.isclose(gui["value"], reference["value"], rel_tol=0, abs_tol=1e-10)
                or gui["target_chain"] != "H" or gui["context_chain"] != "L"
                or gui["coordinate_sha256"] != coordinate_hash
                or gui["mapped_positions"] != reference["mapped_positions"]
                or gui["scored_positions"] != reference["scored_positions"]
                or gui["context_incomplete_sidechains"] != reference["context_incomplete_sidechains"]
                or saved_total is None
                or not math.isclose(saved_total, reference["value"], rel_tol=0, abs_tol=1e-10)):
            raise AssertionError(f"The GUI or saved Project SAP differs from the independent value for {label}.")

        with project.connection(path) as db:
            stored_rows = db.execute("""SELECT a.id,a.payload,s.hash,s.chain FROM sap_analysis a
                JOIN structure s ON s.id=a.structure_id WHERE a.structure_id=?""",
                (gui["structure_id"],)).fetchall()
        stored = next((row for row in stored_rows
                       if json.loads(row["payload"]).get("context_chain") == "L"), None)
        payload = json.loads(stored["payload"]) if stored else {}
        if (stored is None or stored["hash"] != coordinate_hash or stored["chain"] != "H"
                or payload.get("context_chain") != "L"
                or not math.isclose(payload.get("value", math.nan), reference["value"], rel_tol=0, abs_tol=1e-10)):
            raise AssertionError(f"The persisted SAP provenance or residue track differs for {label}.")
        with project.connection(path) as db:
            stored_residues = [dict(row) for row in db.execute(
                "SELECT position,symbol,value FROM sap_residue_metric WHERE analysis_id=? ORDER BY position",
                (stored["id"],))] if stored else []
        if len(stored_residues) != len(reference["residues"]):
            raise AssertionError(f"The persisted SAP track length differs for {label}.")
        for saved, expected in zip(stored_residues, reference["residues"], strict=True):
            if (saved.get("position"), saved.get("symbol")) != (expected["position"], expected["symbol"]):
                raise AssertionError(f"The persisted SAP position mapping differs for {label}.")
            saved_value, reference_value = saved.get("value"), expected["value"]
            if saved_value is None or reference_value is None:
                if saved_value is not None or reference_value is not None:
                    raise AssertionError(f"The persisted SAP track imputed a missing value for {label}.")
            elif not math.isclose(saved_value, reference_value, rel_tol=0, abs_tol=1e-12):
                raise AssertionError(f"The persisted SAP residue value differs for {label}.")

        independent[label] = {
            "structure": pdb,
            "coordinate_sha256": coordinate_hash,
            "target_chain": "H",
            "context_chain": "L",
            "mapped_positions": reference["mapped_positions"],
            "context_mapped_positions": sum(item is not None for item in context_mapping),
            "scored_positions": reference["scored_positions"],
            "incomplete_target_sidechains": reference["incomplete_sidechains"],
            "incomplete_context_sidechains": reference["context_incomplete_sidechains"],
            "gui_total": gui["value"],
            "saved_total": saved_total,
            "direct_reference_total": reference["value"],
            "absolute_total_difference": total_difference,
            "max_residue_absolute_difference": max_residue_difference,
            "all_residue_values_match": True,
        }
    return independent


def exercise(page, _pid, setup, output):
    errors = []
    external_requests = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def capture_request(request):
        parsed = urlparse(request.url)
        if parsed.scheme in {"http", "https"} and parsed.hostname not in {"127.0.0.1", "localhost"}:
            external_requests.append(request.url)
    page.on("request", capture_request)

    expect(page.locator("#tree .candidate")).to_have_count(len(CASES), timeout=30000)
    plotted = select_reported_bars(page, setup)
    page.screenshot(path=str(output / "auc-dimer-fraction-plot.png"))

    by_pdb = {case["pdb"]: case for case in CASES}
    # Move from the reported difference to H98 in two exact deposited chains.
    for pdb in ("6MXR", "6MXS"):
        case = by_pdb[pdb]
        select_plot_candidate(page, case, setup)
        component = setup["component_ids"][(case["label"], "Fab heavy-chain construct (His-tagged)")]
        page.locator(f'#tree .part[data-key="{component}"]').click()
        expect(page.locator("#identity")).to_contain_text(case["label"] + " / Fab heavy-chain construct")
        page.locator("#pos").fill("102")
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text(f"Chain H · 98 · sequence 102", timeout=30000)
        residue = page.locator('#sequenceBody .base[data-base="102"]')
        expect(residue).to_have_text(case["h98"])
        expect(page.locator("#focusResidue")).to_be_enabled()
        page.locator("#focusResidue").click()
        page.screenshot(path=str(output / f"{pdb.lower()}-H98-sequence-structure.png"))

    # The light-chain mutation has an insertion-coded author residue, L30B.
    select_plot_candidate(page, by_pdb["6MY5"], setup)
    case = by_pdb["6MY4"]
    select_plot_candidate(page, case, setup)
    component = setup["component_ids"][(case["label"], "Fab light chain")]
    page.locator(f'#tree .part[data-key="{component}"]').click()
    expect(page.locator("#identity")).to_contain_text(case["label"] + " / Fab light chain")
    page.locator("#pos").fill("32")
    page.locator("#pos").press("Enter")
    expect(page.locator("#coordinate")).to_have_text("Chain L · 30B · sequence 32", timeout=30000)
    expect(page.locator('#sequenceBody .base[data-base="32"]')).to_have_text("R")
    expect(page.locator("#focusResidue")).to_be_enabled()
    page.locator("#focusResidue").click()
    page.screenshot(path=str(output / "6my4-L30b-sequence-structure.png"))

    # Keep the last inspected variant and exact residue selected for the
    # save/reopen round trip, while confirming that the comparison plot remains.
    reported_bars(page, setup["candidate_ids"])
    page.locator("#measurementDetails").click()
    expect(page.locator("#recordRows")).to_contain_text(TABLE, timeout=30000)
    expect(page.locator("#recordRows")).to_contain_text(CONDITIONS)
    page.screenshot(path=str(output / "auc-source-record.png"))
    page.locator("#recordsDialog .close").click()

    # Calculate a static heavy-chain SAP score with only its deposited light
    # chain selected as context, then include that structure as the candidate
    # representative before comparing it with the reported AUC measurement.
    sap_values = {}
    sap_structure_indices = {
        (row["candidate"], row["author_chain"]): row
        for row in setup["coordinates"]
    }
    for case in CASES:
        select_plot_candidate(page, case, setup)
        heavy = sap_structure_indices[(case["label"], "H")]
        light = sap_structure_indices[(case["label"], "L")]
        component = setup["component_ids"][(case["label"], "Fab heavy-chain construct (His-tagged)")]
        page.locator(f'#tree .part[data-key="{component}"]').click()
        expect(page.locator("#identity")).to_contain_text(case["label"] + " / Fab heavy-chain construct")
        page.locator("#model").select_option(heavy["structure_id"])
        expect(page.locator("#coordinate")).to_contain_text("Chain H", timeout=30000)
        expect(page.locator("#model")).to_have_value(heavy["structure_id"])
        expect(page.locator("#sapContext option[value='L']")).to_have_count(1, timeout=30000)
        page.locator("#sapContext").select_option("L")
        expect(page.locator("#calculateSAP")).to_be_disabled(timeout=3000)
        page.wait_for_function("""({component,structure,sha}) => view?.component===component &&
          view?.model===structure && coordinates?.hash===sha && by('sapContext').value==='L' &&
          !by('calculateSAP').disabled""",
          arg={"component": component, "structure": heavy["structure_id"],
               "sha": heavy["coordinate_sha256"]}, timeout=30000)
        page.locator("#calculateSAP").click()
        expect(page.locator("#sapStatus")).to_contain_text(
            "Calculated and saved static SAP · context L", timeout=60000)
        expect(page.locator("#structureColor")).to_have_value("sap")
        expect(page.locator("#structurePalette")).to_contain_text("context chain L")
        result = page.evaluate("""() => ({value:activeStructureSAP.value, metric:activeStructureSAP.metric,
          target:activeStructureSAP.target_chain, context:activeStructureSAP.context_chain,
          mapped:activeStructureSAP.mapped_positions, scored:activeStructureSAP.scored_positions,
          incompleteContext:activeStructureSAP.context_incomplete_sidechains,
          coordinateScope:activeStructureSAP.coordinate_scope, structureId:activeStructureSAP.structureId,
          structureHash:activeStructureSAP.structureHash})""")
        if (result["metric"] != SAP_METRIC or result["target"] != "H" or result["context"] != "L"
                or result["value"] <= 0 or result["mapped"] < 200 or result["scored"] > result["mapped"]
                or result["structureId"] != heavy["structure_id"]
                or result["structureHash"] != heavy["coordinate_sha256"]
                or "context chain L" not in result["coordinateScope"]):
            raise AssertionError(f"Invalid bH1 SAP target/context for {case['label']}: {result}")
        sap_values[case["label"]] = {
            "value": result["value"], "metric": result["metric"], "target_chain": result["target"],
            "context_chain": result["context"], "mapped_positions": result["mapped"],
            "scored_positions": result["scored"],
            "context_incomplete_sidechains": result["incompleteContext"],
            "coordinate_scope": result["coordinateScope"],
            "structure_id": result["structureId"], "coordinate_sha256": result["structureHash"],
        }
        page.locator("#structureMetrics").click()
        expect(page.locator("#structureRows")).to_contain_text(SAP_METRIC, timeout=30000)
        expect(page.locator("#structureRows")).to_contain_text('"context_chain_id":"L"')
        if page.locator("#setRepresentative").is_disabled():
            raise AssertionError(f"{case['label']} has no selected representative structure.")
        page.locator("#setRepresentative").click()
        expect(page.locator("#setRepresentative")).to_be_disabled(timeout=30000)
        page.locator("#structureDialog .close").click()

    sap_option = page.locator("#metric").evaluate(
        "(select, metric) => [...select.options].find(option => option.text.startsWith(metric))?.value", SAP_METRIC)
    if not sap_option:
        options = page.evaluate("""() => ({metric:[...by('metric').options].map(o=>({text:o.text,value:o.value})),
          xMetric:[...by('xMetric').options].map(o=>({text:o.text,value:o.value})),
          observations:project.observations.filter(row=>row.metric.includes('SAP')).map(row=>({metric:row.metric,
            value:row.value,kind:row.kind,conditions:row.conditions,source:row.source,candidate:row.candidate}))})""")
        raise AssertionError("The saved context SAP series is not available in Plots: "
                             + json.dumps(options, ensure_ascii=False))
    page.locator("#metric").select_option(sap_option)
    expect(page.locator("#xMetric option").filter(has_text="X · AUC dimer fraction")).to_have_count(1, timeout=30000)
    auc_option = page.locator("#xMetric").evaluate(
        "select => [...select.options].find(option => option.text.startsWith('X · AUC dimer fraction'))?.value")
    if not auc_option:
        raise AssertionError("The reported AUC series is not available as the context SAP plot's X axis.")
    page.locator("#xMetric").select_option(auc_option)
    sap_plot = paired_scatter(page)
    plotted_sap = {}
    for index, row in enumerate(sap_plot["customdata"]):
        label = row[2]
        plotted_sap[label] = {"candidate_id": row[0], "AUC_dimer_fraction_percent": sap_plot["x"][index],
                              "static_context_SAP": sap_plot["y"][index]}
    if set(plotted_sap) != {case["label"] for case in CASES} or len(sap_plot["x"]) != len(CASES):
        raise AssertionError(f"The SAP/AUC plot does not contain exactly the four study variants: {plotted_sap}")
    for case in CASES:
        point = plotted_sap[case["label"]]
        if (point["candidate_id"] != setup["candidate_ids"][case["label"]]
                or point["AUC_dimer_fraction_percent"] != case["dimer_percent"]
                or not math.isclose(point["static_context_SAP"], sap_values[case["label"]]["value"],
                                    rel_tol=0, abs_tol=1e-12)):
            raise AssertionError(f"The plotted SAP/AUC pair differs for {case['label']}: {point}")
    page.screenshot(path=str(output / "auc-versus-context-sap.png"))
    for case in CASES:
        select_plot_candidate(page, case, setup, chart="scatter")
    selected_case = by_pdb["6MY5"]
    page.locator("#measurementDetails").click()
    expect(page.locator("#recordRows")).to_contain_text(selected_case["label"], timeout=30000)
    expect(page.locator("#recordRows")).to_contain_text(TABLE, timeout=30000)
    expect(page.locator("#recordRows")).to_contain_text(CONDITIONS)
    expect(page.locator("#recordRows")).to_contain_text("Antibody Insight static SAP")
    expect(page.locator("#recordRows")).to_contain_text('"context_chain_id":"L"')
    expect(page.locator("#recordRows")).to_contain_text("53.528869982590855")
    page.screenshot(path=str(output / "auc-sap-source-records.png"))
    page.locator("#recordsDialog .close").click()

    # Return to the exact insertion-coded light-chain mutation used by the
    # earlier plot-to-sequence-to-structure check before persisting the view.
    select_plot_candidate(page, by_pdb["6MY4"], setup, chart="scatter")
    component = setup["component_ids"][(by_pdb["6MY4"]["label"], "Fab light chain")]
    page.locator(f'#tree .part[data-key="{component}"]').click()
    expect(page.locator("#identity")).to_contain_text(by_pdb["6MY4"]["label"] + " / Fab light chain")
    page.locator("#pos").fill("32")
    page.locator("#pos").press("Enter")
    expect(page.locator("#coordinate")).to_have_text("Chain L · 30B · sequence 32", timeout=30000)
    if paired_scatter(page) != sap_plot:
        raise AssertionError("The paired candidate values changed while inspecting residues.")
    page.screenshot(path=str(output / "workspace-before-restart.png"))
    page.evaluate("async () => { await save(); return true; }")

    if errors:
        raise AssertionError(f"The GUI reported JavaScript errors: {errors}")
    if external_requests:
        raise AssertionError(f"The local GUI made external requests: {external_requests}")
    return {"four_candidate_bars": plotted, "selected_after_return": by_pdb["6MY4"]["label"],
            "H98_sequence_to_structure": {"6MXR": {"position": 102, "residue": "M", "author": "H:98"},
                                            "6MXS": {"position": 102, "residue": "F", "author": "H:98"}},
            "L30b_sequence_to_structure": {"6MY4": {"position": 32, "residue": "R", "author": "L:30B"}},
            "context_SAP_by_candidate": sap_values,
            "AUC_vs_context_SAP": {"x_metric": METRIC, "y_metric": SAP_METRIC,
                                   "candidate_count": len(plotted_sap), "points": plotted_sap,
                                   "visible_correlation": page.locator("#plotInfo").inner_text(),
                                   "interpretation": "Exploratory descriptive comparison of four candidate variants; not prediction validation."},
            "plot_records_show_selected_candidate_provenance": True,
            "source_dialog_matches_paper_record": True, "external_requests": external_requests,
            "javascript_errors": errors}


def run_mode(path, output, executable, setup):
    output.mkdir(parents=True, exist_ok=True)
    observed = {}
    result = run(path, output, False, executable,
                 lambda page, pid: observed.update(exercise(page, pid, setup, output)), window_size=(1360, 900))
    observed["initial_gui"] = result
    return observed


def resume_mode(path, output, executable, setup, expected):
    output.mkdir(parents=True, exist_ok=True)
    observed = {}

    def resume(page, _pid):
        case = next(item for item in CASES if item["pdb"] == "6MY4")
        component_id = setup["component_ids"][(case["label"], "Fab light chain")]
        expect(page.locator("#identity")).to_contain_text(case["label"] + " / Fab light chain", timeout=30000)
        expect(page.locator("#pos")).to_have_value("32")
        expect(page.locator("#coordinate")).to_have_text("Chain L · 30B · sequence 32")
        expect(page.locator("#sequenceBody .base[data-base='32']")).to_have_text("R")
        expect(page.locator(f'#tree .candidate[data-key="{setup["candidate_ids"][case["label"]]}"]'))\
            .to_have_attribute("data-selected", "true")
        expect(page.locator("#metric option:checked")).to_contain_text(SAP_METRIC)
        expect(page.locator("#xMetric option:checked")).to_contain_text(METRIC)
        restored = paired_scatter(page)
        points = {row[2]: {"candidate_id": row[0], "AUC_dimer_fraction_percent": restored["x"][index],
                           "static_context_SAP": restored["y"][index]}
                  for index, row in enumerate(restored["customdata"])}
        expected_points = expected["AUC_vs_context_SAP"]["points"]
        if points != expected_points:
            raise AssertionError(f"The AUC/context-SAP plot changed after restart: {points}")
        target = next(item for item in CASES if item["pdb"] == "6MY4")
        heavy_component = setup["component_ids"][(target["label"], "Fab heavy-chain construct (His-tagged)")]
        heavy = next(row for row in setup["coordinates"]
                     if row["candidate"] == target["label"] and row["author_chain"] == "H")
        page.locator(f'#tree .part[data-key="{heavy_component}"]').click()
        expect(page.locator("#identity")).to_contain_text(target["label"] + " / Fab heavy-chain construct")
        page.locator("#model").select_option(heavy["structure_id"])
        expect(page.locator("#coordinate")).to_contain_text("Chain H", timeout=30000)
        expect(page.locator("#sapContext")).to_have_value("L")
        expect(page.locator("#sapStatus")).to_contain_text("Saved static SAP · context L", timeout=30000)
        expect(page.locator("#structureColor option[value='sap']")).to_be_enabled()
        page.locator("#structureColor").select_option("sap")
        expect(page.locator("#structurePalette")).to_contain_text("context chain L")
        saved_sap = page.evaluate("""() => ({value:activeStructureSAP.value,context:activeStructureSAP.context_chain,
          target:activeStructureSAP.target_chain,structureId:activeStructureSAP.structureId,
          structureHash:activeStructureSAP.structureHash})""")
        expected_sap = expected["context_SAP_by_candidate"][target["label"]]
        if (saved_sap["value"] != expected_sap["value"] or saved_sap["context"] != "L"
                or saved_sap["target"] != "H" or saved_sap["structureId"] != heavy["structure_id"]
                or saved_sap["structureHash"] != heavy["coordinate_sha256"]):
            raise AssertionError(f"Saved bH1 SAP did not restore exactly: {saved_sap}")
        page.screenshot(path=str(output / "workspace-after-restart.png"))
        page.screenshot(path=str(output / "sap-context-after-restart.png"))
        observed["selected_component"] = component_id
        observed["restored_plot_values"] = points
        observed["restored_SAP"] = saved_sap

    observed["restart_gui"] = run(path, output, False, executable, resume, window_size=(1360, 900))
    return observed


def verify(output, public_data, executable=None):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    public_data = Path(public_data).resolve()
    runs = {}
    with tempfile.TemporaryDirectory(prefix="antibody-insight-snaggr-") as temp:
        root = Path(temp)
        for name, binary in (("source", None), ("package", executable)):
            if name == "package" and binary is None:
                continue
            path = root / f"{name}.ais"
            setup = build_project(path, public_data)
            first = run_mode(path, output / name, binary, setup)
            reopened = resume_mode(path, output / f"{name}-restart", binary, setup, first)
            sap_reference = verify_context_sap_independently(path, public_data, setup, first)
            setup_evidence = dict(setup)
            setup_evidence["component_ids"] = {
                f"{candidate} / {component}": component_id
                for (candidate, component), component_id in setup["component_ids"].items()
            }
            runs[name] = {"setup": setup_evidence, "interaction": first, "reopen": reopened,
                          "independent_context_SAP_reference": sap_reference}
            summary = project.summary(path)
            saved_values = {row["candidate"]: row["value"] for row in summary["observations"]
                            if row["metric"] == SAP_METRIC and row["kind"] == "Structure computed"}
            expected_values = {setup["candidate_ids"][label]: row["value"]
                               for label, row in first["context_SAP_by_candidate"].items()}
            if saved_values != expected_values:
                raise AssertionError(f"Candidate-level saved SAP values differ for {name}: {saved_values}")
            with project.connection(path) as db:
                analysis_rows = db.execute("""SELECT a.structure_id,s.hash,s.chain,a.payload
                    FROM sap_analysis a JOIN structure s ON s.id=a.structure_id""").fetchall()
            by_structure = {row["structure_id"]: row for row in analysis_rows}
            for label, result in first["context_SAP_by_candidate"].items():
                stored = by_structure.get(result["structure_id"])
                payload = json.loads(stored["payload"]) if stored else {}
                if (stored is None or stored["hash"] != result["coordinate_sha256"] or stored["chain"] != "H"
                        or payload.get("context_chain") != "L" or payload.get("value") != result["value"]):
                    raise AssertionError(f"The stored structure/context provenance differs for {label}: {payload}")
            runs[name]["saved_structure_SAP_observations"] = len(saved_values)
        evidence = {
            "study": ARTICLE, "table": TABLE,
            "measurement": {"metric": METRIC, "unit": UNIT, "conditions": CONDITIONS,
                            "reported_values": {case["label"]: case["dimer_percent"] for case in CASES},
                            "error": None, "n": None, "replicate_count": None,
                            "sample_lot": "not reported with the variant rows"},
            "coordinate_sources": {case["pdb"]: {"url": RCSB + case["pdb"] + ".cif",
                                                   "sha256": hashlib.sha256((public_data / f"{case['pdb']}.cif").read_bytes()).hexdigest()}
                                   for case in CASES},
            "runs": runs,
            "acceptance_interpretation": {"AC-08": "The specified exploratory workflow is demonstrated for these four literature variants: reported AUC dimer fraction and calculated static context-SAP are plotted and linked to the same candidate's exact sequence and experimental structure. This is not a claim of causal or predictive validity.",
                                           "experimental_limits": "The paper does not assign candidate-specific preparation lots, replicate counts, errors, or n in the variant rows; these remain unknown.",
                                           "method_scope": "The SAP score is static, targets the mapped heavy chain, and uses the explicitly selected light chain from the deposited Fab model. It is distinct from measured aggregation and does not include solution averaging or the crystallographic dimer partner."},
            "interpretation": ["Four literature-reported Fab variant values were navigated in the local GUI.",
                               "Each plotted static SAP value targets the mapped heavy chain and uses only its explicitly selected light chain in the same deposited dimer-bound Fab model as context.",
                               "The crystallographic dimer partner, solvent, glycans, and solution conformational averaging are excluded from this selected-chain score.",
                               "The direct reference independently checks the neighbor search and per-residue/total arithmetic using shared Biopython SASA and reference-area inputs; it does not independently validate SASA or biochemical applicability.",
                               "Four candidate-level pairs support descriptive exploration only; no predictive relationship is claimed.",
                               "Candidate-variant pairing is reported; same-preparation structural/measurement provenance is not established.",
                               "The SnAggR article itself reports limited performance for structure-based predictors on this set."],
            "not_claimed": ["causation", "predictive validity", "statistical significance", "same-lot pairing",
                            "replicate error or n", "an independent SASA-engine or experimental validation of the SAP method",
                            "AC-23 long-duration memory stability", "researcher acceptance",
                            "multi-monitor or DPI behavior"],
        }
    (output / "snaggr-replay.json").write_text(json.dumps(evidence, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"pass": True, "output": str(output / "snaggr-replay.json"),
                      "candidates": len(CASES), "source_gui": "pass", "package_gui": "pass" if executable else "not run"},
                     ensure_ascii=True))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Directory for GUI screenshots and JSON evidence.")
    parser.add_argument("--public-data", required=True, type=Path,
                        help="Directory containing local RCSB 6MXR/6MXS/6MY4/6MY5 mmCIF files.")
    parser.add_argument("--executable", type=Path, help="Also replay the packaged Windows executable.")
    args = parser.parse_args()
    verify(args.output, args.public_data, args.executable)
