"""Windows shares the local Web workspace without sharing the native file API."""
import pytest

from antibody_insight import atlas, project
from antibody_insight.desktop import Desktop
from antibody_insight.explorer import Explorer, ORIGIN, trusted


def test_windows_workspace_origin_and_api():
    assert trusted(ORIGIN + "/index.html?pdb=1IGT")
    for url in [ORIGIN + ".example", ORIGIN + "@example.org", "file:///test", "about:blank",
                ORIGIN.replace("https:", "http:"), "https://[invalid"]:
        assert not trusted(url)
    opened = []
    api = Explorer(lambda: opened.append(True), {"residue": "23A"})
    assert api.take_selection() == {"residue": "23A"}
    assert api.take_selection() is None
    api.open_desktop()
    assert opened == [True]
    assert {n for n in dir(api) if not n.startswith("_")} == {"open_desktop", "take_selection"}


def test_ais_handoff_keeps_site_and_ligand(tmp_path):
    path = tmp_path / "fab.ais"
    atlas.create(path, "1DBJ")
    app = Desktop(path)
    sent = []
    app._explore = sent.append
    with project.connection(path) as db:
        component, model = db.execute("SELECT component,id FROM structure WHERE chain='H'").fetchone()
    key = app.coordinates(app._session, component, model)["mapping"][29]
    app.explore(app._session, component, model, 30)
    assert sent[0]["chain"] == "H"
    assert sent[0]["residue"] == str(key[0]) + key[1].strip()
    assert "AE2 H 229" in sent[0]["pdb"]
    assert set(sent[0]) == {"chain", "residue", "name", "pdb"}
    for position in [0, -1, 0.5, False, 99999]:
        with pytest.raises(ValueError):
            app.explore(app._session, component, model, position)
    with pytest.raises(ValueError):
        app.explore("stale", component, model, 30)
    assert len(sent) == 1
