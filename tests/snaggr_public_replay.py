"""Replay the published bH1 SnAggR measurements and structures in the Windows GUI.

The four local mmCIF files are supplied by the caller. No source data is bundled
with the app or fetched by this replay.
"""
import argparse
import csv
import hashlib
import io
import json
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

from antibody_insight import imports, project, structures
from desktop_replay import run


ARTICLE = "https://doi.org/10.1080/19420862.2019.1632114"
TABLE = ARTICLE + " (Table 2; SnAggR dataset)"
RCSB = "https://files.rcsb.org/download/"
METRIC = "AUC dimer fraction"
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


def select_plot_candidate(page, case, setup, bar_indices):
    component_id = setup["candidate_ids"][case["label"]]
    row = page.locator(f'#tree .candidate[data-key="{component_id}"]')
    point = page.locator("#plot .point").nth(bar_indices[case["label"]])
    bounds = point.bounding_box()
    if not bounds:
        raise AssertionError(f"The measured plot point is not visible for {case['label']}")
    # Plotly's transparent nsewdrag rectangle sits above the SVG mark in the
    # DOM hit-test order. Click its visible screen coordinates as a researcher
    # would, so the test exercises Plotly's real plotly_click handler.
    page.mouse.click(bounds["x"] + bounds["width"] / 2,
                     bounds["y"] + bounds["height"] / 2)
    expect(row).to_have_attribute("data-selected", "true")
    expect(page.locator("#plot .point")).to_have_count(len(CASES))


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
    metric_option = page.locator("#metric").evaluate(
        "(select, metric) => [...select.options].find(option => option.text.startsWith(metric))?.value", METRIC)
    if not metric_option:
        raise AssertionError("The reported AUC dimer-fraction series is unavailable in Plots.")
    page.locator("#metric").select_option(metric_option)
    expect(page.locator("#plotBars")).to_be_visible(timeout=30000)
    if page.locator("#plotBars").get_attribute("aria-pressed") != "true":
        page.locator("#plotBars").click()
    expect(page.locator("#plotBars")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#plot .point")).to_have_count(len(CASES), timeout=30000)

    plotted = page.locator("#plot").evaluate(
        "element => element.data[0].customdata.map(row => ({id:row[0],label:row[2],value:element.data[0].y[element.data[0].customdata.indexOf(row)]}))")
    bar_indices = {row["label"]: index for index, row in enumerate(plotted)}
    expected_labels = {case["label"] for case in CASES}
    if set(bar_indices) != expected_labels or len(plotted) != len(CASES):
        raise AssertionError(f"The measured-value plot does not contain exactly the four study variants: {plotted}")
    expected_values = {case["label"]: case["dimer_percent"] for case in CASES}
    if {row["label"]: row["value"] for row in plotted} != expected_values:
        raise AssertionError(f"The plot values differ from the cited table rows: {plotted}")
    expect(page.locator("#plotInfo")).to_contain_text("4 summary values")
    page.screenshot(path=str(output / "auc-dimer-fraction-plot.png"))

    by_pdb = {case["pdb"]: case for case in CASES}
    # Move from the reported difference to H98 in two exact deposited chains.
    for pdb in ("6MXR", "6MXS"):
        case = by_pdb[pdb]
        select_plot_candidate(page, case, setup, bar_indices)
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
    select_plot_candidate(page, by_pdb["6MY5"], setup, bar_indices)
    case = by_pdb["6MY4"]
    select_plot_candidate(page, case, setup, bar_indices)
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
    expect(page.locator("#metric option:checked")).to_contain_text(METRIC)
    expect(page.locator("#plot .point")).to_have_count(len(CASES))
    page.locator("#measurementDetails").click()
    expect(page.locator("#recordRows")).to_contain_text(TABLE, timeout=30000)
    expect(page.locator("#recordRows")).to_contain_text(CONDITIONS)
    page.screenshot(path=str(output / "auc-source-record.png"))
    page.locator("#recordsDialog .close").click()
    page.evaluate("async () => { await save(); return true; }")
    page.screenshot(path=str(output / "workspace-before-restart.png"))

    if errors:
        raise AssertionError(f"The GUI reported JavaScript errors: {errors}")
    if external_requests:
        raise AssertionError(f"The local GUI made external requests: {external_requests}")
    return {"four_candidate_bars": plotted, "selected_after_return": by_pdb["6MY4"]["label"],
            "H98_sequence_to_structure": {"6MXR": {"position": 102, "residue": "M", "author": "H:98"},
                                            "6MXS": {"position": 102, "residue": "F", "author": "H:98"}},
            "L30b_sequence_to_structure": {"6MY4": {"position": 32, "residue": "R", "author": "L:30B"}},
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
        expect(page.locator("#metric option:checked")).to_contain_text(METRIC)
        expect(page.locator("#plotBars")).to_have_attribute("aria-pressed", "true")
        expect(page.locator("#plot .point")).to_have_count(len(CASES))
        restored = page.locator("#plot").evaluate("element => element.data[0].y")
        if restored != [item["dimer_percent"] for item in CASES]:
            raise AssertionError(f"The measured-value plot changed after restart: {restored}")
        page.screenshot(path=str(output / "workspace-after-restart.png"))
        observed["selected_component"] = component_id
        observed["restored_plot_values"] = restored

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
            setup_evidence = dict(setup)
            setup_evidence["component_ids"] = {
                f"{candidate} / {component}": component_id
                for (candidate, component), component_id in setup["component_ids"].items()
            }
            runs[name] = {"setup": setup_evidence, "interaction": first, "reopen": reopened}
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
            "interpretation": ["Four literature-reported Fab variant values were navigated in the local GUI.",
                               "This replay does not validate the SAP algorithm or claim a predictive relationship.",
                               "Candidate-variant pairing is reported; same-preparation structural/measurement provenance is not established.",
                               "The SnAggR article itself reports limited performance for structure-based predictors on this set."],
            "not_claimed": ["AC-08 full acceptance", "causation", "predictive validity", "same-lot pairing",
                            "SAP score accuracy", "AC-23 long-duration memory stability", "researcher acceptance",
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
