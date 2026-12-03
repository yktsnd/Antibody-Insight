"""Replay two locally downloaded GDPa1 antibodies through the Windows GUI.

The measured CSV and RCSB mmCIF files are supplied by the caller and are never
downloaded or copied into the application distribution by this script.
"""
import argparse
import csv
import hashlib
import io
import json
import re
import struct
import tempfile
from pathlib import Path

from Bio import SeqIO
from Bio.Data.PDBData import protein_letters_3to1
from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from Bio.Seq import Seq
from Bio.SeqFeature import FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord
from playwright.sync_api import expect

from desktop_replay import ROOT, run
from file_replay import choose_file
from antibody_insight import imports, project, structures


DATASET = "GDPa1_v1.2_20250814.csv"
DATA_URL = "https://github.com/ginkgobioworks/abdev-benchmark/blob/main/data/GDPa1_v1.2_20250814.csv"
RAW_DATA_URL = "https://raw.githubusercontent.com/ginkgobioworks/abdev-benchmark/main/data/GDPa1_v1.2_20250814.csv"
RCSB_URL = "https://files.rcsb.org/download/"
CASES = {"bevacizumab": ("GDPa1-023", "7V5N"), "trastuzumab": ("GDPa1-230", "1N8Z")}
MEASUREMENTS = (("Titer", "mg/L"), ("SEC %Monomer", "%"))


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
        raise AssertionError("GDPa1 CSV must contain the two named antibody rows.")

    records = []
    candidate_ids, component_ids = {}, {}
    structure_evidence = []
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
                writer.writerow({"candidate": candidate, "metric": metric, "value": row[metric], "unit": unit,
                    "kind": "Reference measured", "sample": row_id, "conditions": "", "source": DATA_URL,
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
                raise AssertionError(f"No exact deposited fragment maps to {candidate} {label}.")
            chain = min(packet["mappings"], key=lambda key:(-sum(value is not None for value in packet["mappings"][key]), key))
            mapping = packet["mappings"][chain]
            coverage = packet["coverage"][chain]
            independent = independent_mapping_check(cif, chain, component["seq"], mapping, coverage)
            structures.save(path, packet, chain, "Experimental")
            structure = project.component_detail(path, component["id"])["structures"][-1]
            structure_evidence.append({"candidate": candidate, "component": label, "pdb": pdb,
                "coordinate_sha256": cif_sha, "structure_id": structure["id"], **independent})

    current = project.summary(path)
    observations = current["observations"]
    if len(observations) != 4 or any(row["statistic"] != "Reported" or row["n"] is not None
                                    or row["error"] is not None for row in observations):
        raise AssertionError("Summary values must remain Reported with missing n/error unfilled.")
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
    return {"dataset": DATASET, "dataset_url": DATA_URL, "raw_csv_sha256": dataset_sha,
            "dataset_notice": "CC BY 4.0 with restrictions on selling, transferring, or licensing the dataset itself; source data stays local.",
            "values": [list(row) for row in values], "structures": structure_evidence,
            "coding_links": linked, "candidate_ids": candidate_ids,
            "component_ids": {f"{candidate} / {label}": value for (candidate, label), value in component_ids.items()},
            "codon_metrics": codon_values,
            "measurement_count": len(observations), "condition_values_reported": False,
            "replicates_errors_n_reported": False, "hic_not_imported": "The official benchmark documents HIC as retention time but does not specify its unit in the CSV README.",
            "unmodified_source_csv_stored_in_project": True}


def select_plot_candidate(page, candidate_id):
    custom = page.locator("#plot").evaluate("element => element.data[0].customdata")
    index = next(i for i, values in enumerate(custom) if values[0] == candidate_id)
    marker = page.locator("#plot .point").nth(index)
    box = marker.bounding_box()
    if not box:
        raise AssertionError("Plot point is not visible.")
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)


def plot_candidate_data(page, candidate_id):
    custom = page.locator("#plot").evaluate("element => element.data[0].customdata")
    return next(values for values in custom if values[0] == candidate_id)


def png_info(path):
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError(f"Invalid PNG file: {path.name}")
    return {"file": path.name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "pixels": struct.unpack(">II", data[16:24])}


def run_workflow(path, output_dir, executable, setup):
    output_dir.mkdir(parents=True, exist_ok=True)
    plot_png = output_dir / "titer-comparison.png"
    codon_plot_png = output_dir / "titer-versus-cai.png"
    structure_png = output_dir / "trastuzumab-heavy-chain-structure.png"
    fasta_path = output_dir / "trastuzumab-heavy-chain.fasta"
    trastuzumab_id = setup["candidate_ids"]["trastuzumab"]
    heavy = setup["component_ids"]["trastuzumab / Heavy chain"]
    heavy_dna = setup["component_ids"]["trastuzumab / Heavy chain DNA"]
    bevacizumab_heavy = setup["component_ids"]["bevacizumab / Heavy chain"]
    expected_coordinate = next(r for r in setup["structures"]
                               if r["candidate"] == "trastuzumab" and r["component"] == "Heavy chain")
    reference_coordinate = next(r for r in setup["structures"]
                                if r["candidate"] == "bevacizumab" and r["component"] == "Heavy chain")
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

    def exercise(page, pid):
        expect(page.locator("#tree .candidate")).to_have_count(2, timeout=30000)
        metric_option = page.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "Titer")
        if not metric_option:
            raise AssertionError("GDPa1 Titer values are missing from Plots.")
        page.locator("#metric").select_option(metric_option)
        expect(page.locator("#plot .point")).to_have_count(2, timeout=30000)
        expect(page.locator("#axisContext")).to_contain_text("Titer")
        expect(page.locator("#axisContext")).to_contain_text("mg/L")
        row = page.locator(f'#tree .candidate[data-key="{trastuzumab_id}"]')
        expect(row).to_contain_text("352.37")
        select_plot_candidate(page, trastuzumab_id)
        expect(row).to_have_attribute("data-selected", "true")
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain")

        page.locator("#measurementDetails").click()
        expect(page.locator("#recordRows")).to_contain_text("352.37")
        expect(page.locator("#recordRows")).to_contain_text("GDPa1-230")
        expect(page.locator("#recordRows")).to_contain_text(DATA_URL)
        page.screenshot(path=str(output_dir / "titer-source-record.png"))
        page.locator("#recordsDialog .close").click()

        page.locator("#numberingToggle").click()
        add_to_comparison = page.get_by_role("button", name="Add to comparison", exact=True)
        expect(add_to_comparison).to_be_enabled(timeout=30000)
        add_to_comparison.click()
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
        page.locator("#pos").fill(str(position))
        page.locator("#pos").press("Enter")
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
        expect(page.locator("#plot .point")).to_have_count(2)
        page.screenshot(path=str(output_dir / "sec-monomer-comparison.png"))
        page.locator("#metric").select_option(metric_option)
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
            page.locator("#calculateCodonMetrics").click()
            expect(page.locator("#codonMetricResult .codon-values dd")).to_have_count(3, timeout=30000)
            ui_values = page.locator("#codonMetricResult .codon-values dd").all_text_contents()
            observed = setup["codon_metrics"][candidate]
            expected_values = [f'{observed["cai"]:.4f}', f'{observed["tai"]:.4f}', f'{observed["gc_percent"]:.4f}%']
            if ui_values != expected_values:
                raise AssertionError(f"GUI codon values differ from independently stored GDPa1 results: {ui_values} != {expected_values}")
            expect(page.locator("#codonMetricResult")).to_contain_text("CAI source")
            expect(page.locator("#codonMetricResult")).to_contain_text("tAI source")
            expect(page.locator("#propertiesResult")).not_to_have_attribute("aria-busy", "true", timeout=30000)
            page.locator("#propertiesPanel").evaluate("""panel => {
              const values=panel.querySelector('#codonMetricResult .codon-values');
              panel.scrollTop=Math.max(0,panel.scrollTop+values.getBoundingClientRect().bottom-panel.getBoundingClientRect().bottom+8);
            }""")
            if page.locator("#sequenceBody").evaluate("element => element.getBoundingClientRect().height") < 35:
                raise AssertionError("The Properties panel obscured the sequence viewport.")
            page.screenshot(path=str(output_dir / f'{candidate}-heavy-codon-metrics.png'))

        cai_option = page.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "CAI")
        if not cai_option:
            raise AssertionError("Calculated CAI values are missing from Plots.")
        page.locator("#metric").select_option(cai_option)
        expect(page.locator("#axisContext")).to_contain_text("CAI")
        expect(page.locator("#plotInfo")).to_contain_text("2 sequence values")
        expect(page.locator("#plot .point")).to_have_count(2)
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
        expect(page.locator("#plotInfo")).to_contain_text("2 paired candidates", timeout=30000)
        expect(page.locator("#plot .point")).to_have_count(2)
        target_data = plot_candidate_data(page, trastuzumab_id)
        feature_index = setup["codon_metrics"]["trastuzumab"]["feature_index"]
        if target_data[1] != heavy_dna or target_data[4] != feature_index:
            raise AssertionError(f"Titer×CAI plot point lost exact DNA/CDS lineage: {target_data}")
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
            "paired_candidates": 2,
            "trastuzumab_plot_customdata": target_data,
            "selected_component": heavy_dna,
            "selected_feature_index": feature_index,
            "cai": setup["codon_metrics"]["trastuzumab"]["cai"],
        }
        page.screenshot(path=str(output_dir / "titer-versus-cai-exact-cds.png"))
        page.locator("#exportPlot").click()
        choose_file(pid, codon_plot_png)
        expect(page.locator("#status")).to_contain_text("Plot image saved", timeout=30000)
        page.evaluate("async () => { await save(); return true; }")
        page.screenshot(path=str(output_dir / "workspace-before-restart.png"))

    gui = run(path, output_dir, False, executable, exercise, window_size=(1360, 900))

    def resume(page, _pid):
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain DNA", timeout=30000)
        expect(page.locator("#axisContext")).to_contain_text("Titer")
        expect(page.locator("#axisContext")).to_contain_text("mg/L")
        expect(page.locator("#axisContext")).to_contain_text("CAI")
        expect(page.locator(f'#tree .candidate[data-key="{trastuzumab_id}"]')).to_have_attribute("data-selected", "true")
        expect(page.locator("#plot .point")).to_have_count(2)
        if page.locator("#propertiesPanel").is_hidden():
            page.locator("#propertiesToggle").click()
        observed = setup["codon_metrics"]["trastuzumab"]
        expect(page.locator("#codonMetricFeature")).to_have_value(str(observed["feature_index"]))
        resumed_customdata = plot_candidate_data(page, trastuzumab_id)
        if resumed_customdata[1] != heavy_dna or resumed_customdata[4] != observed["feature_index"]:
            raise AssertionError(f"Reopened Titer×CAI plot lost its exact DNA/CDS lineage: {resumed_customdata}")
        scatter_lineage["after_restart"] = {
            "y_axis": page.locator("#metric").locator("option:checked").inner_text(),
            "x_axis": page.locator("#xMetric").locator("option:checked").inner_text(),
            "trastuzumab_plot_customdata": resumed_customdata,
            "selected_component": heavy_dna,
            "selected_feature_index": observed["feature_index"],
        }
        page.screenshot(path=str(output_dir / "workspace-after-restart.png"))
        expect(page.locator("#codonMetricResult .codon-values dd")).to_have_count(3, timeout=30000)
        resumed = page.locator("#codonMetricResult .codon-values dd").all_text_contents()
        expected_values = [f'{observed["cai"]:.4f}', f'{observed["tai"]:.4f}', f'{observed["gc_percent"]:.4f}%']
        if resumed != expected_values:
            raise AssertionError(f"Saved codon values changed after reopening: {resumed} != {expected_values}")
        if page.locator("#propertiesPanel").is_visible():
            page.locator("#propertiesToggle").click()
        page.locator(f'#tree .part[data-key="{heavy}"]').click()
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain")
        page.locator("#pos").fill(str(position))
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_contain_text(expected_label, timeout=30000)
        cai_option = page.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", "CAI")
        page.locator("#metric").select_option(cai_option)
        expect(page.locator("#plot .point")).to_have_count(2)
        select_plot_candidate(page, trastuzumab_id)
        expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain DNA")
        expect(page.locator("#codonMetricFeature")).to_have_value(str(observed["feature_index"]))
        expect(page.locator("#propertiesResult")).not_to_have_attribute("aria-busy", "true", timeout=30000)
        page.locator("#propertiesPanel").evaluate("""panel => {
          const values=panel.querySelector('#codonMetricResult .codon-values');
          panel.scrollTop=Math.max(0,panel.scrollTop+values.getBoundingClientRect().bottom-panel.getBoundingClientRect().bottom+8);
        }""")
        page.screenshot(path=str(output_dir / "codon-metrics-after-restart.png"))

    restarted = run(path, output_dir, False, executable, resume, window_size=(1360, 900))
    saved = project.summary(path)
    values = sorted((row["candidate"],row["metric"],row["value"],row["unit"],row["statistic"],row["n"],row["error"])
                    for row in saved["observations"] if row["kind"] == "Reference measured")
    if len(values) != 4 or any(row[4] != "Reported" or row[5] is not None or row[6] is not None for row in values):
        raise AssertionError("GDPa1 values or their unreported summary metadata changed after reopening.")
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
                or row["region"] != "Whole CDS"):
            raise AssertionError(f"Saved sequence metric lost its value or DNA/CDS identity: {key} {row}")
    return {"source_gui": gui, "reopened_gui": restarted,
            "codon_scatter_lineage": scatter_lineage,
            "codon_metric_values_after_restart": setup["codon_metrics"],
            "measurements_after_restart": [list(row) for row in values],
            "outputs": {"plot": png_info(plot_png), "structure": png_info(structure_png),
                        "codon_plot": png_info(codon_plot_png),
                        "fasta": {"file": fasta_path.name, "length": len(project.component_detail(path, heavy)["seq"]),
                                  "sha256": hashlib.sha256(fasta_path.read_bytes()).hexdigest(), "matches_source_component": True}},
            "numbered_difference": {"scheme": "IMGT", "position": "58", "region": "CDR2",
                                    "bevacizumab": {"residue": "T", "sequence_position": numbered_position,
                                                    "coordinate": reference_label},
                                    "trastuzumab": {"residue": "P", "sequence_position": numbered_position,
                                                    "coordinate": numbered_label}},
            "reopened_selection": {"candidate": "trastuzumab", "component": "Heavy chain",
                                    "position": position, "residue": expected_residue,
                                    "coordinate": expected_label, "metric": "Titer", "value": 352.37}}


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
            destination = output.parent / name
            results[name] = {"setup": setup, "gui": run_workflow(case, destination, binary, setup),
                             "executable_sha256": hashlib.sha256(Path(binary).read_bytes()).hexdigest() if binary else None}
    evidence = {"objective": "Two real GDPa1 IgGs: reported Titer/SEC → source coding DNA → Titer×CAI comparison → full HC → exact Fab mmCIF residue → plot, export, and reopen.",
                "runs": results,
                "not_claimed": ["AC-07 full acceptance: this two-antibody sample has no measured RNA values, replicate/errors, or assay conditions; two paired values do not establish a scientific correlation or predictive validity.",
                                "AC-08 SAP/correlation: imported SEC values are not correlated with SAP; no SAP values were fabricated.",
                                "Original assay figure reconstruction: this replay plots released per-antibody summary values." ]}
    output.write_text(json.dumps(evidence, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--public-data", required=True, type=Path,
                        help="Directory containing GDPa1 CSV and local 7V5N.cif / 1N8Z.cif.")
    parser.add_argument("--executable", type=Path, help="Also replay the current packaged executable.")
    arguments = parser.parse_args()
    verify(arguments.output, arguments.public_data, arguments.executable)
