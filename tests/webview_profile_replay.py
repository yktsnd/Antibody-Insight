"""Verify that a normal Windows GUI close removes its private WebView profile."""
import argparse
import ctypes
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
from ctypes import wintypes
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from antibody_insight import project
from desktop_replay import check_replay_space


WM_CLOSE = 0x0010


def find_window(process_id):
    user32 = ctypes.WinDLL("user32", use_last_error=True)
    callback_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    found = []

    def inspect(hwnd, _):
        owner = wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        if owner.value != process_id:
            return True
        length = user32.GetWindowTextLengthW(hwnd)
        title = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, title, len(title))
        if title.value == "Antibody Insight":
            found.append(hwnd)
            return False
        return True

    callback = callback_type(inspect)
    user32.EnumWindows.argtypes = [callback_type, wintypes.LPARAM]
    user32.EnumWindows.restype = wintypes.BOOL
    user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    user32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
    user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    user32.EnumWindows(callback, 0)
    return user32, found[0] if found else None


def verify(output, executable=None):
    if os.name != "nt":
        raise RuntimeError("This replay requires Windows.")

    check_replay_space(output)
    prefix = "antibody-insight-webview-"
    with tempfile.TemporaryDirectory(prefix="antibody-insight-normal-close-") as workspace:
        temp_root = Path(workspace) / "temp"
        temp_root.mkdir()
        pid_file = Path(workspace) / "application.pid"
        database = Path(workspace) / "Profile cleanup.ais"
        project.create_project(database)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        environment = os.environ.copy()
        for name in ("TEMP", "TMP", "TMPDIR"):
            environment[name] = str(temp_root)
        environment["PYTHONDONTWRITEBYTECODE"] = "1"
        environment.pop("ANTIBODY_INSIGHT_WEBVIEW_STORAGE_PATH", None)
        environment.pop("WEBVIEW2_USER_DATA_FOLDER", None)
        if executable is None:
            command = [
                sys.executable,
                "-c",
                "import os,sys,webview; from pathlib import Path; from antibody_insight.desktop import launch; "
                "Path(sys.argv[3]).write_text(str(os.getpid()), encoding='ascii'); "
                "webview.settings['REMOTE_DEBUGGING_PORT']=int(sys.argv[1]); launch(sys.argv[2])",
                str(port), str(database), str(pid_file),
            ]
            cwd = ROOT
        else:
            executable = Path(executable).resolve()
            command = [str(executable), str(database)]
            cwd = executable.parent
            environment["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = f"--remote-debugging-port={port}"
        child = subprocess.Popen(
            command,
            cwd=cwd,
            env=environment,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        profile = None
        user32 = None
        try:
            with sync_playwright() as playwright:
                deadline = time.monotonic() + 40
                while time.monotonic() < deadline and child.poll() is None:
                    try:
                        with socket.create_connection(("127.0.0.1", port), timeout=0.4):
                            break
                    except OSError:
                        time.sleep(0.2)
                browser = playwright.chromium.connect_over_cdp(f"http://127.0.0.1:{port}")
                context = browser.contexts[0]
                page = context.pages[0] if context.pages else context.wait_for_event("page")
                page.wait_for_load_state("domcontentloaded", timeout=20000)
                page.wait_for_selector("#status", timeout=20000)
                page.wait_for_function("document.readyState === 'complete'", timeout=20000)
            created = [path for path in temp_root.glob(prefix + "*") if path.is_dir()]
            assert len(created) == 1, f"Expected one private profile in the child's temp folder, found {created}."
            profile = created[0]
            assert (profile / "EBWebView").is_dir(), "The profile did not contain WebView2 data."
            native_pid = child.pid if executable else int(pid_file.read_text(encoding="ascii"))
            user32, window = find_window(native_pid)
            assert window, "The app window did not become available for a normal-close replay."
            assert user32.PostMessageW(window, WM_CLOSE, 0, 0), "Windows did not accept WM_CLOSE."
            child.wait(timeout=20)
            stdout, stderr = child.communicate(timeout=5)
            time.sleep(0.3)
            assert child.returncode == 0, (
                f"The app exited with code {child.returncode}. stdout={stdout[-2000:]} stderr={stderr[-4000:]}"
            )
            assert not profile.exists(), f"The app left its temporary profile at {profile}."
            assert not list(temp_root.rglob("EBWebView")), "WebView2 data remained in the child's temp folder."
            result = {
                "pass": True,
                "application": "packaged" if executable else "source",
                "close": "WM_CLOSE to the app's native window",
                "process_exit_code": child.returncode,
                "temporary_profile_removed": True,
                "profile_name": profile.name,
            }
        finally:
            if child.poll() is None:
                try:
                    subprocess.run(
                        ["taskkill", "/PID", str(child.pid), "/T", "/F"],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                        check=False,
                        timeout=15,
                    )
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    child.kill()
                    child.wait(timeout=5)

    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.output, args.executable), indent=2))
