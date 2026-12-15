import pytest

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


def test_short_ambiguous_fasta_requires_explicit_type_for_auto(tmp_path):
    source = tmp_path / "short.fasta"
    source.write_text(">fragment\nACGT\n", encoding="utf-8")
    with pytest.raises(ValueError, match="Protein .* or DNA"):
        imports.parse_file(source, "auto")
    for kind in ("AA", "DNA"):
        row = imports.parse_file(source, kind)["records"][0]
        assert (row["kind"], row["sequence"]) == (kind, "ACGT")

    source.write_text(">short DNA construct\nACGY\n>peptide\nACGT\n", encoding="utf-8")
    assert [row["kind"] for row in imports.parse_file(source, "auto")["records"]] == ["DNA", "AA"]
