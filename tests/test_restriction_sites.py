import pytest
from Bio import Restriction
from Bio.Seq import Seq

from antibody_insight.restriction_sites import find_restriction_sites


def test_linear_sites_report_one_based_coordinates_and_biopython_cut_position():
    sequence = "A" * 20 + "GAATTC" + "C" * 20
    result = find_restriction_sites(sequence, "ecori", "linear")

    assert result["enzyme"] == "EcoRI"
    assert result["complete"] is True
    assert result["sites"] == [{
        "start": 21,
        "end": 26,
        "orientation": "forward",
        "wraps_origin": False,
        "recognition_sequence": "GAATTC",
        "cuts": [{"first_3prime_base": 22, "cut_after": 21}],
    }]
    assert Restriction.EcoRI.search(Seq(sequence), linear=True) == [22]


def test_non_palindromic_forward_reverse_and_multiple_sites_match_biopython():
    sequence = "A" * 20 + "GGTCTC" + "C" * 11 + "GAGACC" + "G" * 20
    result = find_restriction_sites(sequence, "BsaI", "linear")
    reference = Restriction.BsaI.search(Seq(sequence), linear=True)

    assert [site["orientation"] for site in result["sites"]] == ["forward", "reverse"]
    assert [site["start"] for site in result["sites"]] == [21, 38]
    assert [site["cuts"][0]["first_3prime_base"] for site in result["sites"]] == reference
    assert [site["cuts"][0]["cut_after"] for site in result["sites"]] == [27, 32]


def test_circular_boundary_site_is_found_and_linear_boundary_site_is_not():
    sequence = "TTCCCGAA"
    linear = find_restriction_sites(sequence, "EcoRI", "linear")
    circular = find_restriction_sites(sequence, "EcoRI", "circular")

    assert linear["sites"] == []
    assert circular["boundary_search"] is True
    assert circular["sites"] == [{
        "start": 6,
        "end": 3,
        "orientation": "forward",
        "wraps_origin": True,
        "recognition_sequence": "GAATTC",
        "cuts": [{"first_3prime_base": 7, "cut_after": 6}],
    }]
    assert Restriction.EcoRI.search(Seq(sequence), linear=False) == [7]


def test_ambiguous_bases_keep_results_incomplete_and_report_existing_exact_matches():
    result = find_restriction_sites("GAATTCNNGAATTC", "EcoRI", "linear")

    assert result["complete"] is False
    assert result["ambiguous_symbols"] == 2
    assert [site["start"] for site in result["sites"]] == [1, 9]


@pytest.mark.parametrize("sequence,enzyme,topology", [
    ("", "EcoRI", "linear"),
    ("ACGT", "", "linear"),
    ("ACGU", "EcoRI", "linear"),
    ("ACGT", "unknown enzyme", "linear"),
    ("ACGT", "EcoRI", "sideways"),
])
def test_invalid_sequence_enzyme_or_topology_is_rejected(sequence, enzyme, topology):
    with pytest.raises(ValueError):
        find_restriction_sites(sequence, enzyme, topology)
