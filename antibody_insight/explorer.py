"""Windows shell for the same offline build used by local Web."""
import os
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit

import webview

HOST = "antibody-insight.invalid"
ORIGIN = "https://" + HOST
ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "build" / "web-workspace"


def trusted(url):
    try:
        parts = urlsplit(url)
        return parts.scheme == "https" and parts.netloc == HOST
    except ValueError:
        return False


class Explorer:
    """Only these two operations are exposed to the bundled Web UI."""
    def __init__(self, open_project, selection):
        self._open_project = open_project
        self._selection = selection
        self._lock = Lock()

    def open_desktop(self):
        self._open_project()

    def take_selection(self):
        with self._lock:
            result, self._selection = self._selection, None
            return result


def create_explorer(open_project, selection=None):
    # Map only static Web files. No local HTTP listener or project API on this origin.
    window = webview.create_window(
        "Antibody Insight", html="<body style='background:#101721;color:white'>Antibody Insight</body>",
        js_api=Explorer(open_project, selection), width=1360, height=900, min_size=(800, 580),
    )

    suffix = "?selection=1" if selection else ""

    def mount():
        window.events.loaded -= mount
        from System import Action
        from Microsoft.Web.WebView2.Core import CoreWebView2HostResourceAccessKind

        def navigate():
            control = window.native.webview
            core = control.CoreWebView2
            core.SetVirtualHostNameToFolderMapping(
                HOST, str(SITE), CoreWebView2HostResourceAccessKind.Deny)

            def check_navigation(sender, args):
                if not trusted(str(args.Uri)):
                    args.Cancel = True

            control.NavigationStarting += check_navigation
            core.Navigate(ORIGIN + "/index.html" + suffix)

        window.native.Invoke(Action(navigate))

    window.events.loaded += mount
    return window


def run(initial=None):
    from .desktop import Desktop, create_project_window

    def open_project():
        desktop = Desktop(initial if not webview.windows else None)
        desktop._explore = lambda selection: create_explorer(open_project, selection)
        create_project_window(desktop)

    if initial:
        open_project()
    else:
        create_explorer(open_project)
    profile = os.environ.get("ANTIBODY_INSIGHT_WEBVIEW_STORAGE_PATH") or str(
        Path(os.environ["LOCALAPPDATA"]) / "AntibodyInsight" / "WebView2")
    webview.settings["ALLOW_DOWNLOADS"] = True
    webview.start(gui="edgechromium", private_mode=False, storage_path=profile,
                  icon=str(ROOT / "antibody_insight/ui/antibody-insight.ico"))
