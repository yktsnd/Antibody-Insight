import hashlib
from pathlib import Path

from antibody_insight import desktop, imports, project, properties, structures


FIXTURE = Path(__file__).resolve().parent / "fixtures" / "cds_plus.gb"


def _alanine_pdb(cb_y):
    atoms = [
        ("N", "N", (0.000, 0.000, 0.000)),
        ("CA", "C", (1.450, 0.000, 0.000)),
        ("C", "C", (2.100, 1.320, 0.000)),
        ("O", "O", (1.490, 2.390, 0.000)),
        ("CB", "C", (1.951, cb_y, -1.248)),
    ]
    lines = []
    for serial, (name, element, xyz) in enumerate(atoms, 1):
        atom_name = f" {name:<3}"
        lines.append(
            f"ATOM  {serial:5d} {atom_name} ALA A   1    "
            f"{xyz[0]:8.3f}{xyz[1]:8.3f}{xyz[2]:8.3f}  1.00 20.00          {element:>2}  "
        )
    return ("\n".join(lines) + "\nEND   \n").encode("ascii")


def _measurement(path, value, sample, source, time):
    path.write_text(
        "candidate,metric,value,unit,kind,sample,conditions,source,event_time\n"
        f"Cache candidate,Expression,{value},ng/mL,Measured,{sample},test,{source},{time}\n",
        encoding="utf-8",
    )
    return imports.parse_file(path)


def test_only_analyses_with_changed_sequence_or_coordinates_are_recomputed(tmp_path):
    database = tmp_path / "cache-dependencies.ais"
    project.create_project(database)

    original_packet = imports.parse_file(FIXTURE)
    original_packet["records"][0].update(candidate="Cache candidate", component="CDS original")
    dna_original = project.commit(database, original_packet)[0]

    variant_file = tmp_path / "synonymous.gbk"
    original_text = FIXTURE.read_text(encoding="utf-8")
    assert original_text.count("ccatggcttaa") == 1
    variant_file.write_text(original_text.replace("ccatggcttaa", "ccatggcctaa"), encoding="utf-8")
    variant_packet = imports.parse_file(variant_file)
    variant_packet["records"][0].update(candidate="Cache candidate", component="CDS synonymous")
    dna_variant = project.commit(database, variant_packet)[0]

    original_detail = project.component_detail(database, dna_original)
    variant_detail = project.component_detail(database, dna_variant)
    cds_index = next(i for i, feature in enumerate(original_detail["features"]) if feature["type"] == "CDS")
    assert original_detail["features"][cds_index]["translation"] == variant_detail["features"][cds_index]["translation"] == "MA"
    original_properties = properties.sequence_summary(original_detail["features"][cds_index]["translation"], "AA")
    variant_properties = properties.sequence_summary(variant_detail["features"][cds_index]["translation"], "AA")
    assert original_properties == variant_properties

    app = desktop.Desktop(database)
    session = app.current()["session"]
    original_codon = app.calculate_codon_metrics(session, dna_original, cds_index, "human")
    variant_codon = app.calculate_codon_metrics(session, dna_variant, cds_index, "human")
    original_rna = app.calculate_rna_metrics(session, dna_original, cds_index)
    variant_rna = app.calculate_rna_metrics(session, dna_variant, cds_index)
    assert original_codon["input"]["sequence_sha256"] != variant_codon["input"]["sequence_sha256"]
    assert original_codon["cai"] != variant_codon["cai"]
    assert original_codon["tai"] != variant_codon["tai"]
    assert original_rna["input_sha256"] != variant_rna["input_sha256"]
    assert original_rna["id"] != variant_rna["id"]
    original_codon_again = app.calculate_codon_metrics(session, dna_original, cds_index, "human")
    variant_codon_again = app.calculate_codon_metrics(session, dna_variant, cds_index, "human")
    original_rna_again = app.calculate_rna_metrics(session, dna_original, cds_index)
    variant_rna_again = app.calculate_rna_metrics(session, dna_variant, cds_index)
    assert original_codon_again["reused"] and original_codon_again["id"] == original_codon["id"]
    assert variant_codon_again["reused"] and variant_codon_again["id"] == variant_codon["id"]
    assert original_rna_again["reused"] and original_rna_again["id"] == original_rna["id"]
    assert variant_rna_again["reused"] and variant_rna_again["id"] == variant_rna["id"]

    raw_aa = b">Cache candidate Peptide\nA\n"
    aa_packet = {
        "mode": "sequence",
        "records": [imports.record("Cache candidate", "Peptide", "AA", "A")],
        "filename": "peptide.fasta",
        "sha": hashlib.sha256(raw_aa).hexdigest(),
        "raw": raw_aa,
    }
    peptide = project.commit(database, aa_packet)[0]
    peptide_detail = project.component_detail(database, peptide)
    structures.save(database, structures.parse_coordinates(_alanine_pdb(-0.742), "surface-a.pdb", peptide_detail),
                    "A", "Experimental")
    structures.save(database, structures.parse_coordinates(_alanine_pdb(-2.5), "surface-b.pdb", peptide_detail),
                    "A", "Experimental")
    structure_ids = {item["filename"]: item["id"] for item in project.component_detail(database, peptide)["structures"]}
    first_sap = app.calculate_sap(session, peptide, structure_ids["surface-a.pdb"])
    changed_structure_sap = app.calculate_sap(session, peptide, structure_ids["surface-b.pdb"])
    restored_sap = app.calculate_sap(session, peptide, structure_ids["surface-a.pdb"])
    assert first_sap["reused"] is False
    assert changed_structure_sap["reused"] is False
    assert changed_structure_sap["analysis_id"] != first_sap["analysis_id"]
    assert changed_structure_sap["value"] != first_sap["value"]
    assert restored_sap["reused"] is True and restored_sap["analysis_id"] == first_sap["analysis_id"]
    codon_after_structure = app.calculate_codon_metrics(session, dna_original, cds_index, "human")
    rna_after_structure = app.calculate_rna_metrics(session, dna_original, cds_index)
    assert codon_after_structure["reused"] and codon_after_structure["id"] == original_codon["id"]
    assert rna_after_structure["reused"] and rna_after_structure["id"] == original_rna["id"]

    measurements_file = tmp_path / "expression.csv"
    project.commit(database, _measurement(measurements_file, 10, "Sample A", "source-a", "2026-12-03T00:00:00Z"))
    project.commit(database, _measurement(measurements_file, 12, "Sample B", "source-b", "2026-12-03T00:01:00Z"))
    measurement_rows = [row for row in project.summary(database)["observations"] if row["metric"] == "Expression"]
    assert [(row["value"], row["source"]) for row in measurement_rows] == [(10.0, "source-a"), (12.0, "source-b")]
    codon_after_measurement = app.calculate_codon_metrics(session, dna_original, cds_index, "human")
    rna_after_measurement = app.calculate_rna_metrics(session, dna_original, cds_index)
    sap_after_measurement = app.calculate_sap(session, peptide, structure_ids["surface-a.pdb"])
    assert codon_after_measurement["reused"] and codon_after_measurement["id"] == original_codon["id"]
    assert rna_after_measurement["reused"] and rna_after_measurement["id"] == original_rna["id"]
    assert sap_after_measurement["reused"] and sap_after_measurement["analysis_id"] == first_sap["analysis_id"]
