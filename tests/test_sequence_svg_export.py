import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

from antibody_insight import imports, project
from antibody_insight.desktop import Desktop


ROOT = Path(__file__).resolve().parents[1]
SVG = '''<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="240" viewBox="0 0 1080 240">
<title>Sequence comparison · Candidate α</title><desc>Query source · source.gb · SHA-256 abc123</desc>
<rect x="0" y="0" width="1080" height="240" fill="#ffffff"/>
<text x="40" y="42" fill="#15383b" font-family="Segoe UI,Arial,sans-serif" font-size="22" font-weight="700">Sequence comparison</text>
</svg>'''


def _desktop(tmp_path):
    database = tmp_path / "sequence-export.ais"
    project.create_project(database)
    project.commit(database, imports.parse_file(ROOT / "examples/processing-example.gb"))
    app = Desktop(database)
    return app, app.current()["session"]


def test_sequence_svg_export_writes_self_contained_vector(tmp_path, monkeypatch):
    app, session = _desktop(tmp_path)
    destination = tmp_path / "sequence-comparison.svg"
    chosen = []

    def choose(save, types, name=""):
        chosen.append((save, types, name))
        return destination

    monkeypatch.setattr(app, "_choose", choose)

    assert app.export_sequence_svg(session, SVG)
    assert chosen == [(True, ("SVG image (*.svg)",), "Sequence.svg")]
    assert destination.read_text(encoding="utf-8") == SVG
    root = ET.parse(destination).getroot()
    assert root.tag == "{http://www.w3.org/2000/svg}svg"
    assert "Sequence comparison · Candidate α" in "".join(root.itertext())


@pytest.mark.parametrize("image", [
    "<svg><text>unfinished",
    "<html><body>not an SVG</body></html>",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script>alert(1)</script></svg>',
    '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///secret">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><image href="https://example.invalid/x.png"/></svg>',
])
def test_sequence_svg_export_rejects_invalid_or_active_content(tmp_path, monkeypatch, image):
    app, session = _desktop(tmp_path)
    monkeypatch.setattr(app, "_choose", lambda *_args, **_kwargs: pytest.fail("invalid SVG reached file picker"))

    with pytest.raises(ValueError):
        app.export_sequence_svg(session, image)


def test_sequence_svg_export_cancel_and_wrong_extension(tmp_path, monkeypatch):
    app, session = _desktop(tmp_path)
    monkeypatch.setattr(app, "_choose", lambda *_args, **_kwargs: None)
    assert app.export_sequence_svg(session, SVG) is False

    wrong_type = tmp_path / "sequence.png"
    monkeypatch.setattr(app, "_choose", lambda *_args, **_kwargs: wrong_type)
    with pytest.raises(ValueError, match="supported export extension"):
        app.export_sequence_svg(session, SVG)
    assert not wrong_type.exists()


def test_sequence_svg_export_requires_current_project_session(tmp_path):
    app, _session = _desktop(tmp_path)
    with pytest.raises(ValueError, match="Open the project again"):
        app.export_sequence_svg("stale-session", SVG)
