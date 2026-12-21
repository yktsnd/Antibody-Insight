"""Focused Windows WebView2 checks for comparison and workspace help."""
import argparse
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from antibody_insight import example, imports, project
from desktop_replay import run


def exercise(page, _pid, output):
    expect(page.locator("#identity")).to_contain_text("Example A / Peptide", timeout=20000)
    page.locator("#pos").fill("2")
    page.locator("#pos").press("Tab")
    expect(page.locator("#pos")).to_have_value("2")
    before = page.evaluate("({component:view.component, position:view.position, model:view.model})")
    page.get_by_role("button", name="Inspect candidate Example B").click(modifiers=["Shift"])
    expect(page.locator("#reference")).to_have_value(
        page.evaluate("project.components.find(c=>owner(c.candidate)==='Example B'&&c.kind==='AA'&&c.label==='Peptide').id"))
    assert page.evaluate("({component:view.component, position:view.position, model:view.model})") == before
    expect(page.locator("#identity")).to_contain_text("Example A / Peptide")
    expect(page.locator("#activeContext")).to_contain_text("Example B / Peptide")
    expect(page.locator('.sequence-line[data-sequence-role="compare"]')).to_be_visible()
    assert page.locator(".candidate").count() == 3
    assert page.evaluate("""new Set([...document.querySelectorAll('.candidate')]
      .map(row=>row.style.getPropertyValue('--candidate-color'))).size""") == 3

    def check_roles(active, compare, theme):
        active_row = page.locator(f'.candidate[data-selected="true"] > summary')
        compare_row = page.locator('.candidate[data-compare="true"]:not([data-selected="true"]) > summary')
        expect(active_row).to_contain_text(active)
        expect(compare_row).to_contain_text(compare)
        expect(compare_row.locator(".candidate-compare-badge")).to_have_text("vs")
        colors = page.evaluate("""() => {
          const a=document.querySelector('.candidate[data-selected="true"] > summary');
          const c=document.querySelector('.candidate[data-compare="true"]:not([data-selected="true"]) > summary');
          return [getComputedStyle(a).backgroundColor,getComputedStyle(c).backgroundColor,
            a.parentElement.style.getPropertyValue('--candidate-color'),
            c.parentElement.style.getPropertyValue('--candidate-color')];
        }""")
        expected = ["rgb(30, 34, 40)", "rgb(34, 30, 45)"] if theme == "dark" else [
            "rgb(240, 242, 245)", "rgb(243, 240, 250)"]
        assert colors[:2] == expected and colors[2] != colors[3], colors
        page.screenshot(path=str(output / f"{theme}-{active[-1]}-active.png"))

    original_theme = page.evaluate("document.documentElement.dataset.theme")
    for theme in ("light", "dark"):
        if page.evaluate("document.documentElement.dataset.theme") != theme:
            page.locator("#themeToggle").click()
        check_roles("Example A", "Example B", theme)
        page.get_by_role("button", name="Inspect candidate Example B").click()
        expect(page.locator("#identity")).to_contain_text("Example B / Peptide")
        page.get_by_role("button", name="Inspect candidate Example A").click(modifiers=["Shift"])
        expect(page.locator("#activeContext")).to_contain_text("Example A / Peptide")
        check_roles("Example B", "Example A", theme)
        page.get_by_role("button", name="Inspect candidate Example A").click()
        expect(page.locator("#identity")).to_contain_text("Example A / Peptide")
        page.get_by_role("button", name="Inspect candidate Example B").click(modifiers=["Shift"])
        expect(page.locator("#activeContext")).to_contain_text("Example B / Peptide")
    if page.evaluate("document.documentElement.dataset.theme") != original_theme:
        page.locator("#themeToggle").click()

    cells = page.locator("#tree .candidate-value")
    if cells.count() >= 2:
        cells.first.click()
        cells.last.click(modifiers=["Shift"])
        assert page.evaluate("Boolean(view.matrixSelection?.candidateIds?.length)")
        assert page.evaluate("view.component") == before["component"]

    page.get_by_role("button", name="Workspace help and shortcuts").click()
    expect(page.get_by_role("dialog", name="Workspace help")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog", name="Workspace help")).not_to_be_visible()

    page.get_by_role("button", name="Inspect candidate Example B").click()
    expect(page.locator("#identity")).to_contain_text("Example B / Peptide")
    expect(page.get_by_role("button", name="Import structure…")).to_be_enabled()
    page.get_by_role("button", name="Import structure…").click()
    expect(page.locator("#inputKind")).to_have_value("Structure")
    page.locator("#importDialog .close").click()

    wide = page.locator("#metric option").evaluate_all(
        "options=>options.find(o=>o.textContent.includes('Wide signal')).value")
    page.locator("#metric").select_option(wide)
    expect(page.get_by_role("button", name="Log Y")).to_be_enabled(timeout=20000)
    expect(page.locator("#studioLogControl")).to_contain_text("Wide range")
    page.get_by_role("button", name="Log Y").click()
    expect(page.get_by_role("button", name="Log Y")).to_have_attribute("aria-pressed", "true")
    page.wait_for_function("document.querySelector('#plot')._fullLayout?.yaxis?.type==='log'")
    expect(page.locator("#plotStyleBar")).to_contain_text("Points")
    expect(page.locator("#plotInfo")).to_contain_text("Log Y · points")
    zero = page.locator("#metric option").evaluate_all(
        "options=>options.find(o=>o.textContent.includes('Example recovery')).value")
    page.locator("#metric").select_option(zero)
    expect(page.get_by_role("button", name="Log Y")).to_be_disabled(timeout=20000)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--narrow", action="store_true", help="Use a narrow desktop window.")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "Synthetic follow-up.ais"
        project.create_project(path)
        example.populate(path)
        csv = Path(tmp) / "wide.csv"
        csv.write_text("candidate,metric,value,unit,kind,sample,conditions,source,event_time\n"
                       "Example A,Wide signal,1,AU,Measured,A,synthetic,Synthetic fixture,2026-11-26T08:00:00Z\n"
                       "Example B,Wide signal,1000,AU,Measured,B,synthetic,Synthetic fixture,2026-11-26T08:00:00Z\n",
                       encoding="utf-8")
        project.commit(path, imports.parse_file(csv))
        third = Path(tmp) / "third.csv"
        third.write_text("candidate,component,kind,sequence\nExample C,Third peptide,AA,MS\n", encoding="utf-8")
        project.commit(path, imports.parse_file(third))
        run(path, args.output, False, window_size=(920, 720) if args.narrow else None,
            exercise=lambda page, pid: exercise(page, pid, args.output))
    print("Desktop follow-up checks passed.")
