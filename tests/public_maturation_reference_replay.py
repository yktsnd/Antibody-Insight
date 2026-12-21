"""Replay the C098/C099 measured-value-to-sequence-to-structure workflow in WebView2."""
import argparse
import csv
import hashlib
import json
import struct
import tempfile
from pathlib import Path
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from Bio.SeqUtils import seq1
from playwright.sync_api import expect

from desktop_replay import ROOT, check_replay_space, open_project_menu, run
from file_replay import choose_file
from antibody_insight import alignment, imports, project, structures
from antibody_insight.numbering import domains


ARTICLE = (
    "Muecksch et al., Immunity 54 (2021), 1853–1868; "
    "DOI 10.1016/j.immuni.2021.07.008"
)
PDB_URL = "https://files.rcsb.org/download/"
ENTRIES = {
    "C098": {"pdb": "7N3G", "candidate": "C098 · 1.3 months",
             "heavy": "C098 Fab Heavy Chain", "light": "C098 Fab Light Chain",
             "resolution_A": 1.42},
    "C099": {"pdb": "7N3H", "candidate": "C099 · 6.2 months",
             "heavy": "C099 Fab Heavy Chain", "light": "C099 Fab Light Chain",
             "resolution_A": 1.26},
}
CHAIN_INFO = {
    "Heavy chain": {"description": "heavy", "author": "H"},
    "Light chain": {"description": "light", "author": "L"},
}
EXAMPLE = ROOT / "examples" / "public-maturation-pair.csv"
MEASUREMENTS = ROOT / "examples" / "public-maturation-neutralization.csv"
IC50_METRIC = "SARS-CoV-2 pseudovirus neutralization IC50"
IC50_VALUES = {"C098": 1551.0, "C099": 27.0}


def fetch_entry(pdb, directory, public_data=None):
    path = Path(public_data) / f"{pdb}.cif" if public_data else Path(directory) / f"{pdb}.cif"
    if not path.exists():
        if public_data:
            raise FileNotFoundError(f"Supply {path.name} in --public-data.")
        request = Request(PDB_URL + path.name, headers={"User-Agent": "Antibody Insight public workflow replay"})
        with urlopen(request, timeout=60) as response:
            raw = response.read(24 * 1024 * 1024 + 1)
        if len(raw) > 24 * 1024 * 1024:
            raise ValueError(f"RCSB entry {pdb} exceeds the application's coordinate size limit.")
        path.write_bytes(raw)
    raw = path.read_bytes()
    if not raw or len(raw) > 24 * 1024 * 1024:
        raise ValueError(f"RCSB entry {pdb} is empty or exceeds the application's coordinate size limit.")
    return path, raw, MMCIF2Dict(str(path))


def entity_data(data, description):
    entities = dict(zip(data["_entity.id"], data["_entity.pdbx_description"], strict=True))
    entity = next((key for key, value in entities.items() if value.casefold() == description.casefold()), None)
    if entity is None:
        raise ValueError(f"Missing expected PDB entity: {description}")
    sequence = "".join(seq1(monomer, custom_map={"UNK": "X"})
                       for owner, monomer in zip(data["_entity_poly_seq.entity_id"],
                                                data["_entity_poly_seq.mon_id"], strict=True)
                       if owner == entity)
    if not sequence:
        raise ValueError(f"PDB entity has no polymer sequence: {description}")
    return entity, sequence


def author_scheme(data, author_chain):
    fields = ("pdb_strand_id", "seq_id", "auth_seq_num", "pdb_ins_code")
    columns = [data.get("_pdbx_poly_seq_scheme." + key, []) for key in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The PDB polymer-to-author residue table is incomplete.")
    result = {}
    for chain, position, author, insertion in zip(*columns, strict=True):
        if chain == author_chain and author not in (".", "?"):
            result[int(position)] = [int(author), "" if insertion in (".", "?") else insertion]
    return result


def observed_positions(data, entity, author_chain):
    fields = ("group_PDB", "auth_asym_id", "label_entity_id", "label_seq_id")
    columns = [data.get("_atom_site." + key, []) for key in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The PDB atom table is incomplete.")
    return {int(position) for group, chain, owner, position in zip(*columns, strict=True)
            if group == "ATOM" and chain == author_chain and owner == entity and position.isdigit()}


def build_project(path, source_dir, public_data=None):
    if not EXAMPLE.is_file():
        raise FileNotFoundError(EXAMPLE)
    if not MEASUREMENTS.is_file():
        raise FileNotFoundError(MEASUREMENTS)
    packet = imports.parse_file(EXAMPLE)
    if packet["mode"] != "sequence" or len(packet["records"]) != 4:
        raise AssertionError("The public maturation example must contain four deposited Fab chains.")
    sequence_rows = {(row["candidate"], row["component"]): row["sequence"] for row in packet["records"]}
    measurement_packet = imports.parse_file(MEASUREMENTS)
    if measurement_packet["mode"] != "observation" or len(measurement_packet["records"]) != 2:
        raise AssertionError("The published C098/C099 assay example must contain two reference measurements.")
    project.create_project(path)
    project.commit(path, packet)
    project.commit(path, measurement_packet)
    summary = project.summary(path)
    candidate_ids = {row["label"]: row["id"] for row in summary["candidates"]}
    observation_rows = [row for row in summary["observations"] if row["metric"] == IC50_METRIC]
    labels_by_id = {identifier: label for label, identifier in candidate_ids.items()}
    measurement_rows = {labels_by_id[row["candidate"]]: row for row in observation_rows}
    expected_measurements = {
        ENTRIES[key]["candidate"]: IC50_VALUES[key] for key in ENTRIES
    }
    actual_measurements = {label: row["value"] for label, row in measurement_rows.items()}
    if actual_measurements != expected_measurements:
        raise AssertionError(f"The published reference values changed during import: {actual_measurements}")
    if any(row["unit"] != "ng/mL" or row["kind"] != "Reference measured"
           or row["sample"] != "Wild Type (B)" or row["statistic"] != "Mean"
           or row["n"] != 2 or row["error_type"] or row["error"] is not None
           or row["replicate_set"] not in ("", None) or row["event_time"] not in ("", None)
           for row in measurement_rows.values()):
        raise AssertionError("The assay import lost its units, provenance class, or reported summary limits.")
    component_ids = {
        (candidate_label, row["label"]): row["id"]
        for candidate_label, candidate_id in candidate_ids.items()
        for row in summary["components"] if row["candidate"] == candidate_id
    }
    if len(component_ids) != 4:
        raise AssertionError("The sequence import did not create the two Fab pairs.")

    coordinate_entries = {}
    structure_ids = {}
    for key, record in ENTRIES.items():
        cif_path, raw, data = fetch_entry(record["pdb"], source_dir, public_data)
        coordinate_entries[key] = {
            "entry": record["pdb"], "url": PDB_URL + record["pdb"] + ".cif",
            "filename": cif_path.name, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
            "method": data.get("_exptl.method", [""])[0],
            "resolution_A": record["resolution_A"],
            "chains": {},
        }
        for component_label, chain_data in CHAIN_INFO.items():
            description = record[chain_data["description"]]
            entity, deposited_sequence = entity_data(data, description)
            candidate = record["candidate"]
            input_sequence = sequence_rows[(candidate, component_label)]
            if deposited_sequence != input_sequence:
                raise AssertionError(f"The example sequence differs from {record['pdb']} entity {entity}.")
            component_id = component_ids[(candidate, component_label)]
            component = project.component_detail(path, component_id)
            coordinate_packet = structures.preview(cif_path, component)
            author = chain_data["author"]
            mapping = coordinate_packet["mappings"].get(author)
            if mapping is None or len(mapping) != len(deposited_sequence):
                raise AssertionError(f"No exact {record['pdb']} author-chain {author} mapping for {description}.")
            scheme = author_scheme(data, author)
            observed = observed_positions(data, entity, author)
            for position, author_position in enumerate(mapping, 1):
                independent = scheme.get(position) if position in observed else None
                if author_position != independent:
                    raise AssertionError((record["pdb"], author, position, author_position, independent))
            if mapping[26] != [27, ""]:
                raise AssertionError(f"{record['pdb']} position 27 did not map to author {author}:27.")
            structures.save(path, coordinate_packet, author, "Experimental")
            structure = project.component_detail(path, component_id)["structures"][-1]
            structure_ids[(key, component_label)] = structure["id"]
            coordinate_entries[key]["chains"][component_label] = {
                "entity": entity, "description": description, "author_chain": author,
                "sequence_length": len(deposited_sequence),
                "observed_positions": len(observed),
                "unobserved_positions": [index for index, value in enumerate(mapping, 1) if value is None],
                "sequence_sha256": hashlib.sha256(deposited_sequence.encode("ascii")).hexdigest(),
                "residue_27": {"sequence_position": 27, "author_residue": mapping[26],
                               "amino_acid": deposited_sequence[26]},
                "structure_id": structure["id"],
            }

    variant = project.component_detail(path, component_ids[(ENTRIES["C099"]["candidate"], "Heavy chain")])
    reference = project.component_detail(path, component_ids[(ENTRIES["C098"]["candidate"], "Heavy chain")])
    aligned = alignment.align_pair(variant["seq"], reference["seq"], "AA")
    if not aligned["unique"] or aligned["paired"] != len(variant["seq"]) or len(aligned["columns"]) != len(reference["seq"]):
        raise AssertionError("The deposited C099/C098 heavy chains did not align uniquely end-to-end.")
    imgt_by_sequence_position = {
        residue["position"]: residue
        for domain in domains(variant["seq"])["domains"]
        for residue in domain["residues"]
    }
    changes = []
    for query, ref in aligned["columns"]:
        if query is None or ref is None:
            continue
        query_aa, ref_aa = variant["seq"][query - 1], reference["seq"][ref - 1]
        if query_aa != ref_aa:
            number = imgt_by_sequence_position.get(query)
            changes.append({"variant_sequence_position": query, "variant_aa": query_aa,
                            "reference_sequence_position": ref, "reference_aa": ref_aa,
                            "imgt": number["label"] if number else None,
                            "imgt_region": number["region"] if number else None})
    expected_changes = [(27, "I", 27, "F"), (51, "M", 51, "I"), (53, "A", 53, "S"),
                        (58, "F", 58, "Y"), (73, "D", 73, "N"), (79, "F", 79, "Y"), (92, "I", 92, "V")]
    actual_changes = [(item["variant_sequence_position"], item["variant_aa"],
                       item["reference_sequence_position"], item["reference_aa"]) for item in changes]
    if actual_changes != expected_changes:
        raise AssertionError(f"Unexpected deposited heavy-chain differences: {actual_changes}")
    f27i = imgt_by_sequence_position[27]
    if (f27i["label"], f27i["region"]) != ("28", "CDR1"):
        raise AssertionError("The F27I site did not map to IMGT 28 / CDR1 / sequence 27.")
    return {
        "example_file": EXAMPLE.name,
        "example_sha256": hashlib.sha256(EXAMPLE.read_bytes()).hexdigest(),
        "measurement_file": {"path": MEASUREMENTS.relative_to(ROOT).as_posix(),
                             "sha256": hashlib.sha256(MEASUREMENTS.read_bytes()).hexdigest()},
        "measurement_series": {
            "metric": IC50_METRIC, "unit": "ng/mL", "kind": "Reference measured",
            "sample": "Wild Type (B)", "statistic": "Mean", "n": 2,
            "conditions": measurement_rows[ENTRIES["C098"]["candidate"]]["conditions"],
            "source": measurement_rows[ENTRIES["C098"]["candidate"]]["source"],
            "source_rows": {label: row["row_no"] for label, row in measurement_rows.items()},
            "error_type": None, "error": None, "values": actual_measurements,
        },
        "pdb_entries": coordinate_entries,
        "candidate_ids": candidate_ids,
        "component_ids": {f"{candidate} / {component}": key
                           for (candidate, component), key in component_ids.items()},
        "structure_ids": {f"{ENTRIES[candidate]['candidate']} / {component}": structure_id
                          for (candidate, component), structure_id in structure_ids.items()},
        "heavy_chain_alignment": {"unique": aligned["unique"], "method": aligned["method"],
                                  "paired_columns": aligned["paired"], "gaps": len(aligned["columns"]) - aligned["paired"],
                                  "identity": aligned["matches"] / aligned["paired"], "differences": changes},
        "selected_mutation": {
            "paper_notation": "F27I_HC", "reference": {"candidate": "C098", "sequence_position": 27,
                "amino_acid": "F", "pdb": "7N3G", "author_chain": "H", "author_residue": 27},
            "variant": {"candidate": "C099", "sequence_position": 27, "amino_acid": "I",
                "pdb": "7N3H", "author_chain": "H", "author_residue": 27},
            "product_numbering": {"scheme": "IMGT", "position": "28", "region": "CDR1",
                                  "sequence_position": 27},
        },
    }


def plot_points(page):
    return page.locator("#plot").evaluate("""element => (element.data||[]).flatMap(trace =>
      (trace.customdata||[]).map((row,index)=>({candidate_id:row[0],label:row[1],
        measurement:row[2],detail:row[3],value:Number(trace.y[index])})))""")


def assert_measurement_plot(page, metric_option, candidate_ids):
    if page.locator("#metric").input_value() != metric_option:
        raise AssertionError("The published IC50 series is not the selected Plot metric.")
    expect(page.locator("#axisContext")).to_contain_text(IC50_METRIC)
    expect(page.locator("#axisContext")).to_contain_text("ng/mL")
    expect(page.locator("#plot .point")).to_have_count(2, timeout=30000)
    points = plot_points(page)
    values = {point["candidate_id"]: point["value"] for point in points}
    expected = {candidate_ids["C098"]: IC50_VALUES["C098"],
                candidate_ids["C099"]: IC50_VALUES["C099"]}
    if values != expected:
        raise AssertionError(f"Plotted IC50 values differ from the imported reference records: {values}")
    expect(page.locator("#plotInfo")).to_contain_text("2 summary values")
    return points, values


def select_plot_candidate(page, candidate_id):
    points = plot_points(page)
    index = next(i for i, point in enumerate(points) if point["candidate_id"] == candidate_id)
    marker = page.locator("#plot .point").nth(index)
    bounds = marker.bounding_box()
    if not bounds:
        raise AssertionError("The selected measured candidate is not visible in Plots.")
    page.mouse.click(bounds["x"] + bounds["width"] / 2, bounds["y"] + bounds["height"] / 2)
    return points[index]


def export_assay_csv(page, pid, destination, setup):
    destination = Path(destination)
    expect(page.locator("#exportDataCsv")).to_be_enabled()
    open_project_menu(page, "exportDataCsv")
    choose_file(pid, destination)
    expect(page.locator("#status")).to_contain_text("Project results saved as CSV", timeout=30000)
    raw = destination.read_bytes()
    if not raw.startswith(b"\xef\xbb\xbf"):
        raise AssertionError("The exported results CSV is missing its UTF-8 BOM.")
    with destination.open("r", newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    records = [row for row in rows if row["Metric"] == IC50_METRIC]
    observations = [row for row in records if row["Record type"] == "Observation"]
    summaries = [row for row in records if row["Record type"] == "Summary"]
    if len(records) != 4 or len(observations) != 2 or len(summaries) != 2:
        raise AssertionError(f"The results CSV should contain two measured records and two reported summaries: {len(records)}")

    expected = setup["measurement_series"]
    candidate_labels = {key: ENTRIES[key]["candidate"] for key in ENTRIES}
    candidate_ids = setup["candidate_ids"]
    expected_values = expected["values"]
    checked = []
    for record_type, group in (("Observation", observations), ("Summary", summaries)):
        by_candidate = {row["Candidate"]: row for row in group}
        if set(by_candidate) != set(candidate_labels.values()):
            raise AssertionError(f"The {record_type} export changed candidate identity: {sorted(by_candidate)}")
        for key, label in candidate_labels.items():
            row = by_candidate[label]
            if (row["Candidate ID"] != candidate_ids[label]
                    or float(row["Value"]) != expected_values[label]
                    or row["Unit"] != expected["unit"]
                    or row["Data kind"] != expected["kind"]
                    or row["Statistic"] != expected["statistic"]
                    or row["Conditions"] != expected["conditions"]
                    or row["Source"] != expected["source"]
                    or row["n"] != str(expected["n"])
                    or row["Error type"] or row["Error"] or row["SD"] or row["SEM"]
                    or row["Event time"] or row["Replicate set"]):
                raise AssertionError(f"The {record_type} CSV row lost measured context or value for {label}: {row}")
            if record_type == "Observation":
                if (row["Summary origin"] or row["Sample"] != expected["sample"]
                        or row["Source file"] != MEASUREMENTS.name
                        or row["Source file SHA-256"] != setup["measurement_file"]["sha256"]
                        or row["Source row"] != str(expected["source_rows"][label])
                        or not row["Imported at"]):
                    raise AssertionError(f"The observation CSV row lost its sample or file provenance for {label}: {row}")
            elif (row["Summary origin"] != "Reported" or row["Sample"]
                  or row["Source file"] or row["Source file SHA-256"] or row["Source row"]):
                raise AssertionError(f"The reported-summary CSV row has unexpected provenance for {label}: {row}")
            checked.append({field: row[field] for field in (
                "Record type", "Candidate", "Candidate ID", "Metric", "Value", "Unit", "Data kind",
                "Summary origin", "Statistic", "Sample", "Conditions", "Source", "Error type",
                "Error", "SD", "SEM", "n", "Event time", "Replicate set", "Source file",
                "Source row", "Source file SHA-256")})
    return raw, {"sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw),
                 "bom": True, "record_count": len(records), "validated_records": checked}


def export_plot_png(page, pid, destination):
    destination = Path(destination)
    page.locator("#exportPlot").click()
    choose_file(pid, destination)
    expect(page.locator("#status")).to_contain_text("Plot image saved", timeout=30000)
    raw = destination.read_bytes()
    if not raw.startswith(b"\x89PNG\r\n\x1a\n") or len(raw) < 24:
        raise AssertionError("The exported assay plot is not a valid PNG.")
    dimensions = struct.unpack(">II", raw[16:24])
    if dimensions != (1920, 1200):
        raise AssertionError(f"The exported assay plot has unexpected dimensions: {dimensions}")
    return {"sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw),
            "format": "PNG", "dimensions": list(dimensions)}


def export_sequence_svg(page, pid, destination):
    destination = Path(destination)
    expect(page.locator("#exportSequence")).to_be_enabled()
    state = page.evaluate("""() => ({unique:alignment.unique,columns:alignment.columns,
      query:detail.seq,reference:reference.seq,position:view.position,window:view.alignmentWindow})""")
    if not state["unique"] or state["position"] != 27:
        raise AssertionError(f"The exported sequence comparison is not the selected unique CDR1 alignment: {state}")
    page.locator("#exportSequence").click()
    choose_file(pid, destination)
    expect(page.locator("#status")).to_contain_text("Sequence SVG saved", timeout=30000)
    raw = destination.read_bytes()
    root = ET.fromstring(raw)
    if root.tag != "{http://www.w3.org/2000/svg}svg" or not root.get("viewBox"):
        raise AssertionError("The saved sequence comparison is not a usable SVG.")
    svg_text = " ".join(root.itertext())
    expected_labels = (ENTRIES["C099"]["candidate"] + " / Heavy chain",
                       ENTRIES["C098"]["candidate"] + " / Heavy chain")
    if (not all(label in svg_text for label in expected_labels)
            or "Selected query position · 27" not in svg_text):
        raise AssertionError("The sequence SVG lost candidate identity or the selected residue context.")
    index = next((i for i, (query, _reference) in enumerate(state["columns"])
                  if query == state["position"]), None)
    if index is None:
        raise AssertionError("The selected residue is absent from the displayed alignment columns.")
    start = state["window"] if state["window"] is not None else (index // 24) * 24
    visible = state["columns"][start:start + 24]
    expected_rows = [
        "".join("–" if query is None else state["query"][query - 1]
                for query, _reference in visible),
        "".join("–" if reference_position is None else state["reference"][reference_position - 1]
                for _query, reference_position in visible),
    ]
    letter_rows = {}
    for item in root.iter():
        if item.tag.endswith("}text") and item.attrib.get("font-size") == "15":
            letter_rows.setdefault(float(item.attrib["y"]), []).append(
                (float(item.attrib["x"]), item.text or ""))
    actual_rows = ["".join(text for _x, text in sorted(row))
                   for _y, row in sorted(letter_rows.items())]
    if actual_rows != expected_rows:
        raise AssertionError("The exported SVG letters do not match the displayed alignment columns.")
    return {"sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw), "format": "SVG",
            "view_box": root.get("viewBox"), "candidate_labels": list(expected_labels),
            "selected_query_position": state["position"], "visible_alignment_matches": True}


def export_structure_png(page, pid, destination):
    destination = Path(destination)
    expect(page.locator("#exportStructure")).to_be_enabled()
    page.locator("#exportStructure").click()
    choose_file(pid, destination)
    expect(page.locator("#status")).to_contain_text("Structure image saved", timeout=30000)
    raw = destination.read_bytes()
    if not raw.startswith(b"\x89PNG\r\n\x1a\n") or len(raw) < 24:
        raise AssertionError("The exported structure image is not a valid PNG.")
    dimensions = struct.unpack(">II", raw[16:24])
    if min(dimensions) <= 0:
        raise AssertionError(f"The exported structure image has invalid dimensions: {dimensions}")
    return {"sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw),
            "format": "PNG", "dimensions": list(dimensions)}


def run_workflow(path, output_dir, executable, setup, export_root, *, evidence=False):
    output_dir = Path(output_dir).resolve()
    screenshots = []
    c098 = ENTRIES["C098"]["candidate"]
    c099 = ENTRIES["C099"]["candidate"]
    c098_id = setup["candidate_ids"][c098]
    c099_id = setup["candidate_ids"][c099]
    c098_heavy = setup["component_ids"][f"{c098} / Heavy chain"]
    c099_heavy = setup["component_ids"][f"{c099} / Heavy chain"]
    c098_structure = setup["structure_ids"][f"{c098} / Heavy chain"]
    c099_structure = setup["structure_ids"][f"{c099} / Heavy chain"]
    interaction = {}
    reopened_plot = {}
    export_evidence = {}
    project_note = ("C098/C099 are related public samples with seven heavy-chain differences. "
                    "F27I is not an isolated single-mutant causal comparison.")
    measurement_option = None
    csv_before_raw = None
    def screenshot(page, filename):
        if evidence:
            output_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(output_dir / filename))
            screenshots.append(filename)

    def exercise(page, pid):
        nonlocal measurement_option, csv_before_raw
        expect(page.locator("#tree .candidate")).to_have_count(2, timeout=30000)
        page.locator(f'#tree .part[data-key="{c098_heavy}"]').click()
        expect(page.locator("#identity")).to_contain_text("C098 · 1.3 months / Heavy chain")
        measurement_option = page.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value",
            IC50_METRIC)
        if not measurement_option:
            raise AssertionError("The published neutralization measurements are missing from Plots.")
        page.locator("#metric").select_option(measurement_option)
        _points, values = assert_measurement_plot(page, measurement_option,
                                                  {"C098": c098_id, "C099": c099_id})
        selected = select_plot_candidate(page, c099_id)
        expect(page.locator("#identity")).to_contain_text("C099 · 6.2 months / Heavy chain")
        expect(page.locator(f'#tree .candidate[data-key="{c099_id}"]')).to_have_attribute("data-selected", "true")
        interaction.update({"plot_metric": IC50_METRIC, "plot_unit": "ng/mL",
                            "plot_values": {"C098": values[c098_id], "C099": values[c099_id]},
                            "selected_from_plot": "C099 · 6.2 months / Heavy chain",
                            "selected_plot_value": selected["value"]})
        csv_before_raw, export_evidence["csv_before_reopen"] = export_assay_csv(
            page, pid, export_root / "results-before-reopen.csv", setup)
        screenshot(page, "neutralization-plot-selected-c099.png")

        page.locator(f'#tree .part[data-key="{c099_heavy}"]').click()
        expect(page.locator("#identity")).to_contain_text("C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c099_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3H.cif · Experimental · Chain H")
        expect(page.locator("#coordinate")).to_have_text("Chain H · sequence 1 · no observed coordinates")
        page.locator("#pos").fill("27")
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")
        expect(page.locator("#numberingToggle")).to_be_visible(timeout=30000)
        page.locator("#numberingToggle").click()
        region = page.locator('#numberingPanel select[aria-label="Numbered region"]')
        expect(region).to_be_visible(timeout=30000)
        region.select_option("CDR1")
        mutation = page.locator('#sequenceBody .base[data-base="27"]')
        expect(mutation).to_have_text("I", timeout=30000)
        mutation.click()
        expect(page.locator("#numberedPosition")).to_have_text("IMGT 28 · CDR1 · sequence 27")
        expect(page.locator("#activeContext")).to_contain_text("I 27")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")
        page.locator("#focusResidue").click()

        page.locator("#pos").fill("230")
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text("Chain H · sequence 230 · no observed coordinates")
        expect(page.locator("#focusResidue")).to_be_disabled()
        page.locator("#pos").fill("27")
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")

        page.locator("#reference").select_option(c098_heavy)
        page.get_by_role("button", name="Align sequences", exact=True).click()
        expect(page.locator("#sequenceBody")).to_contain_text("223/230 paired columns · 0 gap columns")
        expect(page.locator("#sequenceBody")).to_contain_text("Query 27 I → reference 27 F")
        screenshot(page, "aligned-f27i.png")
        page.get_by_role("button", name="Inspect aligned reference", exact=True).click()
        expect(page.locator("#identity")).to_contain_text("C098 · 1.3 months / Heavy chain")
        expect(page.locator("#referenceScope")).to_have_text("Reference coordinates for C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c098_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3G.cif · Experimental · Chain H")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")
        expect(page.locator("#sequenceBody")).to_contain_text("F")
        expect(page.locator("#activeContext")).to_contain_text("F 27")
        assert page.locator("#molecule canvas").count() > 0
        page.locator("#focusResidue").click()
        interaction.update({"variant": "C099", "reference": "C098", "mutation": "F27I_HC",
                            "product_numbering": "IMGT 28 · CDR1 · sequence 27",
                            "reference_structure": "7N3G Chain H", "reference_author_residue": 27,
                            "variant_structure_before_reference": "7N3H Chain H",
                            "unobserved_variant_positions_have_no_coordinates": [1, 230],
                            "reference_context_visible": True, "structure_canvas_rendered": True})

        page.get_by_role("button", name="Return to aligned candidate", exact=True).click()
        expect(page.locator("#identity")).to_contain_text("C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c099_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3H.cif · Experimental · Chain H")
        expect(page.locator("#pos")).to_have_value("27")
        expect(page.locator("#sequenceBody")).to_contain_text("Query 27 I → reference 27 F")
        returned_points = plot_points(page)
        returned_values = {point["candidate_id"]: point["value"] for point in returned_points}
        if returned_values != {c098_id: IC50_VALUES["C098"], c099_id: IC50_VALUES["C099"]}:
            raise AssertionError("Returning from the reference structure changed the assay plot values.")
        assert_measurement_plot(page, measurement_option, {"C098": c098_id, "C099": c099_id})
        expect(page.locator(f'#tree .candidate[data-key="{c099_id}"]'))\
            .to_have_attribute("data-selected", "true")
        interaction["plot_values_after_structure_return"] = {
            "C098": returned_values[c098_id], "C099": returned_values[c099_id]}
        page.get_by_role("button", name="Inspect aligned reference", exact=True).click()
        expect(page.locator("#referenceScope")).to_contain_text("Reference coordinates for C099")
        open_project_menu(page, "note")
        page.locator("#noteText").fill(project_note)
        page.locator("#saveNote").click()
        expect(page.locator("#status")).to_contain_text("Project note saved.")
        page.get_by_role("button", name="Maximize Structures").click()
        expect(page.locator("#sequences")).to_be_hidden()
        expect(page.locator("#plots")).to_be_hidden()
        page.wait_for_function(
            """async note => {
                const {state} = await window.pywebview.api.current();
                return state.presentation?.maximizedPane === 'structures' && state.note === note;
            }""",
            arg=project_note,
        )
        interaction["project_note_before_restart"] = True
        interaction["maximized_pane_before_restart"] = "structures"

    source = run(path, output_dir, False, executable, exercise, window_size=(1360, 900))

    def resume(page, pid):
        expect(page.locator("#referenceScope")).to_have_text("Reference coordinates for C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c098_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3G.cif · Experimental · Chain H")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")
        assert page.locator("#molecule canvas").count() > 0
        expect(page.locator("#sequences")).to_be_hidden()
        expect(page.locator("#plots")).to_be_hidden()
        expect(page.locator("#structures .pane-focus")).to_have_attribute(
            "aria-label", "Restore Structures")
        resumed_state = page.evaluate("async()=>{const data=await window.pywebview.api.current();return data.state}")
        if resumed_state.get("presentation", {}).get("maximizedPane") != "structures":
            raise AssertionError("The Structures pane maximum state did not survive process restart.")
        open_project_menu(page, "note")
        expect(page.locator("#noteText")).to_have_value(project_note)
        page.locator("#noteDialog .close").click()
        reopened_plot["layout_and_note_after_process_restart"] = {
            "maximized_pane": "structures", "sequences_hidden": True,
            "plots_hidden": True, "project_note_restored": True}
        screenshot(page, "reopened-c098-reference-7n3g.png")
        page.get_by_role("button", name="Restore Structures").click()
        expect(page.locator("#identity")).to_contain_text("C098 · 1.3 months / Heavy chain", timeout=30000)
        expect(page.locator("#pos")).to_have_value("27")
        expect(page.locator("#activeContext")).to_contain_text("F 27")
        _points, resumed_values = assert_measurement_plot(
            page, measurement_option, {"C098": c098_id, "C099": c099_id})
        reopened_plot["values_after_process_restart"] = {
            "C098": resumed_values[c098_id], "C099": resumed_values[c099_id]}
        page.get_by_role("button", name="Return to aligned candidate", exact=True).click()
        expect(page.locator("#identity")).to_contain_text("C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c099_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3H.cif · Experimental · Chain H")
        expect(page.locator("#pos")).to_have_value("27")
        expect(page.locator(f'#tree .candidate[data-key="{c099_id}"]'))\
            .to_have_attribute("data-selected", "true")
        _points, returned_values = assert_measurement_plot(
            page, measurement_option, {"C098": c098_id, "C099": c099_id})
        reopened_plot["values_after_return_to_candidate"] = {
            "C098": returned_values[c098_id], "C099": returned_values[c099_id]}
        after_raw, export_evidence["csv_after_reopen"] = export_assay_csv(
            page, pid, export_root / "results-after-reopen.csv", setup)
        if csv_before_raw is None or csv_before_raw != after_raw:
            raise AssertionError("Results CSV bytes changed after closing and reopening the project.")
        export_evidence["csv_exactly_matches_after_reopen"] = True
        export_evidence["plot_png_after_reopen"] = export_plot_png(
            page, pid, export_root / "neutralization-plot-after-reopen.png")
        export_evidence["sequence_svg_after_reopen"] = export_sequence_svg(
            page, pid, export_root / "sequence-comparison-after-reopen.svg")
        export_evidence["structure_png_after_reopen"] = export_structure_png(
            page, pid, export_root / "structure-after-reopen.png")
        screenshot(page, "neutralization-plot-after-reopen.png")

    restarted = run(path, output_dir, True, executable, resume, window_size=(1360, 900))
    interaction["measurement_plot"] = {
        "metric": IC50_METRIC, "unit": "ng/mL",
        "values": {"C098": IC50_VALUES["C098"], "C099": IC50_VALUES["C099"]},
        "selected_candidate_from_plot": "C099 · 6.2 months / Heavy chain",
    }
    return {"source_gui": source, "restart_gui": restarted, "interactive_checks": interaction,
            "reopened_plot": reopened_plot,
            "exports": export_evidence,
            "screenshots": screenshots}


def verify(output, executable=None, public_data=None, *, evidence=False):
    output = Path(output)
    check_replay_space(output.parent)
    output.parent.mkdir(parents=True, exist_ok=True)
    if not output.parent.is_dir():
        raise FileNotFoundError(output.parent)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-maturation-pair-") as temp:
        root = Path(temp)
        source_dir = root / "sources"
        source_dir.mkdir()
        results = {}
        for name, binary in (("source", None), ("package", executable)):
            if name == "package" and binary is None:
                continue
            database = root / f"{name}.ais"
            setup = build_project(database, source_dir, public_data)
            with tempfile.TemporaryDirectory(dir=root, prefix="exports-") as exports:
                results[name] = run_workflow(
                    database, output.parent / name, binary, setup, Path(exports), evidence=evidence)
        record = {
            "study": ARTICLE,
            "source_data_license": "CC0 1.0 for PDB archive data",
            "sources": {
                "article": "https://doi.org/10.1016/j.immuni.2021.07.008",
                "stanford_covdb": "https://covdb.stanford.edu/search-drdb/?host=human&position=S%3A446",
                "PDB": setup["pdb_entries"],
                "example_file": {"path": "examples/public-maturation-pair.csv",
                                 "sha256": setup["example_sha256"]},
                "measurement_file": setup["measurement_file"],
            },
            "measurement_series": setup["measurement_series"],
            "derived": {"heavy_chain_alignment": setup["heavy_chain_alignment"],
                        "selected_mutation": setup["selected_mutation"]},
            "runs": results,
            "acceptance_boundary": {
                "partially_verified": [
                    "Q5/R-08/R-27: selecting the C099 Plot point selects the same candidate in the Antibodies pane; values and unit remain visible through the sequence and structure workflow",
                    "Q3/Q7/R-18: two public reference-measured IC50 means import and plot with their candidate identities and ng/mL units; no raw curve is present",
                    "R-17: imported values retain Reference measured classification, conditions, source, summary statistic and n; unreported errors, replicate set and event time stay empty",
                    "R-09: the saved reference context and return-to-candidate action were available after process restart; only this observed state was tested",
                    "R-25/AC-06: the related C098/C099 mutation maps to distinct deposited structures and the reference structure can be inspected; this is not an engineered mutant-versus-wild-type acceptance case",
                    "AC-17: selected metric, reference context, candidate return, two values, Structures-pane maximization and project note were checked after process restart in this public-data scenario",
                    "V-09: this pair's sequence 27, IMGT 28/CDR1, author H:27 and observed-coordinate mapping were checked",
                    "V-17: the source GUI reflects one Plot-point selection in the Antibodies pane while keeping the two plotted candidates distinct",
                ],
                "not_claimed": [
                    "complete bidirectional R-08 selection behavior, full R-15 antibody-table acceptance, or complete AC-06/AC-17/V-09/V-17 coverage",
                    "C099 is a clonally related naturally matured antibody, not an engineered single F27I mutant",
                    "the sequence/structure comparison does not establish the isolated causal effect of F27I",
                    "raw dose-response curves, individual replicates, error values, or mismatched-condition behavior",
                    "packaged distribution replay unless an executable was explicitly supplied",
                    "the software is complete across all R, AC or V requirements",
                ],
            },
        }
        output.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path, help="Also run the current Windows distribution.")
    parser.add_argument("--public-data", type=Path, help="Use a directory containing 7N3G.cif and 7N3H.cif.")
    parser.add_argument("--evidence", action="store_true", help="Keep GUI evidence screenshots on success.")
    args = parser.parse_args()
    verify(args.output, args.executable, args.public_data, evidence=args.evidence)
