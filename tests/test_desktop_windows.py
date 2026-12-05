import time
from threading import RLock, local

import pytest

from antibody_insight import desktop as desktop_module, project
from antibody_insight.desktop import Desktop, WindowAPI, merge_view_changes


def test_window_view_delta_preserves_changes_from_other_windows():
    base = {
        "component": "heavy-a",
        "position": 10,
        "metric": "sap",
        "cameras": {"model-a": [0, 1], "model-b": [0, 2]},
        "presentation": {"width": 39, "poppedPanes": ["structures"]},
    }
    changed = {
        **base,
        "position": 12,
        "cameras": {"model-a": [0, 3], "model-b": [0, 2]},
    }
    current = {
        **base,
        "metric": "tap",
        "cameras": {"model-a": [0, 1], "model-b": [0, 4]},
        "presentation": {"width": 55, "poppedPanes": ["structures"]},
    }

    merged = merge_view_changes(base, changed, current)

    assert merged["position"] == 12
    assert merged["metric"] == "tap"
    assert merged["cameras"] == {"model-a": [0, 3], "model-b": [0, 4]}
    assert merged["presentation"]["width"] == 55


def test_window_view_delta_does_not_delete_a_concurrent_nested_change():
    base = {"cameras": {"model-a": [0, 1], "model-b": [0, 2]}}
    changed = {"cameras": {"model-b": [0, 2]}}
    current = {"cameras": {"model-a": [0, 9], "model-b": [0, 2]}}

    merged = merge_view_changes(base, changed, current)

    assert merged == {"cameras": {"model-a": [0, 9], "model-b": [0, 2]}}


def test_window_api_scopes_each_call_to_its_native_window():
    class StubDesktop:
        def __init__(self):
            self._window_context = local()

        def where(self, value):
            return getattr(self._window_context, "window_id", None), value

    desktop = StubDesktop()
    main = WindowAPI(desktop, "main")
    structure = WindowAPI(desktop, "structure-window")

    assert main.where("first") == ("main", "first")
    assert structure.where("second") == ("structure-window", "second")
    assert not hasattr(desktop._window_context, "window_id")


def test_view_change_is_broadcast_to_other_windows_without_echoing_to_source(tmp_path):
    class Window:
        def __init__(self):
            self.messages = []

        def evaluate_js(self, script):
            self.messages.append(script)

    database = tmp_path / "View sync.ais"
    project.create_project(database)
    desktop = Desktop(database)
    main = Window()
    detached = Window()
    desktop._windows = {"main": main, "detached": detached}
    desktop._window_views = {"main": {}, "detached": {}}

    desktop._window_context.window_id = "main"
    desktop.save_view(desktop._session, {"component": "component-main"})

    assert main.messages == []
    assert len(detached.messages) == 1
    assert '"component": "component-main"' in detached.messages[0]

    desktop._window_context.window_id = "detached"
    desktop.save_view(desktop._session, {"component": "component-detached"})

    assert len(main.messages) == 1
    assert len(detached.messages) == 1
    assert '"component": "component-detached"' in main.messages[0]


def test_explicit_residue_change_overrides_a_stale_window_baseline(tmp_path):
    class Window:
        def __init__(self):
            self.messages = []

        def evaluate_js(self, script):
            self.messages.append(script)

    database = tmp_path / "Residue view sync.ais"
    project.create_project(database)
    desktop = Desktop(database)
    main = Window()
    detached = Window()
    desktop._windows = {"main": main, "detached": detached}
    current = {"component": "heavy-3c1", "position": 53, "sequenceRange": None,
               "alignmentWindow": None, "codingLink": None}
    stale = {**current, "position": 1}
    desktop._write_view(current)
    desktop._window_views = {"main": current, "detached": stale}

    desktop._window_context.window_id = "detached"
    desktop.save_view(desktop._session, stale, ["position", "sequenceRange", "alignmentWindow", "codingLink"])

    saved = project.summary(database)["state"]
    assert saved["component"] == "heavy-3c1"
    assert saved["position"] == 1
    assert len(main.messages) == 1
    assert '"position": 1' in main.messages[0]
    assert detached.messages == []


def test_property_ph_is_saved_with_the_workspace_view(tmp_path):
    database = tmp_path / "Charge view.ais"
    project.create_project(database)
    desktop = Desktop(database)
    baseline = {"component": "protein-a", "propertyPH": 7.0}
    desktop._write_view(baseline)
    desktop._window_views = {"main": baseline}

    desktop.save_view(desktop._session, {"component": "protein-a", "propertyPH": 5.25})

    assert project.summary(database)["state"]["propertyPH"] == 5.25


def test_primer_tm_uses_selected_dna_coordinates_and_rejects_invalid_ranges():
    desktop = object.__new__(Desktop)
    desktop._lock = RLock()
    desktop._path = object()
    desktop._session = "session"
    desktop._inspected = {"id": "dna", "kind": "DNA", "seq": "GGATGCGTACGTTAGCTAGCTAGGCC"}

    result = desktop.calculate_primer_tm("session", "dna", 3, 24)

    assert (result["start"], result["end"], result["length"]) == (3, 24, 22)
    assert result["tm_c"] == pytest.approx(57.65387878362111)
    for start, end in ((0, 1), (1, 27), (24, 3), (True, 3)):
        with pytest.raises(ValueError):
            desktop.calculate_primer_tm("session", "dna", start, end)


def test_restriction_search_uses_registered_sequence_and_topology():
    desktop = object.__new__(Desktop)
    desktop._lock = RLock()
    desktop._path = object()
    desktop._session = "session"
    desktop._inspected = {
        "id": "dna", "kind": "DNA", "seq": "A" * 20 + "GAATTC" + "C" * 20,
        "topology": "circular",
    }

    result = desktop.find_restriction_sites("session", "dna", "EcoRI")

    assert result["component"] == "dna"
    assert result["topology"] == "circular"
    assert result["sites"][0]["start"] == 21
    assert result["sites"][0]["cuts"] == [{"first_3prime_base": 22, "cut_after": 21}]
    with pytest.raises(ValueError, match="DNA sequence"):
        desktop._inspected["kind"] = "AA"
        desktop.find_restriction_sites("session", "dna", "EcoRI")


def test_detached_window_uses_the_running_loopback_asset_server(monkeypatch):
    class Event:
        def __iadd__(self, handler):
            self.handler = handler
            return self

    class Window:
        def __init__(self):
            self.events = type("Events", (), {"closed": Event(), "moved": Event(), "resized": Event()})()

    server = type("Server", (), {"is_running": True})()
    window = Window()
    received = {}

    def create_window(title, url, **kwargs):
        received.update(title=title, url=url, **kwargs)
        return window

    desktop = Desktop.__new__(Desktop)
    desktop._path = None
    desktop._pane_windows = {}
    desktop._windows = {}
    desktop._window_panes = {"main": None}
    desktop._pane_geometry_timers = {}
    desktop._window_views = {}
    monkeypatch.setattr(desktop_module.webview.http, "global_server", server)
    monkeypatch.setattr(desktop_module.webview, "create_window", create_window)

    window_id = desktop._create_pane_window("structures")

    assert window_id in desktop._windows
    assert received["url"] == str(desktop_module.BASE / "ui" / "index.html")
    assert received["server"] is server
    assert callable(window.events.moved.handler)
    assert callable(window.events.resized.handler)


def test_detached_window_geometry_is_debounced_and_restored(monkeypatch, tmp_path):
    class Event:
        def __iadd__(self, handler):
            self.handler = handler
            return self

    class Window:
        def __init__(self, x=0, y=0, width=768, height=976):
            self.x, self.y, self.width, self.height = x, y, width, height
            self.events = type("Events", (), {"closed": Event(), "moved": Event(), "resized": Event()})()

    database = tmp_path / "Pane geometry.ais"
    project.create_project(database)
    desktop = Desktop(database)
    pane = Window(768, 0, 768, 976)
    desktop._windows = {"main": Window(), "sequences-window": pane}
    desktop._window_panes = {"main": None, "sequences-window": "sequences"}
    desktop._pane_windows = {"sequences": "sequences-window"}
    desktop._schedule_pane_geometry_save("sequences-window")
    desktop._schedule_pane_geometry_save("sequences-window")
    time.sleep(.5)

    with project.connection(database) as db:
        stored = db.execute("SELECT value FROM meta WHERE key='pane_geometry'").fetchone()[0]
    assert '"sequences": {"x": 768, "y": 0, "width": 768, "height": 976}' in stored
    assert project.summary(database)["state"] == {}

    restored = Window()
    server = type("Server", (), {"is_running": True})()
    received = {}

    def create_window(title, url, **kwargs):
        received.update(title=title, url=url, **kwargs)
        return restored

    monkeypatch.setattr(desktop_module.webview.http, "global_server", server)
    monkeypatch.setattr(desktop_module.webview, "create_window", create_window)
    resumed = Desktop(database)
    resumed._create_pane_window("sequences")

    assert {key: received[key] for key in ("x", "y", "width", "height")} == {
        "x": 768, "y": 0, "width": 768, "height": 976}


def test_switching_projects_closes_detached_windows(monkeypatch, tmp_path):
    class NativeWindow:
        def __init__(self):
            self.destroyed = False

        def destroy(self):
            self.destroyed = True

    old_project = tmp_path / "Old project.ais"
    new_project = tmp_path / "New project.ais"
    project.create_project(old_project)
    project.create_project(new_project)
    desktop = Desktop(old_project)
    main = NativeWindow()
    detached = NativeWindow()
    desktop._windows = {"main": main, "detached": detached}
    desktop._window_panes = {"main": None, "detached": "structures"}
    desktop._pane_windows = {"structures": "detached"}
    desktop._window_views = {"main": {}, "detached": {}}
    monkeypatch.setattr(desktop, "_choose", lambda *args, **kwargs: new_project)
    old_session = desktop._session

    opened = desktop.open_project("open")

    assert detached.destroyed
    assert desktop._windows == {"main": main}
    assert desktop._window_panes == {"main": None}
    assert desktop._pane_windows == {}
    assert desktop._window_views == {"main": {}}
    assert opened["session"] != old_session
    assert opened["title"] == "New project"
