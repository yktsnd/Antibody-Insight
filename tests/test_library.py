"""Focused contract tests for the independent local Library dataset."""

import hashlib
import json
import sqlite3
from pathlib import Path

import pytest

from antibody_insight import imports, library


@pytest.fixture
def case(tmp_path):
    path = tmp_path / "Reusable parts.ail"
    library.create(path)
    source = tmp_path / "parts.csv"
    source.write_text(
        "candidate,component,kind,sequence\n"
        "Input A,Signal peptide,AA,MA\n"
        "Input B,Signal peptide,AA,MA\n"
        "Input C,Backbone,DNA,ATGC\n",
        encoding="utf-8",
    )
    return path, imports.parse_file(source)


def add_three(path, packet):
    ids = [
        library.add_packet(path, packet, 0, {
            "category": "Signal Peptide", "origin": "Local source", "notes": "Native reference",
            "host_ref": "user supplied",
        }),
        library.add_packet(path, packet, 1, {
            "category": "Signal Peptide", "origin": "Local source", "notes": "Optimized candidate",
        }),
        library.add_packet(path, packet, 2, {
            "category": "Plasmid Backbone", "origin": "Local source", "notes": "Circular input",
        }),
    ]
    return ids


def test_create_open_validate_and_duplicate_labels(case):
    path, packet = case
    ids = add_three(path, packet)
    assert library.open_library(path) == path.resolve()
    assert library.validate(path) is True
    result = library.summary(path)
    assert result["count"] == 3
    assert result["total_count"] == 3
    filtered = library.summary(path, query="Optimized")
    assert filtered["count"] == 1
    assert filtered["total_count"] == 3
    assert len([row for row in result["parts"] if row["label"] == "Signal peptide"]) == 2
    assert {row["kind"] for row in result["parts"]} == {"AA", "DNA"}
    assert all(row["id"] in ids for row in result["parts"])


def test_dataset_extension_and_literal_search(case, tmp_path):
    path, packet = case
    part_id = library.add_packet(path, packet, 0, {"category": "Signal Peptide", "notes": "motif 100% verified"})
    assert library.summary(path, query="100%")["parts"][0]["id"] == part_id
    assert library.summary(path, query="100") ["count"] == 1
    with pytest.raises(ValueError, match=".ail"):
        library.create(tmp_path / "not-a-library.sqlite")


def test_exact_source_bytes_annotations_and_metadata(case):
    path, packet = case
    part_id = library.add_packet(path, packet, 0, {
        "category": "Custom biological part", "origin": "operator supplied", "notes": "Keep as entered",
        "arbitrary": {"purpose": "comparison"},
    })
    value = library.detail(path, part_id)
    assert value["seq"] == "MA"
    assert value["kind"] == "AA"
    assert value["features"] == []
    assert value["source_bytes"] == packet["raw"]
    assert value["source_hash"] == hashlib.sha256(packet["raw"]).hexdigest()
    assert value["metadata"]["category"] == "Custom biological part"
    assert value["metadata"]["arbitrary"] == {"purpose": "comparison"}
    assert library.summary(path, query="biological")["count"] == 1
    assert library.summary(path, category="Custom biological part")["count"] == 1


def test_genbank_feature_locations_translation_and_source_survive_library_registration(case):
    path, _ = case
    packet = imports.parse_file(Path("examples/processing-example.gb"))
    record = packet["records"][0]
    part_id = library.add_packet(path, packet, 0, {"category": "Annotated DNA"})
    detail = library.detail(path, part_id)
    assert detail["kind"] == "DNA"
    assert detail["seq"] == record["sequence"]
    assert detail["features"] == record["features"]
    assert detail["features"][0]["translation"] == "MPMA"
    assert detail["source_bytes"] == packet["raw"]
    assert detail["source_hash"] == hashlib.sha256(packet["raw"]).hexdigest()


def test_metadata_update_preserves_sequence_annotations_and_source(case):
    path, packet = case
    part_id = library.add_packet(path, packet, 0, {"category": "Signal Peptide", "notes": "before"})
    before = library.detail(path, part_id)
    after = library.update(path, part_id, {"label": "Renamed SP", "notes": "after", "reviewed": True})
    assert after["label"] == "Renamed SP"
    assert after["notes"] == "after"
    assert after["seq"] == before["seq"]
    assert after["features"] == before["features"]
    assert after["source_hash"] == before["source_hash"]
    assert after["source_bytes"] == before["source_bytes"]
    assert after["metadata"]["reviewed"] is True


def test_remove_keeps_other_duplicate_and_source_audit(case):
    path, packet = case
    first, second = [library.add_packet(path, packet, n, {"category": "Signal Peptide"}) for n in (0, 1)]
    first_source = library.detail(path, first)["source_hash"]
    assert library.remove(path, first) is True
    assert library.summary(path)["count"] == 1
    with pytest.raises(ValueError, match="unavailable"):
        library.detail(path, first)
    assert library.detail(path, second)["source_hash"] == first_source


def test_invalid_sequence_category_and_packet_hash_are_rejected(case):
    path, packet = case
    with pytest.raises(ValueError, match="sequence"):
        library.add_component(path, {"label": "bad", "kind": "AA", "seq": "M1"}, b"x", "bad.fa", {"category": "Other"})
    with pytest.raises(ValueError, match="category"):
        library.add_packet(path, packet, 0, {})
    broken = dict(packet, sha="0" * 64)
    with pytest.raises(ValueError, match="hash"):
        library.add_packet(path, broken, 0, {"category": "Other"})


def test_direct_source_hash_and_format_validation(case, tmp_path):
    path, packet = case
    with pytest.raises(ValueError, match="hash"):
        library.add_component(path, {"label": "bad", "kind": "AA", "seq": "MA", "hash": "0" * 64}, packet["raw"], "parts.csv", {"category": "Other"})


def test_annotated_feature_extraction_keeps_source_and_maps_reverse_strand(tmp_path):
    path = tmp_path / "Feature extraction.ail"
    library.create(path)
    raw = b"synthetic annotated source bytes"
    record = {
        "candidate": "Synthetic record", "component": "Construct", "kind": "DNA",
        "sequence": "ATGAAACCC", "topology": "circular",
        "features": [
            {"label": "Forward region", "type": "sig_peptide", "location": "[3:9](+)",
             "parts": [[4, 9, 1]]},
            {"label": "Reverse region", "type": "misc_feature", "location": "[3:9](-)",
             "parts": [[4, 9, -1]]},
            {"label": "Unmapped region", "type": "misc_feature", "location": "unknown", "parts": []},
            {"label": "Compound region", "type": "misc_feature", "location": "join", "parts": [[1, 2, 1], [8, 9, 1]]},
        ],
    }
    packet = {"mode": "sequence", "records": [record], "filename": "synthetic.gb",
              "raw": raw, "sha": hashlib.sha256(raw).hexdigest()}
    options = library.feature_options(record)
    assert [item["extractable"] for item in options] == [True, True, False, False]

    forward_id = library.add_packet(path, packet, 0, {"label": "Forward signal", "category": "Signal Peptide"}, 0)
    forward = library.detail(path, forward_id)
    assert forward["seq"] == "AAACCC"
    assert forward["features"][0]["parts"] == [[1, 6, 1]]
    assert forward["topology"] is None
    assert forward["source_bytes"] == raw
    assert forward["source_hash"] == packet["sha"]
    assert forward["metadata"]["source_feature"]["parts"] == [[4, 9, 1]]

    reverse_id = library.add_packet(path, packet, 0, {"label": "Reverse segment", "category": "DNA"}, 1)
    reverse = library.detail(path, reverse_id)
    assert reverse["seq"] == "GGGTTT"
    assert reverse["features"][0]["parts"] == [[1, 6, 1]]
    assert reverse["metadata"]["source_feature"]["parts"] == [[4, 9, -1]]
    with pytest.raises(ValueError, match="one exact interval"):
        library.add_packet(path, packet, 0, {"label": "Compound", "category": "DNA"}, 3)

    bad = tmp_path / "wrong.ail"
    library.create(bad)
    with sqlite3.connect(bad) as db:
        db.execute("UPDATE meta SET value='wrong' WHERE key='format'")
    with pytest.raises(ValueError, match="Unknown Library format"):
        library.validate(bad)


def test_corrupt_source_hash_is_detected(case):
    path, packet = case
    part_id = library.add_packet(path, packet, 0, {"category": "Signal Peptide"})
    source_hash = library.detail(path, part_id)["source_hash"]
    with sqlite3.connect(path) as db:
        db.execute("UPDATE source SET bytes=? WHERE hash=?", (sqlite3.Binary(b"changed"), source_hash))
    with pytest.raises(ValueError, match="hash"):
        library.validate(path)
    with pytest.raises(ValueError, match="corrupted"):
        library.detail(path, part_id)
