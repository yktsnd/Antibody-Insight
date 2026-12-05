"""Q1, R-08/R-21, AC-01/AC-03, V-09: synthetic CDS coordinate checks.

All expected coordinates below are hand-derived, 1-based positions in the
original DNA record and ordered in translation direction. The fixtures use
short, nonfunctional synthetic strings; the tests do not infer any biological
identity or mature-chain correspondence.
"""

from pathlib import Path

import pytest

from antibody_insight import imports


FIXTURES = Path(__file__).resolve().parent / "fixtures"


def cds_feature(filename):
    path = FIXTURES / filename
    record = imports.annotated(path.read_bytes(), ".gb", path.stem)[0]
    feature = next(feature for feature in record["features"] if feature["type"] == "CDS")
    return record, feature


@pytest.mark.parametrize(
    ("filename", "frame_offset", "protein", "codons", "stop", "flanks"),
    [
        # Forward 3..11: ATG(3,4,5) GCT(6,7,8) TAA(9,10,11).
        (
            "cds_plus.gb",
            0,
            "MA",
            [[3, 4, 5], [6, 7, 8]],
            [9, 10, 11],
            [1, 2],
        ),
        # complement(3..11): ATG(11,10,9) GCT(8,7,6) TAA(5,4,3).
        (
            "cds_reverse.gb",
            0,
            "MA",
            [[11, 10, 9], [8, 7, 6]],
            [5, 4, 3],
            [1, 2, 12, 13],
        ),
        # join(1..4,10..14): the GCT codon crosses the join after base 4.
        (
            "cds_join_boundary.gb",
            0,
            "MA",
            [[1, 2, 3], [4, 10, 11]],
            [12, 13, 14],
            [5, 6, 7, 8, 9],
        ),
        # codon_start=2: skip base 1; complete translated region is 2..10.
        (
            "cds_codon_start_2.gb",
            1,
            "MA",
            [[2, 3, 4], [5, 6, 7]],
            [8, 9, 10],
            [1],
        ),
    ],
)
def test_complete_cds_maps_codons_to_original_dna(
    filename, frame_offset, protein, codons, stop, flanks
):
    record, feature = cds_feature(filename)

    assert feature["coding"] == {"frame_offset": frame_offset, "table": 1}
    assert feature["translation"] == protein
    assert record["sequence"]

    for residue_number, expected in enumerate(codons, 1):
        assert imports.codon_positions(feature, residue_number) == expected
        assert [imports.residue_at(feature, position) for position in expected] == [
            residue_number
        ] * 3

    stop_number = len(protein) + 1
    assert imports.codon_positions(feature, stop_number) == stop
    assert [imports.residue_at(feature, position) for position in stop] == [stop_number] * 3
    assert imports.codon_positions(feature, 0) == []
    assert imports.codon_positions(feature, stop_number + 1) == []
    assert all(imports.residue_at(feature, position) is None for position in flanks)


@pytest.mark.parametrize(
    "filename",
    [
        "cds_unknown_coordinates.gb",
        "cds_incomplete.gb",
        "cds_missing_start.gb",
        "cds_fuzzy_start_missing_protein.gb",
        "cds_fuzzy_start_translation_mismatch.gb",
        "cds_translation_mismatch.gb",
        "cds_translation_exception.gb",
    ],
)
def test_non_exact_or_invalid_cds_has_no_codon_mapping(filename):
    _, feature = cds_feature(filename)

    assert feature["coding"] is None
    assert imports.codon_positions(feature, 1) == []
    assert imports.residue_at(feature, 1) is None


@pytest.mark.parametrize(
    ("filename", "codons"),
    [
        ("cds_fuzzy_start.gb", [[1, 2, 3], [4, 5, 6]]),
        ("cds_fuzzy_start_reverse.gb", [[9, 8, 7], [6, 5, 4]]),
    ],
)
def test_explicit_partial_5prime_cds_requires_and_maps_source_protein(filename, codons):
    _, feature = cds_feature(filename)

    assert feature["translation"] == "AA"
    assert feature["coding"]["partial_start"] is True
    assert feature["coding"]["terminal_stop"] is True
    assert feature["coding"]["protein_id"].startswith("AAA0000")
    for residue, expected in enumerate(codons, 1):
        assert imports.codon_positions(feature, residue) == expected
        assert [imports.residue_at(feature, position) for position in expected] == [residue] * 3
    assert imports.codon_positions(feature, 3) == ([7, 8, 9] if codons[0][0] == 1 else [3, 2, 1])
    assert imports.residue_at(feature, imports.codon_positions(feature, 3)[0]) == 3


def test_source_range_maps_reverse_joined_codon_without_inventing_intron_positions():
    path = Path(__file__).resolve().parents[1] / "examples" / "coordinate-example.gb"
    record = imports.annotated(path.read_bytes(), ".gb", path.stem)[0]
    component = {"kind": "DNA", "seq": record["sequence"], "features": record["features"]}

    partial_codon = imports.coding_range_context(component, 0, 8, 9, 9)
    assert partial_codon == {
        "start": 8,
        "end": 9,
        "rows": [{"index": 2, "aa": "A", "codon": "GCT", "bases": [9, 8, 4],
                  "selected_bases": [9, 8]}],
        "residues": [2],
        "active_residue": 2,
        "outside_translated_codon_bases": 0,
    }

    whole_plasmid = imports.coding_range_context(component, 0, 1, 12, 12)
    assert [(row["index"], row["aa"], row["selected_bases"]) for row in whole_plasmid["rows"]] == [
        (1, "M", [12, 11, 10]),
        (2, "A", [9, 8, 4]),
        (3, "*", [3, 2, 1]),
    ]
    assert whole_plasmid["residues"] == [1, 2]
    assert whole_plasmid["active_residue"] == 1
    assert whole_plasmid["outside_translated_codon_bases"] == 3


def test_source_range_reports_frame_prefix_and_rejects_unverified_or_invalid_ranges():
    record, feature = cds_feature("cds_codon_start_2.gb")
    component = {"kind": "DNA", "seq": record["sequence"], "features": record["features"]}
    feature_index = record["features"].index(feature)
    mapped = imports.coding_range_context(component, feature_index, 1, 4, 1)
    assert mapped["rows"][0]["index"] == 1
    assert mapped["rows"][0]["bases"] == [2, 3, 4]
    assert mapped["rows"][0]["selected_bases"] == [2, 3, 4]
    assert mapped["active_residue"] is None
    assert mapped["outside_translated_codon_bases"] == 1

    bad_record, bad_feature = cds_feature("cds_translation_mismatch.gb")
    bad_component = {"kind": "DNA", "seq": bad_record["sequence"], "features": bad_record["features"]}
    with pytest.raises(ValueError, match="No verified codon correspondence"):
        imports.coding_range_context(bad_component, bad_record["features"].index(bad_feature), 1, 3)
    with pytest.raises(ValueError, match="valid DNA range"):
        imports.coding_range_context(component, feature_index, 0, 4)
    with pytest.raises(ValueError, match="valid DNA range"):
        imports.coding_range_context(component, feature_index, 4, 3)


def test_circular_origin_spanning_codon_keeps_translation_order_and_partial_ranges():
    record, feature = cds_feature("cds_circular_origin_wrap.gb")
    component = {"kind": "DNA", "seq": record["sequence"], "features": record["features"]}

    assert record["topology"] == "circular"
    assert feature["coding"] == {"frame_offset": 0, "table": 1}
    assert feature["translation"] == "MAKF"
    assert imports.codon_positions(feature, 1) == [14, 15, 1]
    assert [imports.residue_at(feature, position) for position in (14, 15, 1)] == [1, 1, 1]
    assert imports.coding_context(component, 0, 14)["rows"][0] == {
        "index": 1, "aa": "M", "codon": "ATG", "bases": [14, 15, 1]
    }

    sequence_end = imports.coding_range_context(component, 0, 14, 15, 14)
    sequence_origin = imports.coding_range_context(component, 0, 1, 1, 1)
    assert sequence_end["rows"][0]["selected_bases"] == [14, 15]
    assert sequence_origin["rows"][0]["selected_bases"] == [1]
    assert sequence_end["residues"] == sequence_origin["residues"] == [1]
    assert sequence_end["outside_translated_codon_bases"] == 0
    assert sequence_origin["outside_translated_codon_bases"] == 0
