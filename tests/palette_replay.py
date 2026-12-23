"""Exercise Ctrl+K in a disposable desktop project with synthetic records."""
import argparse
import csv
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect

from desktop_replay import run
from antibody_insight import atlas, imports, project


def verify(out, evidence=False):
    out.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / "Search.ais"
        atlas.create(path, "1N8Z")
        table = path.with_suffix(".csv")
        with table.open("w", encoding="utf8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(["candidate", "component", "kind", "sequence"])
            writer.writerow(["Other", "First", "AA", "MPEPTIDE"])
            writer.writerow(["Other", "Second", "AA", "MPEPTIDEL"])
        project.commit(path, imports.parse_file(table))
        records = path.with_name("readings.csv")
        with records.open("w", encoding="utf8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(imports.OBS_COLUMNS)
            for value, condition, source in [(2, "Cold", "Run A"), (0, "Cold", "Run B"), (3, "Warm", "Run B")]:
                writer.writerow(["Other", "Signal", value, "au", "Computed", "Fixture", condition, source, ""])
        project.commit(path, imports.parse_file(records))

        def exercise(page, pid):
            def search(query):
                page.keyboard.press("Control+k")
                page.locator("#commandInput").fill(query)
                return page.locator("#commandResults .command-item")

            coord = page.locator("#coordinate")
            expect(coord).to_contain_text("Chain B", timeout=20000)
            page.locator("#tree .part").filter(has_text="Light · A").click()
            expect(coord).to_contain_text("Chain A", timeout=20000)
            page.locator("#pos").fill("12")
            page.locator("#pos").press("Tab")
            expect(coord).to_contain_text("Chain A · 12 · sequence 12")
            search("Trastuzumab").filter(has_text="Candidate").click()
            expect(page.locator("#commandPalette")).to_be_hidden()
            expect(page.locator("#pos")).to_have_value("12")
            expect(coord).to_contain_text("Chain A · 12 · sequence 12")
            search("Other").filter(has_text="Choose component").click()
            expect(page.locator("#commandResults .command-item")).to_have_count(2)
            expect(coord).to_contain_text("Chain A · 12 · sequence 12")
            page.keyboard.press("Escape")
            search("Other").filter(has_text="Choose component").click()
            page.locator("#commandResults .command-item").filter(has_text="Second").click()
            expect(page.locator("#identity")).to_contain_text("Second")
            expect(coord).not_to_contain_text("Chain A")
            results = search("Signal")
            expect(results).to_have_count(3)
            assert page.locator("#commandPalette").evaluate(
                "el=>Math.abs(el.getBoundingClientRect().left*2+el.offsetWidth-innerWidth)<2")
            if evidence:
                page.screenshot(path=out / "series.png")
            page.keyboard.press("Enter")
            expect(page.locator("#commandPalette")).to_be_visible()
            page.locator("#commandInput").fill("signal cold run b")
            expect(results).to_have_count(1)
            expect(results).to_contain_text("Run B")
            page.locator("#commandInput").focus()
            page.keyboard.press("Enter")
            expect(page.locator("#commandPalette")).to_be_hidden()
            assert json.loads(page.locator("#metric").input_value()) == ["Signal", "au", "Computed", "Cold", "Run B"]
            expect(page.locator("#identity")).to_contain_text("Second")
            page.wait_for_function("""() => document.getElementById('plot').data?.some(
                trace=>trace.y?.includes(0))""", timeout=5000)
            result_data["metric"] = json.loads(page.locator("#metric").input_value())
            result_data["values"] = page.locator("#plot").evaluate(
                "el=>el.data.flatMap(t=>Array.from(t.y||[])).filter(Number.isFinite)")
            assert set(result_data["values"]) == {0}

        result_data = {}
        result = run(path, out, False, exercise=exercise)
        result["observations"].update(result_data)
        (out / "palette.json").write_text(json.dumps(result), encoding="utf8")
        return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--evidence", action="store_true")
    args = parser.parse_args()
    print(verify(args.output, args.evidence))
