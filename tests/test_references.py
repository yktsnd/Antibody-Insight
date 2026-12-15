import json
from pathlib import Path

import pytest

from antibody_insight import desktop, example, imports, project, references

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "examples" / "references" / "tap2-clinical-stage.aipref.json"
CONDITIONS = "TAP 2; IMGT-defined CDRs; complete Fv sequence"


def test_reference_classification_reports_cohort_position_at_boundaries():
    values = list(range(20))
    assert references.classify_reference_value(values, -1) == {"percentile": 1, "zone": "Flag"}
    assert references.classify_reference_value(values, 0) == {"percentile": 5, "zone": "Borderline"}
    assert references.classify_reference_value(values, 19) == {"percentile": 99, "zone": "Borderline"}
    assert references.classify_reference_value(values, 20) == {"percentile": 99, "zone": "Flag"}
    assert references.classify_reference_value([], 4) is None


def reference_packet():
    return references.parse_file(PACKAGE)


def observation_file(path, rows):
    lines = ["candidate,metric,value,unit,kind,sample,conditions,source,event_time"]
    lines.extend(",".join([candidate, "Total CDR Length", str(value), "aa", "Computed", "",
                           condition, source, ""]) for candidate, value, condition, source in rows)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return imports.parse_file(path)


def test_public_tap2_package_preserves_cohort_and_provenance():
    packet = reference_packet()
    assert packet["dataset"]["doi"] == "10.1038/s42003-023-05744-8"
    assert packet["dataset"]["source_sha256"] == "8f6d0250e348e976fceaf04f5337f75094fa5fb7f80d74e5de121b3efb209c35"
    assert packet["dataset"]["license"] == "CC BY 4.0"
    assert "reached at least Phase II" in packet["dataset"]["population"]
    assert len(packet["distributions"]) == 5
    assert all(len(dist["members"]) == 664 for dist in packet["distributions"])
    assert all(member["value"] is not None for dist in packet["distributions"] for member in dist["members"])
    assert {dist["id"] for dist in packet["distributions"]} == {"total-cdr-length", "psh", "ppc", "pnc", "sfvcsp"}
    cohort = [member["id"] for member in packet["distributions"][0]["members"]]
    assert all([member["id"] for member in dist["members"]] == cohort for dist in packet["distributions"])
    assert next(dist for dist in packet["distributions"] if dist["id"] == "psh")["unit"] == "score"
    total = next(dist for dist in packet["distributions"] if dist["id"] == "total-cdr-length")
    assert total["members"][0] == {"id": "Abagovomab", "value": 46}
    assert total["members"][-1] == {"id": "Zuberitamab", "value": 48}
    assert len({member["id"] for member in total["members"]}) == 664


def test_profile_endpoint_returns_only_numeric_values_for_the_verified_reference(tmp_path):
    ref = reference_packet()
    key = ref["sha"] + ":total-cdr-length"
    value = references.profile(key, ROOT / "examples" / "references", tmp_path)

    total = next(item for item in value["distributions"] if item["id"] == "total-cdr-length")
    assert value["key"] == ref["sha"]
    assert total["metric"] == "Total CDR Length"
    assert total["unit"] == "aa"
    assert total["n"] == 664
    assert len(total["values"]) == 664
    source = next(item for item in ref["distributions"] if item["id"] == "total-cdr-length")
    assert sorted(total["values"]) == sorted(member["value"] for member in source["members"])


def small_package():
    return {
        "schema": references.SCHEMA,
        "dataset": {"title": "Test reference", "version": "1", "citation": "Test citation",
                    "source_url": "https://example.org/data", "license": "CC BY 4.0",
                    "license_url": "https://creativecommons.org/licenses/by/4.0/", "population": "Test cohort"},
        "distributions": [{"id": "test", "label": "Test cohort", "metric": "Metric", "unit": "score",
                           "kind": "Computed", "conditions": "Test method", "members": [
                               {"id": "A", "value": 1.0}, {"id": "B", "value": None}, {"id": "C", "value": 2.0}]}],
    }


@pytest.mark.parametrize("mutate", [
    lambda doc: doc["distributions"][0]["members"].append({"id": "A", "value": 3}),
    lambda doc: doc["distributions"][0]["members"].__setitem__(0, {"id": "A", "value": True}),
    lambda doc: doc["distributions"][0].__setitem__("unit", ""),
    lambda doc: doc["dataset"].__setitem__("license", ""),
])
def test_reference_validation_rejects_ambiguous_or_unprovenanced_values(mutate):
    document = small_package()
    mutate(document)
    with pytest.raises(ValueError):
        references.parse_bytes(json.dumps(document).encode())


def test_json_constant_and_wrong_schema_are_rejected():
    with pytest.raises(ValueError):
        references.parse_bytes(b'{"schema":"antibody-insight-reference/1","value":NaN}')
    document = small_package()
    document["schema"] = "other/1"
    with pytest.raises(ValueError, match="format"):
        references.parse_bytes(json.dumps(document).encode())
    document = small_package()
    document["dataset"]["citation"] = "c" * 10001
    with pytest.raises(ValueError, match="metadata"):
        references.parse_bytes(json.dumps(document).encode())


def test_reference_catalogue_separates_numeric_missing_and_zero(tmp_path):
    document = small_package()
    document["distributions"][0]["members"][2]["value"] = 0
    packet = references.parse_bytes(json.dumps(document).encode())
    references.save(packet, tmp_path)
    entry = references.catalogue(directory=tmp_path)[0]
    assert (entry["n"], entry["missing"], entry["members_total"]) == (2, 1, 3)


def test_reference_comparison_is_unit_safe_condition_explicit_and_project_local(tmp_path, monkeypatch):
    library = tmp_path / "device-reference-library"
    monkeypatch.setenv("ANTIBODY_INSIGHT_REFERENCE_HOME", str(library))
    catalogue = references.catalogue(ROOT / "examples" / "references")
    ref = next(item for item in catalogue if item["id"] == "total-cdr-length")
    path = tmp_path / "Candidate project.ais"
    project.create_project(path)
    example.populate(path)
    measure = tmp_path / "aligned-candidates.csv"
    project.commit(path, observation_file(measure, [
        ("Example A", 70, CONDITIONS, "Candidate TAP run"),
        ("Example B", 0, CONDITIONS, "Candidate TAP run"),
    ]))

    axis = ["Total CDR Length", "aa", "Computed", CONDITIONS, "Candidate TAP run"]
    result = references.compare(path, ref["key"], axis, default_dir=ROOT / "examples" / "references")
    assert result["conditions_match"] is True
    assert result["reference_summary"]["n"] == 664
    assert result["reference_summary"]["minimum"] <= result["reference_summary"]["q05"]
    assert result["reference_summary"]["q05"] <= result["reference_summary"]["median"]
    assert result["reference_summary"]["median"] <= result["reference_summary"]["q95"]
    assert result["reference_summary"]["q95"] <= result["reference_summary"]["maximum"]
    assert sum(bin_["count"] for bin_ in result["bins"]) == 664
    candidates = {pair["label"]: pair for pair in result["pairs"]}
    assert candidates["Example A"]["value"] == 70
    assert candidates["Example A"]["included"] is True
    assert candidates["Example A"]["zone"] in {"Normal", "Borderline", "Flag"}
    assert 1 <= candidates["Example A"]["percentile"] <= 99
    assert candidates["Example B"]["value"] == 0
    assert candidates["Example B"]["included"] is True

    bad_unit = axis.copy(); bad_unit[1] = "kDa"
    with pytest.raises(ValueError, match="metric, unit"):
        references.compare(path, ref["key"], bad_unit, default_dir=ROOT / "examples" / "references")

    mismatch_file = tmp_path / "different-method.csv"
    project.commit(path, observation_file(mismatch_file, [
        ("Example B", 55, "TAP 2; alternate CDR definition", "Alternate TAP run")
    ]))
    alternate_axis = ["Total CDR Length", "aa", "Computed", "TAP 2; alternate CDR definition", "Alternate TAP run"]
    excluded = references.compare(path, ref["key"], alternate_axis,
                                  default_dir=ROOT / "examples" / "references")
    alternate = next(pair for pair in excluded["pairs"] if pair["label"] == "Example B")
    assert excluded["conditions_match"] is False
    assert alternate["included"] is False and alternate["reason"] == "Different method conditions"
    assert alternate["zone"] is None and alternate["percentile"] is None
    included = references.compare(path, ref["key"], alternate_axis, True,
                                  default_dir=ROOT / "examples" / "references")
    alternate = next(pair for pair in included["pairs"] if pair["label"] == "Example B")
    assert alternate["included"] is True and alternate["reason"] == ""
    assert alternate["value"] == 55
    assert alternate["zone"] is None and alternate["percentile"] is None
    assert included["n_candidates"] == 1 and included["n_excluded"] == 1
    missing = next(pair for pair in included["pairs"] if pair["label"] == "Example A")
    assert not missing["included"] and missing["value"] is None
    assert missing["zone"] is None and missing["percentile"] is None

    duplicate_file = tmp_path / "ambiguous.csv"
    project.commit(path, observation_file(duplicate_file, [("Example A", 71, CONDITIONS, "Candidate TAP run")]))
    ambiguous = references.compare(path, ref["key"], axis, default_dir=ROOT / "examples" / "references")
    a = next(pair for pair in ambiguous["pairs"] if pair["label"] == "Example A")
    assert a["included"] is False and a["reason"] == "Multiple values"

    with project.connection(path) as db:
        stored_hashes = {row[0] for row in db.execute("SELECT hash FROM source")}
        assert ref["hash"] not in stored_hashes
        assert not project.has_table(db, "reference_distribution")
        state = project.saved_view(db)
        state["referenceDistribution"] = ref["key"]
        db.execute("INSERT OR REPLACE INTO meta VALUES('view',?)", (json.dumps(state),))
    keys = {item["key"] for item in references.catalogue(directory=library)}
    assert ref["key"] in keys
    assert all(item.parent == library for item in library.glob("*.aipref.json"))


def test_reference_workbook_exports_source_members_and_exclusion_reason(tmp_path, monkeypatch):
    library = tmp_path / "reference-library"
    monkeypatch.setenv("ANTIBODY_INSIGHT_REFERENCE_HOME", str(library))
    ref = next(item for item in references.catalogue(ROOT / "examples" / "references") if item["id"] == "total-cdr-length")
    path = tmp_path / "Workbook.ais"
    project.create_project(path);example.populate(path)
    source = tmp_path / "metric.csv"
    project.commit(path, observation_file(source, [("Example A", 70, CONDITIONS, "Candidate TAP run")]))
    result = references.compare(path, ref["key"], ["Total CDR Length", "aa", "Computed", CONDITIONS, "Candidate TAP run"],
                                default_dir=ROOT / "examples" / "references")
    output = tmp_path / "comparison.xlsx"
    output.write_bytes(references.workbook(result))
    from openpyxl import load_workbook
    workbook = load_workbook(output, read_only=True, data_only=True)
    assert workbook.sheetnames == ["Comparison", "Reference members", "Candidates"]
    rows = list(workbook["Reference members"].values)
    assert len(rows) == 665 and rows[1][0] == "Abagovomab" and rows[-1][0] == "Zuberitamab"
    candidates = list(workbook["Candidates"].values)
    example_a = next(row for row in candidates[1:] if row[1] == "Example A")
    assert example_a[2] == 70 and example_a[9] is True
    comparison_rows = list(workbook["Comparison"].values)
    assert ("Source file SHA-256", ref["dataset"]["source_sha256"]) in comparison_rows
    workbook.close()


def test_reference_updates_keep_selected_old_version_immutable(tmp_path, monkeypatch):
    library = tmp_path / "reference-library"
    monkeypatch.setenv("ANTIBODY_INSIGHT_REFERENCE_HOME", str(library))
    original = references.parse_file(PACKAGE)
    references.save(original, library)
    changed = json.loads(original["raw"])
    changed["dataset"]["version"] = "TAP 2 revised local copy"
    revised = references.parse_bytes(json.dumps(changed, ensure_ascii=False).encode())
    references.save(revised, library)
    entries = references.catalogue(directory=library)
    old = next(item for item in entries if item["key"] == original["sha"] + ":total-cdr-length")
    new = next(item for item in entries if item["key"] == revised["sha"] + ":total-cdr-length")
    assert old["dataset"]["version"] == "TAP 2 updated protocol; ABodyBuilder2"
    assert new["dataset"]["version"] == "TAP 2 revised local copy"
    assert len(list(library.glob("*.aipref.json"))) == 2

    path = tmp_path / "Versioned project.ais"
    project.create_project(path)
    example.populate(path)
    source = tmp_path / "versioned.csv"
    project.commit(path, observation_file(source, [("Example A", 70, CONDITIONS, "Candidate TAP run")]))
    axis = ["Total CDR Length", "aa", "Computed", CONDITIONS, "Candidate TAP run"]
    result = references.compare(path, old["key"], axis, directory=library)
    assert result["reference"]["dataset"]["version"] == "TAP 2 updated protocol; ABodyBuilder2"
    assert sum(bin_["count"] for bin_ in result["bins"]) == 664


def test_damaged_local_reference_is_reported_without_blocking_project_open(tmp_path, monkeypatch):
    library = tmp_path / "reference-library"
    monkeypatch.setenv("ANTIBODY_INSIGHT_REFERENCE_HOME", str(library))
    packet = reference_packet()
    references.save(packet, library)
    path = tmp_path / "Resumable project.ais"
    project.create_project(path)
    example.populate(path)
    package_path = library / (packet["sha"] + ".aipref.json")
    damaged = json.loads(package_path.read_text(encoding="utf-8"))
    damaged["dataset"]["version"] = "Manually changed without a new immutable filename"
    package_path.write_text(json.dumps(damaged), encoding="utf-8")

    data = desktop.Desktop(path).current()
    assert data["title"] == "Resumable project"
    assert data["components"]
    assert data["reference_distributions"] == []
    assert any("checksum does not match" in issue for issue in data["reference_issues"])


def test_reference_backup_exports_exact_package_and_rejects_replaced_bytes(tmp_path, monkeypatch):
    library = tmp_path / "library"
    monkeypatch.setenv("ANTIBODY_INSIGHT_REFERENCE_HOME", str(library))
    fixture = small_package()
    fixture["distributions"][0].update(metric="Example recovery", unit="%", kind="Measured",
                                       conditions="synthetic condition")
    packet = references.parse_bytes(json.dumps(fixture).encode())
    stored = references.save(packet, library)
    path = tmp_path / "Test project.ais"
    project.create_project(path)
    example.populate(path)
    app = desktop.Desktop(path)
    session = app.current()["session"]
    key = packet["sha"] + ":test"
    axis = ["Example recovery", "%", "Measured", "synthetic condition", "Synthetic demonstration"]
    comparison = app.compare_reference(session, key, axis)
    exported = tmp_path / "saved.aipref.json"
    monkeypatch.setattr(app, "_choose", lambda *_: exported)
    assert app.export_reference_package(session, comparison["token"])
    assert exported.read_bytes() == packet["raw"]
    monkeypatch.setattr(app, "_choose", lambda *_: stored)
    with pytest.raises(ValueError, match="outside the local reference library"):
        app.export_reference_package(session, comparison["token"])

    changed = json.loads(packet["raw"])
    changed["dataset"]["version"] = "Changed bytes"
    stored.write_bytes(json.dumps(changed).encode())
    monkeypatch.setattr(app, "_choose", lambda *_: exported)
    with pytest.raises(ValueError, match="Re-import the exact file"):
        app.export_reference_package(session, comparison["token"])
    assert exported.read_bytes() == packet["raw"]
