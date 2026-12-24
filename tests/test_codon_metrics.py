from collections import Counter
from pathlib import Path
from itertools import product

import pytest
from Bio.Data import CodonTable
from Bio.SeqUtils import CodonAdaptationIndex

from antibody_insight import codon_metrics, desktop, design, imports, project


ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "tests" / "fixtures"
TABLE = CodonTable.unambiguous_dna_by_id[1]


def load_detail(path):
    record = imports.parse_file(path)["records"][0]
    project_path = Path(path)
    feature_index = next(i for i, item in enumerate(record["features"]) if item["type"] == "CDS")
    return {**record, "seq": record["sequence"], "id": "component-1", "filename": project_path.name,
            "hash": "a" * 64}, feature_index


def test_missing_profiles_leave_annotated_cds_available_for_rna(monkeypatch, tmp_path):
    detail, index = load_detail(FIXTURES / "cds_plus.gb")
    monkeypatch.setattr(codon_metrics, "REFERENCE_PATH", tmp_path / "absent.json")
    option = next(o for o in desktop.metric_feature_options(detail) if o["index"] == index)
    assert not option["available"] and "not included" in option["reason"]
    assert option["rna_available"]
    with pytest.raises(ValueError, match="not included"):
        codon_metrics.reference("human")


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
    scoped_region = "Whole CDS"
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


def test_codon_feature_series_share_metric_column_but_keep_component_identity(tmp_path):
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
    assert {row["region"] for row in cai_rows} == {"Whole CDS"}
    assert len({row["component"] for row in cai_rows}) == 2
    assert {row["sample"].split(" · ")[0] for row in cai_rows} == {
        "Heavy chain DNA", "Light chain DNA"}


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


@pytest.mark.parametrize("filename", ["cds_plus.gb", "cds_reverse.gb", "cds_join_boundary.gb", "cds_codon_start_2.gb"])
def test_cai_guided_recode_preserves_translation_frame_and_feature_coordinates(filename):
    detail, index = load_detail(FIXTURES / filename)
    feature = detail["features"][index]
    proposal = codon_metrics.propose_cai_recode(detail, index, "human")
    designed = design.apply(detail["seq"], "DNA", detail["features"], [proposal])
    replayed = design.apply(detail["seq"], "DNA", detail["features"], designed["operations"])
    updated, _coding, protein, codons = codon_metrics._codon_sequence(
        {**detail, "seq": designed["sequence"], "features": designed["features"]}, index)

    assert designed["sequence"] == replayed["sequence"]
    assert protein == "MA"
    assert codons == [proposal["after_cds"][i:i + 3] for i in range(0, len(proposal["after_cds"]), 3)]
    assert updated["parts"] == feature["parts"]
    assert designed["length"] == len(detail["seq"])
    assert proposal["translation_sha256_before"] == proposal["translation_sha256_after"]
    assert proposal["scores_after"]["cai"] == pytest.approx(1.0)
    assert designed["operations"][0]["reference_profile_matches"] is True
    assert designed["operations"][0]["codon_changes"] == proposal["codon_changes"]

    changed_positions = {position for change in proposal["codon_changes"] for position in change["positions"]}
    assert all(before == after for position, (before, after) in enumerate(
        zip(detail["seq"], designed["sequence"], strict=True), 1) if position not in changed_positions)
    assert all(TABLE.forward_table[change["before"]] == TABLE.forward_table[change["after"]]
               for change in proposal["codon_changes"])
    counts = codon_metrics.reference("human")["codon_reference"]["codon_counts"]
    assert all(counts[codon] == max(counts[item] for item, aa in TABLE.forward_table.items()
                                    if aa == TABLE.forward_table[codon]) for codon in codons)


def test_cai_guided_recode_rejects_unknown_strand_and_nonsynonymous_saved_codon():
    detail, index = load_detail(FIXTURES / "cds_plus.gb")
    unknown = {**detail, "features": [dict(item) for item in detail["features"]]}
    unknown["features"][index]["parts"] = [[start, end, None]
                                              for start, end, _strand in unknown["features"][index]["parts"]]
    with pytest.raises(ValueError, match="known strand direction"):
        codon_metrics.propose_cai_recode(unknown, index, "human")

    proposal = codon_metrics.propose_cai_recode(detail, index, "human")
    proposal["after_cds"] = "ATGAAA"
    with pytest.raises(ValueError, match="changes the translated amino-acid sequence"):
        design.apply(detail["seq"], "DNA", detail["features"], [proposal])


def test_cai_guided_recode_rejects_changed_source_and_tampered_change_ledger():
    detail, index = load_detail(FIXTURES / "cds_plus.gb")
    proposal = codon_metrics.propose_cai_recode(detail, index, "human")

    changed_source = "A" + detail["seq"][1:]
    with pytest.raises(ValueError, match="source sequence changed"):
        design.apply(changed_source, "DNA", detail["features"], [proposal])

    changed_features = [dict(feature) for feature in detail["features"]]
    changed_features[index] = {**changed_features[index], "qualifiers": {
        **changed_features[index].get("qualifiers", {}), "note": ["Changed after candidate generation"]}}
    with pytest.raises(ValueError, match="annotated CDS changed"):
        design.apply(detail["seq"], "DNA", changed_features, [proposal])

    tampered = {**proposal, "codon_changes": proposal["codon_changes"][:-1]}
    with pytest.raises(ValueError, match="change ledger"):
        design.apply(detail["seq"], "DNA", detail["features"], [tampered])
