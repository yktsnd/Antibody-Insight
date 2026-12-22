"""Dropped files follow the same local validation as native file imports."""
import base64
import hashlib

import pytest

from antibody_insight import project
from antibody_insight.desktop import Desktop


@pytest.fixture
def desktop_sequence(tmp_path):
    path = tmp_path / "drop.ais"
    project.create_project(path)
    raw = b">Candidate A\nACD\n"
    packet = dict(mode="sequence", records=[dict(candidate="Candidate A", component="Heavy",
                  kind="AA", sequence="ACD", features=[], topology=None)],
                  sha=hashlib.sha256(raw).hexdigest(), raw=raw, filename="heavy.faa")
    component = project.commit(path, packet)[0]
    desktop = Desktop(path)
    return desktop, desktop.current()["session"], component


def encode(raw):
    return base64.b64encode(raw).decode("ascii")


@pytest.mark.parametrize("name", [
    "../outside.fa", r"..\outside.fa", r"C:\outside.fa", r"C:outside.fa",
    "file.fa:stream", "NUL.fa", "COM1.fa", "bad\x00.fa", "file.fa ", "file.fa.",
])
def test_drop_rejects_unsafe_filenames(desktop_sequence, name):
    desktop, session, _ = desktop_sequence
    with pytest.raises(ValueError, match="filename"):
        desktop.preview_drop(session, name, encode(b">A\nACD\n"))


def test_drop_position_track_validates_target_and_preserves_missing(desktop_sequence):
    desktop, session, component = desktop_sequence
    raw = (b"position,symbol,metric,value,unit,conditions,source\n"
           b"1,A,SAP,0,score,pH 7.4,local\n2,C,SAP,,score,pH 7.4,local\n")
    preview = desktop.preview_drop(session, "track.csv", encode(raw), component)
    assert preview["mode"] == "position_metrics"
    assert preview["target"]["component"] == "Heavy"
    assert preview["tracks"][0]["missing"] == 1
    assert preview["records"][1]["value"] is None
    with pytest.raises(ValueError, match="Select a registered sequence"):
        desktop.preview_drop(session, "track.csv", encode(raw))


def test_drop_fasta_auto_and_invalid_payload(desktop_sequence):
    desktop, session, _ = desktop_sequence
    preview = desktop.preview_drop(session, "protein.fasta", encode(b">Candidate A\nACDEFGHIK\n"))
    assert preview["mode"] == "sequence"
    assert preview["records"][0]["kind"] == "AA"
    with pytest.raises(ValueError, match="decoded"):
        desktop.preview_drop(session, "protein.fasta", "%%%")


def test_drop_fasta_extension_preserves_explicit_molecule_type(desktop_sequence):
    desktop, session, _ = desktop_sequence
    raw = encode(b">Candidate A\nACGTACGTACGT\n")
    assert desktop.preview_drop(session, "protein.faa", raw)["records"][0]["kind"] == "AA"
    assert desktop.preview_drop(session, "dna.fna", raw)["records"][0]["kind"] == "DNA"
