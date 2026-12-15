"""Check component identity, manual Stack pages and follow-selection Stack pages."""
import argparse
import json
import tempfile
from pathlib import Path

from playwright.sync_api import expect

from desktop_replay import ROOT, check_replay_space, open_project_menu, run
from antibody_insight import imports, project


def verify(output, executable=None):
    check_replay_space(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        path = root / "Selection.ais"
        project.create_project(path)
        rows = ["candidate,component,kind,sequence"]
        for name in ("Example A", "Example B", "Example C"):
            rows.extend([f"{name},Reporter,DNA,AAAA", f"{name},Peptide,AA,{'A' * 60}"])
        rows.extend(["Example D,First,AA,AAA", "Example D,Second,AA,AAA"])
        sequences = root / "Selection.csv"
        sequences.write_text("\n".join(rows) + "\n", encoding="utf-8")
        for source in (sequences, ROOT / "examples" / "observations.csv"):
            project.commit(path, imports.parse_file(source))
        snapshot = project.summary(path)
        candidate = next(row["id"] for row in snapshot["candidates"] if row["label"] == "Example B")
        component = next(row["id"] for row in snapshot["components"]
                         if row["candidate"] == candidate and row["label"] == "Peptide")
        receipts = {}

        def row(page, name):
            return page.locator("#tree .candidate").filter(
                has=page.get_by_role("button", name="Inspect candidate Example " + name, exact=True))

        def assert_stack(page, columns):
            expect(page.locator("#sequenceBody .stack-sequence-line")).to_have_count(3)
            expect(page.locator("#sequenceBody")).to_contain_text("Columns " + columns + " of 60")
            expect(page.locator("#pos")).to_have_value("30")

        def exercise(page, _pid):
            row(page, "A").locator(".part").filter(has_text="Peptide").click()
            expect(page.locator("#identity")).to_have_text("Example A / Peptide")
            row(page, "B").locator("summary .candidate-value").first.click()
            page.locator("#plotMatrixSelection").click()
            expect(page.locator("#identity")).to_have_text("Example B / Peptide")
            expect(page.locator("#plot .barlayer .point")).to_have_count(1)
            expect(page.locator("#metric option:checked")).to_contain_text("Example recovery · %")
            assert page.locator("#plot").evaluate("el=>el.data[0].y") == [12.5]
            page.locator("#pos").fill("30")
            page.locator("#pos").press("Enter")
            page.get_by_role("button", name="Stack 3", exact=True).click()
            assert_stack(page, "25–48")
            expect(page.locator('.stack-sequence-line [data-base="30"]')).to_have_attribute("aria-pressed", "true")
            open_project_menu(page, "bookmarks")
            page.locator("#bookmarkName").fill("Follow selected position")
            page.locator("#addBookmark").click()
            expect(page.locator("#bookmarkStatus")).to_have_text("Observation saved.")
            page.locator("#bookmarkDialog .close").click()
            page.get_by_role("button", name="Next columns").click()
            assert_stack(page, "49–60")
            state = page.evaluate("async()=>{await pendingSave;return (await window.pywebview.api.current()).state}")
            assert state["alignmentWindow"] == 48 and state["position"] == 30 and state["stackSequences"]
            assert state["component"] == component and state["plotSelection"]["candidateIds"] == [candidate]
            receipts["saved"] = {"position": 30, "first_column": 49, "metric": "Example recovery", "value": 12.5, "unit": "%"}

        def reopen(page, _pid):
            expect(page.locator("#identity")).to_have_text("Example B / Peptide")
            assert_stack(page, "49–60")
            expect(page.locator('#tree .part[aria-current="true"]')).to_have_attribute("data-key", component)
            expect(page.locator("#plot .barlayer .point")).to_have_count(1)
            assert page.locator("#plot").evaluate("el=>el.data[0].customdata[0][0]") == candidate
            expect(page.locator("#metric option:checked")).to_contain_text("Example recovery · %")
            assert page.locator("#plot").evaluate("el=>el.data[0].y") == [12.5]
            open_project_menu(page, "bookmarks")
            page.locator("#bookmarkList").select_option(label="Follow selected position")
            page.locator("#openBookmark").click()
            assert_stack(page, "25–48")
            expect(page.locator('.stack-sequence-line [data-base="30"]')).to_have_attribute("aria-pressed", "true")
            page.get_by_role("button", name="Inspect candidate Example D", exact=True).click()
            expect(page.locator("#status")).to_contain_text("Choose a component for Example D")
            expect(page.locator("#identity")).to_have_text("Example B / Peptide")
            assert_stack(page, "25–48")
            row(page, "D").locator(".part").filter(has_text="Second").click()
            expect(page.locator("#identity")).to_have_text("Example D / Second")
            row(page, "B").locator("summary .candidate-value").first.click()
            page.locator("#plotMatrixSelection").click()
            expect(page.locator("#status")).to_contain_text("Choose a component for Example B")
            expect(page.locator("#identity")).to_have_text("Example D / Second")
            receipts["restored"] = {"component": "Example B / Peptide", "first_column": 49, "position": 30,
                "bookmark_first_column": 25, "position_highlighted": True, "ambiguous_candidate_requires_choice": True}

        receipts["first_session"] = run(path, output.parent, False, executable, exercise)
        receipts["second_session"] = run(path, output.parent, True, executable, reopen)
        output.write_text(json.dumps(receipts, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.executable)
