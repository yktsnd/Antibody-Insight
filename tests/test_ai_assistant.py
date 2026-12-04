import asyncio
import json
import logging
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from antibody_insight import ai_assistant, example, project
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
    assert {"get_project_overview", "get_component_sequence", "get_observations",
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
    assert after["state"]["metric"] == series["view_key"]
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
