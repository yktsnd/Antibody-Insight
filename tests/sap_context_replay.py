"""Replay explicit partner-chain SAP against public SEC data in the Windows GUI."""
import argparse
import json
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import project
from desktop_replay import run
from gdpa1_real_data_replay import DATASET, build_project, ensure_candidate_expanded


CONTEXT_METRIC = "SAP positive atom-score sum (explicit chain context)"


def wait_for_plot_data(page, expected):
    page.wait_for_function(
        """expected => {
          const traces=document.querySelector('#plot')?.data;
          if(!Array.isArray(traces)||traces.length!==1)return false;
          const trace=traces[0];
          const close=(actual,wanted)=>Array.isArray(actual)&&actual.length===wanted.length&&
            actual.every((value,index)=>Math.abs(value-wanted[index])<1e-10);
          return close(trace.x,expected.x)&&close(trace.y,expected.y)&&
            JSON.stringify(trace.customdata)===JSON.stringify(expected.customdata);
        }""",
        arg=expected,
        timeout=30000,
    )
    page.evaluate("""async () => {
      await plotDraw;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }""")


def verify(output, public_data, executable=None):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    public_data = Path(public_data).resolve()
    with tempfile.TemporaryDirectory(prefix="antibody-insight-sap-context-") as temp:
        path = Path(temp) / "GDPa1 partner-context check.ais"
        setup = build_project(path, public_data)
        choices = {}
        for candidate in ("trastuzumab", "bevacizumab"):
            heavy = next(row for row in setup["structures"]
                         if row["candidate"] == candidate and row["component"] == "Heavy chain")
            light = next(row for row in setup["structures"]
                         if row["candidate"] == candidate and row["component"] == "Light chain")
            if heavy["coordinate_sha256"] != light["coordinate_sha256"] or heavy["pdb"] != light["pdb"]:
                raise AssertionError(f"{candidate} heavy/light chains use different deposited models.")
            if heavy["author_chain"] == light["author_chain"]:
                raise AssertionError(f"{candidate} heavy/light chains are not distinct.")
            choices[candidate] = {
                "candidate_id": setup["candidate_ids"][candidate],
                "heavy_component": setup["component_ids"][f"{candidate} / Heavy chain"],
                "heavy_structure": heavy["structure_id"],
                "heavy_chain": heavy["author_chain"],
                "light_chain": light["author_chain"],
                "coordinate_file": heavy["pdb"],
                "coordinate_sha256": heavy["coordinate_sha256"],
            }

        results = {}
        external_requests = []

        def observe_network(page):
            def capture(request):
                parsed = urlparse(request.url)
                if parsed.scheme in {"http", "https"} and parsed.hostname not in {"127.0.0.1", "localhost"}:
                    external_requests.append(request.url)
            page.on("request", capture)

        def open_target(page, candidate):
            target = choices[candidate]
            ensure_candidate_expanded(page, target["candidate_id"])
            page.locator(f'#tree .part[data-key="{target["heavy_component"]}"]').click()
            expect(page.locator("#identity")).to_contain_text(candidate + " / Heavy chain", timeout=30000)
            page.locator("#model").select_option(target["heavy_structure"])
            expect(page.locator("#model")).to_contain_text(target["coordinate_file"])
            expect(page.locator("#coordinate")).to_contain_text("Chain " + target["heavy_chain"], timeout=30000)

        def exercise(page, _pid):
            observe_network(page)
            expect(page.locator("#tree .candidate")).to_have_count(9, timeout=30000)
            for candidate in ("trastuzumab", "bevacizumab"):
                target = choices[candidate]
                open_target(page, candidate)
                option = page.locator(f'#sapContext option[value="{target["light_chain"]}"]')
                expect(option).to_have_count(1, timeout=30000)
                page.locator("#sapContext").select_option(target["light_chain"])
                expect(page.locator("#sapContext")).to_have_value(target["light_chain"])
                page.locator("#calculateSAP").click()
                expect(page.locator("#sapStatus")).to_contain_text(
                    f"Calculated and saved static SAP · context {target['light_chain']}", timeout=60000)
                result = page.evaluate("""() => ({value:activeStructureSAP.value, metric:activeStructureSAP.metric,
                  target:activeStructureSAP.target_chain, context:activeStructureSAP.context_chain,
                  mapped:activeStructureSAP.mapped_positions, scored:activeStructureSAP.scored_positions,
                  incompleteContext:activeStructureSAP.context_incomplete_sidechains,
                  coordinateScope:activeStructureSAP.coordinate_scope})""")
                if (result["metric"] != CONTEXT_METRIC or result["target"] != target["heavy_chain"]
                        or result["context"] != target["light_chain"] or result["value"] <= 0
                        or result["mapped"] < 200 or result["scored"] > result["mapped"]):
                    raise AssertionError(f"Invalid partner-context result for {candidate}: {result}")
                results[candidate] = result
                page.locator("#structureMetrics").click()
                expect(page.locator("#structureRows")).to_contain_text(CONTEXT_METRIC)
                page.locator("#setRepresentative").click()
                expect(page.locator("#setRepresentative")).to_be_disabled(timeout=30000)
                page.locator("#structureDialog .close").click()
                page.screenshot(path=str(output / f"{candidate}-heavy-with-light-context.png"))

            metric_option = page.locator("#metric").evaluate(
                "(select, label) => [...select.options].find(option => option.text.startsWith(label))?.value",
                CONTEXT_METRIC)
            if not metric_option:
                raise AssertionError("The contextual SAP series is not available in Plots.")
            page.locator("#metric").select_option(metric_option)
            sec_option = page.locator("#xMetric").evaluate(
                "select => [...select.options].find(option => option.text.startsWith('X · SEC %Monomer'))?.value")
            if not sec_option:
                raise AssertionError("The reported SEC measurement is not available beside contextual SAP.")
            page.locator("#xMetric").select_option(sec_option)
            expect(page.locator("#plotInfo")).to_contain_text("2 paired candidates", timeout=30000)
            expect(page.locator("#plotInfo")).to_contain_text(
                "Pearson r (descriptive) not reported (<3 paired candidates)")
            expect(page.locator("#plot .point")).to_have_count(2, timeout=30000)
            plot = page.locator("#plot").evaluate(
                "element => ({x:element.data[0].x,y:element.data[0].y,customdata:element.data[0].customdata})")
            actual_ids = {row[0] for row in plot["customdata"]}
            expected_ids = {choices[name]["candidate_id"] for name in choices}
            if actual_ids != expected_ids or len(plot["x"]) != 2 or len(plot["y"]) != 2:
                raise AssertionError(f"The SEC/context-SAP plot does not contain exactly the two mapped candidates: {plot}")
            wait_for_plot_data(page, plot)
            results["comparison"] = {
                "x_metric": "SEC %Monomer",
                "y_metric": CONTEXT_METRIC,
                "candidate_count": len(plot["customdata"]),
                "plot": plot,
                "pearson_r": None,
                "reason": "Not reported for fewer than three paired candidates.",
                "interpretation": "Exploratory candidate-level display; not a correlation or prediction validation.",
            }
            page.screenshot(path=str(output / "sec-versus-context-sap.png"))

            open_target(page, "trastuzumab")
            expect(page.locator("#sapContext")).to_have_value(choices["trastuzumab"]["light_chain"])
            expect(page.locator("#sapStatus")).to_contain_text(
                f"Saved static SAP · context {choices['trastuzumab']['light_chain']}")
            expect(page.locator("#structurePalette")).to_contain_text(
                f"context chain {choices['trastuzumab']['light_chain']}")
            page.screenshot(path=str(output / "context-before-restart.png"))
            page.evaluate("async () => { await save(); return true; }")

        source_gui = run(path, output, False, executable, exercise, window_size=(1360, 900))

        def reopen(page, _pid):
            observe_network(page)
            target = choices["trastuzumab"]
            expect(page.locator("#identity")).to_contain_text("trastuzumab / Heavy chain", timeout=30000)
            expect(page.locator("#model")).to_contain_text(target["coordinate_file"])
            expect(page.locator("#sapContext")).to_have_value(target["light_chain"])
            expect(page.locator("#sapStatus")).to_contain_text(f"Saved static SAP · context {target['light_chain']}")
            expect(page.locator("#structurePalette")).to_contain_text(f"context chain {target['light_chain']}")
            wait_for_plot_data(page, results["comparison"]["plot"])
            expect(page.locator("#plotInfo")).to_contain_text(
                "Pearson r (descriptive) not reported (<3 paired candidates)")
            restored = page.evaluate("""() => ({value:activeStructureSAP.value,context:activeStructureSAP.context_chain,
              metric:by('metric').selectedOptions[0].textContent,xMetric:by('xMetric').selectedOptions[0].textContent,
              points:by('plot').data[0].x.length,xType:by('plot')._fullLayout?.xaxis?.type})""")
            if restored["value"] != results["trastuzumab"]["value"] or restored["context"] != target["light_chain"]:
                raise AssertionError(f"Context SAP did not restore exactly: {restored}")
            if (not restored["metric"].startswith(CONTEXT_METRIC)
                    or not restored["xMetric"].startswith("X · SEC %Monomer")
                    or restored["points"] != results["comparison"]["candidate_count"]
                    or restored["xType"] != "linear"):
                raise AssertionError(f"Plot axes or series did not restore: {restored}")
            page.screenshot(path=str(output / "context-after-restart.png"))
            results["restored"] = restored

        reopened_gui = run(path, output, False, executable, reopen, window_size=(1360, 900))
        summary = project.summary(path)
        saved = {row["candidate"]: row["value"] for row in summary["observations"]
                 if row["metric"] == CONTEXT_METRIC and row["kind"] == "Structure computed"}
        expected = {choices[name]["candidate_id"]: results[name]["value"] for name in choices}
        if saved != expected:
            raise AssertionError(f"Saved contextual values differ after GUI reopen: {saved} != {expected}")
        if external_requests:
            raise AssertionError(f"The local GUI made external requests: {external_requests}")
        evidence = {
            "dataset": DATASET,
            "dataset_sha256": setup["raw_csv_sha256"],
            "coordinate_sources": {name: {"file": choices[name]["coordinate_file"],
                                            "sha256": choices[name]["coordinate_sha256"],
                                            "target_chain": choices[name]["heavy_chain"],
                                            "mapped_light_context_chain": choices[name]["light_chain"]}
                                   for name in choices},
            "results": results,
            "source_gui": source_gui,
            "reopened_gui": reopened_gui,
            "external_requests": external_requests,
            "saved_structure_values_match": True,
            "not_claimed": ["AC-08 full acceptance", "biological correlation", "predictive validity",
                            "same-lot assay provenance", "full-length IgG SAP; scores are mapped heavy-chain SAP in deposited Fab context"],
        }
    output.with_suffix(".json").write_text(json.dumps(evidence, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"pass": True, "output": str(output.with_suffix('.json')),
                      "candidates": list(choices), "paired_candidates": 2,
                      "pearson_r": None, "saved_structure_values_match": True}, ensure_ascii=True))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Output directory for GUI captures and JSON evidence.")
    parser.add_argument("--public-data", required=True, type=Path,
                        help="Local-only GDPa1 CSV and selected RCSB mmCIF directory.")
    parser.add_argument("--executable", type=Path, help="Optionally replay the packaged Windows executable.")
    arguments = parser.parse_args()
    verify(arguments.output, arguments.public_data, arguments.executable)
