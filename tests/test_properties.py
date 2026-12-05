import pytest

from antibody_insight.properties import dna_sample_amount, estimate_primer_tm, inspect, sequence_summary


def test_ambiguous_dna_and_circular_gc_use_distinct_denominators():
    detail = {"seq": "G" * 10 + "N" + "A" * 14, "kind": "DNA", "topology": "circular"}
    result = inspect(detail, 1, 11, 1)
    assert result["summary"] == {
        "length": 11, "known": 10, "gc": 10, "counts": {"G": 10, "N": 1},
        "mass": None, "ds_mass": None, "circular": False,
    }
    assert result["track"][0] == {
        "position": 1, "letter": "G", "value": 50, "count": 21, "known": 20, "gc": 10,
    }
    detail["topology"] = "linear"
    local = inspect(detail, 1, 11, 1)["track"][0]
    assert (local["value"], local["known"], local["count"]) == (100, 10, 11)
    assert inspect({"seq": "NN", "kind": "DNA", "topology": "circular"}, 1, 2, 1)["track"][0]["value"] is None


def test_mass_and_ionization_match_known_small_molecules():
    # 5′-dAMP and linear M-A using the free amino-acid masses minus one water.
    assert sequence_summary("A", "DNA")["mass"] == pytest.approx(331.2218)
    assert sequence_summary("ACGT", "DNA")["mass"] - sequence_summary("ACGT", "DNA", True)["mass"] == pytest.approx(18.0153)
    summary = sequence_summary("MA", "AA")
    assert summary["mass"] == pytest.approx(149.2113 + 89.0932 - 18.0153)
    # The M N-terminus has pKa 7.00 and the free C-terminus has pKa 3.55.
    assert summary["pi"] == pytest.approx((7.00 + 3.55) / 2, abs=.001)
    assert summary["charge7"] == pytest.approx(.5 - 1 / (1 + 10 ** (3.55 - 7)))
    assert summary["extinction"] == 0
    assert sequence_summary("AWYCC", "AA")["extinction"] == 5500 + 1490


def test_double_stranded_dna_mass_and_mass_derived_sample_estimates():
    linear=sequence_summary("ACGT","DNA")
    circular=sequence_summary("ACGT","DNA",True)
    assert linear["mass"] == pytest.approx(1253.8027)
    assert linear["ds_mass"] == pytest.approx(2507.6054)
    assert circular["ds_mass"] == pytest.approx(2471.5748)
    estimate=dna_sample_amount(100,10,20000)
    assert estimate["concentration_ng_ul"] == pytest.approx(10)
    assert estimate["copies"] == pytest.approx(3.01107038e12)
    assert estimate["copies_per_ul"] == pytest.approx(3.01107038e11)
    for values in ((0,10,20000),(100,0,20000),(100,10,float("inf")),(True,10,20000),
                   (10**1000,1,20000),(1e308,1e-308,20000)):
        with pytest.raises(ValueError):
            dna_sample_amount(*values)


def test_residue_track_retains_unknowns_and_original_positions():
    detail = {"seq": "AXW", "kind": "AA"}
    result = inspect(detail, 2, 2, 2)
    assert result["summary"]["counts"] == {"X": 1}
    assert result["summary"]["mass"] is None
    assert result["summary"]["charge7"] is None
    assert [(cell["position"], cell["value"]) for cell in result["track"]] == [(1, 1.8), (2, None), (3, -.9)]
    for invalid in ((0, 1, 1), (2, 1, 1), (1, 4, 1), (1, 1, 4), (True, 1, 1)):
        with pytest.raises(ValueError):
            inspect(detail, *invalid)


def test_protein_charge_tracks_requested_ph_and_rejects_invalid_values():
    charge7=sequence_summary("MA","AA")
    charge5=sequence_summary("MA","AA",ph=5)
    expected5=1/(1+10**(5-7))-1/(1+10**(3.55-5))
    assert charge7["charge7"] == pytest.approx(charge7["charge_at_pH"])
    assert charge5["charge_at_pH"] == pytest.approx(expected5)
    assert charge5["charge_at_pH"] != pytest.approx(charge7["charge_at_pH"])
    unknown=sequence_summary("MX","AA",ph=5)
    assert (unknown["charge_at_pH"],unknown["charge_pH"]) == (None,5.0)
    for ph in (-0.01,14.01,float("nan"),float("inf"),True,"7",10**1000):
        with pytest.raises(ValueError):
            sequence_summary("MA","AA",ph=ph)


def test_primer_tm_uses_nearest_neighbor_model_and_explicit_conditions():
    result=estimate_primer_tm("atgcgtacgttagctagctagg")
    assert result["tm_c"] == pytest.approx(57.65387878362111)
    assert (result["length"],result["sodium_mM"],result["primer_nM"]) == (22,50.0,250.0)
    assert result["method"] == "DNA_NN4 · SantaLucia & Hicks 2004 · salt correction 5"
    assert estimate_primer_tm("ATGCGTACGTTAGCTAGCTAGG",100,500)["tm_c"] != pytest.approx(result["tm_c"])
    for values in (("N",50,250),("A",50,250),("A"*201,50,250),("ACGT",0,250),
                   ("ACGT",50,0),("ACGT",float("inf"),250),("ACGT",50,10**1000)):
        with pytest.raises(ValueError):
            estimate_primer_tm(*values)
