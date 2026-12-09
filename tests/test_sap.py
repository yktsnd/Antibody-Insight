import json
import hashlib
from pathlib import Path

import pytest

from antibody_insight import imports, project, sap, structures
from sap_independent_reference import direct_reference


def alanine_pdb():
    atoms = [
        ("N", "N", (0.000, 0.000, 0.000)),
        ("CA", "C", (1.450, 0.000, 0.000)),
        ("C", "C", (2.100, 1.320, 0.000)),
        ("O", "O", (1.490, 2.390, 0.000)),
        ("CB", "C", (1.951, -0.742, -1.248)),
    ]
    lines = []
    for serial, (name, element, (x, y, z)) in enumerate(atoms, 1):
        atom_name = f" {name:<3}" if len(name) < 4 else name
        lines.append(
            f"ATOM  {serial:5d} {atom_name} ALA A   1    {x:8.3f}{y:8.3f}{z:8.3f}"
            f"  1.00 20.00          {element:>2}  "
        )
    return "\n".join(lines) + "\nEND   \n"


def add_protein_chain(pdb, chain_id, offset=(0.0, 0.0, 0.0)):
    lines = [line for line in pdb.splitlines() if line.startswith("ATOM  ") and line[21:22] == "A"]
    additions = []
    for serial, line in enumerate(lines, len(lines) + 1):
        xyz = [float(line[start:start + 8]) + delta for start, delta in zip((30, 38, 46), offset)]
        additions.append(line[:6] + f"{serial:5d}" + line[11:21] + chain_id + line[22:30]
                         + "".join(f"{value:8.3f}" for value in xyz) + line[54:])
    return pdb.replace("END   \n", "\n".join(additions) + "\nEND   \n")


def water_chain_pdb(chain_id="B"):
    water = ("HETATM    6  O   HOH " + chain_id + "   1       0.000   0.000   0.000"
             "  1.00 20.00           O  \n")
    return alanine_pdb().replace("END   \n", water + "END   \n")


def test_static_sap_scores_a_complete_mapped_residue_deterministically():
    first = sap.calculate(alanine_pdb(), "A", "A", [[1, ""]])
    second = sap.calculate(alanine_pdb(), "A", "A", [[1, ""]])

    assert first["metric"] == "SAP positive atom-score sum"
    assert first["unit"] == "SAP score"
    assert first["value"] == pytest.approx(0.6366071475472713, abs=1e-12)
    assert first["residues"][0]["position"] == 1
    assert first["residues"][0]["symbol"] == "A"
    assert first["residues"][0]["value"] > 0
    assert second["value"] == pytest.approx(first["value"])
    assert first["scored_positions"] == 1


def test_static_sap_ignores_unselected_chains():
    single_chain = alanine_pdb()
    second_chain = "\n".join(
        line[:21] + "B" + line[22:]
        for line in single_chain.splitlines()
        if line.startswith("ATOM  ")
    )
    two_chains = single_chain.replace("END   \n", second_chain + "\nEND   \n")

    isolated = sap.calculate(single_chain, "A", "A", [[1, ""]])
    with_other_chain_present = sap.calculate(two_chains, "A", "A", [[1, ""]])

    assert with_other_chain_present["value"] == pytest.approx(isolated["value"])
    assert with_other_chain_present["residues"] == isolated["residues"]


def test_explicit_protein_context_changes_sap_but_ignores_other_chains():
    isolated_pdb = alanine_pdb()
    context_pdb = add_protein_chain(isolated_pdb, "B", (2.0, 0.0, 0.0))
    context_with_unselected = add_protein_chain(context_pdb, "C", (0.0, 2.0, 0.0))

    isolated = sap.calculate(isolated_pdb, "A", "A", [[1, ""]])
    contextual = sap.calculate(context_pdb, "A", "A", [[1, ""]], context_chain_id="B")
    with_unselected = sap.calculate(context_with_unselected, "A", "A", [[1, ""]], context_chain_id="B")

    assert contextual["context_chain"] == "B"
    assert contextual["metric"] == "SAP positive atom-score sum (explicit chain context)"
    assert isolated["metric"] == "SAP positive atom-score sum"
    assert contextual["conditions"] == json.dumps(sap.parameters("B"), sort_keys=True, separators=(",", ":"))
    assert isolated["value"] == pytest.approx(0.6366071475472713, abs=1e-12)
    assert contextual["value"] == pytest.approx(0.8458147383742978, abs=1e-12)
    assert with_unselected["value"] == pytest.approx(contextual["value"])
    assert with_unselected["residues"] == contextual["residues"]


def test_direct_reference_matches_explicit_context_sap_without_spatial_cells():
    pdb = add_protein_chain(alanine_pdb(), "B", (2.0, 0.0, 0.0))
    production = sap.calculate(pdb, "A", "A", [[1, ""]], context_chain_id="B")
    reference = direct_reference(pdb, "A", "A", [[1, ""]], context_chain_id="B")

    assert production["value"] == pytest.approx(reference["value"], abs=1e-10)
    assert production["mapped_positions"] == reference["mapped_positions"] == 1
    assert production["scored_positions"] == reference["scored_positions"] == 1
    assert production["residues"][0]["position"] == reference["residues"][0]["position"] == 1
    assert production["residues"][0]["symbol"] == reference["residues"][0]["symbol"] == "A"
    assert production["residues"][0]["value"] == pytest.approx(reference["residues"][0]["value"], abs=1e-12)


@pytest.mark.parametrize(
    ("pdb", "context", "message"),
    [
        (alanine_pdb(), "A", "different structure chain"),
        (alanine_pdb(), "B", "unavailable in this structure"),
        (water_chain_pdb(), "B", "no standard protein residues"),
    ],
)
def test_direct_reference_rejects_invalid_context_chain(pdb, context, message):
    with pytest.raises(ValueError, match=message):
        direct_reference(pdb, "A", "A", [[1, ""]], context_chain_id=context)


def test_static_sap_includes_a_neighbor_exactly_five_angstroms_away_across_cell_boundary():
    pdb = add_protein_chain(alanine_pdb(), "B", (5.0, 0.0, 0.0))
    result = sap.calculate(pdb, "A", "A", [[1, ""]], context_chain_id="B")

    assert result["value"] == pytest.approx(0.5095424144682796, abs=1e-12)
    assert result["residues"][0]["value"] == pytest.approx(0.10190848289365592, abs=1e-12)


@pytest.mark.parametrize(
    ("pdb", "context", "message"),
    [
        (alanine_pdb(), "A", "different structure chain"),
        (alanine_pdb(), "B", "unavailable in this structure"),
        (water_chain_pdb(), "B", "no standard protein residues"),
    ],
)
def test_explicit_sap_context_rejects_invalid_chains(pdb, context, message):
    with pytest.raises(ValueError, match=message):
        sap.calculate(pdb, "A", "A", [[1, ""]], context_chain_id=context)


def test_static_sap_rejects_a_mapped_chain_with_incomplete_sidechains():
    fixture = Path("examples/synthetic-peptide.pdb").read_text(encoding="utf-8")

    with pytest.raises(ValueError, match="complete standard side chain"):
        sap.calculate(fixture, "A", "MA", [[10, ""], [10, "A"]])


def test_static_sap_does_not_infer_noncanonical_residue_hydrophobicity():
    with pytest.raises(ValueError, match="standard amino acids"):
        sap.calculate(alanine_pdb(), "A", "AX", [[1, ""], None])


def test_static_sap_parameters_are_self_identifying_and_glycine_zero():
    values = sap.parameters()
    checksum = values.pop("sha256")
    encoded = json.dumps(values, ensure_ascii=True, sort_keys=True, separators=(",", ":"))

    assert sap.HYDROPHOBICITY["G"] == 0
    assert sap.HYDROPHOBICITY["F"] > 0 > sap.HYDROPHOBICITY["R"]
    assert checksum == hashlib.sha256(encoded.encode("ascii")).hexdigest()
    assert sap.FULL_SIDECHAIN_SASA["A"] > 0
    assert sap.FULL_SIDECHAIN_SASA["G"] == 0


def test_structure_bound_sap_is_saved_reused_and_visible_for_the_representative(tmp_path):
    path = tmp_path / "sap.ais"
    project.create_project(path)
    sequence = imports.record("Candidate", "Heavy chain", "AA", "A")
    source = b">Candidate Heavy chain\nA\n"
    component = project.commit(path, {"mode": "sequence", "records": [sequence],
                                      "filename": "candidate.fasta",
                                      "sha": hashlib.sha256(source).hexdigest(), "raw": source})[0]
    detail = project.component_detail(path, component)
    coordinates = alanine_pdb().encode("ascii")
    packet = structures.parse_coordinates(coordinates, "sap-fixture.pdb", detail)
    structures.save(path, packet, "A", "Experimental")
    structure_id = project.component_detail(path, component)["structures"][0]["id"]
    result = sap.calculate(packet["display"], "A", "A", packet["mappings"]["A"])
    sequence_hash = hashlib.sha256(b"A").hexdigest()

    from antibody_insight.desktop import Desktop
    desktop = Desktop(path)
    saved = desktop.calculate_sap(desktop._session, component, structure_id)
    reused = desktop.calculate_sap(desktop._session, component, structure_id)

    assert saved["analysis_id"] == reused["analysis_id"]
    assert reused["reused"] is True
    with project.connection(path) as db:
        loaded = desktop.sap_values(desktop._session, component, structure_id)
        assert loaded["residues"] == result["residues"]
        assert db.execute("SELECT COUNT(*) FROM sap_analysis").fetchone()[0] == 1
        assert db.execute("SELECT COUNT(*) FROM structure_metric WHERE metric=?",
                          (result["metric"],)).fetchone()[0] == 1

    project.set_representative(path, component, structure_id)
    summary = project.summary(path)
    assert any(row["metric"] == result["metric"] and row["value"] == result["value"]
               for row in summary["observations"])

    with pytest.raises(ValueError, match="structure changed"):
        project.commit_sap_analysis(path, structure_id, component, "bad-hash", sequence_hash,
            sap.METHOD_VERSION, sap.parameters()["sha256"], packet["filename"], result)


def test_context_sap_has_distinct_cached_identity_and_survives_reload(tmp_path):
    path = tmp_path / "sap-context.ais"
    project.create_project(path)
    sequence = imports.record("Candidate", "Heavy chain", "AA", "A")
    source = b">Candidate Heavy chain\nA\n"
    component = project.commit(path, {"mode": "sequence", "records": [sequence],
                                      "filename": "candidate.fasta",
                                      "sha": hashlib.sha256(source).hexdigest(), "raw": source})[0]
    detail = project.component_detail(path, component)
    coordinates = add_protein_chain(alanine_pdb(), "B", (2.0, 0.0, 0.0)).encode("ascii")
    packet = structures.parse_coordinates(coordinates, "sap-context-fixture.pdb", detail)
    structures.save(path, packet, "A", "Experimental")
    structure_id = project.component_detail(path, component)["structures"][0]["id"]

    from antibody_insight.desktop import Desktop
    desktop = Desktop(path)
    contextual = desktop.calculate_sap(desktop._session, component, structure_id, "B")
    reused = desktop.calculate_sap(desktop._session, component, structure_id, "B")
    isolated = desktop.calculate_sap(desktop._session, component, structure_id)
    reloaded = desktop.sap_values(desktop._session, component, structure_id, "B")

    assert contextual["analysis_id"] == reused["analysis_id"]
    assert contextual["analysis_id"] == reloaded["analysis_id"]
    assert reused["reused"] is True
    assert isolated["analysis_id"] != contextual["analysis_id"]
    assert isolated["value"] != pytest.approx(contextual["value"])
    assert contextual["region"] == "Mapped registered Heavy chain"
    assert contextual["target_chain"] == "A"
    assert contextual["coordinate_scope"].startswith("Chain A · sequence positions")
    with project.connection(path) as db:
        assert db.execute("SELECT COUNT(*) FROM sap_analysis").fetchone()[0] == 2
