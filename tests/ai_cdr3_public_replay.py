"""Exercise local AI selection of an IMGT CDR-H3 on deposited bH1 antibody structures."""
import argparse
import json
import os
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from desktop_replay import run
from snaggr_public_replay import ARTICLE, build_project


class LocalModel(BaseHTTPRequestHandler):
    requests = []
    candidate_label = None
    component_id = None
    structure_id = None
    selected_region = None
    selections = []

    def log_message(self, *_args):
        pass

    def reply(self, body):
        encoded = json.dumps(body).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        self.reply({"models": [{"name": "cdr3-replay-local"}]})

    def do_POST(self):
        size = int(self.headers.get("Content-Length", "0"))
        request = json.loads(self.rfile.read(size))
        type(self).requests.append(request)
        messages = request.get("messages", [])
        tool_messages = [item for item in messages if item.get("role") == "tool"]
        if not tool_messages:
            response = {"name": "get_project_overview", "arguments": {}}
        elif tool_messages[-1].get("tool_name") == "get_project_overview":
            overview = json.loads(tool_messages[-1]["content"])
            last_user = next(item["content"] for item in reversed(messages)
                             if item.get("role") == "user")
            type(self).candidate_label = (
                "bH1-Fab H33W-H98F-H99M-L30bS" if "H98F" in last_user.upper()
                else "bH1-Fab H33W-H98M-H99M-L30bS")
            candidate = next(row for row in overview["candidates"]
                             if row["label"] == type(self).candidate_label)
            component = next(row for row in overview["components"]
                             if row["candidate_id"] == candidate["id"]
                             and row["label"] == "Fab heavy-chain construct (His-tagged)")
            structure = next(row for row in component["structures"] if row["chain"] == "H")
            type(self).component_id = component["id"]
            type(self).structure_id = structure["id"]
            response = {"name": "get_component_numbering",
                        "arguments": {"component_id": component["id"]}}
        elif tool_messages[-1].get("tool_name") == "get_component_numbering":
            numbered = json.loads(tool_messages[-1]["content"])
            domain = next(row for row in numbered["domains"] if row["chain"] == "H"
                          and any(region["name"] == "CDR3" for region in row["regions"]))
            response = {"name": "show_research_view", "arguments": {
                "component_id": type(self).component_id,
                "structure_id": type(self).structure_id,
                "numbered_domain_index": domain["index"], "numbered_region": "CDR3",
                "numbered_chain": "H",
            }}
        elif tool_messages[-1].get("tool_name") == "show_research_view":
            result = json.loads(tool_messages[-1]["content"])
            type(self).selected_region = result["selected_numbered_region"]
            type(self).selections.append({"candidate": type(self).candidate_label,
                                          "component_id": type(self).component_id,
                                          "structure_id": type(self).structure_id,
                                          "region": type(self).selected_region,
                                          "structure_mapping": result["range_structure_mapping"]})
            region = type(self).selected_region
            response = {"content": (f"Selected the IMGT CDR-H3 region in heavy chain H, sequence "
                                    f"positions {region['start']}–{region['end']}. "
                                    "The mapped structure residues are highlighted in the workspace.")}
            return self.reply({"message": {"role": "assistant", **response}})
        else:
            response = {"content": "The requested numbered region was not available."}
            return self.reply({"message": {"role": "assistant", **response}})
        call = {"function": {"name": response["name"], "arguments": response["arguments"]}}
        self.reply({"message": {"role": "assistant", "content": "", "tool_calls": [call]}})


def replay(public_data: Path, output: Path, executable: Path | None = None):
    output.mkdir(parents=True, exist_ok=True)
    LocalModel.requests = []
    LocalModel.candidate_label = None
    LocalModel.component_id = None
    LocalModel.structure_id = None
    LocalModel.selected_region = None
    LocalModel.selections = []
    model_server = ThreadingHTTPServer(("127.0.0.1", 0), LocalModel)
    server_thread = threading.Thread(target=model_server.serve_forever, daemon=True)
    server_thread.start()
    endpoint = "http://127.0.0.1:" + str(model_server.server_address[1])
    previous_local_app_data = os.environ.get("LOCALAPPDATA")
    replay = {}
    snapshots = {}

    def exercise(page, _pid):
        errors = []
        external_requests = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda request: external_requests.append(request.url)
                if request.url.startswith(("http://", "https://"))
                and not request.url.startswith(("http://127.0.0.1:", "http://localhost:")) else None)
        page.locator("#assistantToggle").click()
        page.locator("#assistantEndpoint").fill(endpoint)
        page.locator("#assistantFindModels").click()
        expect(page.locator("#assistantModel")).to_be_enabled()
        page.locator("#assistantModel").select_option("cdr3-replay-local")
        page.locator("#assistantConnect").click()
        expect(page.locator("#assistantStatus")).to_contain_text("Connected to cdr3-replay-local", timeout=15000)

        before = page.evaluate("async()=>await window.pywebview.api.current()")
        prompt = "Show the CDR-H3 region for the bH1 H98M variant in its sequence and registered structure."
        page.locator("#assistantInput").fill(prompt)
        page.locator("#assistantSend").click()
        expect(page.locator('#assistantMessages .assistant-message[data-role="assistant"]')
               .last).to_contain_text("Selected the IMGT CDR-H3 region", timeout=60000)

        expected = LocalModel.selected_region
        assert expected and expected["chain"] == "H" and expected["name"] == "CDR3"
        assert expected["start"] == 97 and expected["end"] == 109
        assert page.evaluate("view.sequenceRange") == {
            "component": LocalModel.component_id, "start": expected["start"], "end": expected["end"],
        }
        assert page.evaluate("view.position") == expected["start"]
        assert page.evaluate("view.numberingRegion") == "CDR3"
        assert page.evaluate("view.numberingOpen") is True
        for position in (expected["start"], 102, expected["end"]):
            expect(page.locator(f'#sequenceBody .base[data-base="{position}"]'))\
                .to_have_attribute("data-range-selected", "true")
        expect(page.locator("#coordinate")).to_contain_text("Chain H")
        expect(page.locator("#coordinate")).to_contain_text("Range 97–109 · 13/13 positions with coordinates")
        expect(page.locator("#model")).to_have_value(LocalModel.structure_id)
        expect(page.locator("#numberingToggle")).to_have_attribute("aria-expanded", "true")
        page.locator("#focusResidue").click()

        after = page.evaluate("async()=>await window.pywebview.api.current()")
        assert after["observations"] == before["observations"]
        assert after["summaries"] == before["summaries"]
        snapshots["observations"] = before["observations"]
        snapshots["summaries"] = before["summaries"]
        assert not errors, errors
        assert not external_requests, external_requests
        page.locator("#assistantMcpDetails").evaluate("element=>element.hidden=true")
        page.screenshot(path=str(output / "ai-cdr-h3-6mxr.png"), full_page=True)

        variant_prompt = "Show the CDR-H3 region for the bH1 H98F variant in its sequence and registered structure."
        page.locator("#assistantInput").fill(variant_prompt)
        page.locator("#assistantSend").click()
        expect(page.locator('#assistantMessages .assistant-message[data-role="assistant"]')
               .last).to_contain_text("Selected the IMGT CDR-H3 region", timeout=60000)
        variant = LocalModel.selected_region
        assert variant and variant["chain"] == "H" and variant["name"] == "CDR3"
        page.wait_for_function("component=>view.component===component",
                                arg=LocalModel.component_id, timeout=20000)
        assert page.evaluate("view.sequenceRange") == {
            "component": LocalModel.component_id, "start": variant["start"], "end": variant["end"],
        }
        expect(page.locator('#sequenceBody .base[data-base="102"]')).to_have_text("F")
        expect(page.locator("#coordinate")).to_contain_text("Range 97–109 · 13/13 positions with coordinates")
        expect(page.locator("#model")).to_have_value(LocalModel.structure_id)
        page.locator("#focusResidue").click()
        after_variant = page.evaluate("async()=>await window.pywebview.api.current()")
        assert after_variant["observations"] == before["observations"]
        assert after_variant["summaries"] == before["summaries"]
        assert not errors, errors
        assert not external_requests, external_requests
        page.screenshot(path=str(output / "ai-cdr-h3-6mxs.png"), full_page=True)
        call_names = []
        for request in LocalModel.requests:
            for message in request["messages"]:
                for call in message.get("tool_calls", []):
                    name = call["function"]["name"]
                    if name not in call_names:
                        call_names.append(name)
        assert call_names == ["get_project_overview", "get_component_numbering", "show_research_view"]
        assert [row["candidate"] for row in LocalModel.selections] == [
            "bH1-Fab H33W-H98M-H99M-L30bS", "bH1-Fab H33W-H98F-H99M-L30bS"]
        assert [next(residue["aa"] for residue in row["region"]["residues"]
                     if residue["position"] == 102) for row in LocalModel.selections] == ["M", "F"]
        assert [next(residue["label"] for residue in row["region"]["residues"]
                     if residue["position"] == 102) for row in LocalModel.selections] == ["110", "110"]
        assert [row["structure_mapping"]["mapped_count"] for row in LocalModel.selections] == [13, 13]
        replay.update({"candidate": LocalModel.selections[0]["candidate"], "prompt": prompt,
                       "numbering_method": expected["method"], "scheme": expected["scheme"],
                       "numbered_region": expected["name"], "chain": expected["chain"],
                       "sequence_range": [expected["start"], expected["end"]],
                       "region_sequence": expected["sequence"],
                       "imgt_labels": [row["label"] for row in expected["residues"]],
                       "structure_id": LocalModel.structure_id,
                       "author_chain": "H", "mapped_positions": 13, "range_positions": 13,
                       "tool_calls": call_names, "research_records_unchanged": True,
                       "javascript_errors": errors, "external_requests": external_requests,
                       "variant_sequence_102": ["M", "F"],
                       "variant_imgt_label_102": ["110", "110"],
                       "variant_candidates": [row["candidate"] for row in LocalModel.selections],
                       "variant_coordinate_coverage": [row["structure_mapping"]["mapped_count"]
                                                       for row in LocalModel.selections],
                       "screenshots": ["ai-cdr-h3-6mxr.png", "ai-cdr-h3-6mxs.png"]})

    def verify_reopen(page, _pid):
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        expect(page.locator("#identity")).to_contain_text(LocalModel.candidate_label, timeout=30000)
        page.wait_for_function("component=>view.component===component",
                               arg=LocalModel.component_id, timeout=20000)
        assert page.evaluate("view.sequenceRange") == {
            "component": LocalModel.component_id, "start": 97, "end": 109,
        }
        assert page.evaluate("view.position") == 97
        assert page.evaluate("view.numberingOpen") is True
        assert page.evaluate("view.numberingScheme") == "imgt"
        assert page.evaluate("view.numberingRegion") == "CDR3"
        expect(page.locator("#model")).to_have_value(LocalModel.structure_id)
        expect(page.locator("#coordinate")).to_contain_text("Chain H")
        expect(page.locator("#coordinate")).to_contain_text("Range 97–109 · 13/13 positions with coordinates")
        for position in (97, 102, 109):
            expect(page.locator(f'#sequenceBody .base[data-base="{position}"]'))\
                .to_have_attribute("data-range-selected", "true")
        expect(page.locator('#sequenceBody .base[data-base="102"]')).to_have_text("F")
        current = page.evaluate("async()=>await window.pywebview.api.current()")
        assert current["observations"] == snapshots["observations"]
        assert current["summaries"] == snapshots["summaries"]
        assert not errors, errors
        page.screenshot(path=str(output / "ai-cdr-h3-reopened.png"), full_page=True)
        replay["restart"] = {"restored": True, "component_id": LocalModel.component_id,
                             "structure_id": LocalModel.structure_id, "sequence_range": [97, 109],
                             "numbering_region": "CDR3", "position_102": "F",
                             "research_records_unchanged": True, "javascript_errors": errors}

    with tempfile.TemporaryDirectory(prefix="antibody-insight-cdr3-ai-settings-") as local_app_data:
        os.environ["LOCALAPPDATA"] = local_app_data
        try:
            with tempfile.TemporaryDirectory(prefix="antibody-insight-cdr3-project-") as temp:
                project_path = Path(temp) / "SnAggR CDR-H3 replay.ais"
                setup = build_project(project_path, public_data)
                desktop = run(project_path, output, restart=False, executable=executable,
                              exercise=exercise, window_size=(1440, 1000))
                run(project_path, output, restart=True, executable=executable,
                    exercise=verify_reopen, window_size=(1440, 1000))
                replay["source_study"] = ARTICLE
                replay["coordinate_sources"] = {pdb: setup["coordinate_sources"][pdb]
                                                 for pdb in ("6MXR", "6MXS")}
        finally:
            if previous_local_app_data is None:
                os.environ.pop("LOCALAPPDATA", None)
            else:
                os.environ["LOCALAPPDATA"] = previous_local_app_data
            model_server.shutdown()
            model_server.server_close()
            server_thread.join(timeout=2)
    return {"pass": True, "webview": desktop["webview"], "ui": "Windows WebView2",
            "model": "loopback Ollama protocol stub", "observation": replay}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("public_data", type=Path, help="Directory containing local 6MXR/6MXS/6MY4/6MY5 CIF files.")
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    result = replay(args.public_data, args.output, args.executable)
    (args.output / "replay.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, ensure_ascii=True))
