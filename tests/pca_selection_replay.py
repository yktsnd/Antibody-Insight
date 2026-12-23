"""PCA must follow the candidate selection rules used by the ordinary plots."""
import argparse
import csv
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect

from desktop_replay import run
from antibody_insight import imports, project


def verify(out, evidence=False):
    out.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / "Selection.ais"
        project.create_project(path)
        parts = {"Alpha": ["First", "Second"], "Beta": ["First", "Second"],
                 "Gamma": ["Left", "Right"], "Delta": ["Only"]}
        table = path.with_suffix(".csv")
        with table.open("w", encoding="utf8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(["candidate", "component", "kind", "sequence"])
            for name, labels in parts.items():
                for label in labels:
                    writer.writerow([name, label, "AA", "MPEPTIDE"])
        project.commit(path, imports.parse_file(table))
        records = path.with_name("synthetic.csv")
        with records.open("w", encoding="utf8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(imports.OBS_COLUMNS)
            for name, values in zip(parts, [(0, 3), (2, 7), (6, 1), (8, 5)], strict=True):
                for index, value in enumerate(values):
                    writer.writerow([name, f"Axis {index}", value, "au", "Computed", "Fixture",
                                     "Synthetic", "Test only", ""])
        project.commit(path, imports.parse_file(records))
        observed = {}

        def exercise(page, pid):
            identity = page.locator("#identity")
            page.locator("#tree .part").filter(has_text="Second").first.click()
            expect(identity).to_contain_text("Alpha / Second")
            page.locator("#pos").fill("4")
            page.locator("#pos").press("Tab")
            page.locator("#featureSpaceToggle").click()
            for index in range(2):
                page.locator("#featureSpaceFeatures input").nth(index).check()

            def choose(name, active):
                # The sequence header updates before the replacement Plotly trace.
                page.wait_for_function("""name => {
                    const trace = document.querySelector('#plot').data?.[0];
                    return trace?.customdata?.some((row,i)=>row[1]===name && trace.marker.size[i]===12);
                }""", arg=active, timeout=15000)
                points = page.locator("#plot .point")
                expect(points).to_have_count(4, timeout=15000)
                labels = page.locator("#plot").evaluate("el=>el.data[0].customdata.map(r=>r[1])")
                rect = points.nth(labels.index(name)).bounding_box()
                x, y = rect["x"] + rect["width"]/2, rect["y"] + rect["height"]/2
                page.mouse.move(x, y)
                expect(page.locator("#plot .hoverlayer .hovertext")).to_contain_text(name)
                page.mouse.click(x, y)
                page.mouse.move(5, 5)

            choose("Alpha", "Alpha")
            expect(page.locator("#pos")).to_have_value("4")
            expect(identity).to_contain_text("Alpha / Second")
            observed["same"] = [identity.inner_text(), page.locator("#pos").input_value()]
            choose("Beta", "Alpha")
            expect(identity).to_contain_text("Beta / Second")
            observed["counterpart"] = identity.inner_text()
            page.locator("#filter").fill("Beta")
            choose("Gamma", "Beta")
            expect(page.locator("#status")).to_contain_text("Clear the table filter")
            expect(page.locator("#filter")).to_have_value("Beta")
            expect(identity).to_contain_text("Beta / Second")
            observed["filtered"] = page.locator("#status").inner_text()
            page.locator("#filter").fill("")
            choose("Gamma", "Beta")
            expect(page.locator("#status")).to_contain_text("Choose a component for Gamma")
            expect(identity).to_contain_text("Beta / Second")
            observed["ambiguous"] = page.locator("#status").inner_text()
            if evidence:
                page.screenshot(path=out / "choice.png")
            choose("Delta", "Beta")
            expect(identity).to_contain_text("Delta / Only")
            observed["single"] = identity.inner_text()

        result = run(path, out, False, exercise=exercise)
        result["observations"].update(observed)
        (out / "selection.json").write_text(json.dumps(result), encoding="utf8")
        return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--evidence", action="store_true")
    args = parser.parse_args()
    print(verify(args.output, args.evidence))
