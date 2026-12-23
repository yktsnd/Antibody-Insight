import json
import threading

import pytest

from antibody_insight import project, snapshot
from antibody_insight.desktop import Desktop


def make_project(path):
    project.create_project(path)
    with project.connection(path) as db:
        db.execute("INSERT INTO source VALUES (?,?)", ("a" * 64, b"synthetic"))
        db.execute("INSERT INTO candidate VALUES (?,?)", ("1" * 32, "Private candidate"))
        db.execute("INSERT INTO component VALUES (?,?,?,?,?,?,?,?,?,?)", (
            "2" * 32, "1" * 32, "Private chain", "AA", "ACDE", "[]", None,
            "a" * 64, r"C:\private\input.fasta", "today"))
        db.execute("INSERT INTO observation VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (
            "3" * 32, "1" * 32, "Private metric", 1, "nM", "Experimental", "sample",
            "private conditions", "private source", "", "a" * 64, "private.csv", "today", 1))
        db.execute("INSERT INTO meta VALUES ('view',?)", (json.dumps({"note": "original note"}),))


def desktop_for(path, selected):
    desktop = Desktop.__new__(Desktop)
    desktop._path, desktop._session, desktop._lock = path, "session", threading.RLock()
    desktop._choose = lambda **kwargs: selected
    return desktop


def test_snapshot_limits_fields_and_preserves_notes(tmp_path):
    path, share = tmp_path / "private project.ais", tmp_path / "share.aisnap"
    make_project(path)
    desktop = desktop_for(path, share)
    metric = json.dumps(["Private metric", "nM", "Experimental", "private conditions", "private source"],
                        separators=(",", ":"))
    state = {"component": "2" * 32, "position": 3, "metric": metric, "style": "Cartoon",
             "note": "secret note", "_summary": "secret summary", "path": r"C:\private\x",
             "cameras": {"secret": "private"}, "reference": "private label"}
    desktop.export_snapshot("session", json.dumps(state))
    raw = share.read_text(encoding="utf-8")
    for secret in ("Private", "private", "secret", "note", "summary", "path", "cameras"):
        assert secret not in raw
    doc = json.loads(raw)
    assert doc["schema"] == snapshot.SCHEMA
    assert doc["state"]["metric"] != metric
    doc["state"].update(note="injected", _summary="injected", unknown="injected", style={"x": 1})
    share.write_text(json.dumps(doc), encoding="utf-8")
    with project.connection(path) as db:
        db.execute("UPDATE meta SET value=? WHERE key='view'", (json.dumps({"note": "newer note"}),))
    restored = desktop.import_snapshot("session")["state"]
    assert restored["metric"] == metric
    assert restored["component"] == "2" * 32 and restored["position"] == 3
    assert not {"note", "_summary", "unknown", "style"} & restored.keys()
    with project.connection(path) as db:
        assert project.saved_view(db)["note"] == "newer note"


def test_snapshot_rejects_different_or_modified_project(tmp_path):
    path, other, share = (tmp_path / name for name in ("one.ais", "two.ais", "share.aisnap"))
    make_project(path)
    make_project(other)
    desktop_for(path, share).export_snapshot("session", {"component": "2" * 32})
    with project.connection(other) as db:
        db.execute("UPDATE observation SET id=?", ("4" * 32,))
    with pytest.raises(ValueError, match="different or modified"):
        desktop_for(other, share).import_snapshot("session")
    with project.connection(path) as db:
        db.execute("UPDATE observation SET id=?", ("5" * 32,))
    with pytest.raises(ValueError, match="different or modified"):
        desktop_for(path, share).import_snapshot("session")


def test_snapshot_rejects_untrusted_ids_and_old_schema(tmp_path):
    path, share = tmp_path / "one.ais", tmp_path / "share.aisnap"
    make_project(path)
    state = snapshot.allowed_state({"component": "f" * 32, "model": "e" * 32,
                                   "position": True, "style": "C:/secret"}, path)
    assert state == {}
    share.write_text(json.dumps({"schema": "antibody-insight-snapshot/1", "state": {"note": "bad"}}))
    with pytest.raises(ValueError, match="not an Antibody Insight snapshot"):
        desktop_for(path, share).import_snapshot("session")


def test_card_rejects_detached_panes_and_stale_sessions(tmp_path):
    path = tmp_path / "local.ais"
    make_project(path)
    app = Desktop(path)
    session = app.current()["session"]
    app._pane_windows["structures"] = "other"
    with pytest.raises(ValueError, match="Dock"):
        app.capture_workspace(session)
    with pytest.raises(ValueError, match="Open the project"):
        app.export_observation_card("stale", "data:image/png;base64,")
    with pytest.raises(ValueError, match="Invalid"):
        app.export_observation_card(session, "data:image/png;base64,AAAA")

def test_snapshot_restores_only_exact_local_reference_and_selection(tmp_path):
    path = tmp_path / "case.ais"
    make_project(path)
    metric = json.dumps(["Private metric", "nM", "Experimental", "private conditions", "private source"],
                        separators=(",", ":"))
    ref = "a" * 64 + ":private-label"
    other = "b" * 64 + ":private-label"
    selection = {"candidateIds": ["1" * 32], "metricKeys": [metric]}
    state = {"referenceDistribution": ref, "profileReferenceKey": other, "profileScope": "all",
             "includeConditionMismatch": True, "plotBars": False, "plotSelection": selection,
             "metric": metric, "xMetric": ""}
    encoded = snapshot.allowed_state(state, path, reference_keys=[other, ref])
    assert "private" not in json.dumps(encoded).lower()
    assert snapshot.allowed_state(encoded, path, True, reference_keys=[ref, other]) == state
    with pytest.raises(ValueError, match="exact reference"):
        snapshot.allowed_state(encoded, path, True, reference_keys=[other])
    with pytest.raises(ValueError, match="exact reference"):
        snapshot.allowed_state(state, path, reference_keys=[ref])
    with pytest.raises(ValueError, match="candidate selection"):
        snapshot.allowed_state({"plotSelection": dict(selection, candidateIds=["f"*32])}, path)
    with pytest.raises(ValueError, match="metric selection"):
        snapshot.allowed_state({"plotSelection": dict(selection, metricKeys=["private text"])}, path)
    assert snapshot.allowed_state({"includeConditionMismatch": "yes", "referenceDistribution": "",
                                   "profileReferenceKey": ""}, path) == {
        "referenceDistribution": "", "profileReferenceKey": ""}


def test_unresolvable_axes_never_fall_back_to_recipient_settings(tmp_path):
    path = tmp_path / "axes.ais"
    make_project(path)
    keys = snapshot.metric_keys(path)
    measurement = next(k for k, v in keys.items() if v.startswith("["))
    length = next(k for k, v in keys.items() if v == "AA")
    for state in ({"metric": "0" * 64}, {"metric": ""}, {"metric": []},
                  {"metric": measurement, "xMetric": "0" * 64},
                  {"metric": measurement, "xMetric": measurement},
                  {"metric": measurement, "xMetric": length},
                  {"metric": length, "xMetric": measurement}, {"xMetric": measurement}):
        with pytest.raises(ValueError, match="snapshot axis"):
            snapshot.allowed_state(state, path, importing=True)
    assert snapshot.allowed_state({"metric": length, "xMetric": ""}, path, importing=True) == {
        "metric": "AA", "xMetric": ""}


def test_pca_snapshot_is_opaque_and_rejects_incompatible_settings(tmp_path):
    import csv
    from antibody_insight import imports

    path = tmp_path / "pca.ais"
    project.create_project(path)
    sequences = tmp_path / "components.csv"
    sequences.write_text("candidate,component,kind,sequence\n" + "".join(
        f"{label},Only,AA,MPEPTIDE\n" for label in ("Alpha", "Beta", "Gamma")), encoding="utf8")
    project.commit(path, imports.parse_file(sequences))
    source = tmp_path / "private.csv"
    with source.open("w", encoding="utf8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(imports.OBS_COLUMNS)
        for candidate, values in zip(("Alpha", "Beta", "Gamma"), ((1, 0), (0, 2), (5, 1)), strict=True):
            for metric, value in zip(("Private A", "Private B"), values, strict=True):
                writer.writerow([candidate, metric, value, "au", "Computed", "Fixture", "Cold", "Lab", ""])
            writer.writerow([candidate, "Marker", 0, "au", "Measured", "Fixture", "Cold", "Lab", ""])
    project.commit(path, imports.parse_file(source))
    keys = {json.loads(k)[0]: k for k in snapshot.metric_keys(path).values() if k.startswith("[")}
    state = dict(featureSpace=True, featureSpaceAxes=[keys["Private B"], keys["Private A"]],
                 featureSpaceStatus=keys["Marker"], featureSpaceClusterCount=2)
    share = tmp_path / "view.aisnap"
    app = desktop_for(path, share)
    app.export_snapshot("session", state)
    raw = share.read_text(encoding="utf8")
    assert all(text not in raw for text in ("Cold", "Lab", "Private", "Marker", "Alpha", "Fixture"))
    doc = json.loads(raw)
    assert doc["schema"] == snapshot.PCA_SCHEMA
    assert app.import_snapshot("session")["state"] == state
    encoded = doc["state"]
    a, b = encoded["featureSpaceAxes"]
    for bad in ({"featureSpaceAxes": [a, a]}, {"featureSpaceAxes": [a, "unknown"]},
                {"featureSpaceAxes": [a, encoded["featureSpaceStatus"]]},
                {"featureSpaceStatus": b}, {"featureSpaceStatus": None},
                {"featureSpaceClusterCount": True}, {"featureSpaceClusterCount": 3},
                {"featureSpace": False}):
        share.write_text(json.dumps(dict(doc, state=encoded | bad)), encoding="utf8")
        with pytest.raises(ValueError):
            app.import_snapshot("session")
    share.write_text(json.dumps(dict(doc, schema=snapshot.SCHEMA)), encoding="utf8")
    with pytest.raises(ValueError):
        app.import_snapshot("session")
    default = dict(state, featureSpaceStatus="__any_measured__", featureSpaceClusterCount=None)
    app.export_snapshot("session", default)
    assert app.import_snapshot("session")["state"] == default

def test_snapshot_range_tracks_component_and_preserves_active_position(tmp_path):
    path, share = tmp_path / "range.ais", tmp_path / "range.aisnap"
    make_project(path)
    app = desktop_for(path, share)
    component = "2" * 32
    span = dict(component=component, start=1, end=4)
    state = dict(component=component, position=3, sequenceRange=span, numberingScheme="kabat")
    app.export_snapshot("session", dict(state, sequenceRange=dict(span, private="secret")))
    doc = json.loads(share.read_text(encoding="utf8"))
    assert doc["schema"] == snapshot.RANGE_SCHEMA
    assert doc["state"] == state
    assert app.import_snapshot("session")["state"] == state
    for patch in (dict(start=0), dict(start=4), dict(start=True), dict(end=4.5), dict(end=2),
                  dict(end=5), dict(component="f" * 32)):
        bad = dict(state, sequenceRange=span | patch)
        with pytest.raises(ValueError, match="range"):
            app.export_snapshot("session", bad)
        share.write_text(json.dumps(dict(doc, state=bad)), encoding="utf8")
        with pytest.raises(ValueError, match="range"):
            app.import_snapshot("session")
    share.write_text(json.dumps(dict(doc, schema=snapshot.SCHEMA)), encoding="utf8")
    with pytest.raises(ValueError, match="view type"):
        app.import_snapshot("session")


def test_overlay_snapshot_validates_models_layout_and_bounds(tmp_path):
    path, share = tmp_path / "pair.ais", tmp_path / "view.aisnap"
    make_project(path)
    app = desktop_for(path, share)
    with project.connection(path) as db:
        for model in ("5"*32, "6"*32):
            db.execute("INSERT INTO structure VALUES (?,?,?,?,?,?,?,?,?)",
                       (model, "2"*32, "private.pdb", "a"*64, "today", "H", "Unknown", "", "[]"))
    overlay = dict(component="2"*32, model="6"*32, layout="parallel", bounds=[1, 4])
    state = dict(component="2"*32, model="5"*32, overlay=overlay)
    app.export_snapshot("session", dict(state, overlay=overlay | {"caption": "private"}))
    document = json.loads(share.read_text(encoding="utf8"))
    assert document["schema"] == snapshot.OVERLAY_SCHEMA
    assert app.import_snapshot("session")["state"] == state
    assert "private" not in share.read_text(encoding="utf8")
    # Keep the project, model IDs and filenames. Only the comparison source changes.
    with project.connection(path) as db:
        db.execute("INSERT INTO source VALUES (?,?)", ("b"*64, b"different synthetic coordinates"))
        db.execute("UPDATE structure SET hash=? WHERE id=?", ("b"*64, overlay["model"]))
    with pytest.raises(ValueError, match="different or modified project"):
        app.import_snapshot("session")
    with project.connection(path) as db:
        db.execute("UPDATE structure SET hash=? WHERE id=?", ("a"*64, overlay["model"]))
    assert app.import_snapshot("session")["state"] == state
    for invalid in [dict(model="5"*32), dict(component="3"*32), dict(layout="unknown"),
                    dict(bounds=[0, 3]), dict(bounds=[True, 4]), dict(bounds=[1, 5])]:
        bad = dict(state, overlay=overlay | invalid)
        with pytest.raises(ValueError):
            app.export_snapshot("session", bad)
        share.write_text(json.dumps(dict(document, state=bad)), encoding="utf8")
        with pytest.raises(ValueError):
            app.import_snapshot("session")
