import csv
import json
import sqlite3
from pathlib import Path

import pytest

from antibody_insight import example, imports, library, project
from antibody_insight.desktop import Desktop


@pytest.fixture
def workspace(tmp_path, monkeypatch):
    monkeypatch.setenv("ANTIBODY_INSIGHT_REFERENCE_HOME", str(tmp_path / "References"))
    path = tmp_path / "Research.ais"
    project.create_project(path)
    example.populate(path)
    source = tmp_path / "library-part.csv"
    source.write_text(
        "candidate,component,kind,sequence\nLibrary source,Signal peptide,AA,MAA\n",
        encoding="utf-8",
    )
    packet = imports.parse_file(source)
    library_path = tmp_path / "Reusable.ail"
    library.create(library_path)
    part_id = library.add_packet(library_path, packet, 0, {
        "label": "Signal peptide", "category": "Signal Peptide", "origin": "User supplied",
        "notes": "Only for integration replay.",
    })
    desktop = Desktop()
    desktop._path = path
    desktop._library_path = library_path
    return desktop, path, library_path, part_id


def test_library_reference_is_read_only_and_reuse_preserves_provenance(workspace):
    desktop, path, library_path, part_id = workspace
    summary = project.summary(path)
    component = next(row for row in summary["components"] if row["kind"] == "AA")
    candidate = next(row for row in summary["candidates"] if row["id"] == component["candidate"])
    before = len(summary["components"])

    reference = desktop.inspect_library_part(desktop._session, part_id)
    assert reference["id"] == "library:" + part_id
    assert reference["dataset"] == "Library"
    assert reference["seq"] == "MAA"
    aligned = desktop.align_library(desktop._session, component["id"], part_id)
    assert aligned["method"].startswith("Biopython ")
    assert len(project.summary(path)["components"]) == before

    used = desktop.library_use(desktop._session, part_id, candidate["id"], "Imported Signal")
    assert used["project"]["title"] == "Research"
    assert any(row["id"] == used["component_id"] and row["label"] == "Imported Signal"
               for row in used["project"]["components"])
    added = project.component_detail(path, used["component_id"])
    assert added["seq"] == "MAA"
    assert added["kind"] == "AA"
    assert added["hash"] == library.detail(library_path, part_id)["source_hash"]
    with project.connection(path) as db:
        raw = db.execute("SELECT bytes FROM source WHERE hash=?", (added["hash"],)).fetchone()[0]
        links = json.loads(db.execute("SELECT value FROM meta WHERE key='library_imports'").fetchone()[0])
    assert raw == library.detail(library_path, part_id)["source_bytes"]
    assert links[-1]["component"] == used["component_id"]
    assert links[-1]["library_part"] == part_id
    assert links[-1]["category"] == "Signal Peptide"
    assert links[-1]["origin"] == "User supplied"


def test_project_annotation_can_be_registered_as_a_library_sequence_region(workspace):
    desktop, path, library_path, _ = workspace
    precursor = next(row for row in project.summary(path)["components"] if row["label"] == "Annotated precursor")
    original = project.component_detail(path, precursor["id"])
    mature_index = next(index for index, feature in enumerate(original["features"])
                        if feature["type"] == "mat_peptide")

    part_id = desktop.library_register_component(desktop._session, precursor["id"], {
        "label": "Mature peptide region", "category": "Annotated region",
        "notes": "Feature extraction only; synthetic project fixture.",
    }, mature_index)

    part = library.detail(library_path, part_id)
    assert part["seq"] == "ATGGCT"
    assert part["features"][0]["parts"] == [[1, 6, 1]]
    assert part["source_hash"] == original["hash"]
    assert part["metadata"]["source_feature"]["parts"] == [[7, 12, 1]]


def test_library_comparison_rejects_different_molecule_type(workspace, tmp_path):
    desktop, path, library_path, _ = workspace
    source = tmp_path / "dna.csv"
    source.write_text("candidate,component,kind,sequence\nInput,Backbone,DNA,ATGC\n", encoding="utf-8")
    packet = imports.parse_file(source)
    part_id = library.add_packet(library_path, packet, 0, {"category": "Backbone"})
    component = next(row for row in project.summary(path)["components"] if row["kind"] == "AA")
    with pytest.raises(ValueError, match="same molecule type"):
        desktop.align_library(desktop._session, component["id"], part_id)


def test_open_library_persists_local_path_and_requires_ail_extension(workspace, tmp_path, monkeypatch):
    desktop, _, library_path, _ = workspace
    monkeypatch.setattr(desktop, "_choose", lambda *_args, **_kwargs: library_path)
    # Opening a valid file retains an absolute local path for the next launch.
    result = desktop.open_library("open")
    assert result["open"] is True
    assert desktop._library_path == library_path.resolve()
    assert desktop._library_preference.exists()

    invalid = tmp_path / "not-a-library.txt"
    invalid.write_text("local", encoding="utf-8")
    monkeypatch.setattr(desktop, "_choose", lambda *_args, **_kwargs: invalid)
    with pytest.raises(ValueError, match=".ail"):
        desktop.open_library("open")


def test_preview_rejects_non_sequence_packet(workspace, tmp_path, monkeypatch):
    desktop, _, _, _ = workspace
    observations = tmp_path / "values.csv"
    observations.write_text(
        "candidate,metric,value,unit,kind,sample,conditions,source,event_time\n"
        "Example A,Expression,1,mg/L,Measured,S1,standard,Lab,\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(desktop, "_choose", lambda *_args, **_kwargs: observations)
    with pytest.raises(ValueError, match="sequence file"):
        desktop.library_preview("AA")


def test_library_reuse_rolls_back_when_provenance_cannot_be_saved(workspace):
    desktop, path, library_path, part_id = workspace
    source_hash = library.detail(library_path, part_id)["source_hash"]
    before = project.summary(path)
    candidate = before["candidates"][0]["id"]
    with project.connection(path) as db:
        db.execute("""CREATE TRIGGER reject_library_provenance BEFORE INSERT ON meta
                   WHEN NEW.key = 'library_imports' BEGIN
                       SELECT RAISE(ABORT, 'test provenance write failure');
                   END""")
    with pytest.raises(sqlite3.IntegrityError, match="test provenance write failure"):
        desktop.library_use(desktop._session, part_id, candidate, "Incomplete copy")
    assert project.summary(path) == before
    with project.connection(path) as db:
        assert db.execute("SELECT 1 FROM source WHERE hash=?", (source_hash,)).fetchone() is None
