"""Replay locally downloaded GDPa1 antibodies through the Windows GUI.

The measured CSV and RCSB mmCIF files are supplied by the caller and are never
downloaded or copied into the application distribution by this script.
"""
import argparse
import csv
import hashlib
import io
import json
import math
import re
import struct
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

from Bio import SeqIO
from Bio.Data.PDBData import protein_letters_3to1
from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from Bio.Seq import Seq
from Bio.SeqFeature import FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord
from openpyxl import load_workbook
from playwright.sync_api import expect

from desktop_replay import ROOT, run
from file_replay import choose_file
from antibody_insight import imports, project, structures


DATASET = "GDPa1_v1.2_20250814.csv"
DATA_URL = "https://github.com/ginkgobioworks/abdev-benchmark/blob/main/data/GDPa1_v1.2_20250814.csv"
RAW_DATA_URL = "https://raw.githubusercontent.com/ginkgobioworks/abdev-benchmark/main/data/GDPa1_v1.2_20250814.csv"
RCSB_URL = "https://files.rcsb.org/download/"
CASES = {
    "adalimumab": ("GDPa1-005", "4NYL"),
    "bevacizumab": ("GDPa1-023", "7V5N"),
    "cetuximab": ("GDPa1-044", "5I76"),
    "omalizumab": ("GDPa1-159", "4X7T"),
    "ranibizumab": ("GDPa1-188", "1CZ8"),
    "rituximab": ("GDPa1-194", "4KAQ"),
    "tocilizumab": ("GDPa1-226", "8J6F"),
    "trastuzumab": ("GDPa1-230", "1N8Z"),
    "ustekinumab": ("GDPa1-235", "3HMW"),
}
MEASUREMENTS = (("Titer", "mg/L"), ("SEC %Monomer", "%"), ("HIC", "min"))
METHOD_URL = "https://doi.org/10.1080/19420862.2025.2593055"
MEASUREMENT_CONDITIONS = {
    "Titer": ("Valita Titer kit (VAL013) on clarified supernatant, diluted in fresh cell-culture medium; "
              "5 min incubation followed by fluorescence-polarization measurement. The source describes "
              "HEK Expi293F production for the 246-IgG dataset, but this CSV does not identify a "
              "candidate-specific production batch, physical sample, or replicate."),
    "SEC %Monomer": ("10 µg at 0.25 mg/mL; XBridge Premier Protein SEC; 0.36 mL/min; "
                      "200 mM sodium phosphate, pH 7.0; UV 280 nm; after Protein A purification."),
    "HIC": ("2.5 µg at 0.25 mg/mL; Proteomix Butyl-NP5; 1.8 M ammonium sulfate/0.1 M sodium phosphate, "
            "pH 6.5 to 0.1 M sodium phosphate, pH 6.5; linear 4.5 min gradient; 1.5 mL/min; UV 280 nm. "
            "Non-eluters at 4.5 min are censored at the gradient end."),
}


def genbank_features(candidate, label, dna, protein, row_id):
    coding = dna[9:]
    if len(coding) % 3 or str(Seq(coding).translate(table=1)) != protein + "*":
        raise AssertionError(f"{candidate} {label} CDS does not translate exactly to its source protein.")
    record = SeqRecord(Seq(dna), id=f"{row_id}_{label.replace(' ', '_')}",
                       name=f"{row_id}_{label[:3]}", description="CDS boundary derived from GDPa1 DNA/protein pair")
    record.annotations["molecule_type"] = "DNA"
    note = (f"Derived CDS: source bases 10-{len(dna)} including the terminal stop; translation matches "
            f"GDPa1 {row_id} {label.lower()} protein sequence exactly. Source {DATA_URL}")
    record.features = [SeqFeature(FeatureLocation(9, len(dna), strand=1), type="CDS", qualifiers={
        "label": [label], "codon_start": ["1"], "transl_table": ["1"],
        "translation": [protein], "note": [note],
    })]
    output = io.StringIO()
    SeqIO.write(record, output, "genbank")
    parsed = imports.annotated(output.getvalue().encode("ascii"), ".gb", record.id)
    if len(parsed) != 1 or not parsed[0]["features"][0].get("coding"):
        raise AssertionError(f"Could not verify generated CDS annotation for {candidate} {label}.")
    return parsed[0]["features"]


def independent_mapping_check(cif, author_chain, component_sequence, mapping, coverage):
    """Check importer coordinates against deposited mmCIF polymer and author tables."""
    data = MMCIF2Dict(str(cif))
    atom_fields = ("group_PDB", "label_asym_id", "label_entity_id", "label_seq_id", "auth_asym_id", "occupancy")
    atom_columns = [data.get("_atom_site." + field, []) for field in atom_fields]
    if len({len(column) for column in atom_columns}) != 1:
        raise AssertionError("RCSB atom-site table is incomplete.")
    labels = {(label, entity) for group, label, entity, number, author, occupancy
              in zip(*atom_columns, strict=True) if group == "ATOM" and author == author_chain}
    if len(labels) != 1:
        raise AssertionError(f"Expected one deposited label chain for author chain {author_chain}: {labels}")
    label, entity = next(iter(labels))

    polymers = {}
    for owner, number, monomer in zip(data["_entity_poly_seq.entity_id"], data["_entity_poly_seq.num"],
                                      data["_entity_poly_seq.mon_id"], strict=True):
        if owner == entity:
            polymers[int(number)] = monomer
    polymer = "".join(protein_letters_3to1.get(polymers.get(i), "?") for i in range(1, len(polymers) + 1))
    start, end = coverage
    if not polymer or "?" in polymer or component_sequence[start-1:end] != polymer:
        raise AssertionError("Deposited polymer is not an exact substring at the reported full-chain bounds.")

    scheme_fields = ("pdb_strand_id", "seq_id", "auth_seq_num", "pdb_ins_code")
    scheme_columns = [data.get("_pdbx_poly_seq_scheme." + field, []) for field in scheme_fields]
    if len({len(column) for column in scheme_columns}) != 1:
        raise AssertionError("PDB polymer-to-author scheme is incomplete.")
    scheme = {}
    for chain, index, number, insertion in zip(*scheme_columns, strict=True):
        if chain == author_chain and index.isdigit() and number.lstrip("-").isdigit():
            scheme[int(index)] = [int(number), "" if insertion in (".", "?") else insertion]
    observed = set()
    for group, atom_label, owner, index, author, occupancy in zip(*atom_columns, strict=True):
        if (group == "ATOM" and atom_label == label and owner == entity and author == author_chain
                and index.isdigit() and float(occupancy) > 0):
            observed.add(int(index))
    for position, key in enumerate(mapping, 1):
        if position < start or position > end:
            if key is not None:
                raise AssertionError("A structure residue was assigned outside the deposited construct.")
            continue
        polymer_position = position - start + 1
        expected = scheme.get(polymer_position) if polymer_position in observed else None
        if key != expected:
            raise AssertionError((author_chain, position, key, expected))
    return {"author_chain": author_chain, "label_chain": label, "entity": entity,
            "coverage": coverage, "polymer_length": len(polymer),
            "observed_positions": len(observed), "mapping_matches_author_scheme": True}


def build_project(path, data_dir):
    csv_path = data_dir / DATASET
    raw_csv = csv_path.read_bytes()
    dataset_sha = hashlib.sha256(raw_csv).hexdigest()
    rows = {row["antibody_name"].casefold(): row for row in csv.DictReader(io.StringIO(raw_csv.decode("utf-8-sig")))
            if row["antibody_name"].casefold() in CASES}
    if set(rows) != set(CASES):
        raise AssertionError("GDPa1 CSV is missing one or more named antibody rows.")

    records = []
    candidate_ids, component_ids = {}, {}
    structure_evidence = []
    unmapped_structure_evidence = []
    project.create_project(path)
    for candidate, (row_id, pdb) in CASES.items():
        row = rows[candidate]
        if row["antibody_id"] != row_id:
            raise AssertionError(f"Unexpected GDPa1 row identifier for {candidate}.")
        for label, protein_column, dna_column in (
                ("Heavy chain", "hc_protein_sequence", "hc_dna_sequence"),
                ("Light chain", "lc_protein_sequence", "lc_dna_sequence")):
            protein = row[protein_column].rstrip("*")
            dna = row[dna_column].upper()
            features = genbank_features(candidate, label, dna, protein, row_id)
            # Place protein first so plot selection opens the structurally mapped chain.
            records.append(imports.record(candidate, label, "AA", protein))
            records.append(imports.record(candidate, label + " DNA", "DNA", dna, features=features))

    sequence_packet = {"mode": "sequence", "records": records, "filename": csv_path.name,
                       "sha": dataset_sha, "raw": raw_csv}
    project.commit(path, sequence_packet)

    measurement_path = path.parent / "gdpa1-reported-measurements.tsv"
    with measurement_path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, imports.MEASUREMENT_COLUMNS, delimiter="\t")
        writer.writeheader()
        for candidate, (row_id, _pdb) in CASES.items():
            row = rows[candidate]
            for metric, unit in MEASUREMENTS:
                if metric == "HIC" and float(row[metric]) >= 4.5:
                    raise AssertionError(f"{candidate} HIC is censored at the 4.5 min gradient endpoint.")
                writer.writerow({"candidate": candidate, "metric": metric, "value": row[metric], "unit": unit,
                    "kind": "Reference measured", "sample": "", "conditions": MEASUREMENT_CONDITIONS[metric],
                    "source": f"{DATA_URL}; methods: {METHOD_URL}",
                    "event_time": "", "replicate_set": "", "statistic": "Reported", "error_type": "", "error": "", "n": ""})
    project.commit(path, imports.parse_file(measurement_path))
    measurement_path.unlink()

    summary = project.summary(path)
    candidate_ids = {row["label"]: row["id"] for row in summary["candidates"]}
    component_ids = {(candidate_label[row["candidate"]], row["label"]): row["id"]
                     for row in summary["components"]
                     for candidate_label in [{value: key for key, value in candidate_ids.items()}]}
    for candidate, (_row_id, pdb) in CASES.items():
        cif = data_dir / f"{pdb}.cif"
        cif_sha = hashlib.sha256(cif.read_bytes()).hexdigest()
        for label in ("Heavy chain", "Light chain"):
            component = project.component_detail(path, component_ids[(candidate, label)])
            packet = structures.preview(cif, component)
            if not packet["mappings"]:
                unmapped_structure_evidence.append({"candidate": candidate, "component": label, "pdb": pdb,
                    "coordinate_url": RCSB_URL + f"{pdb}.cif", "exact_chain_mapping": False,
                    "reason": "No deposited polymer chain is an exact substring of the registered sequence."})
                continue
            chain = min(packet["mappings"], key=lambda key:(-sum(value is not None for value in packet["mappings"][key]), key))
            mapping = packet["mappings"][chain]
            coverage = packet["coverage"][chain]
            independent = independent_mapping_check(cif, chain, component["seq"], mapping, coverage)
            structures.save(path, packet, chain, "Experimental")
            structure = project.component_detail(path, component["id"])["structures"][-1]
            with project.connection(path) as db:
                saved_mapping = json.loads(db.execute("SELECT mapping FROM structure WHERE id=?",
                                         (structure["id"],)).fetchone()[0])["positions"]
            position = next(index for index, key in enumerate(saved_mapping, 1) if key is not None)
            structure_evidence.append({"candidate": candidate, "component": label, "pdb": pdb,
                "coordinate_url": RCSB_URL + f"{pdb}.cif", "coordinate_sha256": cif_sha,
                "structure_id": structure["id"], "sequence_position": position,
                "author_residue": saved_mapping[position-1], **independent})

    mapped_candidates = {row["candidate"] for row in structure_evidence}
    expected_mapped_candidates = set(CASES) - {"cetuximab"}
    if mapped_candidates != expected_mapped_candidates:
        raise AssertionError(f"Exact structure coverage changed: {mapped_candidates}")

    current = project.summary(path)
    observations = current["observations"]
    expected_measurement_count = len(CASES) * len(MEASUREMENTS)
    if len(observations) != expected_measurement_count or any(row["statistic"] != "Reported" or row["n"] is not None
                                    or row["error"] is not None for row in observations):
        raise AssertionError("Summary values must remain Reported with missing n/error unfilled.")
    titer_rows = [row for row in observations if row["metric"] == "Titer"]
    if (len(titer_rows) != len(CASES)
            or any(row["sample"] for row in observations)
            or any("Valita Titer kit" not in row["conditions"] for row in titer_rows)):
        raise AssertionError("Measurement context must retain the published Titer method without inventing sample IDs.")
    linked = {}
    from antibody_insight.desktop import Desktop
    desktop = Desktop(path)
    session = desktop.current()["session"]
    codon_results = {}
    for candidate, (row_id, _pdb) in CASES.items():
        dna = component_ids[(candidate, "Heavy chain DNA")]
        protein = component_ids[(candidate, "Heavy chain")]
        matches = desktop.protein_targets(session, dna, 0)
        protein_length=len(project.component_detail(path, protein)["seq"])
        if not any(match["id"] == protein and match["start"] == 1 and match["end"] == protein_length
                   for match in matches):
            raise AssertionError(f"The source CDS does not link to the exact registered heavy protein for {candidate}.")
        linked[candidate] = {"dna_component": dna, "protein_component": protein, "translation_target_exact": True}
        detail = project.component_detail(path, dna)
        feature_index = next(i for i, feature in enumerate(detail["features"])
                             if feature["type"] == "CDS" and feature.get("label") == "Heavy chain")
        from antibody_insight import codon_metrics
        calculated = codon_metrics.calculate(detail, feature_index, "human")
        codon_results[candidate] = project.commit_codon_analysis(path, dna, calculated)
    codon_values = {}
    for candidate in CASES:
        saved = codon_results[candidate]
        if saved["cai"] is None or saved["tai"] is None or saved["codon_count"] != saved["translation_length"]:
            raise AssertionError(f"GDPa1 {candidate} heavy-chain CDS did not produce complete codon indices.")
        codon_values[candidate] = {"component": saved["component"], "feature_index": saved["feature_index"],
            "host": saved["host"], "cai": saved["cai"], "tai": saved["tai"],
            "gc_percent": saved["gc_percent"], "codon_count": saved["codon_count"],
            "sequence_sha256": saved["input"]["sequence_sha256"],
            "reference_sha256": saved["reference"]["profile_sha256"]}

    values = sorted((next(c["label"] for c in current["candidates"] if c["id"] == row["candidate"]),
                     row["metric"], row["value"], row["unit"], row["source"], row["statistic"], row["n"], row["error"])
                    for row in observations)
    metric_values = {candidate: {metric: float(rows[candidate][metric]) for metric, _unit in MEASUREMENTS}
                     for candidate in CASES}
    return {"dataset": DATASET, "dataset_url": DATA_URL, "methods_url": METHOD_URL, "raw_csv_sha256": dataset_sha,
            "dataset_notice": "CC BY 4.0 with restrictions on selling, transferring, or licensing the dataset itself; source data stays local.",
            "values": [list(row) for row in values], "structures": structure_evidence,
            "unmapped_structures": unmapped_structure_evidence,
            "coding_links": linked, "candidate_ids": candidate_ids,
            "component_ids": {f"{candidate} / {label}": value for (candidate, label), value in component_ids.items()},
            "codon_metrics": codon_values, "metric_values": metric_values,
            "measurement_count": len(observations), "study_method_conditions_recorded": True,
            "candidate_specific_conditions_reported": False,
            "replicates_errors_n_reported": False,
            "hic_censored_values_at_4_5_min_excluded": True,
            "unmodified_source_csv_stored_in_project": True}


def select_plot_candidate(page, candidate_id):
    page.wait_for_function("""candidateId => {
      const traces=document.querySelector("#plot")?.data||[];
      return traces.some(trace=>Array.isArray(trace.customdata)&&trace.customdata.some(values=>
        Array.isArray(values)&&(values[0]===candidateId||values[1]===candidateId)));
    }""", arg=candidate_id, timeout=30000)
    custom = page.locator("#plot").evaluate("""element => element.data.flatMap(trace=>trace.customdata||[])""")
    index = next(i for i, values in enumerate(custom)
                 if values[0] == candidate_id or len(values) > 1 and values[1] == candidate_id)
    marker = page.locator("#plot .point").nth(index)
    box = marker.bounding_box()
    if not box:
        raise AssertionError("Plot point is not visible.")
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)


def ensure_candidate_expanded(page, candidate_id):
    group = page.locator(f'#tree details.candidate[data-key="{candidate_id}"]')
    if not group.locator(".part").first.is_visible():
        summary = group.locator("summary")
        summary.focus()
        summary.press("Space")
    if not group.evaluate("element => element.open"):
        raise AssertionError(f"Candidate disclosure did not open for {candidate_id}.")
    expect(group.locator(".part").first).to_be_visible(timeout=30000)


def plot_candidate_data(page, candidate_id):
    custom = page.locator("#plot").evaluate("element => element.data[0].customdata")
    return next(values for values in custom if values[0] == candidate_id)


def png_info(path):
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError(f"Invalid PNG file: {path.name}")
    return {"file": path.name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "pixels": struct.unpack(">II", data[16:24])}


def verify_comparison_workbook(path, setup):
    book=load_workbook(path,read_only=True,data_only=True)
    try:
        if set(book.sheetnames)!={"Comparison","Candidates","Source records"}:
            raise AssertionError(f"Unexpected comparison workbook sheets: {book.sheetnames}")
        axes=list(book["Comparison"].iter_rows(values_only=True))
        if (axes[1][0:3] != ("X","HIC","min")
                or axes[2][0:3] != ("Y","SEC %Monomer","%")):
            raise AssertionError(f"Exported comparison axes or units changed: {axes[:3]}")
        candidate_sheet=book["Candidates"]
        headers=next(candidate_sheet.iter_rows(values_only=True))
        pairs={row[1]:dict(zip(headers,row))
               for row in candidate_sheet.iter_rows(min_row=2,values_only=True) if row[1]}
        if set(pairs)!=set(CASES):
            raise AssertionError(f"Comparison workbook candidate set changed: {sorted(pairs)}")
        for candidate in CASES:
            row=pairs[candidate]
            expected=setup["metric_values"][candidate]
            if (row["Candidate ID"]!=setup["candidate_ids"][candidate] or row["Included"] is not True
                    or not math.isclose(float(row["X"]),expected["HIC"],rel_tol=0,abs_tol=1e-9)
                    or not math.isclose(float(row["Y"]),expected["SEC %Monomer"],rel_tol=0,abs_tol=1e-9)):
                raise AssertionError(f"Exported pair changed for {candidate}: {row}")
        record_sheet=book["Source records"]
        record_headers=next(record_sheet.iter_rows(values_only=True))
        records={}
        for values in record_sheet.iter_rows(min_row=2,values_only=True):
            row=dict(zip(record_headers,values))
            if row["Metric"] in {"HIC","SEC %Monomer"}:
                key=(row["Axis"],row["Candidate ID"],row["Metric"])
                if key in records:
                    raise AssertionError(f"Unexpected duplicate source record in comparison export: {key}")
                records[key]=row
        expected_keys={(axis,setup["candidate_ids"][candidate],metric)
                        for candidate in CASES for axis,metric in (("X","HIC"),("Y","SEC %Monomer"))}
        if set(records)!=expected_keys:
            raise AssertionError("Comparison workbook does not retain exactly one source record per plotted axis/candidate.")
        for candidate in CASES:
            for axis,metric,unit in (("X","HIC","min"),("Y","SEC %Monomer","%")):
                row=records[(axis,setup["candidate_ids"][candidate],metric)]
                if (row["Unit"]!=unit or DATASET not in str(row["Source"])
                        or not math.isclose(float(row["Value"]),setup["metric_values"][candidate][metric],
                                            rel_tol=0,abs_tol=1e-9)):
                    raise AssertionError(f"Comparison workbook lost value/source provenance: {candidate} {metric}")
    finally:
        book.close()
    return {"file":path.name,"bytes":path.stat().st_size,
            "sha256":hashlib.sha256(path.read_bytes()).hexdigest(),
            "candidate_pairs":len(pairs),"source_records":len(records),
            "axis_values_and_provenance_match_project":True}


def run_workflow(path, output_dir, executable, setup):
    output_dir.mkdir(parents=True, exist_ok=True)
    plot_png = output_dir / "titer-comparison.png"
    codon_plot_png = output_dir / "titer-versus-cai.png"
    sec_hic_plot_png = output_dir / "sec-versus-hic.png"
    structure_png = output_dir / "trastuzumab-heavy-chain-structure.png"
    fasta_path = output_dir / "trastuzumab-heavy-chain.fasta"
    comparison_xlsx = output_dir / "sec-versus-hic-comparison.xlsx"
    sequence_svg = output_dir / "trastuzumab-bevacizumab-heavy-chain-comparison.svg"
    results_path = output_dir / "GDPa1 calculated results.csv"
    trastuzumab_id = setup["candidate_ids"]["trastuzumab"]
    heavy = setup["component_ids"]["trastuzumab / Heavy chain"]
    heavy_dna = setup["component_ids"]["trastuzumab / Heavy chain DNA"]
    bevacizumab_heavy = setup["component_ids"]["bevacizumab / Heavy chain"]
    expected_coordinate = next(r for r in setup["structures"]
                               if r["candidate"] == "trastuzumab" and r["component"] == "Heavy chain")
    expected_context_coordinate = next(r for r in setup["structures"]
                                       if r["candidate"] == "trastuzumab" and r["component"] == "Light chain")
    reference_coordinate = next(r for r in setup["structures"]
                                if r["candidate"] == "bevacizumab" and r["component"] == "Heavy chain")
    reference_context_coordinate = next(r for r in setup["structures"]
                                       if r["candidate"] == "bevacizumab" and r["component"] == "Light chain")
    if (expected_coordinate["coordinate_sha256"] != expected_context_coordinate["coordinate_sha256"]
            or reference_coordinate["coordinate_sha256"] != reference_context_coordinate["coordinate_sha256"]
            or expected_coordinate["pdb"] != expected_context_coordinate["pdb"]
            or reference_coordinate["pdb"] != reference_context_coordinate["pdb"]):
        raise AssertionError("Heavy/light context checks require the same deposited coordinate file.")
    if (expected_coordinate["author_chain"] == expected_context_coordinate["author_chain"]
            or reference_coordinate["author_chain"] == reference_context_coordinate["author_chain"]):
        raise AssertionError("The mapped light chain must be distinct from the mapped heavy chain.")
    position = 53
    expected_residue = project.component_detail(path, heavy)["seq"][position-1]
    expected_author = None
    with project.connection(path) as db:
        structure = db.execute("SELECT mapping FROM structure WHERE id=?",(expected_coordinate["structure_id"],)).fetchone()
        expected_author = json.loads(structure["mapping"])["positions"][position-1]
    if expected_author is None:
        raise AssertionError("The selected full-chain position has no deposited coordinates.")
    expected_label = (f"Chain {expected_coordinate['author_chain']} · {expected_author[0]}{expected_author[1]} · "
                      f"sequence {position}")
    with project.connection(path) as db:
        reference_mapping = json.loads(db.execute("SELECT mapping FROM structure WHERE id=?",
                                   (reference_coordinate["structure_id"],)).fetchone()[0])["positions"]
        trastuzumab_mapping = json.loads(db.execute("SELECT mapping FROM structure WHERE id=?",
                                    (expected_coordinate["structure_id"],)).fetchone()[0])["positions"]
    numbered_position = 70
    reference_author = reference_mapping[numbered_position-1]
    numbered_author = trastuzumab_mapping[numbered_position-1]
    if reference_author is None or numbered_author is None:
        raise AssertionError("The compared IMGT 58 residues must both have deposited coordinates.")
    reference_label = (f"Chain {reference_coordinate['author_chain']} · {reference_author[0]}{reference_author[1]} · "
                       f"sequence {numbered_position}")
    numbered_label = (f"Chain {expected_coordinate['author_chain']} · {numbered_author[0]}{numbered_author[1]} · "
                      f"sequence {numbered_position}")
    scatter_lineage = {}
    measurement_scatter_lineage = {}
    context_sap_values = {}
    research_exports = {}

    def calculate_light_context(page, candidate, chain, target_chain):
        option = page.locator(f'#sapContext option[value="{chain}"]')
        expect(option).to_have_count(1, timeout=30000)
        page.locator("#sapContext").select_option(chain)
        expect(page.locator("#sapContext")).to_have_value(chain)
        page.locator("#calculateSAP").click()
        expect(page.locator("#sapStatus")).to_contain_text(
            f"Calculated and saved static SAP · context {chain}", timeout=60000)
        result = page.evaluate("""() => ({value:activeStructureSAP.value, metric:activeStructureSAP.metric,
          target:activeStructureSAP.target_chain, context:activeStructureSAP.context_chain,
          mapped:activeStructureSAP.mapped_positions, scored:activeStructureSAP.scored_positions,
          incompleteContext:activeStructureSAP.context_incomplete_sidechains,
          coordinateScope:activeStructureSAP.coordinate_scope})""")
        if (result["context"] != chain or result["target"] != target_chain or result["value"] <= 0
                or result["metric"] != "SAP positive atom-score sum (explicit chain context)"):
            raise AssertionError(f"The explicit light-chain SAP result lost its molecular scope: {result}")
        if result["scored"] > result["mapped"] or result["mapped"] < 200:
            raise AssertionError(f"The explicit light-chain SAP result has invalid residue coverage: {result}")
        context_sap_values[candidate] = result
        return result

    def exercise(page, pid):
        expect(page.locator("#tree .candidate")).to_have_count(len(CASES), timeout=30000)
        metric_option = page.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "Titer")
        if not metric_option:
            raise AssertionError("GDPa1 Titer values are missing from Plots.")
        page.locator("#metric").select_option(metric_option)
        expect(page.locator("#plot .point")).to_have_count(len(CASES), timeout=30000)
        expect(page.locator("#axisContext")).to_contain_text("Titer")
        expect(page.locator("#axisContext")).to_contain_text("mg/L")
        row = page.locator(f'#tree .candidate[data-key="{trastuzumab_id}"]')
        expect(row).to_contain_text("352.37")
        select_plot_candidate(page, trastuzumab_id)
        expect(row).to_have_attribute("data-selected", "true")
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain")

        page.locator("#measurementDetails").click()
        expect(page.locator("#recordRows")).to_contain_text("352.37")
        expect(page.locator("#recordRows")).not_to_contain_text("GDPa1-230")
        expect(page.locator("#recordRows")).to_contain_text("Valita Titer kit")
        expect(page.locator("#recordRows")).to_contain_text(DATA_URL)
        expect(page.locator("#recordRows")).to_contain_text(METHOD_URL)
        titer_record = page.locator("#recordRows table").last.locator("tr").filter(has_text="trastuzumab")
        expect(titer_record.locator("td").nth(4)).to_have_text("—")
        page.screenshot(path=str(output_dir / "titer-source-record.png"))
        page.locator("#recordsDialog .close").click()

        page.locator("#numberingToggle").click()
        add_to_comparison = page.get_by_role("button", name="Add to comparison", exact=True)
        expect(add_to_comparison).to_be_enabled(timeout=30000)
        add_to_comparison.click()
        ensure_candidate_expanded(page, setup["candidate_ids"]["bevacizumab"])
        page.locator(f'#tree .part[data-key="{bevacizumab_heavy}"]').click()
        expect(page.locator("#identity")).to_contain_text("bevacizumab / Heavy chain")
        page.get_by_role("button", name="Add to comparison", exact=True).click()
        page.locator('#numberingPanel select[aria-label="Numbered region"]').select_option(label="CDR2")
        reference_variant = page.locator(f'button[data-imgt="58"][data-component="{bevacizumab_heavy}"]')
        treatment_variant = page.locator(f'button[data-imgt="58"][data-component="{heavy}"]')
        expect(reference_variant).to_have_text("T")
        expect(treatment_variant).to_have_text("P")
        treatment_variant.click()
        expect(page.locator("#numberedPosition")).to_have_text("IMGT 58 · CDR2 · sequence 70")
        expect(page.locator("#coordinate")).to_have_text(numbered_label)
        reference_variant.click()
        expect(page.locator("#identity")).to_contain_text("bevacizumab / Heavy chain")
        expect(page.locator("#coordinate")).to_have_text(reference_label)
        page.screenshot(path=str(output_dir / "imgt-58-sequence-structure-difference.png"))

        page.locator(f'#tree .part[data-key="{heavy_dna}"]').click()
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain DNA")
        expect(page.locator(".codons button").first).to_be_visible(timeout=30000)
        page.locator("#pos").fill("10")
        page.locator("#pos").press("Enter")
        inspect = page.get_by_role("button", name=re.compile("Inspect Heavy chain"))
        expect(inspect).to_be_visible(timeout=30000)
        inspect.click()
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain")
        if page.locator("#numberingPanel").is_visible():
            page.locator("#numberingToggle").click()
        page.locator(f'#sequenceBody .base[data-base="{position}"]').click()
        expect(page.locator("#pos")).to_have_value(str(position))
        expect(page.locator("#coordinate")).to_contain_text(expected_label, timeout=30000)
        expect(page.locator("#model")).to_contain_text("1N8Z")
        page.screenshot(path=str(output_dir / "full-chain-to-fab-residue.png"))

        page.locator("#pos").fill("1")
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_contain_text("not in deposited construct")
        page.locator("#pos").fill(str(position))
        page.locator("#pos").press("Enter")

        sec_option = page.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "SEC %Monomer")
        page.locator("#metric").select_option(sec_option)
        expect(page.locator("#axisContext")).to_contain_text("SEC %Monomer")
        expect(page.locator("#axisContext")).to_contain_text("%")
        expect(page.locator("#plot .point")).to_have_count(len(CASES))
        page.screenshot(path=str(output_dir / "sec-monomer-comparison.png"))
        page.locator("#metric").select_option(metric_option)
        page.locator("#xMetric").select_option("")
        expect(page.locator("#axisContext")).to_contain_text("Titer")

        hic_axis = page.locator("#xMetric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "HIC")
        if not hic_axis:
            raise AssertionError("GDPa1 HIC retention-time values are missing from the comparison axis.")
        page.locator("#metric").select_option(sec_option)
        hic_axis = page.locator("#xMetric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "HIC")
        if not hic_axis:
            raise AssertionError("GDPa1 HIC retention-time values disappeared when SEC was selected.")
        page.locator("#xMetric").select_option(hic_axis)
        expect(page.locator("#axisContext")).to_contain_text("SEC %Monomer")
        expect(page.locator("#axisContext")).to_contain_text("%")
        expect(page.locator("#axisContext")).to_contain_text("HIC")
        expect(page.locator("#axisContext")).to_contain_text("min")
        expect(page.locator("#plotInfo")).to_contain_text(f"{len(CASES)} paired candidates", timeout=30000)
        expect(page.locator("#plot .point")).to_have_count(len(CASES))
        displayed_hic = page.locator("#tree .candidate").evaluate_all("""rows=>rows.flatMap(row=>
          [...row.querySelectorAll('.candidate-value')]
            .filter(cell=>cell.getAttribute('aria-label')?.includes('; HIC;'))
            .map(cell=>({candidate:row.dataset.key,text:cell.textContent,aria:cell.getAttribute('aria-label')})))""")
        if len(displayed_hic) != len(CASES):
            raise AssertionError(f"The candidate matrix shows {len(displayed_hic)} HIC values, expected {len(CASES)}.")
        for candidate in CASES:
            candidate_id = setup["candidate_ids"][candidate]
            cell = next(item for item in displayed_hic if item["candidate"] == candidate_id)
            stored = float(setup["metric_values"][candidate]["HIC"])
            expected_display = f"{stored:.12g} min"
            if cell["text"] != expected_display or str(stored) not in cell["aria"]:
                raise AssertionError(f"HIC display or exact accessible value changed for {candidate}.")
        plotted = page.locator("#plot").evaluate("element => ({x:element.data[0].x,y:element.data[0].y,customdata:element.data[0].customdata})")
        point_values = {row[0]: (float(plotted["x"][index]), float(plotted["y"][index]))
                        for index, row in enumerate(plotted["customdata"])}
        expected_ids = {setup["candidate_ids"][candidate] for candidate in CASES}
        if set(point_values) != expected_ids:
            raise AssertionError(f"SEC×HIC scatter contains unexpected candidate identities: {set(point_values)}")
        for candidate in CASES:
            key = setup["candidate_ids"][candidate]
            expected = setup["metric_values"][candidate]
            observed = point_values[key]
            if not (math.isclose(observed[0], expected["HIC"], rel_tol=0, abs_tol=1e-9)
                    and math.isclose(observed[1], expected["SEC %Monomer"], rel_tol=0, abs_tol=1e-9)):
                raise AssertionError(f"SEC×HIC point changed the GDPa1 measurements for {candidate}: {observed}")

        structure_by_candidate = {}
        for evidence in setup["structures"]:
            current = structure_by_candidate.get(evidence["candidate"])
            if current is None or (evidence["component"] == "Heavy chain"
                                   and current["component"] != "Heavy chain"):
                structure_by_candidate[evidence["candidate"]] = evidence
        clicked = []
        for candidate in CASES:
            candidate_id = setup["candidate_ids"][candidate]
            row = page.locator(f'#tree .candidate[data-key="{candidate_id}"]')
            select_plot_candidate(page, candidate_id)
            expect(row).to_have_attribute("data-selected", "true")
            expect(page.locator("#identity")).to_contain_text(candidate + " / Heavy chain")
            page.locator("#measurementDetails").click()
            records = page.locator("#recordRows")
            expect(records).not_to_contain_text(CASES[candidate][0])
            expect(records).to_contain_text(DATA_URL)
            expect(records).to_contain_text(METHOD_URL)
            expect(records).to_contain_text("HIC")
            expect(records).to_contain_text("min")
            expect(records).to_contain_text("SEC %Monomer")
            page.locator("#recordsDialog .close").click()

            mapping = structure_by_candidate.get(candidate)
            if mapping is None:
                if candidate != "cetuximab":
                    raise AssertionError(f"No exact experimental structure chain for {candidate}.")
                if page.locator("#structureEmpty").is_hidden():
                    raise AssertionError("Cetuximab without an exact chain mapping was shown as a linked structure.")
                clicked.append({"candidate": candidate, "selected_candidate": candidate_id,
                                "structure": "unmapped; no coordinate association shown"})
                continue

            component_id = setup["component_ids"][f"{candidate} / {mapping['component']}"]
            page.locator(f'#tree .part[data-key="{component_id}"]').click()
            expect(page.locator("#identity")).to_contain_text(candidate + " / " + mapping["component"])
            mapped_position = mapping["sequence_position"]
            author = mapping["author_residue"]
            coordinate_label = (f"Chain {mapping['author_chain']} · {author[0]}{author[1]} · "
                                f"sequence {mapped_position}")
            page.locator("#pos").fill(str(mapped_position))
            page.locator("#pos").press("Enter")
            expect(page.locator("#coordinate")).to_have_text(coordinate_label, timeout=30000)
            expect(page.locator("#model")).to_contain_text(mapping["pdb"])
            if candidate == "trastuzumab":
                page.screenshot(path=str(output_dir / "sec-hic-selected-antibody-structure.png"))
            clicked.append({"candidate": candidate, "selected_candidate": candidate_id,
                            "component": mapping["component"], "pdb": mapping["pdb"],
                            "sequence_position": mapped_position, "coordinate": coordinate_label})
        measurement_scatter_lineage["before_restart"] = {
            "y_axis": page.locator("#metric").locator("option:checked").inner_text(),
            "x_axis": page.locator("#xMetric").locator("option:checked").inner_text(),
            "paired_candidates": len(CASES), "point_values": point_values, "clicked_candidates": clicked,
            "censored_hic_candidates_excluded": True,
            "correlation_interpretation": "descriptive only; no significance or predictive validity claimed",
        }
        page.screenshot(path=str(output_dir / "sec-hic-comparison.png"))
        expect(page.locator("#exportComparison")).to_be_visible()
        page.locator("#exportComparison").click()
        choose_file(pid, comparison_xlsx)
        expect(page.locator("#status")).to_contain_text("Comparison workbook exported", timeout=30000)
        research_exports["comparison_workbook"] = verify_comparison_workbook(comparison_xlsx, setup)
        page.locator("#metric").select_option(metric_option)
        page.locator("#xMetric").select_option("")
        expect(page.locator("#axisContext")).to_contain_text("Titer")

        for candidate in CASES:
            dna_component = setup["component_ids"][f"{candidate} / Heavy chain DNA"]
            page.locator(f'#tree .part[data-key="{dna_component}"]').click()
            expect(page.locator("#identity")).to_contain_text(candidate + " / Heavy chain DNA")
            if page.locator("#propertiesPanel").is_hidden():
                page.locator("#propertiesToggle").click()
            expect(page.locator("#codonMetricControls")).to_be_visible(timeout=30000)
            page.locator("#codonMetricHost").select_option("human")
            expected_feature = str(setup["codon_metrics"][candidate]["feature_index"])
            page.locator("#codonMetricFeature").select_option(expected_feature)
            observed = setup["codon_metrics"][candidate]
            expected_values = [f'{observed["cai"]:.4f}', f'{observed["tai"]:.4f}',
                               f'{observed["gc_percent"]:.4f}%']
            page.locator("#calculateCodonMetrics").click()
            # Wait for this CDS's completed values; an enabled button alone is not a completion signal.
            expect(page.locator("#calculateCodonMetrics")).to_be_enabled(timeout=30000)
            value_cells = page.locator("#codonMetricResult .codon-values dd")
            expect(value_cells).to_have_text(expected_values, timeout=30000)
            expect(page.locator("#codonMetricResult")).not_to_have_attribute("aria-busy", "true")
            expect(page.locator("#propertiesResult")).not_to_have_attribute("aria-busy", "true", timeout=30000)
            expect(page.locator("#codonMetricResult")).to_contain_text("CAI source")
            expect(page.locator("#codonMetricResult")).to_contain_text("tAI source")
            expect(page.locator("#propertiesResult")).not_to_have_attribute("aria-busy", "true", timeout=30000)
            if page.locator("#sequenceBody").evaluate("element => element.getBoundingClientRect().height") < 35:
                raise AssertionError("The Properties panel obscured the sequence viewport.")
            page.screenshot(path=str(output_dir / f'{candidate}-heavy-codon-metrics.png'))

        cai_option = page.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "CAI")
        if not cai_option:
            raise AssertionError("Calculated CAI values are missing from Plots.")
        page.locator("#metric").select_option(cai_option)
        expect(page.locator("#axisContext")).to_contain_text("CAI")
        expect(page.locator("#plotInfo")).to_contain_text(f"{len(CASES)} sequence values")
        expect(page.locator("#plot .point")).to_have_count(len(CASES))
        select_plot_candidate(page, trastuzumab_id)
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain DNA")
        expect(page.locator("#codonMetricControls")).to_be_visible()
        expect(page.locator("#codonMetricFeature")).to_have_value(str(setup["codon_metrics"]["trastuzumab"]["feature_index"]))
        expect(page.locator("#codonMetricResult .codon-values dd")).to_have_count(3)
        page.screenshot(path=str(output_dir / "cai-plot-to-exact-cds.png"))
        page.locator("#pos").fill("10")
        page.locator("#pos").press("Enter")
        inspect_cds = page.get_by_role("button", name=re.compile("Inspect Heavy chain"))
        expect(inspect_cds).to_be_visible(timeout=30000)
        inspect_cds.click()
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain")
        page.locator("#pos").fill(str(position))
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_contain_text(expected_label, timeout=30000)

        if page.locator("#propertiesPanel").is_visible():
            page.locator("#propertiesToggle").click()
        page.locator(f'#tree .part[data-key="{heavy}"]').click()
        page.locator("#pos").fill(str(position))
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_contain_text(expected_label, timeout=30000)
        page.locator("#metric").select_option(metric_option)
        expect(page.locator("#axisContext")).to_contain_text("Titer")
        page.locator("#exportPlot").click()
        choose_file(pid, plot_png)
        expect(page.locator("#status")).to_contain_text("Plot image saved", timeout=30000)
        page.locator("#exportStructure").click()
        choose_file(pid, structure_png)
        expect(page.locator("#status")).to_contain_text("Structure image saved", timeout=30000)
        page.locator("#export").click()
        choose_file(pid, fasta_path)
        expect(page.locator("#status")).to_contain_text("exported as FASTA", timeout=30000)
        exported = list(SeqIO.parse(fasta_path, "fasta"))
        protein = project.component_detail(path, heavy)["seq"]
        if len(exported) != 1 or str(exported[0].seq) != protein:
            raise AssertionError("Exported protein FASTA differs from the selected full chain.")

        cai_axis = page.locator("#xMetric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "CAI")
        if not cai_axis:
            raise AssertionError("The saved human-reference CAI series is unavailable as a comparison axis.")
        page.locator("#xMetric").select_option(cai_axis)
        expect(page.locator("#axisContext")).to_contain_text("Titer")
        expect(page.locator("#axisContext")).to_contain_text("CAI")
        expect(page.locator("#plotInfo")).to_contain_text(f"{len(CASES)} paired candidates", timeout=30000)
        expect(page.locator("#plot .point")).to_have_count(len(CASES))
        codon_point_links = []
        for candidate in CASES:
            candidate_id = setup["candidate_ids"][candidate]
            candidate_dna = setup["component_ids"][f"{candidate} / Heavy chain DNA"]
            candidate_feature = setup["codon_metrics"][candidate]["feature_index"]
            candidate_data = plot_candidate_data(page, candidate_id)
            if candidate_data[1] != candidate_dna or candidate_data[4] != candidate_feature:
                raise AssertionError(f"Titer×CAI plot point lost exact DNA/CDS lineage for {candidate}: {candidate_data}")
            select_plot_candidate(page, candidate_id)
            expect(page.locator("#identity")).to_contain_text(candidate + " / Heavy chain DNA")
            if page.locator("#propertiesPanel").is_hidden():
                page.locator("#propertiesToggle").click()
            expect(page.locator("#codonMetricControls")).to_be_visible()
            expect(page.locator("#codonMetricFeature")).to_have_value(str(candidate_feature))
            expect(page.locator("#codonMetricResult .codon-values dd")).to_have_count(3)
            observed = setup["codon_metrics"][candidate]
            expected_values = [f'{observed["cai"]:.4f}', f'{observed["tai"]:.4f}',
                               f'{observed["gc_percent"]:.4f}%']
            value_cells = page.locator("#codonMetricResult .codon-values dd")
            expect(value_cells).to_have_text(expected_values, timeout=30000)
            expect(page.locator("#codonMetricResult")).not_to_have_attribute("aria-busy", "true")
            expect(page.locator("#propertiesResult")).not_to_have_attribute("aria-busy", "true", timeout=30000)
            codon_point_links.append({"candidate": candidate, "candidate_id": candidate_id,
                "dna_component": candidate_dna, "feature_index": candidate_feature,
                "customdata_matches": True, "selected_values_match": True})

        target_data = plot_candidate_data(page, trastuzumab_id)
        feature_index = setup["codon_metrics"]["trastuzumab"]["feature_index"]
        select_plot_candidate(page, trastuzumab_id)
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain DNA")
        if page.locator("#propertiesPanel").is_hidden():
            page.locator("#propertiesToggle").click()
        expect(page.locator("#codonMetricControls")).to_be_visible()
        expect(page.locator("#codonMetricFeature")).to_have_value(str(feature_index))
        expect(page.locator("#codonMetricResult .codon-values dd")).to_have_count(3)
        scatter_lineage["before_restart"] = {
            "y_axis": page.locator("#metric").locator("option:checked").inner_text(),
            "x_axis": page.locator("#xMetric").locator("option:checked").inner_text(),
            "paired_candidates": len(CASES),
            "clicked_point_links": codon_point_links,
            "trastuzumab_plot_customdata": target_data,
            "selected_component": heavy_dna,
            "selected_feature_index": feature_index,
            "cai": setup["codon_metrics"]["trastuzumab"]["cai"],
        }
        page.screenshot(path=str(output_dir / "titer-versus-cai-exact-cds.png"))
        page.locator("#exportPlot").click()
        choose_file(pid, codon_plot_png)
        expect(page.locator("#status")).to_contain_text("Plot image saved", timeout=30000)

        expect(page.locator("#exportDataCsv")).to_be_enabled()
        page.locator("#exportDataCsv").click()
        choose_file(pid, results_path)
        expect(page.locator("#status")).to_contain_text("Project results saved as CSV", timeout=30000)
        raw_results = results_path.read_bytes()
        if not raw_results.startswith(b"\xef\xbb\xbf"):
            raise AssertionError("The GDPa1 results CSV is missing its Excel-compatible UTF-8 signature.")
        with results_path.open("r", newline="", encoding="utf-8-sig") as handle:
            exported_rows = list(csv.DictReader(handle))
        codon_rows = [row for row in exported_rows
                      if row["Data kind"] == "Sequence computed" and row["Metric"] in {"CAI", "tAI"}]
        candidate_labels = {row["id"]: row["label"] for row in project.summary(path)["candidates"]}
        expected_codon_rows = {}
        for candidate in CASES:
            candidate_id = setup["candidate_ids"][candidate]
            component_id = setup["component_ids"][f"{candidate} / Heavy chain DNA"]
            component_detail = project.component_detail(path, component_id)
            expected_analysis = setup["codon_metrics"][candidate]
            for metric in ("CAI", "tAI"):
                expected_codon_rows[(candidate_labels[candidate_id], metric)] = {
                    "candidate_id": candidate_id,
                    "component_id": component_id,
                    "file": component_detail["filename"],
                    "file_hash": component_detail["hash"],
                    "feature_index": str(expected_analysis["feature_index"]),
                    "value": expected_analysis[metric.lower()],
                }
        if len(codon_rows) != len(expected_codon_rows):
            raise AssertionError(f"The results CSV did not export all candidate CAI/tAI records: {len(codon_rows)}")
        observed_codon_rows = set()
        for row in codon_rows:
            identity = (row["Candidate"], row["Metric"])
            expected = expected_codon_rows.get(identity)
            if expected is None or identity in observed_codon_rows:
                raise AssertionError(f"The results CSV has an unexpected or duplicate codon metric: {identity}")
            observed_codon_rows.add(identity)
            if (float(row["Value"]) != expected["value"] or row["Unit"] != "index"
                    or row["Record type"] != "Observation" or row["Statistic"] != "Individual"
                    or row["Candidate ID"] != expected["candidate_id"]
                    or row["Component"] != "Heavy chain DNA" or row["Component ID"] != expected["component_id"]
                    or row["Source file"] != expected["file"]
                    or row["Source file SHA-256"] != expected["file_hash"]
                    or row["Feature index"] != expected["feature_index"]
                    or row["Region"] != "Heavy chain DNA · Whole CDS"
                    or "Host: Human" not in row["Conditions"] or "RefSeq genome-wide" not in row["Conditions"]
                    or "GtRNAdb R22" not in row["Conditions"]
                    or row["Source"] != "Antibody Insight sequence analysis"
                    or row["Error"] or row["SD"] or row["SEM"] or row["n"]):
                raise AssertionError(f"The results CSV lost a value or CDS/reference provenance field: {identity}")
        titer_rows = [row for row in exported_rows if row["Record type"] == "Observation"
                      and row["Data kind"] == "Reference measured" and row["Metric"] == "Titer"]
        titer_summaries = [row for row in exported_rows if row["Record type"] == "Summary"
                           and row["Data kind"] == "Reference measured" and row["Metric"] == "Titer"]
        if (len(titer_rows) != len(CASES) or len(titer_summaries) != len(CASES)
                or any(row["Sample"] or row["Error"] or row["SD"] or row["SEM"] or row["n"]
                       for row in titer_rows + titer_summaries)):
            raise AssertionError("The results CSV invented unreported Titer sample or uncertainty metadata.")
        page.screenshot(path=str(output_dir / "gdpa1-calculated-results-export.png"))
        research_exports["results_csv"] = {
            "file_bytes": len(raw_results), "rows": len(exported_rows),
            "calculated_codon_rows": len(codon_rows), "candidate_count": len(CASES),
            "candidate_component_cds_values_and_provenance_match": True,
            "human_reference_and_method_context_retained": True,
            "unreported_titer_sample_error_and_n_remain_blank": True,
            "utf8_bom": True,
        }

        if page.locator("#propertiesPanel").is_visible():
            page.locator("#propertiesToggle").click()
        sec_option = page.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "SEC %Monomer")
        page.locator("#metric").select_option(sec_option)
        hic_axis = page.locator("#xMetric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "HIC")
        if not hic_axis:
            raise AssertionError("HIC is not available beside SEC after the saved analysis.")
        page.locator("#xMetric").select_option(hic_axis)
        select_plot_candidate(page, trastuzumab_id)
        page.locator(f'#tree .part[data-key="{heavy}"]').click()
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain")
        page.locator("#pos").fill(str(position))
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text(expected_label, timeout=30000)
        expect(page.locator("#model")).to_contain_text("1N8Z")
        expect(page.locator("#plotInfo")).to_contain_text(f"{len(CASES)} paired candidates", timeout=30000)

        # The light-chain context comes only from the independently exact-mapped
        # chain in this same deposited Fab coordinate model.
        context_result = calculate_light_context(page, "trastuzumab",
                                                 expected_context_coordinate["author_chain"],
                                                 expected_coordinate["author_chain"])
        page.screenshot(path=str(output_dir / "sap-heavy-chain-with-light-context.png"))
        page.locator("#sapContext").select_option("")
        expect(page.locator("#sapContext")).to_have_value("")

        # Calculate only when requested and bind the isolated result to the
        # exact mapped structure. Keep it in a separate plot series from context SAP.
        page.locator("#calculateSAP").click()
        expect(page.locator("#sapStatus")).to_contain_text("Calculated and saved static SAP · isolated chain", timeout=60000)
        expect(page.locator("#sapStatus")).to_contain_text("positions 18–237")
        expect(page.locator("#structureColor")).to_have_value("sap")
        expect(page.locator("#structurePalette")).to_contain_text("SAP · static selected chain")
        page.screenshot(path=str(output_dir / "sap-static-chain-structure.png"))
        page.locator("#structureMetrics").click()
        expect(page.locator("#structureTarget")).to_contain_text("Chain B")
        expect(page.locator("#structureRows")).to_contain_text("SAP positive atom-score sum")
        expect(page.locator("#structureRows")).to_contain_text("neighbor_radius_A")
        page.locator("#setRepresentative").click()
        expect(page.locator("#setRepresentative")).to_be_disabled(timeout=30000)
        page.locator("#structureDialog .close").click()
        sap_option = page.locator("#metric").evaluate(
            "select => [...select.options].find(option => option.text.startsWith('SAP positive atom-score sum ·') && !option.text.includes('(explicit chain context)'))?.value")
        if not sap_option:
            raise AssertionError("The saved SAP metric is missing from candidate comparisons.")
        page.locator("#metric").select_option(sap_option)
        expect(page.locator("#plot .point")).to_have_count(1, timeout=30000)
        trastuzumab_sap = page.locator("#plot").evaluate("element => element.data[0].y[0]")
        if not isinstance(trastuzumab_sap, (int, float)) or trastuzumab_sap <= 0:
            raise AssertionError(f"The real Trastuzumab SAP score is invalid: {trastuzumab_sap}")

        ensure_candidate_expanded(page, setup["candidate_ids"]["bevacizumab"])
        page.locator(f'#tree .part[data-key="{bevacizumab_heavy}"]').click()
        expect(page.locator("#identity")).to_contain_text("bevacizumab / Heavy chain")
        expect(page.locator("#model")).to_contain_text("7V5N")
        expect(page.locator("#calculateSAP")).to_be_enabled(timeout=30000)
        if page.locator("#structureColor").input_value() == "sap":
            raise AssertionError("SAP coloring transferred to another uncalculated structure.")
        calculate_light_context(page, "bevacizumab", reference_context_coordinate["author_chain"],
                                reference_coordinate["author_chain"])
        page.locator("#sapContext").select_option("")
        page.locator("#calculateSAP").click()
        expect(page.locator("#sapStatus")).to_contain_text("Calculated and saved static SAP · isolated chain", timeout=60000)
        page.locator("#structureMetrics").click()
        expect(page.locator("#structureRows")).to_contain_text("SAP positive atom-score sum")
        page.locator("#setRepresentative").click()
        expect(page.locator("#setRepresentative")).to_be_disabled(timeout=30000)
        page.locator("#structureDialog .close").click()
        sap_option = page.locator("#metric").evaluate(
            "select => [...select.options].find(option => option.text.startsWith('SAP positive atom-score sum ·') && !option.text.includes('(explicit chain context)'))?.value")
        page.locator("#metric").select_option(sap_option)
        expect(page.locator("#plot .point")).to_have_count(2, timeout=30000)
        sap_points = page.locator("#plot").evaluate("element => ({x:element.data[0].x,y:element.data[0].y,customdata:element.data[0].customdata})")
        expected_sap_candidates = {trastuzumab_id, setup["candidate_ids"]["bevacizumab"]}
        if {row[0] for row in sap_points["customdata"]} != expected_sap_candidates:
            raise AssertionError(f"SAP plot mixed candidates or structures: {sap_points['customdata']}")
        if any(not isinstance(value, (int, float)) or not math.isfinite(value) or value <= 0
               for value in sap_points["y"]):
            raise AssertionError(f"SAP plot contains a missing or invalid structure score: {sap_points['y']}")
        labels_by_id = {value: key for key, value in setup["candidate_ids"].items()}
        sap_candidate_values = {labels_by_id[row[0]]: float(sap_points["y"][index])
                                for index, row in enumerate(sap_points["customdata"])}

        context_metric_option = page.locator("#metric").evaluate(
            "select => [...select.options].find(option => option.text.startsWith('SAP positive atom-score sum (explicit chain context)'))?.value")
        if not context_metric_option:
            raise AssertionError("The explicitly contextual SAP series is missing from Plots.")
        page.locator("#metric").select_option(context_metric_option)
        page.locator("#xMetric").select_option(sec_option)
        expect(page.locator("#plotInfo")).to_contain_text("2 paired candidates", timeout=30000)
        expect(page.locator("#plotInfo")).to_contain_text(
            "Pearson r (descriptive) not reported (<3 paired candidates)")
        expect(page.locator("#plot .point")).to_have_count(2, timeout=30000)
        context_points = page.locator("#plot").evaluate(
            "element => ({x:element.data[0].x,y:element.data[0].y,customdata:element.data[0].customdata})")
        expected_context_candidates = {setup["candidate_ids"]["trastuzumab"], setup["candidate_ids"]["bevacizumab"]}
        if {row[0] for row in context_points["customdata"]} != expected_context_candidates:
            raise AssertionError(f"The SEC/context-SAP comparison mixed candidates: {context_points['customdata']}")
        if set(context_sap_values) != {"trastuzumab", "bevacizumab"}:
            raise AssertionError(f"The two public Fab context analyses are incomplete: {context_sap_values}")
        context_scatter = {"x_metric": "SEC %Monomer", "y_metric": "SAP positive atom-score sum (explicit chain context)",
                           "candidate_count": len(context_points["customdata"]),
                           "points": context_points,
                           "interpretation": "Exploratory two-candidate display only; not a correlation or prediction validation.",
                           "structure_scope": "Mapped heavy chain scored with its independently sequence-mapped light chain in the deposited Fab coordinates."}
        page.screenshot(path=str(output_dir / "sec-versus-explicit-context-sap.png"))

        select_plot_candidate(page, trastuzumab_id)
        page.locator(f'#tree .part[data-key="{heavy}"]').click()
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain")
        expect(page.locator("#model")).to_contain_text("1N8Z")
        page.locator("#pos").fill(str(position))
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text(expected_label, timeout=30000)
        expect(page.locator("#structureColor")).to_have_value("sap")
        page.locator("#sapContext").select_option(expected_context_coordinate["author_chain"])
        expect(page.locator("#sapStatus")).to_contain_text(
            f"Saved static SAP · context {expected_context_coordinate['author_chain']}")
        expect(page.locator("#structurePalette")).to_contain_text(
            f"context chain {expected_context_coordinate['author_chain']}")
        expect(page.locator("#sapStatus")).to_contain_text("Saved static SAP · context")
        page.locator("#metric").select_option(sec_option)
        page.locator("#xMetric").select_option(hic_axis)
        expect(page.locator("#plotInfo")).to_contain_text(f"{len(CASES)} paired candidates", timeout=30000)
        page.evaluate("""() => {
          window.__originalPlotlyToImage=Plotly.toImage.bind(Plotly);
          window.__plotExportAnnotations=[];
          Plotly.toImage=async (...args) => {
            window.__plotExportAnnotations=args[0].layout.annotations.map(annotation=>annotation.text);
            return window.__originalPlotlyToImage(...args);
          };
        }""")
        page.locator("#exportPlot").click()
        choose_file(pid, sec_hic_plot_png)
        expect(page.locator("#status")).to_contain_text("Plot image saved", timeout=30000)
        annotation_lines=page.evaluate("""() => {
          Plotly.toImage=window.__originalPlotlyToImage;
          return window.__plotExportAnnotations;
        }""")
        if not annotation_lines or any(len(line)>90 for line in annotation_lines):
            raise AssertionError("The Plot PNG still has an annotation line wider than the visible export area.")

        page.locator("#reference").select_option(bevacizumab_heavy)
        align_button=page.get_by_role("button",name="Align sequences",exact=True)
        expect(align_button).to_be_enabled(timeout=30000)
        align_button.click()
        expect(page.locator("#sequenceBody .sequence-line")).to_have_count(2,timeout=30000)
        page.locator("#pos").fill(str(numbered_position))
        page.locator("#pos").press("Enter")
        expect(page.locator("#pos")).to_have_value(str(numbered_position))
        expect(page.locator("#exportSequence")).to_be_enabled()
        alignment_state=page.evaluate("""() => ({unique:alignment.unique,method:alignment.method,
          columns:alignment.columns,querySequence:detail.seq,referenceSequence:reference.seq,
          selectedPosition:view.position,alignmentWindow:view.alignmentWindow})""")
        if alignment_state["selectedPosition"]!=numbered_position:
            raise AssertionError(f"The sequence export selected a different structure position: {alignment_state}")
        page.screenshot(path=str(output_dir / "sequence-comparison-before-export.png"))
        page.locator("#exportSequence").click()
        choose_file(pid,sequence_svg)
        expect(page.locator("#status")).to_contain_text("Sequence SVG saved",timeout=30000)
        svg_root=ET.parse(sequence_svg).getroot()
        svg_text="\n".join(item.text or "" for item in svg_root.iter())
        if svg_root.tag!="{http://www.w3.org/2000/svg}svg":
            raise AssertionError("The saved sequence comparison is not an SVG document.")
        if not all(value in svg_text for value in (
                "trastuzumab / Heavy chain","bevacizumab / Heavy chain","Alignment columns",
                f"Selected query position · {numbered_position}","SHA-256")):
            raise AssertionError("The real-data sequence SVG lost identity, selection, alignment, or provenance.")
        if not alignment_state["unique"] and "Multiple optimal alignments" not in svg_text:
            raise AssertionError("The SVG hides that this displayed alignment is not unique and cannot transfer residues.")
        index=next(i for i,(query,_reference) in enumerate(alignment_state["columns"])
                   if query==numbered_position)
        start=alignment_state["alignmentWindow"]
        if start is None:
            start=(index//24)*24
        visible=alignment_state["columns"][start:start+24]
        expected_rows=[
            "".join("–" if query is None else alignment_state["querySequence"][query-1]
                    for query,_reference in visible),
            "".join("–" if reference is None else alignment_state["referenceSequence"][reference-1]
                    for _query,reference in visible),
        ]
        rendered_rows={}
        for item in svg_root.iter():
            if item.tag.endswith("}text") and item.attrib.get("font-size")=="15":
                rendered_rows.setdefault(float(item.attrib["y"]),[]).append(
                    (float(item.attrib["x"]),item.text or ""))
        actual_rows=["".join(text for _x,text in sorted(row))
                     for _y,row in sorted(rendered_rows.items())]
        if actual_rows!=expected_rows:
            raise AssertionError(f"The exported SVG columns differ from the live alignment: {actual_rows}")
        if (70 not in [query for query,_reference in visible]
                or 70 not in [reference for _query,reference in visible]):
            raise AssertionError("The exported aligned range does not include the compared IMGT 58 sequence position.")
        if alignment_state["querySequence"][69]!="P" or alignment_state["referenceSequence"][69]!="T":
            raise AssertionError("The exported study candidates no longer have the expected IMGT 58 T/P sequence difference.")
        research_exports["sequence_svg"]={"file":sequence_svg.name,"bytes":sequence_svg.stat().st_size,
            "sha256":hashlib.sha256(sequence_svg.read_bytes()).hexdigest(),"query":"trastuzumab / Heavy chain",
            "reference":"bevacizumab / Heavy chain","selected_sequence_position":numbered_position,
            "visible_alignment_matches_live_columns":True,"contains_IMGT58_T_P_difference":True,
            "unique_alignment":alignment_state["unique"],
            "ambiguity_warning_preserved":alignment_state["unique"] or "Multiple optimal alignments" in svg_text}
        page.locator("#pos").fill(str(position))
        page.locator("#pos").press("Enter")
        expect(page.locator("#pos")).to_have_value(str(position))
        expect(page.locator("#coordinate")).to_have_text(expected_label)
        measurement_scatter_lineage["saved_before_restart"] = {
            "selected_candidate": "trastuzumab", "selected_component": "Heavy chain",
            "selected_sequence_position": position, "coordinate": expected_label,
            "y_axis": page.locator("#metric").locator("option:checked").inner_text(),
            "x_axis": page.locator("#xMetric").locator("option:checked").inner_text(),
            "paired_candidates": len(CASES), "sap_structure_color_restored_before_restart": True,
            "sap_score": trastuzumab_sap, "sap_plot_candidates": sorted(expected_sap_candidates),
            "sap_candidate_values": sap_candidate_values,
            "sap_context": context_sap_values["trastuzumab"],
            "context_sap_vs_sec": context_scatter,
            "sequence_reference": bevacizumab_heavy,
            "sequence_svg_export_validated": True,
        }
        page.evaluate("async () => { await save(); return true; }")
        page.screenshot(path=str(output_dir / "workspace-before-restart.png"))

    gui = run(path, output_dir, False, executable, exercise, window_size=(1360, 900))

    def resume(page, _pid):
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain", timeout=30000)
        expect(page.locator("#axisContext")).to_contain_text("SEC %Monomer")
        expect(page.locator("#axisContext")).to_contain_text("HIC")
        expect(page.locator("#axisContext")).to_contain_text("min")
        expect(page.locator(f'#tree .candidate[data-key="{trastuzumab_id}"]')).to_have_attribute("data-selected", "true")
        expect(page.locator("#plotInfo")).to_contain_text(f"{len(CASES)} paired candidates", timeout=30000)
        expect(page.locator("#plot .point")).to_have_count(len(CASES))
        expect(page.locator("#coordinate")).to_have_text(expected_label)
        expect(page.locator("#pos")).to_have_value(str(position))
        expect(page.locator("#reference")).to_have_value(bevacizumab_heavy)
        expect(page.locator("#sequenceBody .sequence-line")).to_have_count(2,timeout=30000)
        expect(page.locator("#model")).to_contain_text("1N8Z")
        expect(page.locator("#structureColor")).to_have_value("sap")
        expect(page.locator("#sapContext")).to_have_value(expected_context_coordinate["author_chain"])
        expect(page.locator("#structurePalette")).to_contain_text("SAP · static selected chain")
        expect(page.locator("#structurePalette")).to_contain_text(
            f"context chain {expected_context_coordinate['author_chain']}")
        expect(page.locator("#sapStatus")).to_contain_text(
            f"Saved static SAP · context {expected_context_coordinate['author_chain']}")
        measurement_scatter_lineage["after_restart"] = {
            "selected_candidate": "trastuzumab", "selected_component": "Heavy chain",
            "selected_sequence_position": position, "coordinate": page.locator("#coordinate").inner_text(),
            "y_axis": page.locator("#metric").locator("option:checked").inner_text(),
            "x_axis": page.locator("#xMetric").locator("option:checked").inner_text(),
            "paired_candidates": len(CASES), "plot_customdata": plot_candidate_data(page, trastuzumab_id),
            "sequence_reference": bevacizumab_heavy, "aligned_sequence_restored": True,
        }
        page.screenshot(path=str(output_dir / "workspace-after-restart.png"))
        page.locator(f'#tree .part[data-key="{heavy_dna}"]').click()
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain DNA")
        if page.locator("#propertiesPanel").is_hidden():
            page.locator("#propertiesToggle").click()
        expect(page.locator("#codonMetricControls")).to_be_visible()
        observed = setup["codon_metrics"]["trastuzumab"]
        expect(page.locator("#codonMetricFeature")).to_have_value(str(observed["feature_index"]))
        expected_values = [f'{observed["cai"]:.4f}', f'{observed["tai"]:.4f}', f'{observed["gc_percent"]:.4f}%']
        value_cells = page.locator("#codonMetricResult .codon-values dd")
        expect(value_cells).to_have_text(expected_values, timeout=30000)
        expect(page.locator("#codonMetricResult")).not_to_have_attribute("aria-busy", "true")
        expect(page.locator("#propertiesResult")).not_to_have_attribute("aria-busy", "true", timeout=30000)
        page.locator("#propertiesPanel").evaluate("""panel => {
          const values=panel.querySelector('#codonMetricResult .codon-values');
          panel.scrollTop=Math.max(0,panel.scrollTop+values.getBoundingClientRect().bottom-panel.getBoundingClientRect().bottom+8);
        }""")
        page.screenshot(path=str(output_dir / "codon-metrics-after-restart.png"))

    restarted = run(path, output_dir, False, executable, resume, window_size=(1360, 900))
    saved = project.summary(path)
    with results_path.open("r", newline="", encoding="utf-8-sig") as handle:
        exported_rows_after_process = list(csv.DictReader(handle))
    reopened_export_rows = list(csv.DictReader(io.StringIO(project.results_csv(path))))
    codon_rows_after_process = [row for row in exported_rows_after_process
                                if row["Data kind"] == "Sequence computed" and row["Metric"] in {"CAI", "tAI"}]
    reopened_codon_rows = [row for row in reopened_export_rows
                           if row["Data kind"] == "Sequence computed" and row["Metric"] in {"CAI", "tAI"}]
    if reopened_codon_rows != codon_rows_after_process:
        raise AssertionError("The exported CAI/tAI records changed after a fresh-process reopen.")
    research_exports["results_csv"]["codon_rows_match_after_fresh_process_reopen"] = True
    values = sorted((row["candidate"],row["metric"],row["value"],row["unit"],row["statistic"],row["n"],row["error"])
                    for row in saved["observations"] if row["kind"] == "Reference measured")
    if len(values) != len(CASES) * len(MEASUREMENTS) or any(
            row[4] != "Reported" or row[5] is not None or row[6] is not None for row in values):
        raise AssertionError("GDPa1 values or their unreported summary metadata changed after reopening.")
    expected_sap_values=measurement_scatter_lineage["saved_before_restart"]["sap_candidate_values"]
    saved_sap={row["candidate"]:row["value"] for row in saved["observations"]
        if row["metric"]=="SAP positive atom-score sum" and row["kind"]=="Structure computed"}
    if set(saved_sap)!={setup["candidate_ids"][name] for name in expected_sap_values}:
        raise AssertionError(f"Saved representative SAP values changed or duplicated: {saved_sap}")
    for candidate,value in expected_sap_values.items():
        if saved_sap.get(setup["candidate_ids"][candidate])!=value:
            raise AssertionError(f"Saved SAP value changed after reopening for {candidate}.")
    computed = {(row["candidate"],row["metric"]): row for row in saved["observations"]
                if row["kind"] == "Sequence computed"}
    expected = {(setup["candidate_ids"][candidate],metric): setup["codon_metrics"][candidate][metric.lower()]
                for candidate in CASES for metric in ("CAI", "tAI")}
    if set(computed) != set(expected):
        raise AssertionError(f"Saved GDPa1 sequence analyses were missing or duplicated: {set(computed)}")
    for key, value in expected.items():
        row = computed[key]
        candidate = next(candidate for candidate in CASES if setup["candidate_ids"][candidate] == row["candidate"])
        if (row["value"] != value or row["unit"] != "index"
                or row["component"] != setup["codon_metrics"][candidate]["component"]
                or row["region"] != "Heavy chain DNA · Whole CDS"):
            raise AssertionError(f"Saved sequence metric lost its value or DNA/CDS identity: {key} {row}")
    return {"source_gui": gui, "reopened_gui": restarted,
            "codon_scatter_lineage": scatter_lineage,
            "measurement_scatter_lineage": measurement_scatter_lineage,
            "exact_structure_chains": len(setup["structures"]),
            "exact_structure_candidates": sorted({row["candidate"] for row in setup["structures"]}),
            "unmapped_structure_chains": setup["unmapped_structures"],
            "codon_metric_values_after_restart": setup["codon_metrics"],
            "measurements_after_restart": [list(row) for row in values],
            "outputs": {"plot": png_info(plot_png), "structure": png_info(structure_png),
                        "codon_plot": png_info(codon_plot_png),
                        "sec_hic_plot": png_info(sec_hic_plot_png),
                        "fasta": {"file": fasta_path.name, "length": len(project.component_detail(path, heavy)["seq"]),
                                  "sha256": hashlib.sha256(fasta_path.read_bytes()).hexdigest(), "matches_source_component": True},
                        **research_exports},
            "numbered_difference": {"scheme": "IMGT", "position": "58", "region": "CDR2",
                                    "bevacizumab": {"residue": "T", "sequence_position": numbered_position,
                                                    "coordinate": reference_label},
                                    "trastuzumab": {"residue": "P", "sequence_position": numbered_position,
                                                    "coordinate": numbered_label}},
            "reopened_selection": {"candidate": "trastuzumab", "component": "Heavy chain",
                                    "position": position, "residue": expected_residue,
                                    "coordinate": expected_label, "y_metric": "SEC %Monomer",
                                    "x_metric": "HIC", "values": setup["metric_values"]["trastuzumab"]}}


def verify(output, data_dir, executable=None):
    output = Path(output).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    results = {}
    with tempfile.TemporaryDirectory(prefix="antibody-insight-gdpa1-") as temp:
        for name, binary in (("source", None), ("package", executable)):
            if name == "package" and binary is None:
                continue
            case = Path(temp) / f"{name}.ais"
            setup = build_project(case, data_dir)
            destination = output.parent / output.stem / name
            results[name] = {"setup": setup, "gui": run_workflow(case, destination, binary, setup),
                             "executable_sha256": hashlib.sha256(Path(binary).read_bytes()).hexdigest() if binary else None}
    evidence = {"objective": "Nine real GDPa1 IgGs: reported SEC×HIC scatter → exact candidate/source → exact sequence-to-experimental-structure chain where available → save, export, and reopen; retain Titer×CAI/CDS checks.",
                "acceptance_interpretation": {"AC-07": "The v1.1 criterion requires a reported expression value and a codon/RNA metric linked through sequence and structure navigation; it does not require measured mRNA. GDPa1 supplies reported Titer and paired source DNA/protein sequences. This replay covers Titer×CAI/CDS and exact navigation; the companion RNA-MFE replay covers the calculated RNA metric."},
                "runs": results,
                "not_claimed": ["GDPa1 contains no measured mRNA abundance or RNA structure; RNAfold MFE is a sequence calculation, not a measurement.",
                                "The public summary CSV does not assign candidate-specific production batch, physical sample ID, replicate errors, or n; these unknowns remain blank.",
                                "No scientific correlation, causal effect, or predictive validity is established by this GUI replay.",
                                "AC-08 full acceptance: HIC retention time is a chromatographic hydrophobicity measurement, not SAP; the 4.5 min censored endpoint was excluded, and no SAP values were fabricated.",
                                "Cetuximab exact residue-to-structure linkage: both candidate mmCIF chains fail the exact sequence map and remain visibly unlinked.",
                                "Original assay figure reconstruction: this replay plots released per-antibody summary values." ]}
    output.write_text(json.dumps(evidence, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--public-data", required=True, type=Path,
                        help="Local-only directory containing GDPa1 CSV and the selected RCSB mmCIF files.")
    parser.add_argument("--executable", type=Path, help="Also replay the current packaged executable.")
    arguments = parser.parse_args()
    verify(arguments.output, arguments.public_data, arguments.executable)
