from pathlib import Path

from antibody_insight import structures


ROOT = Path(__file__).resolve().parents[1]


def pdb_ssbond(second_insertion="A"):
    line = [" "] * 80
    line[0:6] = "SSBOND"
    line[7:10] = f"{1:3d}"
    line[11:14] = "CYS"
    line[15] = "A"
    line[17:21] = f"{10:4d}"
    line[21] = " "
    line[25:28] = "CYS"
    line[29] = "A"
    line[31:35] = f"{10:4d}"
    line[35] = second_insertion
    return "".join(line)


def cysteine_pdb(ssbond=True):
    text = (ROOT / "examples" / "synthetic-peptide.pdb").read_text(encoding="ascii")
    text = text.replace("MET", "CYS").replace("ALA", "CYS")
    if ssbond:
        lines = text.splitlines()
        lines.insert(2, pdb_ssbond())
        text = "\n".join(lines) + "\n"
    return text.encode("ascii")


def cif_connection(kind="disulf", chain2="A", residue2="10", insertion2="A"):
    return f"""data_synthetic
loop_
_struct_conn.id
_struct_conn.conn_type_id
_struct_conn.ptnr1_auth_asym_id
_struct_conn.ptnr1_auth_seq_id
_struct_conn.pdbx_ptnr1_PDB_ins_code
_struct_conn.ptnr1_label_comp_id
_struct_conn.ptnr2_auth_asym_id
_struct_conn.ptnr2_auth_seq_id
_struct_conn.pdbx_ptnr2_PDB_ins_code
_struct_conn.ptnr2_label_comp_id
conn1 {kind} A 10 . CYS {chain2} {residue2} {insertion2} CYS
"""


MAPPING = {"A": [[10, ""], [10, "A"]]}


def test_pdb_ssbond_maps_exact_insertion_code_and_is_saved_with_structure(tmp_path):
    component = {"id": "component", "kind": "AA", "seq": "CC"}
    packet = structures.parse_coordinates(cysteine_pdb(), "synthetic-disulfide.pdb", component)

    assert packet["mappings"] == MAPPING
    assert packet["disulfides"]["A"] == [{
        "kind": "disulfide",
        "source_record": "1",
        "endpoints": [
            {"chain": "A", "author_residue": [10, ""], "residue_name": "CYS", "sequence_position": 1},
            {"chain": "A", "author_residue": [10, "A"], "residue_name": "CYS", "sequence_position": 2},
        ],
    }]


def test_pdb_nearby_cysteines_without_ssbond_are_not_inferred():
    packet = structures.parse_coordinates(cysteine_pdb(ssbond=False), "nearby-cysteines.pdb",
                                          {"id": "component", "kind": "AA", "seq": "CC"})

    assert packet["disulfides"] == {"A": []}


def test_mm_cif_disulfide_uses_exact_chain_and_insertion_code():
    links = structures._disulfide_links(cif_connection(), "explicit.cif", MAPPING)

    assert links["A"][0]["endpoints"][1]["sequence_position"] == 2
    assert links["A"][0]["endpoints"][1]["author_residue"] == [10, "A"]


def test_mm_cif_unmapped_partner_stays_unmapped_and_non_disulfide_is_ignored():
    cross_chain = structures._disulfide_links(
        cif_connection(chain2="B", residue2="8", insertion2="."), "cross-chain.cif", MAPPING)
    non_disulfide = structures._disulfide_links(
        cif_connection(kind="covale"), "covalent-not-disulfide.cif", MAPPING)

    assert cross_chain["A"][0]["endpoints"][0]["sequence_position"] == 1
    assert cross_chain["A"][0]["endpoints"][1]["sequence_position"] is None
    assert non_disulfide == {"A": []}


def test_mm_cif_wrong_insertion_code_is_not_assigned_to_nearby_residue():
    links = structures._disulfide_links(
        cif_connection(insertion2="B"), "wrong-insertion.cif", MAPPING)

    assert links["A"][0]["endpoints"][1]["sequence_position"] is None
