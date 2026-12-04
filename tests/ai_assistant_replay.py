"""Replay the local assistant in a real WebView2 window using synthetic project data."""
import argparse
import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from openpyxl import Workbook

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from antibody_insight import example, imports, project, references
from antibody_insight.desktop import Desktop
from file_replay import choose_file


class LocalModel(BaseHTTPRequestHandler):
    requests = []
    selected_component = None
    selected_reference = None
    selected_reference_distribution = None
    selected_structure_component = None
    selected_structure_id = None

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
        self.reply({"models": [{"name": "replay-local"}, {"name": "cloud-only:cloud"}]})

    def do_POST(self):
        size = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(size))
        type(self).requests.append(body)
        messages = body.get("messages", [])
        if not body.get("tools"):
            prompt = messages[-1].get("content", "")
            if '"worksheet": "Measurements"' in prompt:
                mapping = {"header_row": 1, "mode": "observation", "columns": {
                    "candidate": "Antibody", "metric": "Assay", "value": "Result", "unit": "Units",
                    "kind": "Class", "sample": "Sample", "conditions": "Conditions", "source": "Reference",
                }}
            else:
                mapping = {"header_row": 2, "mode": "sequence", "columns": {
                    "candidate": "Clone", "component": "Part", "kind": "Type", "sequence": "Residues",
                }}
            response = {"role": "assistant", "content": json.dumps(mapping)}
            return self.reply({"message": response})
        last_user_index = max((index for index, item in enumerate(messages) if item.get("role") == "user"), default=-1)
        last_tool_index = max((index for index, item in enumerate(messages) if item.get("role") == "tool"), default=-1)
        last_user = next((item for item in reversed(messages) if item.get("role") == "user"), {})
        prompt = last_user.get("content", "").lower()
        last_tool = messages[last_tool_index] if last_tool_index >= 0 else None
        if last_tool is None or last_tool_index < last_user_index:
            response = {"role": "assistant", "content": "", "tool_calls": [
                {"function": {"name": "get_project_overview", "arguments": {}}},
            ]}
        elif last_tool.get("tool_name") == "get_project_overview":
            overview = json.loads(last_tool["content"])
            if "hydropathy" in prompt or "scatter" in prompt:
                component = next(item for item in overview["components"]
                                 if item["candidate"] == "Example A" and item["label"] == "Peptide")
                structure = component["structures"][0]
                feature = next(item for item in overview["metric_series"]
                               if item["metric"] == "Synthetic feature score")
                recovery = next(item for item in overview["metric_series"]
                                if item["metric"] == "Example recovery")
                type(self).selected_scatter_component = component["id"]
                type(self).selected_scatter_structure = structure["id"]
                type(self).selected_scatter_feature = feature["view_key"]
                type(self).selected_scatter_x = recovery["view_key"]
                response = {"role": "assistant", "content": "", "tool_calls": [
                    {"function": {"name": "show_research_view", "arguments": {
                        "component_id": component["id"], "structure_id": structure["id"],
                        "position": 2, "metric_key": feature["view_key"],
                        "x_metric_key": recovery["view_key"], "reference_distribution_key": "",
                        "structure_color": "hydropathy", "structure_style": "surface",
                    }}},
                ]}
            elif "unmeasured" in prompt and "cai" in prompt:
                series = next(item for item in overview["metric_series"]
                              if item["metric"] == "CAI" and item["data_kind"] == "Sequence computed")
                type(self).unmeasured_metric = series["view_key"]
                response = {"role": "assistant", "content": "", "tool_calls": [
                    {"function": {"name": "get_observations", "arguments": {
                        "metric": "CAI", "limit": 100,
                    }}},
                ]}
            elif "structure" in prompt:
                component = next(item for item in overview["components"]
                                 if item["candidate"] == "Example A" and item["label"] == "Peptide")
                structure = component["structures"][0]
                assert 2 in [position for start, end in structure["mapped_ranges"]
                             for position in range(start, end + 1)]
                type(self).selected_structure_component = component["id"]
                type(self).selected_structure_id = structure["id"]
                response = {"role": "assistant", "content": "", "tool_calls": [
                    {"function": {"name": "show_research_view", "arguments": {
                        "component_id": component["id"], "structure_id": structure["id"], "position": 2,
                    }}},
                ]}
            elif "recorded" in prompt:
                candidate = next(item for item in overview["candidates"] if item["label"] == "Example B")
                response = {"role": "assistant", "content": "", "tool_calls": [
                    {"function": {"name": "get_observations", "arguments": {
                        "metric": "Example recovery", "candidate_ids": [candidate["id"]], "limit": 10,
                    }}},
                ]}
            elif "reference" in prompt:
                distribution = next(item for item in overview["reference_distributions"]
                                    if item["metric"] == "Total CDR Length")
                series = next(item for item in overview["metric_series"]
                              if item["metric"] == distribution["metric"]
                              and item["unit"] == distribution["unit"]
                              and item["data_kind"] == distribution["kind"]
                              and ((item["conditions"] != distribution["conditions"])
                                   if "different conditions" in prompt else
                                   (item["conditions"] == distribution["conditions"]))
                              and item["source"] == "Synthetic replay")
                type(self).selected_reference_distribution = distribution["key"]
                response = {"role": "assistant", "content": "", "tool_calls": [
                    {"function": {"name": "show_research_view", "arguments": {
                        "metric_key": series["view_key"],
                        "reference_distribution_key": distribution["key"],
                    }}},
                ]}
            else:
                component = next(item for item in overview["components"]
                                 if item["kind"] == "DNA" and item["candidate"] == "Example B"
                                 and item["label"] == "Reporter")
                reference = next(item for item in overview["components"]
                                 if item["kind"] == "DNA" and item["candidate"] == "Example A"
                                 and item["label"] == "Reporter")
                type(self).selected_component = component["id"]
                type(self).selected_reference = reference["id"]
                series = overview["metric_series"][0]["view_key"]
                response = {"role": "assistant", "content": "", "tool_calls": [
                    {"function": {"name": "show_research_view", "arguments": {
                        "component_id": component["id"], "reference_component_id": reference["id"],
                        "metric_key": series, "position": 6,
                    }}},
                ]}
        elif last_tool.get("tool_name") == "get_observations" and "unmeasured" in prompt:
            observations = json.loads(last_tool["content"])
            overview = next(json.loads(message["content"]) for message in messages
                            if message.get("role") == "tool" and message.get("tool_name") == "get_project_overview")
            scored = {row["candidate_id"] for row in observations["records"]
                      if row.get("kind") == "Sequence computed" and row.get("metric") == "CAI"}
            missing = next(candidate for candidate in overview["candidates"] if candidate["id"] not in scored)
            component = next(item for item in overview["components"]
                             if item["candidate_id"] == missing["id"] and item["label"] == "Unscored CDS")
            type(self).unmeasured_candidate = missing["id"]
            type(self).unmeasured_component = component["id"]
            response = {"role": "assistant", "content": "", "tool_calls": [
                {"function": {"name": "show_research_view", "arguments": {
                    "component_id": component["id"], "metric_key": type(self).unmeasured_metric,
                    "x_metric_key": "", "reference_distribution_key": "",
                }}}
            ]}
        else:
            response = {"role": "assistant", "content": (
                "The existing CAI series contains sequence-computed values for Example A and Example B. Example C has a DNA coding sequence but no saved CAI result; its sequence is selected, and Plots shows two values plus one candidate without a value. Missingness alone does not rank it or establish experimental performance."
                if "unmeasured" in prompt and "cai" in prompt else
                "Plots shows the synthetic feature score against the recorded Example recovery values as a descriptive two-candidate comparison; no correlation coefficient is reported. The selected Example A peptide structure uses the existing van der Waals surface with Kyte-Doolittle residue hydropathy coloring. These synthetic values do not explain aggregation."
                if "hydropathy" in prompt or "scatter" in prompt else
                "Example A Peptide is shown at sequence position 2; it maps to author residue 10A in registered chain A."
                if "structure" in prompt else
                "Example B has one recorded Example recovery value: 12.5% (sample Demo sample B; conditions synthetic condition; source Synthetic demonstration)."
                if "recorded" in prompt else
                "The local clinical-stage reference distribution is overlaid in Plots with its matching conditions."
                if "reference" in prompt else
                "Example B Reporter is aligned with Example A in Sequences; its current metric is in Plots.")}
            if "different conditions" in prompt:
                response["content"] = "The method conditions differ, so the candidate value remains excluded."
        self.reply({"message": response})


def reserve_port():
    for _ in range(40):
        port = 49152 + secrets.randbelow(16384)
        with socket.socket() as sock:
            try:
                sock.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise OSError("Could not reserve a loopback debugging port.")


def cleanup_temp(directory):
    for attempt in range(12):
        try:
            directory.cleanup()
            return True
        except OSError:
            if attempt == 11:
                return False
            time.sleep(.25)
    return False


def replay(output: Path, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    LocalModel.requests = []
    LocalModel.selected_component = None
    LocalModel.selected_reference = None
    LocalModel.selected_reference_distribution = None
    LocalModel.selected_structure_component = None
    LocalModel.selected_structure_id = None
    model_server = ThreadingHTTPServer(("127.0.0.1", 0), LocalModel)
    server_thread = threading.Thread(target=model_server.serve_forever, daemon=True)
    server_thread.start()
    endpoint = "http://127.0.0.1:" + str(model_server.server_address[1])
    port = reserve_port()
    project_path = output / "Synthetic assistant replay.ais"
    project.create_project(project_path)
    example.populate(project_path)
    for candidate, fixture, label in (
            ("Example B", ROOT / "tests" / "fixtures" / "cds_reverse.gb", "Annotated precursor"),
            ("Example C", ROOT / "tests" / "fixtures" / "cds_plus.gb", "Unscored CDS")):
        packet = imports.parse_file(fixture)
        project.commit(project_path, packet, [{"candidate": candidate, "component": label}])
    analysis_app = Desktop(project_path)
    analysis_state = analysis_app.current()
    candidate_labels = {row["id"]: row["label"] for row in analysis_state["candidates"]}
    for candidate in ("Example A", "Example B"):
        component = next(row for row in analysis_state["components"]
                         if candidate_labels[row["candidate"]] == candidate and row["label"] == "Annotated precursor")
        detail = project.component_detail(project_path, component["id"])
        feature_index = next(index for index, item in enumerate(detail["features"]) if item["type"] == "CDS")
        analysis = analysis_app.calculate_codon_metrics(analysis_state["session"], component["id"], feature_index, "human")
        assert analysis["reused"] is False
    reference_packet = references.parse_file(ROOT / "examples" / "references" / "tap2-clinical-stage.aipref.json")
    distribution = next(item for item in reference_packet["distributions"]
                        if item["id"] == "total-cdr-length")
    observation_rows = [
        ["Example B", distribution["metric"], "27", distribution["unit"], distribution["kind"],
         "Synthetic replay", distribution["conditions"], "Synthetic replay", ""],
        ["Example B", distribution["metric"], "28", distribution["unit"], distribution["kind"],
         "Synthetic replay", distribution["conditions"] + "; synthetic condition difference",
         "Synthetic replay", ""],
        ["Example A", "Synthetic feature score", "1", "score", "Measured", "synthetic fixture",
         "synthetic condition", "Synthetic replay", ""],
        ["Example B", "Synthetic feature score", "2", "score", "Measured", "synthetic fixture",
         "synthetic condition", "Synthetic replay", ""],
    ]
    raw_observations = ("\t".join(imports.OBS_COLUMNS) + "\n" +
                        "\n".join("\t".join(row) for row in observation_rows) + "\n").encode("utf-8")
    observation_mode, records = imports.structured(raw_observations, ".tsv")
    project.commit(project_path, {"mode": observation_mode, "records": records,
                                  "filename": "Synthetic TAP metric.tsv",
                                  "sha": __import__("hashlib").sha256(raw_observations).hexdigest(),
                                  "raw": raw_observations})
    workbook_path = output / "Synthetic nonstandard workbook.xlsx"
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Sequences"
    for row in [["Researcher notes", "synthetic"], ["Clone", "Part", "Type", "Residues", "Unused"],
                ["AI map fixture", "VHH", "AA", "ACDEFG", "retained"]]:
        sheet.append(row)
    private = workbook.create_sheet("Not selected")
    private.append(["This worksheet must not be sent to the model"])
    measured = workbook.create_sheet("Measurements")
    for row in [["Antibody", "Assay", "Result", "Units", "Class", "Sample", "Conditions", "Reference"],
                ["Example B", "Binding assay", "12.5", "nM", "Measured", "sample-ai-2", "Unknown", "Local fixture"]]:
        measured.append(row)
    workbook.save(workbook_path)
    workbook.close()
    local_data = tempfile.TemporaryDirectory(prefix="antibody-insight-assistant-settings-")
    webview_storage = tempfile.TemporaryDirectory(prefix="antibody-insight-assistant-webview-")
    env = os.environ.copy()
    env["LOCALAPPDATA"] = str(Path(local_data.name) / "local")
    env["ANTIBODY_INSIGHT_WEBVIEW_STORAGE_PATH"] = webview_storage.name
    code = ("import sys,webview; webview.settings['REMOTE_DEBUGGING_PORT']=int(sys.argv[1]); "
            "from antibody_insight.desktop import launch; launch(sys.argv[2])")
    command = ([str(Path(executable).resolve()), str(project_path)] if executable else
               [sys.executable, "-c", code, str(port), str(project_path)])
    if executable:
        env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = "--remote-debugging-port=" + str(port)
    child = subprocess.Popen(command, cwd=ROOT if executable is None else project_path.parent, env=env)
    errors = []
    try:
        with sync_playwright() as pw:
            deadline = time.monotonic() + 45
            while time.monotonic() < deadline and child.poll() is None:
                try:
                    with socket.create_connection(("127.0.0.1", port), timeout=.4):
                        break
                except OSError:
                    time.sleep(.2)
            browser = pw.chromium.connect_over_cdp("http://127.0.0.1:" + str(port))
            context = browser.contexts[0]
            page = context.pages[0] if context.pages else context.wait_for_event("page")
            page.on("pageerror", lambda error: errors.append(str(error)))
            expect(page.locator("#assistantToggle")).to_be_enabled(timeout=30000)
            expect(page.locator("#identity")).to_contain_text("Example", timeout=20000)
            before = page.evaluate("async()=>await window.pywebview.api.current()")
            page.locator("#assistantToggle").click()
            expect(page.locator("#assistantPanel")).to_be_visible()
            page.locator("#assistantEndpoint").fill(endpoint)
            page.locator("#assistantFindModels").click()
            expect(page.locator("#assistantModel option")).to_have_count(2, timeout=10000)
            assert page.locator("#assistantModel option").all_text_contents() == ["Choose a local model", "replay-local"]
            page.locator("#assistantModel").select_option("replay-local")
            page.locator("#assistantConnect").click()
            expect(page.locator("#assistantStatus")).to_contain_text("Connected to replay-local", timeout=10000)
            expect(page.locator("#assistantMcpDetails")).to_be_visible()
            assert "/mcp/" in page.locator("#assistantMcpEndpoint").input_value()
            page.locator("#assistantInput").fill(
                "Show how Example B's Reporter sequence differs from Example A at the changed base, and keep its current metric in Plots.")
            page.locator("#assistantSend").click()
            expect(page.locator("#assistantMessages")).to_contain_text(
                "Example B Reporter is aligned with Example A in Sequences", timeout=30000)
            expect(page.locator("#identity")).to_contain_text("Example B / Reporter", timeout=10000)
            expect(page.locator("#pos")).to_have_value("6")
            expect(page.locator("#reference")).to_have_value(LocalModel.selected_reference)
            assert page.locator("#sequenceBody .base.diff").all_text_contents() == ["C", "T"]
            expect(page.locator("#assistantPanel")).to_be_visible()
            assert not errors, errors
            after = page.evaluate("async()=>await window.pywebview.api.current()")
            assert after["state"]["component"] == LocalModel.selected_component
            assert after["state"]["reference"] == LocalModel.selected_reference
            assert after["state"]["alignRecords"] is True
            assert before["observations"] == after["observations"]
            assert page.locator("#metric").input_value() == after["state"]["metric"]
            page.locator("#assistantInput").fill(
                "Overlay the local clinical-stage reference distribution for Total CDR Length in Plots.")
            page.locator("#assistantSend").click()
            expect(page.locator("#assistantMessages")).to_contain_text(
                "local clinical-stage reference distribution is overlaid", timeout=30000)
            expect(page.locator("#referenceDistribution")).to_have_value(
                LocalModel.selected_reference_distribution, timeout=10000)
            expect(page.locator("#plotInfo")).to_contain_text("conditions match", timeout=15000)
            expect(page.locator("#plotInfo")).to_contain_text("1 candidate values shown", timeout=10000)
            assert page.locator("#plot .barlayer .trace").count() > 0
            assert page.locator("#plot .scatterlayer .trace").count() > 0
            overlaid = page.evaluate("async()=>await window.pywebview.api.current()")
            assert overlaid["state"]["referenceDistribution"] == LocalModel.selected_reference_distribution
            assert overlaid["state"]["includeConditionMismatch"] is False
            assert page.evaluate("view.metric") == page.locator("#metric").input_value()
            assert before["observations"] == overlaid["observations"]
            page.screenshot(path=str(output / "ai-reference-overlay.png"))
            page.locator("#assistantInput").fill(
                "Select the same reference for the synthetic candidate series with different conditions, and leave those candidate values excluded.")
            page.locator("#assistantSend").click()
            expect(page.locator("#assistantMessages")).to_contain_text(
                "candidate value remains excluded", timeout=30000)
            expect(page.locator("#referenceMismatchWrap")).to_be_visible(timeout=10000)
            expect(page.locator("#includeConditionMismatch")).not_to_be_checked()
            expect(page.locator("#plotInfo")).to_contain_text("differing conditions excluded", timeout=15000)
            expect(page.locator("#plotInfo")).to_contain_text("0 candidate values shown", timeout=10000)
            assert page.locator("#plot .scatterlayer .trace").count() == 0
            excluded = page.evaluate("async()=>await window.pywebview.api.current()")
            assert excluded["state"]["includeConditionMismatch"] is False
            assert excluded["state"]["referenceDistribution"] == LocalModel.selected_reference_distribution
            assert before["observations"] == excluded["observations"]
            page.screenshot(path=str(output / "ai-reference-condition-exclusion.png"))
            page.locator("#assistantInput").fill(
                "What is the recorded Example recovery value for Example B and which sample, conditions, and source were recorded?")
            page.locator("#assistantSend").click()
            expect(page.locator("#assistantMessages")).to_contain_text("12.5%", timeout=30000)
            expect(page.locator("#assistantMessages")).to_contain_text("Demo sample B")
            expect(page.locator("#assistantMessages")).to_contain_text("Synthetic demonstration")
            tool_rows = [message for request in LocalModel.requests for message in request.get("messages", [])
                         if message.get("role") == "tool" and message.get("tool_name") == "get_observations"]
            exact_records = [record for message in tool_rows for record in json.loads(message["content"])["records"]
                             if record.get("record_type") == "observation"]
            assert len(exact_records) == 1
            assert (exact_records[0]["value"], exact_records[0]["unit"], exact_records[0]["sample"],
                    exact_records[0]["conditions"], exact_records[0]["source"]) == (
                12.5, "%", "Demo sample B", "synthetic condition", "Synthetic demonstration")
            consulted = page.evaluate("async()=>await window.pywebview.api.current()")
            assert before["observations"] == consulted["observations"]
            page.locator("#assistantInput").fill(
                "Show the registered structure for Example A's Peptide at residue 2.")
            page.locator("#assistantSend").click()
            expect(page.locator("#assistantMessages")).to_contain_text("author residue 10A", timeout=30000)
            expect(page.locator("#identity")).to_contain_text("Example A / Peptide", timeout=20000)
            expect(page.locator("#pos")).to_have_value("2")
            expect(page.locator("#model")).to_have_value(LocalModel.selected_structure_id)
            expect(page.locator("#coordinate")).to_contain_text("Chain A · 10A · sequence 2", timeout=20000)
            assert page.locator("#molecule canvas").count() > 0
            structure_view = page.evaluate("async()=>await window.pywebview.api.current()")
            assert structure_view["state"]["component"] == LocalModel.selected_structure_component
            assert structure_view["state"]["model"] == LocalModel.selected_structure_id
            assert structure_view["state"]["position"] == 2
            assert before["observations"] == structure_view["observations"]
            page.screenshot(path=str(output / "ai-structure-residue.png"))
            page.locator("#assistantInput").fill(
                "Show a descriptive scatter for Example recovery versus synthetic feature score, and color Example A's registered peptide structure by residue hydropathy.")
            page.locator("#assistantSend").click()
            expect(page.locator("#assistantMessages")).to_contain_text(
                "These synthetic values do not explain aggregation", timeout=30000)
            expect(page.locator("#identity")).to_contain_text("Example A / Peptide", timeout=20000)
            expect(page.locator("#structureColor")).to_have_value("hydropathy", timeout=15000)
            expect(page.locator("#style")).to_have_value("Surface", timeout=15000)
            expect(page.locator("#structurePalette")).to_contain_text("Kyte–Doolittle", timeout=15000)
            expect(page.locator("#surfaceScope")).to_contain_text("Van der Waals surface", timeout=20000)
            expect(page.locator("#plotInfo")).to_contain_text("2 paired candidates", timeout=15000)
            assert page.locator("#plot .scatterlayer .trace").count() > 0
            scatter_view = page.evaluate("async()=>await window.pywebview.api.current()")
            assert scatter_view["state"]["component"] == LocalModel.selected_scatter_component
            assert scatter_view["state"]["model"] == LocalModel.selected_scatter_structure
            assert json.loads(scatter_view["state"]["metric"])[0] == "Synthetic feature score"
            assert json.loads(scatter_view["state"]["xMetric"])[0] == "Example recovery"
            assert page.locator("#metric").input_value() == scatter_view["state"]["metric"]
            assert page.locator("#xMetric").input_value() == scatter_view["state"]["xMetric"]
            assert scatter_view["state"]["structureColor"] == "hydropathy"
            assert before["observations"] == scatter_view["observations"]
            page.screenshot(path=str(output / "ai-scatter-hydropathy.png"))
            viewport = page.evaluate("()=>({width:innerWidth,height:innerHeight})")
            page.screenshot(path=str(output / "ai-scatter-hydropathy-workbench.png"), clip={
                "x": 0, "y": 0, "width": min(875, viewport["width"]), "height": viewport["height"],
            })
            before_unmeasured = page.evaluate("async()=>await window.pywebview.api.current()")
            page.locator("#assistantInput").fill(
                "Show the existing CAI distribution and select the unmeasured candidate without ranking it.")
            page.locator("#assistantSend").click()
            expect(page.locator("#assistantMessages")).to_contain_text(
                "Missingness alone does not rank it", timeout=30000)
            expect(page.locator("#identity")).to_contain_text("Example C / Unscored CDS", timeout=20000)
            expect(page.locator("#plotInfo")).to_contain_text("2 sequence values", timeout=15000)
            expect(page.locator("#plotInfo")).to_contain_text("1 candidate without a plotted value", timeout=15000)
            unmeasured_view = page.evaluate("async()=>await window.pywebview.api.current()")
            assert unmeasured_view["state"]["component"] == LocalModel.unmeasured_component
            assert json.loads(unmeasured_view["state"]["metric"])[0] == "CAI"
            assert page.locator("#metric").input_value() == unmeasured_view["state"]["metric"]
            assert unmeasured_view["state"]["xMetric"] == ""
            assert before_unmeasured["observations"] == unmeasured_view["observations"]
            assert page.locator("#plot .scatterlayer .trace").count() > 0
            page.screenshot(path=str(output / "ai-unmeasured-feature.png"))
            page.screenshot(path=str(output / "ai-unmeasured-feature-workbench.png"), clip={
                "x": 0, "y": 0, "width": min(875, viewport["width"]), "height": viewport["height"],
            })
            expect(page.locator("#aiMapWorkbook")).to_be_enabled()
            page.locator("#import").click()
            expect(page.locator("#importDialog")).to_be_visible()
            page.locator("#aiMapWorkbook").click()
            choose_file(child.pid, workbook_path)
            expect(page.locator("#aiWorkbookMapping")).to_be_visible()
            page.locator("#aiWorkbookSuggest").click()
            expect(page.locator("#aiWorkbookReview")).to_be_visible(timeout=30000)
            assert page.locator("#aiWorkbookMode").input_value() == "sequence"
            page.locator("#aiWorkbookReview").click()
            expect(page.locator("#preview")).to_contain_text("AI-assisted mapping")
            expect(page.locator('#preview input[data-field="candidate"]')).to_have_value("AI map fixture")
            page.screenshot(path=str(output / "ai-workbook-preview.png"))
            before_save = page.evaluate("async()=>await window.pywebview.api.current()")
            assert len(before_save["components"]) == len(before["components"])
            page.locator("#confirm").click()
            expect(page.locator("#importDialog")).not_to_be_visible()
            imported = page.evaluate("async()=>await window.pywebview.api.current()")
            target = next(item for item in imported["components"] if item["label"] == "VHH")
            detail = page.evaluate("async id=>await window.pywebview.api.inspect("+
                json.dumps(imported["session"])+",id)", target["id"])
            assert detail["seq"] == "ACDEFG"
            assert detail["filename"] == workbook_path.name
            assert detail["hash"] == __import__("hashlib").sha256(workbook_path.read_bytes()).hexdigest()
            assert imported["observations"] == before["observations"]
            mapping_request = next(request for request in LocalModel.requests
                                   if "Map source columns" in request["messages"][-1]["content"])
            mapping_prompt = mapping_request["messages"][-1]["content"]
            assert "This worksheet must not be sent to the model" not in mapping_prompt
            assert "Binding assay" not in mapping_prompt
            page.locator("#import").click()
            page.locator("#aiMapWorkbook").click()
            choose_file(child.pid, workbook_path)
            page.locator("#aiWorkbookSheet").select_option(label="Measurements")
            page.locator("#aiWorkbookSuggest").click()
            expect(page.locator("#aiWorkbookReview")).to_be_visible(timeout=30000)
            assert page.locator("#aiWorkbookMode").input_value() == "observation"
            page.locator("#aiWorkbookReview").click()
            expect(page.locator("#preview")).to_contain_text("Binding assay")
            expect(page.locator("#preview")).to_contain_text("12.5")
            before_measurement_save = page.evaluate("async()=>await window.pywebview.api.current()")
            page.locator("#confirm").click()
            expect(page.locator("#importDialog")).not_to_be_visible()
            imported_measurement = page.evaluate("async()=>await window.pywebview.api.current()")
            assert len(imported_measurement["observations"]) == len(before_measurement_save["observations"]) + 1
            result = next(item for item in imported_measurement["observations"] if item["metric"] == "Binding assay")
            assert (result["value"], result["unit"], result["sample"], result["source"], result["row_no"]) == (
                12.5, "nM", "sample-ai-2", "Local fixture", 2)
            assert result["hash"] == __import__("hashlib").sha256(workbook_path.read_bytes()).hexdigest()
            measurement_prompt = next(request["messages"][-1]["content"] for request in LocalModel.requests
                                      if '"worksheet": "Measurements"' in request["messages"][-1]["content"])
            assert "This worksheet must not be sent to the model" not in measurement_prompt
            calls = []
            for request in LocalModel.requests:
                for message in request["messages"]:
                    for call in message.get("tool_calls", []):
                        function = call.get("function", {})
                        arguments = function.get("arguments", {})
                        if isinstance(arguments, str):
                            arguments = json.loads(arguments)
                        calls.append((function.get("name"), arguments))
            assert any(name == "show_research_view" and arguments.get("structure_color") == "hydropathy"
                       and arguments.get("x_metric_key") == LocalModel.selected_scatter_x
                       for name, arguments in calls)
            assert any(name == "get_observations" and arguments.get("metric") == "CAI"
                       for name, arguments in calls)
            assert any(name == "show_research_view" and arguments.get("component_id") == LocalModel.unmeasured_component
                       and arguments.get("metric_key") == LocalModel.unmeasured_metric
                       for name, arguments in calls)
            assert all(request["model"] == "replay-local" for request in LocalModel.requests)
            assert all(request["stream"] is False for request in LocalModel.requests)
            page.screenshot(path=str(output / "assistant-workspace.png"), full_page=True)
            details = {"source": "synthetic fixture", "ui": "WebView2", "local_model_stub": True,
                       "endpoint_host": "127.0.0.1", "cloud_model_filtered": True,
                       "mcp_tool_calls": ["get_project_overview", "get_observations", "show_research_view"],
                       "sequence_comparison": "Example B Reporter aligned to Example A Reporter; difference at position 6",
                       "scatter_and_hydropathy": "synthetic two-candidate descriptive scatter shown with registered Example A van der Waals peptide surface colored by Kyte-Doolittle hydropathy",
                       "computed_feature_missing_candidate": "existing CAI values for Example A/B queried; Example C has an annotated CDS but no saved CAI, and is selected in Sequences while Plots shows two computed values and one candidate without a value",
                       "reference_overlay": "local TAP Total CDR Length reference; matching axis selected in Plots",
                       "reference_condition_mismatch": "candidate value excluded by default in the GUI",
                       "recorded_observation_query": "exact Example B value and sample/conditions/source returned through get_observations",
                       "structure_residue_selection": "registered synthetic chain A selected; sequence position 2 shown at author residue 10A",
                       "ai_excel_mapping": "sequence and measurement sheets mapped and saved separately after review",
                       "ai_excel_source_sha256_retained": True,
                       "other_worksheet_sent": False,
                       "view_selection_updated": True, "research_records_unchanged": True,
                       "javascript_errors": len(errors)}
            (output / "replay.json").write_text(json.dumps(details, indent=2), encoding="utf-8")
            browser.close()
        return details
    finally:
        child.terminate()
        try:
            child.wait(timeout=8)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait(timeout=3)
        model_server.shutdown()
        model_server.server_close()
        server_thread.join(timeout=2)
        cleanup_temp(local_data)
        cleanup_temp(webview_storage)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    print(json.dumps(replay(args.output, args.executable), indent=2))
