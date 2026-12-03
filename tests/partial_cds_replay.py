"""Replay a partial-CDS RNA folding workflow in the Windows desktop app."""
import argparse
import json
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from antibody_insight import imports, project
from desktop_replay import run


def replay(output, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    fixture = ROOT / "tests" / "fixtures" / "cds_fuzzy_both.gb"
    checks = {}

    def calculate(page, _pid):
        page.get_by_role("button", name="DNA cds_fuzzy_both 7 nt").click()
        expect(page.locator("#identity")).to_contain_text("cds_fuzzy_both", timeout=20000)
        page.locator("#propertiesToggle").click()
        expect(page.locator("#rnaMetricControls")).to_be_visible()
        page.get_by_role("button", name="Calculate RNA structure").click()
        panel = page.locator("#rnaMetricResult")
        expect(panel).to_contain_text("annotated CDS segment", timeout=20000)
        expect(panel).to_contain_text("partial 5′ boundary")
        expect(panel).to_contain_text("partial 3′ boundary")
        expect(panel).to_contain_text("RNA structure · 6 nt")
        assert page.evaluate('view.positionMetric.startsWith("rna:")')
        assert page.evaluate("Boolean(view.rnaAnalysisId)")
        checks.update(partial_boundaries_displayed=True, rna_nt=6,
                      dna_positions=[1, 2, 3, 4, 5, 6], analysis_saved=True)
        panel.scroll_into_view_if_needed()
        page.wait_for_timeout(250)
        page.screenshot(path=str(output / "partial-cds-boundaries.png"))

    def reopen(page, _pid):
        expect(page.locator("#identity")).to_contain_text("cds_fuzzy_both", timeout=20000)
        panel = page.locator("#rnaMetricResult")
        expect(panel).to_contain_text("annotated CDS segment", timeout=20000)
        expect(panel).to_contain_text("partial 5′ boundary")
        expect(panel).to_contain_text("partial 3′ boundary")
        assert page.evaluate("Boolean(view.rnaAnalysisId)")
        assert page.evaluate('view.positionMetric.startsWith("rna:")')
        checks.update(reopened_analysis_and_track=True, webview_restart=True)

    with tempfile.TemporaryDirectory(prefix="antibody-insight-partial-cds-") as temp:
        database = Path(temp) / "partial-cds.ais"
        project.create_project(database)
        project.commit(database, imports.parse_file(fixture))
        first = run(database, output, False, executable, calculate)
        restored = run(database, output, True, executable, reopen)
    report = {
        "scope": "Synthetic partial-CDS GUI exercise; not an experimental RNA result.",
        "checks": checks,
        "first_run": first,
        "reopen": restored,
    }
    (output / "desktop.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    arguments = parser.parse_args()
    print(json.dumps(replay(arguments.output, arguments.executable), ensure_ascii=True))
