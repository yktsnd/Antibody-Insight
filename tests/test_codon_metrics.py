from collections import Counter
from pathlib import Path
from itertools import product

import pytest
from Bio.Data import CodonTable
from Bio.SeqUtils import CodonAdaptationIndex

from antibody_insight import codon_metrics, desktop, imports, project


ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "tests" / "fixtures"


def load_detail(path):
    record = imports.parse_file(path)["records"][0]
    project_path = Path(path)
    feature_index = next(i for i, item in enumerate(record["features"]) if item["type"] == "CDS")
    return {**record, "seq": record["sequence"], "id": "component-1", "filename": project_path.name,
            "hash": "a" * 64}, feature_index


def test_cai_matches_biopython_sharp_li_for_complete_synonymous_reference():
    table = CodonTable.unambiguous_dna_by_id[1]
    codons = list(table.forward_table)
    reference = "".join(codons)
    index = CodonAdaptationIndex([reference], table=table)
    observed = codon_metrics._cai(codons, Counter(codons))
    assert observed == pytest.approx(index.calculate(reference))


def test_tai_wobble_weights_follow_dos_reis_eukaryotic_coefficients():
    # Four GGN codons decoded by synthetic I/G/U/C anticodon families.
    weights, zero_codons = codon_metrics._tai_weights({"ICC": 2, "GCC": 3, "TCC": 5, "CCC": 7})
    absolute = {"GGT": 2 + (1 - 0.41) * 3,
                "GGC": 3 + (1 - 0.28) * 2,
                "GGA": 5 + (1 - 0.9999) * 2,
                "GGG": 7 + (1 - 0.68) * 5}
    maximum = max(absolute.values())
    for codon, value in absolute.items():
        assert weights[codon] == pytest.approx(value / maximum)
    nonzero_geomean = __import__("math").exp(sum(__import__("math").log(v / maximum)
                                                for v in absolute.values()) / 4)
    assert zero_codons
    assert weights["AAA"] == pytest.approx(nonzero_geomean)


@pytest.mark.parametrize("filename", ["cds_plus.gb", "cds_reverse.gb", "cds_join_boundary.gb", "cds_codon_start_2.gb"])
def test_full_cds_indices_follow_source_orientation_and_joined_codons(filename):
    detail, index = load_detail(FIXTURES / filename)
    result = codon_metrics.calculate(detail, index, "human")
    assert result["codon_count"] == result["translation_length"] == 2
    assert result["cai"] == pytest.approx(0.7347342588576391)
    assert result["tai"] == pytest.approx(0.896551724137931)
    assert sum(row["count"] for row in result["codon_usage"]) == 2
    assert result["input"]["sequence_sha256"]
    assert result["reference"]["profile_sha256"] == codon_metrics.reference("human")["profile_sha256"]


def test_human_and_mouse_references_are_fixed_distinct_and_complete():
    human = codon_metrics.reference("human")
    mouse = codon_metrics.reference("mouse")
    assert human["codon_reference"]["cds_count"] == 123938
    assert mouse["codon_reference"]["cds_count"] == 92967
    assert len(human["codon_reference"]["codon_counts"]) == 64
    assert len(mouse["codon_reference"]["codon_counts"]) == 64
    assert human["profile_sha256"] != mouse["profile_sha256"]
    assert sum(human["trna_reference"]["anticodon_counts"].values()) == 419
    assert sum(mouse["trna_reference"]["anticodon_counts"].values()) == 390


def test_partial_or_translation_mismatched_cds_is_not_scored():
    detail, index = load_detail(FIXTURES / "cds_fuzzy_start_missing_protein.gb")
    with pytest.raises(ValueError, match="no verified translation"):
        codon_metrics.calculate(detail, index, "human")
    options = codon_metrics.feature_options(detail)
    assert options[0]["available"] is False


def test_saved_codon_indices_are_reusable_and_plot_linked_to_the_exact_component(tmp_path):
    db = tmp_path / "codon.ais"
    source = FIXTURES / "cds_plus.gb"
    project.create_project(db)
    project.commit(db, imports.parse_file(source))
    detail = project.component_detail(db, project.summary(db)["components"][0]["id"])
    index = next(i for i, item in enumerate(detail["features"]) if item["type"] == "CDS")
    result = codon_metrics.calculate(detail, index, "human")
    saved = project.commit_codon_analysis(db, detail["id"], result)
    assert saved["reused"] is False
    again = project.commit_codon_analysis(db, detail["id"], result)
    assert again["reused"] is True
    assert again["id"] == saved["id"]
    overview = project.summary(db)
    computed = [row for row in overview["observations"] if row["kind"] == "Sequence computed"]
    scoped_region = f"{detail['label']} · Whole CDS"
    assert {(row["metric"], row["candidate"], row["component"], row["feature_index"], row["region"])
            for row in computed} == {
                ("CAI", detail["candidate"], detail["id"], index, scoped_region),
                ("tAI", detail["candidate"], detail["id"], index, scoped_region),
            }
    assert not [row for row in overview["summaries"] if row.get("kind") == "Sequence computed"]
    with project.connection(db) as connection:
        persisted = project.codon_analyses(connection, detail["id"])
    assert persisted[0]["reference"]["profile_sha256"] == result["reference"]["profile_sha256"]
    assert sum(row["count"] for row in persisted[0]["codon_usage"]) == result["codon_count"]


def test_codon_feature_series_keep_heavy_and_light_chain_scopes_separate(tmp_path):
    db = tmp_path / "paired chains.ais"
    source = imports.parse_file(FIXTURES / "cds_plus.gb")
    template = source["records"][0]
    source["records"] = [dict(template, candidate="Paired antibody", component=label)
                         for label in ("Heavy chain DNA", "Light chain DNA")]
    project.create_project(db)
    project.commit(db, source)

    for component in project.summary(db)["components"]:
        detail = project.component_detail(db, component["id"])
        index = next(i for i, feature in enumerate(detail["features"]) if feature["type"] == "CDS")
        result = codon_metrics.calculate(detail, index, "human")
        project.commit_codon_analysis(db, detail["id"], result)

    with project.connection(db) as connection:
        observations, _summaries = project.measurements(connection)
    cai_rows = [row for row in observations if row["metric"] == "CAI"]
    assert len(cai_rows) == 2
    assert {row["region"] for row in cai_rows} == {
        "Heavy chain DNA · Whole CDS", "Light chain DNA · Whole CDS"}


def test_desktop_reuses_exact_saved_analysis_before_calculation_and_separates_host(tmp_path, monkeypatch):
    db = tmp_path / "codon-reuse.ais"
    project.create_project(db)
    project.commit(db, imports.parse_file(FIXTURES / "cds_plus.gb"))
    detail = project.component_detail(db, project.summary(db)["components"][0]["id"])
    index = next(i for i, item in enumerate(detail["features"]) if item["type"] == "CDS")
    app = desktop.Desktop(db)
    session = app.current()["session"]
    original = codon_metrics.calculate
    calls = []

    def counted(*args):
        calls.append(args[2])
        return original(*args)

    monkeypatch.setattr(codon_metrics, "calculate", counted)
    first = app.calculate_codon_metrics(session, detail["id"], index, "human")
    second = app.calculate_codon_metrics(session, detail["id"], index, "human")
    assert calls == ["human"]
    assert first["reused"] is False
    assert second["reused"] is True
    assert second["id"] == first["id"]

    mouse = app.calculate_codon_metrics(session, detail["id"], index, "mouse")
    assert calls == ["human", "mouse"]
    assert mouse["reused"] is False
    assert mouse["reference"]["profile_sha256"] != first["reference"]["profile_sha256"]


def test_analysis_cannot_be_saved_against_another_sequence_hash(tmp_path):
    db = tmp_path / "codon-hash.ais"
    source = FIXTURES / "cds_plus.gb"
    project.create_project(db)
    project.commit(db, imports.parse_file(source))
    detail = project.component_detail(db, project.summary(db)["components"][0]["id"])
    index = next(i for i, item in enumerate(detail["features"]) if item["type"] == "CDS")
    result = codon_metrics.calculate(detail, index, "human")
    result["input"]["sequence_sha256"] = "0" * 64
    with pytest.raises(ValueError, match="sequence changed"):
        project.commit_codon_analysis(db, detail["id"], result)
