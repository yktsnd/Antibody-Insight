import csv
import math

import pytest

from antibody_insight import feature_space, imports, project


def _project(path):
    project.create_project(path)
    sequences = path.with_name("sequences.csv")
    sequences.write_text(
        "candidate,component,kind,sequence\n" + "".join(f"{name},Heavy chain,AA,MA\n" for name in "ABCDE"),
        encoding="utf-8")
    project.commit(path, imports.parse_file(sequences))
    source = path.with_name("features.csv")
    with source.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(imports.OBS_COLUMNS)
        def add(candidate, metric, value, unit, kind, sample, conditions, source):
            writer.writerow((candidate, metric, value, unit, kind, sample, conditions, source, ""))
        values = {"A": (1, 0), "B": (0, 1), "C": (-1, -1), "D": (2, None), "E": (0, 0)}
        for candidate, (first, second) in values.items():
            add(candidate, "CDR hydropathy", first, "index", "Computed", "", "IMGT CDRs",
                "Local sequence calculations")
            if second is not None:
                add(candidate, "TAP", second, "score", "Computed", "Heavy chain · CDRs",
                    "IMGT", "Local TAP calculation")
            add(candidate, "Constant descriptor", 4, "index", "Computed", "", "Whole sequence",
                "Local sequence calculations")
        add("E", "CDR hydropathy", 2, "index", "Computed", "", "IMGT CDRs", "Local sequence calculations")
        for candidate, value in (("A", 10), ("B", 20), ("D", "")):
            add(candidate, "Titer", value, "mg/L", "Reference measured", "Public record " + candidate,
                "same assay", "Public study")
    project.commit(path, imports.parse_file(source))
    overview = project.summary(path)
    candidate_ids = {row["label"]: row["id"] for row in overview["candidates"]}
    axes = {
        "first": ["CDR hydropathy", "index", "Computed", "IMGT CDRs", "Local sequence calculations"],
        "second": ["TAP", "score", "Computed", "IMGT", "Local TAP calculation"],
        "constant": ["Constant descriptor", "index", "Computed", "Whole sequence", "Local sequence calculations"],
        "measured": ["Titer", "mg/L", "Reference measured", "same assay", "Public study"],
    }
    return candidate_ids, axes


def test_pca_uses_only_selected_computed_features_and_labels_measurement_status(tmp_path):
    db = tmp_path / "Feature space.ais"
    candidate_ids, axes = _project(db)

    result = feature_space.calculate(db, [axes["first"], axes["second"]], axes["measured"])

    assert result["included_count"] == 3
    assert [row["candidate"] for row in result["scores"]] == [candidate_ids[name] for name in "ABC"]
    assert math.isclose(result["explained_variance"][0], 0.75, abs_tol=1e-12)
    assert math.isclose(result["explained_variance"][1], 0.25, abs_tol=1e-12)
    assert math.isclose(result["total_explained_variance"], 1.0, abs_tol=1e-12)
    assert result["measurement_statuses"][candidate_ids["A"]]["state"] == "measured"
    assert result["measurement_statuses"][candidate_ids["C"]]["state"] == "unmeasured"
    assert result["measurement_statuses"][candidate_ids["D"]]["state"] == "value_missing"
    assert result["scores"][0]["feature_values"] == [1.0, 0.0]
    assert result["scores"][0]["feature_samples"] == ["", "Heavy chain · CDRs"]
    excluded = {row["label"]: row["reason"] for row in result["excluded_candidates"]}
    assert "Missing calculated value: TAP" in excluded["D"]
    assert "Multiple calculated values: CDR hydropathy" in excluded["E"]

    # Changing reported outcomes cannot move candidates in the computed feature space.
    before = [(row["pc1"], row["pc2"]) for row in result["scores"]]
    with project.connection(db) as connection:
        connection.execute("UPDATE observation SET value=value*100 WHERE metric='Titer' AND value IS NOT NULL")
    changed = feature_space.calculate(db, [axes["first"], axes["second"]], axes["measured"])
    assert [(row["pc1"], row["pc2"]) for row in changed["scores"]] == before
    assert changed["measurement_statuses"][candidate_ids["A"]]["value"] == 1000
    before_groups = feature_space.calculate(db, [axes["first"], axes["second"]], axes["measured"], 2)
    with project.connection(db) as connection:
        connection.execute("UPDATE observation SET value=value/100 WHERE metric='Titer' AND value IS NOT NULL")
    after_groups = feature_space.calculate(db, [axes["first"], axes["second"]], axes["measured"], 2)
    assert [row["cluster"] for row in after_groups["scores"]] == [row["cluster"] for row in before_groups["scores"]]
    assert before_groups["clustering"]["method"] == "Ward minimum-variance hierarchical clustering"
    assert before_groups["clustering"]["distance"] == "Euclidean"
    groups = {row["candidate"]: row["cluster"] for row in before_groups["scores"]}
    assert groups[candidate_ids["A"]] == groups[candidate_ids["B"]]
    assert groups[candidate_ids["C"]] != groups[candidate_ids["A"]]

    with project.connection(db) as connection:
        connection.execute("DELETE FROM observation WHERE candidate=? AND metric='Titer'", (candidate_ids["A"],))
    unmeasured = feature_space.calculate(db, [axes["first"], axes["second"]], axes["measured"], 2)
    assert unmeasured["measurement_statuses"][candidate_ids["A"]]["state"] == "unmeasured"
    assert {row["candidate"]: row["cluster"] for row in unmeasured["scores"]} == groups


def test_invalid_ward_group_count_keeps_pca_and_reports_no_grouping(tmp_path):
    db = tmp_path / "Invalid Ward group count.ais"
    _candidate_ids, axes = _project(db)

    result = feature_space.calculate(db, [axes["first"], axes["second"]], cluster_count=3)

    assert result["included_count"] == 3
    assert result["clustering"] is None
    assert "Choose between 2 and 2" in result["clustering_error"]
    assert all(row["cluster"] is None for row in result["scores"])


def test_constant_feature_is_reported_and_not_used_as_a_dimension(tmp_path):
    db = tmp_path / "Constant feature.ais"
    _candidate_ids, axes = _project(db)

    result = feature_space.calculate(db, [axes["first"], axes["second"], axes["constant"]])

    assert len(result["features"]) == 2
    assert len(result["excluded_features"]) == 1
    assert result["excluded_features"][0]["metric"] == "Constant descriptor"
    assert result["excluded_features"][0]["reason"] == "Zero variance among included candidates"
    assert all(len(row["feature_values"]) == 2 for row in result["scores"])


def test_structure_features_can_span_candidate_specific_representative_samples(tmp_path):
    db = tmp_path / "Candidate structure samples.ais"
    candidate_ids, axes = _project(db)
    with project.connection(db) as connection:
        connection.execute("""UPDATE observation
            SET kind='Structure computed',sample='model-'||candidate||'.cif · chain H'
            WHERE metric IN ('CDR hydropathy','TAP')""")
    first = axes["first"].copy()
    second = axes["second"].copy()
    first[2] = second[2] = "Structure computed"

    result = feature_space.calculate(db, [first, second])

    assert result["included_count"] == 3
    assert [row["candidate"] for row in result["scores"]] == [candidate_ids[name] for name in "ABC"]
    assert result["scores"][0]["feature_samples"] == [
        f"model-{candidate_ids['A']}.cif · chain H",
        f"model-{candidate_ids['A']}.cif · chain H"]
    excluded = {row["label"]: row["reason"] for row in result["excluded_candidates"]}
    assert "Multiple calculated values: CDR hydropathy" in excluded["E"]


def test_experimental_values_cannot_be_selected_as_pca_features(tmp_path):
    db = tmp_path / "No outcome in PCA.ais"
    _candidate_ids, axes = _project(db)

    with pytest.raises(ValueError, match="calculated features only"):
        feature_space.calculate(db, [axes["first"], axes["measured"]])


def test_pca_rejects_an_outcome_series_that_is_not_measured(tmp_path):
    db = tmp_path / "Outcome type.ais"
    _candidate_ids, axes = _project(db)
    computed = ["Constant descriptor", "index", "Computed", "Whole sequence", "Local sequence calculations"]

    with pytest.raises(ValueError, match="Choose a measured series"):
        feature_space.calculate(db, [axes["first"], axes["second"]], computed)
