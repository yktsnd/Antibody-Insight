from threading import local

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


def test_detached_window_uses_the_running_loopback_asset_server(monkeypatch):
    class Event:
        def __iadd__(self, handler):
            self.handler = handler
            return self

    class Window:
        def __init__(self):
            self.events = type("Events", (), {"closed": Event()})()

    server = type("Server", (), {"is_running": True})()
    window = Window()
    received = {}

    def create_window(title, url, **kwargs):
        received.update(title=title, url=url, **kwargs)
        return window

    desktop = Desktop.__new__(Desktop)
    desktop._pane_windows = {}
    desktop._windows = {}
    desktop._window_panes = {"main": None}
    desktop._window_views = {}
    monkeypatch.setattr(desktop_module.webview.http, "global_server", server)
    monkeypatch.setattr(desktop_module.webview, "create_window", create_window)

    window_id = desktop._create_pane_window("structures")

    assert window_id in desktop._windows
    assert received["url"] == str(desktop_module.BASE / "ui" / "index.html")
    assert received["server"] is server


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
