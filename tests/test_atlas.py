import json

import pytest

from antibody_insight import atlas, imports, project
from antibody_insight.desktop import Desktop


@pytest.mark.parametrize("code", sorted(atlas.EXAMPLES))
def test_atlas_observed_only(tmp_path, code):
    path = tmp_path / (code + ".ais")
    atlas.create(path, code)
    raw = (atlas.ROOT / (code + ".pdb")).read_bytes()
    for item in project.summary(path)["components"]:
        assert project.component_detail(path, item["id"])["observed_ca_only"] is True
    expected = {}
    for line in raw.decode().splitlines():
        if line.startswith("ATOM") and line[12:16].strip() == "CA":
            expected.setdefault(line[21], {})[(int(line[22:26]), line[26].strip())] = None
    with project.connection(path) as db:
        assert db.execute("SELECT count(*) FROM observation").fetchone()[0] == 0
        rows = db.execute("""SELECT chain,origin,mapping,seq,bytes FROM structure s
                           JOIN component c ON c.id=s.component JOIN source d ON d.hash=s.hash""").fetchall()
        assert len(rows) == len(expected)
        assert {row[0] for row in rows} == set(expected)
        for chain, origin, mapping, seq, stored in rows:
            assert stored == raw and origin == "Experimental"
            assert len(seq) == len(expected[chain])
            assert json.loads(mapping)["positions"] == [list(key) for key in expected[chain]]


def test_atlas_open_cancel_add_reopen(tmp_path, monkeypatch):
    original = tmp_path / "original.ais"
    project.create_project(original)
    app = Desktop(original)
    before = app.current()
    monkeypatch.setattr(app, "_choose", lambda *args: None)
    assert app.open_example_as_project("1N8Z") is None
    with pytest.raises(ValueError):
        app.open_example_as_project("../1N8Z")
    monkeypatch.setattr(app, "_choose", lambda *args: original)
    with pytest.raises(ValueError):
        app.open_example_as_project("1N8Z")
    assert app.current()["session"] == before["session"]
    path = tmp_path / "separate.ais"
    monkeypatch.setattr(app, "_choose", lambda *args: path)
    opened = app.open_example_as_project("1N8Z")
    assert opened["session"] != before["session"]
    assert len(opened["components"]) == 3
    assert opened["state"]["style"] == "Cartoon"
    own = tmp_path / "test.fasta"
    own.write_text(">Separate\nMPEPTIDE\n", encoding="ascii")
    project.commit(path, imports.parse_file(own))
    reopened = Desktop(path).current()
    assert len(reopened["components"]) == 4
    assert len(reopened["candidates"]) == 2
    assert not project.summary(original)["components"]
    initial_ids = {item["id"] for item in opened["components"]}
    for item in reopened["components"]:
        detail = project.component_detail(path, item["id"])
        assert bool(detail.get("observed_ca_only")) == (item["id"] in initial_ids)
    with project.connection(path) as db:
        db.execute("DELETE FROM meta WHERE key='atlas_observed_sha256'")
    assert not project.component_detail(path, opened["components"][0]["id"]).get("observed_ca_only")
