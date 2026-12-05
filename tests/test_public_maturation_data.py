from pathlib import Path

from antibody_insight import imports


ROOT = Path(__file__).resolve().parents[1]


def test_public_maturation_measurements_preserve_reference_provenance_and_summary_only_values():
    packet = imports.parse_file(ROOT / "examples" / "public-maturation-neutralization.csv")

    assert packet["mode"] == "observation"
    assert len(packet["records"]) == 2
    rows = {row["candidate"]: row for row in packet["records"]}
    assert set(rows) == {"C098 · 1.3 months", "C099 · 6.2 months"}
    assert {key: row["value"] for key, row in rows.items()} == {
        "C098 · 1.3 months": 1551.0,
        "C099 · 6.2 months": 27.0,
    }
    for row in rows.values():
        assert row["metric"] == "SARS-CoV-2 pseudovirus neutralization IC50"
        assert row["unit"] == "ng/mL"
        assert row["kind"] == "Reference measured"
        assert row["sample"] == "Wild Type (B)"
        assert row["statistic"] == "Mean"
        assert row["n"] == 2
        assert row["replicate_set"] == ""
        assert row["event_time"] == ""
        assert row["error_type"] == ""
        assert row["error"] is None
        assert "Figure 2A" in row["source"]
        assert "DOI: 10.1016/j.immuni.2021.07.008" in row["source"]
        assert "HIV-1-based SARS-CoV-2 variant pseudotype" in row["conditions"]
