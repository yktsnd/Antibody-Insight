from antibody_insight import imports


def test_multifasta_auto_type_and_explicit_header_grouping(tmp_path):
    source = tmp_path / "candidates.fasta"
    source.write_text(
        ">Clone A | Heavy chain\nEVQLVESGGG\n"
        ">Clone A_LC\nEIVLTQSPGT\n"
        ">Reporter construct\nATGCGTACGTAA\n",
        encoding="utf-8",
    )

    packet = imports.parse_file(source, "auto")

    assert [(row["candidate"], row["component"], row["kind"]) for row in packet["records"]] == [
        ("Clone A", "Heavy chain", "AA"),
        ("Clone A", "LC", "AA"),
        ("Reporter construct", "Reporter construct", "DNA"),
    ]


def test_fasta_auto_does_not_override_an_explicit_molecule_type(tmp_path):
    source = tmp_path / "short.fasta"
    source.write_text(">short DNA construct\nATGC\n", encoding="utf-8")

    packet = imports.parse_file(source, "AA")

    assert packet["records"][0]["kind"] == "AA"
    assert packet["records"][0]["sequence"] == "ATGC"
