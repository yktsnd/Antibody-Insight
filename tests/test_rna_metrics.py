from pathlib import Path

import pytest
from Bio.Seq import Seq

from antibody_insight import desktop, imports, project, rna_metrics


ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "tests" / "fixtures"


def load_detail(filename):
    path = FIXTURES / filename
    record = imports.parse_file(path)["records"][0]
    return ({**record, "seq": record["sequence"], "id": "component-1", "filename": path.name,
             "hash": "a" * 64, "candidate": "candidate-1"},
            next(i for i, feature in enumerate(record["features"]) if feature["type"] == "CDS"))


@pytest.mark.parametrize("filename", [
    "cds_plus.gb", "cds_reverse.gb", "cds_join_boundary.gb", "cds_codon_start_2.gb",
])
def test_rna_folding_tracks_verified_transcript_and_exact_source_positions(filename):
    detail, feature_index = load_detail(filename)
    result = rna_metrics.calculate(detail, feature_index)
    feature = detail["features"][feature_index]
    coding_bases = result["rna_sequence"].replace("U", "T")

    assert result["structure"] and len(result["structure"]) == len(result["rna_sequence"])
    assert set(result["structure"]) <= set("().")
    assert result["mfe_kcal_mol"] <= 0
    assert len(result["position_values"]) == len(coding_bases)
    assert [item["transcript_position"] for item in result["position_values"]] == list(range(1, len(coding_bases) + 1))
    assert all(item["symbol"] == detail["seq"][item["position"] - 1]
               for item in result["position_values"])
    assert "".join(item["rna_base"] for item in result["position_values"]) == result["rna_sequence"]
    assert all(0 <= item["value"] <= 1 for item in result["position_values"])
    assert result["strand"] == feature["parts"][0][2]
    assert len({item["position"] for item in result["position_values"]}) == len(result["position_values"])
    assert str(Seq(coding_bases[:3 * len(feature["translation"])]).translate()) == feature["translation"]


def test_selected_region_is_cds_intersection_in_transcript_order_and_cached_by_range():
    detail, feature_index = load_detail("cds_plus.gb")
    result = rna_metrics.calculate(detail, feature_index, "selection", 4, 8)
    assert result["scope"] == "selection"
    assert [item["position"] for item in result["position_values"]] == [4, 5, 6, 7, 8]
    assert result["rna_sequence"] == "UGGCU"
    short = rna_metrics.calculate(detail, feature_index, "selection", 8, 9)
    assert short["rna_sequence"] == "UU"
    assert len(short["position_values"]) == 2
    assert all(item["value"] == 1.0 for item in short["position_values"])
    assert load_detail("cds_plus.gb")[0]["seq"] == detail["seq"]
    first = rna_metrics.analysis_identity(detail, feature_index, "selection", 4, 8)
    other = rna_metrics.analysis_identity(detail, feature_index, "selection", 4, 9)
    assert first["region_key"] != other["region_key"]
    assert first["rna_sequence_sha256"] != other["rna_sequence_sha256"]


@pytest.mark.parametrize(("filename", "expected_rna", "expected_positions", "boundary_notes"), [
    ("cds_fuzzy_start.gb", "GCUGCUUAA", list(range(1, 10)), ["partial 5′ boundary"]),
    ("cds_fuzzy_start_reverse.gb", "GCUGCUUAA", list(range(9, 0, -1)), ["partial 5′ boundary"]),
    ("cds_fuzzy_both.gb", "GCUGCU", list(range(1, 7)),
     ["partial 5′ boundary", "partial 3′ boundary"]),
    ("cds_fuzzy_end.gb", "AUGGCU", list(range(1, 7)), ["partial 3′ boundary"]),
    ("cds_fuzzy_end_reverse.gb", "GCUGCU", list(range(6, 0, -1)), ["partial 3′ boundary"]),
])
def test_partial_cds_uses_only_verified_codons_and_discloses_open_boundaries(
        filename, expected_rna, expected_positions, boundary_notes):
    detail, feature_index = load_detail(filename)

    prepared = rna_metrics.prepare(detail, feature_index)
    result = rna_metrics.calculate(detail, feature_index, prepared=prepared)

    assert result["rna_sequence"] == expected_rna
    assert [item["position"] for item in result["position_values"]] == expected_positions
    assert result["region"].startswith("annotated CDS segment")
    assert all(note in result["region"] for note in boundary_notes)
    assert result["parameters"]["coding_boundaries"] == boundary_notes


def test_partial_cds_selection_excludes_untranslated_frame_and_trailing_bases():
    detail, feature_index = load_detail("cds_fuzzy_both.gb")

    with pytest.raises(ValueError, match="no annotated CDS bases"):
        rna_metrics.prepare(detail, feature_index, "selection", 7, 7)


@pytest.mark.parametrize("scope,start,end,message", [
    ("selection", 1, 2, "no annotated CDS bases"),
    ("visible", 0, 3, "valid DNA range"),
    ("other", None, None, "Choose the whole CDS"),
])
def test_unmapped_or_invalid_rna_regions_are_rejected(scope, start, end, message):
    detail, feature_index = load_detail("cds_plus.gb")
    with pytest.raises(ValueError, match=message):
        rna_metrics.calculate(detail, feature_index, scope, start, end)


def test_rna_analysis_is_saved_cached_and_exposed_as_plot_and_position_track(tmp_path):
    database = tmp_path / "rna.ais"
    project.create_project(database)
    project.commit(database, imports.parse_file(FIXTURES / "cds_plus.gb"))
    overview = project.summary(database)
    component = overview["components"][0]["id"]
    detail = project.component_detail(database, component)
    feature_index = next(i for i, item in enumerate(detail["features"]) if item["type"] == "CDS")
    result = rna_metrics.calculate(detail, feature_index)

    with project.connection(database) as connection:
        assert project.find_rna_analysis(connection, rna_metrics.analysis_identity(detail, feature_index)) is None
    saved = project.commit_rna_analysis(database, component, result)
    assert saved["reused"] is False
    assert saved["position_track_key"] == "rna:" + saved["id"]
    again = project.commit_rna_analysis(database, component, result)
    assert again["reused"] is True and again["id"] == saved["id"]

    overview = project.summary(database)
    computed = [row for row in overview["observations"] if row["kind"] == "Sequence computed"]
    assert len(computed) == 1
    assert (computed[0]["metric"], computed[0]["unit"], computed[0]["component"],
            computed[0]["feature_index"], computed[0]["region"]) == (
                "RNA MFE", "kcal/mol", component, feature_index, "whole CDS")
    with project.connection(database) as connection:
        track = project.position_metrics(connection, component, 1, len(detail["seq"]), saved["position_track_key"])
        record = project.rna_analysis(connection, component, saved["id"])
    assert track["selected"]["kind"] == "RNA computed"
    assert len(track["values"]) == len(result["position_values"])
    assert record["structure"] == result["structure"]
    assert "position_values" not in record


def test_desktop_reuses_saved_rna_region_without_recalculating(tmp_path, monkeypatch):
    database = tmp_path / "rna-reuse.ais"
    project.create_project(database)
    project.commit(database, imports.parse_file(FIXTURES / "cds_plus.gb"))
    component = project.summary(database)["components"][0]["id"]
    detail = project.component_detail(database, component)
    feature_index = next(i for i, item in enumerate(detail["features"]) if item["type"] == "CDS")
    app = desktop.Desktop(database)
    session = app.current()["session"]
    original = rna_metrics.calculate
    calls = []

    def counted(*args, **kwargs):
        calls.append(args[2] if len(args) > 2 else kwargs.get("scope"))
        return original(*args, **kwargs)

    monkeypatch.setattr(rna_metrics, "calculate", counted)
    first = app.calculate_rna_metrics(session, component, feature_index)
    second = app.calculate_rna_metrics(session, component, feature_index)
    assert calls == ["whole"]
    assert first["reused"] is False and second["reused"] is True
    assert first["id"] == second["id"]


def test_partially_annotated_cds_is_offered_for_rna_but_not_whole_codon_metrics(tmp_path):
    database = tmp_path / "rna-partial-options.ais"
    project.create_project(database)
    project.commit(database, imports.parse_file(FIXTURES / "cds_fuzzy_both.gb"))
    component = project.summary(database)["components"][0]["id"]
    app = desktop.Desktop(database)
    session = app.current()["session"]

    options = app.rna_metric_options(session, component)["features"]

    assert len(options) == 1
    assert options[0]["available"] is False
    assert options[0]["rna_available"] is True
    assert "partial 5′ CDS" in options[0]["reason"]
