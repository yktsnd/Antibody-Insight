import pytest

from antibody_insight import project


def workspace(path):
    project.create_project(path)
    with project.connection(path) as db:
        db.executemany("INSERT INTO candidate(id,label) VALUES(?,?)", (
            ("adc-a", "Synthetic ADC A"), ("adc-b", "Synthetic ADC B"),
        ))
    return path


def test_reported_molecular_details_are_candidate_scoped_and_resume(tmp_path):
    path = workspace(tmp_path / "candidate-details.ais")
    with project.connection(path) as db:
        assert db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='candidate_metadata'"
        ).fetchone() is None

    before = project.summary(path)
    assert [row["label"] for row in before["candidates"]] == ["Synthetic ADC A", "Synthetic ADC B"]
    assert all(not any(row["molecular_details"].values()) for row in before["candidates"])

    reported = {
        "molecule_format": "IgG ADC",
        "payload": "Synthetic payload description; not experimental data",
        "linker": "Synthetic linker description",
        "conjugation_sites": "Heavy-chain K248 (numbering as reported)",
        "dar_distribution": "DAR 0: 10%; DAR 2: 40%; DAR 4: 50%",
        "source": "Synthetic replay fixture",
        "conditions": "No experimental conditions; fixture only",
        "notes": "Retain the reported notation verbatim.",
    }
    project.save_candidate_metadata(path, "adc-a", reported)
    resumed = project.summary(path)
    by_label = {row["label"]: row["molecular_details"] for row in resumed["candidates"]}
    assert by_label["Synthetic ADC A"] == reported
    assert not any(by_label["Synthetic ADC B"].values())


def test_candidate_molecular_details_reject_invalid_targets_and_fields(tmp_path):
    path = workspace(tmp_path / "candidate-details-validation.ais")
    with pytest.raises(ValueError, match="candidate is unavailable"):
        project.save_candidate_metadata(path, "missing", {"payload": "reported"})
    with pytest.raises(ValueError, match="Invalid candidate molecular details"):
        project.save_candidate_metadata(path, "adc-a", {"sequence": "must not be parsed"})
    with pytest.raises(ValueError, match="must be text"):
        project.save_candidate_metadata(path, "adc-a", {"dar_distribution": 4})
    with pytest.raises(ValueError, match="20,000 characters"):
        project.save_candidate_metadata(path, "adc-a", {"notes": "x" * 20001})
