from antibody_insight import structures


MAPPING = {"A": [[12, ""], [13, "A"]]}


def cif_connection(kind="covale", protein_chain="A", protein_number="12", protein_insertion=".",
                  protein_comp="ASN", sugar_chain="A", sugar_number="900", sugar_comp="NAG",
                  sugar_type="D-saccharide, beta linking"):
    return f"""data_synthetic
loop_
_chem_comp.id
_chem_comp.type
ASN 'L-peptide linking'
CYS 'L-peptide linking'
NAG '{sugar_type}'
LIG 'non-polymer'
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
conn1 {kind} {protein_chain} {protein_number} {protein_insertion} {protein_comp} {sugar_chain} {sugar_number} . {sugar_comp}
"""


def test_explicit_covalent_saccharide_attachment_maps_protein_and_preserves_sugar_source():
    links = structures._glycan_links(cif_connection(), "source.cif", MAPPING)

    assert links["A"] == [{
        "kind": "glycan",
        "source_record": "conn1",
        "chemical_type": "D-saccharide, beta linking",
        "endpoints": [
            {"chain": "A", "author_residue": [12, ""], "residue_name": "ASN",
             "sequence_position": 1, "chemical_type": ""},
            {"chain": "A", "author_residue": [900, ""], "residue_name": "NAG",
             "sequence_position": None, "chemical_type": "D-saccharide, beta linking"},
        ],
    }]


def test_non_sugar_covalent_links_and_sugar_to_sugar_links_are_not_sites():
    non_sugar = structures._glycan_links(
        cif_connection(sugar_comp="LIG"), "source.cif", MAPPING)
    sugar_to_sugar = structures._glycan_links(
        cif_connection(protein_number="900", protein_comp="NAG", sugar_number="901"),
        "source.cif", MAPPING)

    assert non_sugar == {"A": []}
    assert sugar_to_sugar == {"A": []}


def test_only_supported_covalent_glycan_connection_types_are_used():
    noncovalent = structures._glycan_links(
        cif_connection(kind="hydrog"), "source.cif", MAPPING)

    assert noncovalent == {"A": []}


def test_exact_protein_insertion_code_is_required_and_glycan_endpoint_is_never_sequence_mapped():
    wrong_insertion = structures._glycan_links(
        cif_connection(protein_number="13", protein_insertion="B"), "source.cif", MAPPING)
    exact_site_shared_author_number = structures._glycan_links(
        cif_connection(sugar_number="12"), "source.cif", MAPPING)

    assert wrong_insertion == {"A": []}
    assert exact_site_shared_author_number["A"][0]["endpoints"][1]["sequence_position"] is None


def test_missing_saccharide_chemical_classification_fails_closed():
    unsupported = cif_connection(sugar_type="non-polymer")
    links = structures._glycan_links(unsupported, "source.cif", MAPPING)

    assert links == {"A": []}


def test_pdb_records_do_not_infer_glycan_attachment_from_coordinates():
    links = structures._glycan_links("HETATM NAG near ASN", "source.pdb", MAPPING)

    assert links == {"A": []}
