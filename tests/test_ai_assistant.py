import asyncio
import hashlib
import json
import logging
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from antibody_insight import ai_assistant, example, imports, project
from antibody_insight.desktop import Desktop
from mcp import Client


def make_desktop(tmp_path):
    path = tmp_path / "Synthetic AI Project.ais"
    project.create_project(path)
    example.populate(path)
    return Desktop(path)


async def call_tool(server, name, arguments=None):
    async with Client(server) as client:
        result = await client.call_tool(name, arguments or {})
    assert not result.is_error, [item.text for item in result.content if getattr(item, "text", None)]
    return json.loads(result.content[0].text)


class OllamaStub(BaseHTTPRequestHandler):
    calls = []
    chat_responses = []
    redirect = False

    def log_message(self, *_args):
        pass

    def do_GET(self):
        type(self).calls.append(("GET", self.path, None))
        if type(self).redirect:
            self.send_response(302)
            self.send_header("Location", "http://example.com/should-not-be-contacted")
            self.end_headers()
            return
        body = json.dumps({"models": [
            {"name": "tiny-local"},
            {"name": "gemma4:cloud"},
            {"name": "remote-alias", "remote_host": "https://example.com"},
        ]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        size = int(self.headers.get("Content-Length", "0"))
        request = json.loads(self.rfile.read(size))
        type(self).calls.append(("POST", self.path, request))
        body = json.dumps(type(self).chat_responses.pop(0)).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


@pytest.fixture
def local_ollama():
    OllamaStub.calls = []
    OllamaStub.chat_responses = []
    OllamaStub.redirect = False
    server = ThreadingHTTPServer(("127.0.0.1", 0), OllamaStub)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield "http://127.0.0.1:" + str(server.server_address[1])
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


@pytest.mark.parametrize("endpoint", [
    "http://127.0.0.1:11434", "http://localhost:11434", "http://[::1]:11434",
])
def test_local_endpoint_accepts_loopback_only(endpoint):
    assert ai_assistant.local_endpoint(endpoint) == endpoint


@pytest.mark.parametrize("endpoint", [
    "https://127.0.0.1:11434", "http://0.0.0.0:11434", "http://192.168.1.4:11434",
    "http://ollama.local:11434", "http://localhost.example:11434", "http://user@localhost:11434",
    "http://localhost:11434/api", "http://localhost:11434/?forward=1", "http://[::1%25eth0]:11434",
])
def test_local_endpoint_rejects_nonlocal_and_ambiguous_addresses(endpoint):
    with pytest.raises(ValueError):
        ai_assistant.local_endpoint(endpoint)


def test_cloud_models_and_redirects_are_not_used(local_ollama):
    assert ai_assistant.available_models(local_ollama) == ["tiny-local"]
    assert [call[0] for call in OllamaStub.calls] == ["GET"]
    OllamaStub.redirect = True
    with pytest.raises(ValueError, match="redirected"):
        ai_assistant.available_models(local_ollama)
    assert len(OllamaStub.calls) == 2
    assert all(call[1] == "/api/tags" for call in OllamaStub.calls)


def test_workbook_mapping_uses_the_connected_local_model_and_exact_headings(monkeypatch, tmp_path, local_ollama):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "local-app-data"))
    ai_assistant.connect_model(local_ollama, "tiny-local")
    sample = [
        {"row": 2, "cells": ["Clone", "Part", "Type", "Residues"]},
        {"row": 3, "cells": ["X1", "VHH", "AA", "ACDEFG"]},
    ]
    OllamaStub.chat_responses = [{"message": {"role": "assistant", "content": json.dumps({
        "header_row": 2, "mode": "sequence", "columns": {
            "candidate": "Clone", "component": "Part", "kind": "Type", "sequence": "Residues",
        },
    })}}]
    result = ai_assistant.suggest_workbook_mapping("Sequences", sample)
    assert result == {"header_row": 2, "mode": "sequence", "columns": {
        "candidate": "Clone", "component": "Part", "kind": "Type", "sequence": "Residues",
    }}
    request = next(call[2] for call in OllamaStub.calls if call[0] == "POST")
    assert request["model"] == "tiny-local"
    assert request["stream"] is False
    assert "ACDEFG" in request["messages"][1]["content"]
    assert "/api/chat" in [call[1] for call in OllamaStub.calls]


def test_workbook_mapping_rejects_non_source_headings(monkeypatch, tmp_path, local_ollama):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "local-app-data"))
    ai_assistant.connect_model(local_ollama, "tiny-local")
    OllamaStub.chat_responses = [{"message": {"role": "assistant", "content": json.dumps({
        "header_row": 1, "mode": "sequence", "columns": {
            "candidate": "Invented", "component": "Chain", "sequence": "Sequence",
        },
    })}}]
    with pytest.raises(ValueError, match="safe mapping"):
        ai_assistant.suggest_workbook_mapping("Sequences", [{"row": 1,
            "cells": ["Candidate", "Chain", "Sequence"]}])


def test_mcp_reads_exact_project_data_and_only_changes_workspace_view(tmp_path):
    desktop = make_desktop(tmp_path)
    session = desktop.current()["session"]
    server = ai_assistant.build_mcp_server(desktop, session)
    overview = asyncio.run(call_tool(server, "get_project_overview"))
    assert overview["candidates"]
    assert overview["metric_series"]
    assert {"get_project_overview", "get_component_sequence", "get_component_numbering", "get_observations",
            "show_research_view"} == {tool.name for tool in asyncio.run(_list_tools(server))}

    component = next(row for row in overview["components"] if row["kind"] == "AA")
    detail = asyncio.run(call_tool(server, "get_component_sequence", {"component_id": component["id"]}))
    assert detail["sequence"]
    assert detail["candidate_id"] == component["candidate_id"]

    series = overview["metric_series"][0]
    records = asyncio.run(call_tool(server, "get_observations", {
        "metric": series["metric"], "candidate_ids": [component["candidate_id"]], "limit": 20,
    }))
    assert records["records"]
    assert {row["candidate_id"] for row in records["records"]} == {component["candidate_id"]}
    observation = next(row for row in records["records"] if row["record_type"] == "observation")
    assert observation["source_file"] == "observations.csv"
    assert observation["conditions"] == "synthetic condition"
    assert observation["source"] == "Synthetic demonstration"
    assert len(observation["hash"]) == 64 and observation["row_no"] in {1, 2}

    comparison = next(row for row in overview["components"]
                      if row["candidate"] == "Example B" and row["label"] == "Reporter")
    reference = next(row for row in overview["components"]
                     if row["candidate"] == "Example A" and row["label"] == "Reporter")
    before = project.summary(desktop._path)
    changed = asyncio.run(call_tool(server, "show_research_view", {
        "component_id": comparison["id"], "reference_component_id": reference["id"],
        "metric_key": series["view_key"], "position": 6,
    }))
    after = project.summary(desktop._path)
    assert changed["selected_component"] == comparison["label"]
    assert changed["reference_component"] == reference["label"]
    assert changed["sequence_alignment_requested"] is True
    assert after["state"]["component"] == comparison["id"]
    assert after["state"]["reference"] == reference["id"]
    assert after["state"]["alignRecords"] is True
    assert after["state"]["position"] == 6
    assert after["state"]["metric"] == ai_assistant._series_key({
        "metric": series["metric"], "unit": series["unit"], "kind": series["data_kind"],
        "conditions": series["conditions"], "source": series["source"], "region": series["region"],
    })
    assert after["observations"] == before["observations"]
    assert after["summaries"] == before["summaries"]
    assert project.component_detail(desktop._path, comparison["id"])["seq"] == "ATGGCCTAA"
    assert project.component_detail(desktop._path, reference["id"])["seq"] == "ATGGCTTAA"

    for invalid in (
        {"component_id": comparison["id"], "reference_component_id": "not-in-project"},
        {"component_id": comparison["id"], "reference_component_id": component["id"]},
        {"component_id": comparison["id"], "reference_component_id": comparison["id"]},
    ):
        result = asyncio.run(_call_tool_result(server, "show_research_view", invalid))
        assert result.is_error


def test_mcp_selects_local_reference_distribution_through_existing_plot(tmp_path, monkeypatch):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "local-app-data"))
    desktop = make_desktop(tmp_path)
    initial = desktop.current()
    reference = next(item for item in initial["reference_distributions"]
                     if item["metric"] == "Total CDR Length")
    candidate = initial["candidates"][0]["label"]
    rows = [
        [candidate, reference["metric"], "5", reference["unit"], reference["kind"],
         "Synthetic fixture", reference["conditions"], "Synthetic fixture", ""],
        [candidate, reference["metric"], "6", reference["unit"], reference["kind"],
         "Synthetic fixture", reference["conditions"] + "; different handling", "Synthetic fixture", ""],
    ]
    raw = ("\t".join(imports.OBS_COLUMNS) + "\n" +
           "\n".join("\t".join(row) for row in rows) + "\n").encode("utf-8")
    mode, records = imports.structured(raw, ".tsv")
    project.commit(desktop._path, {"mode": mode, "records": records,
                                   "filename": "synthetic-reference.tsv",
                                   "sha": hashlib.sha256(raw).hexdigest(), "raw": raw})

    server = ai_assistant.build_mcp_server(desktop, desktop.current()["session"])
    overview = asyncio.run(call_tool(server, "get_project_overview"))
    listed = next(item for item in overview["reference_distributions"] if item["key"] == reference["key"])
    assert listed["population"] == reference["population"]
    assert listed["dataset"]["citation"]
    assert "members" not in listed
    matching_series = next(item for item in overview["metric_series"]
                           if item["metric"] == reference["metric"]
                           and item["unit"] == reference["unit"] and item["data_kind"] == reference["kind"]
                           and item["conditions"] == reference["conditions"]
                           and item["source"] == "Synthetic fixture")
    mismatch_series = next(item for item in overview["metric_series"]
                           if item["metric"] == reference["metric"]
                           and item["unit"] == reference["unit"] and item["data_kind"] == reference["kind"]
                           and item["conditions"] != reference["conditions"]
                           and item["source"] == "Synthetic fixture")

    before = project.summary(desktop._path)
    matched = asyncio.run(call_tool(server, "show_research_view", {
        "metric_key": matching_series["view_key"],
        "reference_distribution_key": reference["key"],
    }))
    after_match = project.summary(desktop._path)
    assert matched["reference_distribution"] == reference["label"]
    assert matched["reference_conditions_match"] is True
    assert matched["condition_mismatch_values_excluded"] is False
    assert after_match["state"]["referenceDistribution"] == reference["key"]
    assert after_match["state"]["metric"] == ai_assistant._series_key({
        "metric": matching_series["metric"], "unit": matching_series["unit"],
        "kind": matching_series["data_kind"], "conditions": matching_series["conditions"],
        "source": matching_series["source"], "region": matching_series["region"],
    })
    assert after_match["state"]["includeConditionMismatch"] is False
    assert after_match["observations"] == before["observations"]
    assert after_match["summaries"] == before["summaries"]

    state = desktop._read_view()
    state["includeConditionMismatch"] = True
    desktop._write_view(state)
    mismatched = asyncio.run(call_tool(server, "show_research_view", {
        "metric_key": mismatch_series["view_key"],
        "reference_distribution_key": reference["key"],
    }))
    after_mismatch = project.summary(desktop._path)
    assert mismatched["reference_conditions_match"] is False
    assert mismatched["condition_mismatch_values_excluded"] is True
    assert after_mismatch["state"]["includeConditionMismatch"] is False
    assert after_mismatch["observations"] == before["observations"]
    assert after_mismatch["summaries"] == before["summaries"]

    for invalid in (
        {"metric_key": matching_series["view_key"], "reference_distribution_key": "unknown:distribution"},
        {"metric_key": next(item["view_key"] for item in overview["metric_series"]
                            if item["metric"] != reference["metric"]),
         "reference_distribution_key": reference["key"]},
    ):
        before_invalid = project.summary(desktop._path)
        result = asyncio.run(_call_tool_result(server, "show_research_view", invalid))
        assert result.is_error
        after_invalid = project.summary(desktop._path)
        assert after_invalid["state"] == before_invalid["state"]
        assert after_invalid["observations"] == before_invalid["observations"]


@pytest.mark.parametrize(("field", "index", "value"), [
    ("metric", 0, "Other metric"), ("unit", 1, "nm"), ("kind", 2, "Measured"),
    ("region", 5, "CDR1"),
])
def test_reference_axis_requires_exact_metric_unit_kind_and_region(field, index, value):
    reference = {"metric": "Metric", "unit": "aa", "kind": "Computed", "region": ""}
    axis = ["Metric", "aa", "Computed", "same conditions", "source"]
    if index == 5:
        axis.append(value)
        reference["region"] = ""
    else:
        axis[index] = value
    assert ai_assistant._reference_axis_mismatches(axis, reference) == [field]


def test_mcp_selects_exact_numbered_heavy_chain_region_and_reports_coordinate_coverage(
        tmp_path, monkeypatch):
    desktop = make_desktop(tmp_path)
    initial = desktop.current()
    candidate_id = next(item["id"] for item in initial["candidates"] if item["label"] == "Example A")
    component = next(item for item in initial["components"]
                     if item["candidate"] == candidate_id and item["label"] == "Peptide")
    dna_component = next(item for item in initial["components"] if item["kind"] == "DNA")
    structure = ai_assistant._project_structures(desktop._path, component["id"])[0]
    domain = {"chain": "H", "scheme": "imgt", "score": 0.9, "complete": False,
              "start": 1, "end": 2, "residues": [
                  {"label": "111", "aa": "M", "position": 1, "region": "CDR3"},
                  {"label": "112", "aa": "A", "position": 2, "region": "CDR3"},
              ]}

    def numbered_domains(session, component_id, scheme):
        assert component_id == component["id"]
        assert scheme == "imgt"
        desktop._check(session)
        return {"method": "IMGT fixture", "domains": [domain]}

    monkeypatch.setattr(desktop, "numbered_domains", numbered_domains)
    server = ai_assistant.build_mcp_server(desktop, initial["session"])
    before = project.summary(desktop._path)
    numbered = asyncio.run(call_tool(server, "get_component_numbering", {
        "component_id": component["id"],
    }))
    assert numbered["scheme"] == "imgt"
    assert numbered["domains"][0]["chain"] == "H"
    assert numbered["domains"][0]["complete"] is False
    assert numbered["domains"][0]["regions"] == [{
        "name": "CDR3", "start": 1, "end": 2, "sequence": "MA",
        "residues": [{"label": "111", "aa": "M", "position": 1},
                     {"label": "112", "aa": "A", "position": 2}],
    }]
    non_protein = asyncio.run(_call_tool_result(server, "get_component_numbering", {
        "component_id": dna_component["id"],
    }))
    assert non_protein.is_error

    with project.connection(desktop._path) as db:
        stored = db.execute("SELECT mapping FROM structure WHERE id=?", (structure["id"],)).fetchone()
        mapping = json.loads(stored["mapping"])
        mapping["positions"][1] = None
        db.execute("UPDATE structure SET mapping=? WHERE id=?",
                   (json.dumps(mapping), structure["id"]))

    selected = asyncio.run(call_tool(server, "show_research_view", {
        "component_id": component["id"], "structure_id": structure["id"],
        "numbered_domain_index": 0, "numbered_region": "CDR3", "numbered_chain": "H",
    }))
    after = project.summary(desktop._path)
    assert selected["selected_numbered_region"]["chain"] == "H"
    assert selected["selected_numbered_region"]["domain_complete"] is False
    assert selected["sequence_range"] == {"component_id": component["id"],
                                           "start": 1, "end": 2, "sequence": "MA"}
    assert selected["range_structure_mapping"] == {
        "structure_id": structure["id"], "chain": "A", "mapped_sequence_positions": [1],
        "unmapped_sequence_positions": [2], "mapped_count": 1, "total_count": 2,
    }
    assert after["state"]["sequenceRange"] == {"component": component["id"], "start": 1, "end": 2}
    assert after["state"]["position"] == 1
    assert after["state"]["numberingOpen"] is True
    assert after["state"]["numberingScheme"] == "imgt"
    assert after["state"]["numberingRegion"] == "CDR3"
    assert after["observations"] == before["observations"]
    assert after["summaries"] == before["summaries"]

    for invalid in (
        {"component_id": component["id"], "numbered_domain_index": 0,
         "numbered_region": "CDR3"},
        {"component_id": component["id"], "numbered_domain_index": 0,
         "numbered_region": "CDR3", "numbered_chain": "L"},
        {"component_id": component["id"], "numbered_domain_index": 0,
         "numbered_region": "CDR2", "numbered_chain": "H"},
        {"component_id": component["id"], "numbered_domain_index": True,
         "numbered_region": "CDR3", "numbered_chain": "H"},
        {"component_id": component["id"], "numbered_domain_index": 1,
         "numbered_region": "CDR3", "numbered_chain": "H"},
        {"component_id": dna_component["id"], "numbered_domain_index": 0,
         "numbered_region": "CDR3", "numbered_chain": "H"},
        {"component_id": component["id"], "numbered_domain_index": 0,
         "numbered_region": "CDR3", "numbered_chain": "H", "position": 3},
    ):
        result = asyncio.run(_call_tool_result(server, "show_research_view", invalid))
        assert result.is_error
        unchanged = project.summary(desktop._path)
        assert unchanged["state"] == after["state"]
        assert unchanged["observations"] == before["observations"]
        assert unchanged["summaries"] == before["summaries"]


def test_mcp_selects_registered_structure_and_mapped_sequence_position(tmp_path, monkeypatch):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "local-app-data"))
    desktop = make_desktop(tmp_path)
    session = desktop.current()["session"]
    server = ai_assistant.build_mcp_server(desktop, session)
    overview = asyncio.run(call_tool(server, "get_project_overview"))
    component = next(item for item in overview["components"]
                     if item["candidate"] == "Example A" and item["label"] == "Peptide")
    dna_component = next(item for item in overview["components"] if item["kind"] == "DNA")
    structure = component["structures"][0]
    assert structure["filename"] == "synthetic-peptide.pdb"
    assert structure["chain"] == "A"
    assert structure["mapped_ranges"] == [[1, 2]]
    sequence = asyncio.run(call_tool(server, "get_component_sequence", {"component_id": component["id"]}))
    assert sequence["structures"][0]["mapped_positions"] == [1, 2]

    before = project.summary(desktop._path)
    selected = asyncio.run(call_tool(server, "show_research_view", {
        "component_id": component["id"], "structure_id": structure["id"], "position": 2,
        "structure_color": "hydropathy", "structure_style": "surface",
    }))
    after = project.summary(desktop._path)
    assert selected["selected_component"] == "Peptide"
    assert selected["selected_structure"]["chain"] == "A"
    assert selected["structure_position_mapped"] is True
    assert selected["structure_color"] == "hydropathy"
    assert selected["structure_representation"] == "Surface"
    assert after["state"]["component"] == component["id"]
    assert after["state"]["model"] == structure["id"]
    assert after["state"]["structureColor"] == "hydropathy"
    assert after["state"]["style"] == "Surface"
    assert after["state"]["position"] == 2
    assert after["observations"] == before["observations"]
    assert after["summaries"] == before["summaries"]

    other_component = next(item for item in overview["components"] if item["id"] != component["id"])
    for invalid in (
        {"component_id": component["id"], "structure_id": "not-in-project"},
        {"component_id": other_component["id"], "structure_id": structure["id"]},
        {"component_id": component["id"], "structure_id": structure["id"], "position": 3},
        {"component_id": component["id"], "structure_id": structure["id"], "structure_color": "sap"},
        {"component_id": dna_component["id"], "structure_color": "hydropathy"},
        {"component_id": dna_component["id"], "structure_style": "surface"},
        {"component_id": component["id"], "structure_style": "wireframe"},
    ):
        before_invalid = project.summary(desktop._path)
        result = asyncio.run(_call_tool_result(server, "show_research_view", invalid))
        assert result.is_error
        after_invalid = project.summary(desktop._path)
        assert after_invalid["state"] == before_invalid["state"]
        assert after_invalid["observations"] == before_invalid["observations"]
        assert after_invalid["summaries"] == before_invalid["summaries"]


def test_mcp_selects_descriptive_scatter_axes_and_hydropathy_without_changing_records(
        tmp_path, monkeypatch):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "local-app-data"))
    desktop = make_desktop(tmp_path)
    initial = desktop.current()
    feature_rows = [
        ["Example A", "Synthetic feature", "1", "score", "Measured", "synthetic fixture",
         "synthetic condition", "Synthetic replay", ""],
        ["Example B", "Synthetic feature", "2", "score", "Measured", "synthetic fixture",
         "synthetic condition", "Synthetic replay", ""],
    ]
    raw = ("\t".join(imports.OBS_COLUMNS) + "\n" +
           "\n".join("\t".join(row) for row in feature_rows) + "\n").encode("utf-8")
    mode, records = imports.structured(raw, ".tsv")
    project.commit(desktop._path, {"mode": mode, "records": records,
                                   "filename": "synthetic-feature.tsv",
                                   "sha": hashlib.sha256(raw).hexdigest(), "raw": raw})

    server = ai_assistant.build_mcp_server(desktop, initial["session"])
    overview = asyncio.run(call_tool(server, "get_project_overview"))
    feature = next(item for item in overview["metric_series"] if item["metric"] == "Synthetic feature")
    recovery = next(item for item in overview["metric_series"] if item["metric"] == "Example recovery")
    feature_axis = ai_assistant._series_key({
        "metric": feature["metric"], "unit": feature["unit"], "kind": feature["data_kind"],
        "conditions": feature["conditions"], "source": feature["source"], "region": feature["region"],
    })
    recovery_axis = ai_assistant._series_key({
        "metric": recovery["metric"], "unit": recovery["unit"], "kind": recovery["data_kind"],
        "conditions": recovery["conditions"], "source": recovery["source"], "region": recovery["region"],
    })
    component = next(item for item in overview["components"]
                     if item["candidate"] == "Example A" and item["label"] == "Peptide")
    structure = component["structures"][0]
    before = project.summary(desktop._path)
    selected = asyncio.run(call_tool(server, "show_research_view", {
        "component_id": component["id"], "metric_key": feature["view_key"],
        "x_metric_key": recovery["view_key"], "structure_id": structure["id"],
        "position": 2, "structure_color": "hydropathy", "structure_style": "surface",
    }))
    after = project.summary(desktop._path)
    assert selected["plot_metric_key"] == feature["view_key"]
    assert selected["horizontal_metric_key"] == recovery["view_key"]
    assert selected["selected_structure"]["id"] == structure["id"]
    assert selected["structure_color"] == "hydropathy"
    assert selected["structure_representation"] == "Surface"
    assert after["state"]["metric"] == feature_axis
    assert after["state"]["xMetric"] == recovery_axis
    assert after["state"]["structureColor"] == "hydropathy"
    assert after["state"]["style"] == "Surface"
    assert after["observations"] == before["observations"]
    assert after["summaries"] == before["summaries"]

    comparison = desktop.compare_metrics(desktop.current()["session"],
                                        json.loads(recovery_axis), json.loads(feature_axis))
    assert comparison["n"] == 2
    assert comparison["r"] is None


async def _call_tool_result(server, name, arguments):
    async with Client(server) as client:
        return await client.call_tool(name, arguments)


def test_mcp_streamable_http_is_loopback_only_and_stops(tmp_path, caplog):
    desktop = make_desktop(tmp_path)
    bridge = ai_assistant.MCPBridge(desktop)
    with caplog.at_level(logging.INFO):
        endpoint = bridge.start()
        assert endpoint.startswith("http://127.0.0.1:")
        assert "/mcp/" in endpoint
        try:
            async def list_remote_tools():
                async with Client(endpoint) as client:
                    listing = await client.list_tools()
                    result = await client.call_tool("get_project_overview", {})
                return listing.tools, json.loads(result.content[0].text)
            tools, overview = asyncio.run(list_remote_tools())
            assert "get_project_overview" in {tool.name for tool in tools}
            assert overview["candidates"]
        finally:
            bridge.stop()
    assert not bridge._thread.is_alive()
    assert endpoint not in caplog.text


async def _list_tools(server):
    async with Client(server) as client:
        listing = await client.list_tools()
    return listing.tools


def test_local_chat_uses_mcp_tools_without_external_provider(monkeypatch, tmp_path, local_ollama):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "local-app-data"))
    desktop = make_desktop(tmp_path)
    session = desktop.current()["session"]
    ai_assistant.connect_model(local_ollama, "tiny-local")
    OllamaStub.chat_responses = [
        {"message": {"role": "assistant", "content": "", "tool_calls": [
            {"function": {"name": "get_project_overview", "arguments": {}}},
        ]}},
        {"message": {"role": "assistant", "content": "The Project contains the synthetic example candidates."}},
    ]

    bridge = ai_assistant.MCPBridge(desktop)
    bridge.start()
    try:
        reply = ai_assistant.answer(desktop, session,
            [{"role": "user", "content": "Summarize this project."}], bridge.endpoint)
    finally:
        bridge.stop()

    assert reply == "The Project contains the synthetic example candidates."
    requests = [call[2] for call in OllamaStub.calls if call[0] == "POST"]
    assert len(requests) == 2
    assert requests[0]["tools"]
    assert all("import" not in tool["function"]["name"] for tool in requests[0]["tools"])
    assert requests[1]["messages"][-1]["role"] == "tool"
    assert "Example A" in requests[1]["messages"][-1]["content"]
    assert desktop.current()["observations"]
    with project.connection(desktop._path) as db:
        tables = [row["name"] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")]
    assert not any(name.startswith("ai_") for name in tables)
