"""Source WebView2 replay with isolated local PNG and snapshot destinations."""
import argparse
import csv
import json
from pathlib import Path
import tempfile

from playwright.sync_api import expect

from desktop_replay import run, open_project_menu
from antibody_insight import atlas, example, imports, project, references


def verify(out, evidence=False):
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "Structure example.ais"
        atlas.create(path, "1N8Z")
        png = path.with_suffix(".png")

        def exercise(page, pid):
            def note(text):
                open_project_menu(page, "note")
                page.locator("#noteText").fill(text)
                page.locator("#saveNote").click()
                expect(page.locator("#noteDialog")).to_be_hidden()

            expect(page.locator("#coordinate")).to_contain_text("Chain B", timeout=20000)
            page.locator("#next").click()
            expect(page.locator("#pos")).to_have_value("97")
            note("Private draft")
            open_project_menu(page, "exportSnapshot")
            expect(page.locator("#status")).to_contain_text("snapshot saved")
            raw = path.with_suffix(".aisnap").read_text(encoding="utf8")
            assert "Private draft" not in raw and path.stem not in raw
            assert json.loads(raw)["state"]["position"] == 97
            page.locator("#next").click()
            expect(page.locator("#pos")).to_have_value("193")
            note("Newer note")
            open_project_menu(page, "importSnapshot")
            expect(page.locator("#status")).to_contain_text("View restored", timeout=15000)
            expect(page.locator("#pos")).to_have_value("97")
            open_project_menu(page, "note")
            expect(page.locator("#noteText")).to_have_value("Newer note")
            page.keyboard.press("Escape")
            expect(page.locator("#coordinate")).to_contain_text("sequence 97")
            for save in (False, True):
                open_project_menu(page, "observationCard")
                expect(page.locator("#cardDialog")).to_be_visible(timeout=18000)
                if not save:
                    page.keyboard.press("Escape")
                    expect(page.locator("#cardDialog")).to_be_hidden()
                    assert not png.exists()
                    continue
                page.locator("#saveCard").click()
                expect(page.locator("#status")).to_contain_text("card saved")
            data = png.read_bytes()
            assert data.startswith(bytes.fromhex("89504e470d0a1a0a"))
            assert int.from_bytes(data[16:20], "big") > 600
            if evidence:
                (out / "observation.png").write_bytes(data)

        return run(path, out, False, exercise=exercise, observation_exports=True)


def verify_reference(out, evidence=False):
    """Switch away from a synthetic comparison, then restore its exact distribution."""
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "Synthetic comparison.ais"
        project.create_project(path)
        example.populate(path)
        package = references.parse_file(Path(__file__).resolve().parents[1] /
                                        "examples/references/tap2-clinical-stage.aipref.json")
        dist = next(d for d in package["distributions"] if d["id"] == "total-cdr-length")
        ref = package["sha"] + ":" + dist["id"]
        table = path.with_suffix(".csv")
        with table.open("w", encoding="utf-8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(imports.OBS_COLUMNS)
            writer.writerow(["Example A", dist["metric"], "47", "aa", "Computed", "Fixture",
                             dist["conditions"], "Synthetic replay", ""])
            writer.writerow(["Example B", dist["metric"], "53", "aa", "Computed", "Fixture",
                             "Other definition", "Synthetic replay", ""])
        project.commit(path, imports.parse_file(table))
        alternate = json.dumps([dist["metric"], "aa", "Computed", "Other definition", "Synthetic replay"],
                               separators=(",", ":"), ensure_ascii=False)
        metric = json.dumps([dist["metric"], "aa", "Computed", dist["conditions"], "Synthetic replay"],
                            separators=(",", ":"), ensure_ascii=False)
        with project.connection(path) as db:
            state = project.saved_view(db)
            state.update(metric=metric, referenceDistribution=ref, plotStyle="dist")
            db.execute("UPDATE meta SET value=? WHERE key='view'", (json.dumps(state),))

        def exercise(page, pid):
            expect(page.locator("#tapVerdict")).to_contain_text("conditions match", timeout=20000)
            open_project_menu(page, "exportSnapshot")
            expect(page.locator("#status")).to_contain_text("snapshot saved")
            raw = path.with_suffix(".aisnap").read_text(encoding="utf8")
            assert "Synthetic replay" not in raw and dist["conditions"] not in raw and ref not in raw
            page.locator("#referenceDistribution").select_option("")
            page.locator("#metric").select_option("AA")
            open_project_menu(page, "importSnapshot")
            expect(page.locator("#status")).to_contain_text("View restored")
            expect(page.locator("#metric")).to_have_value(metric)
            expect(page.locator("#referenceDistribution")).to_have_value(ref)
            expect(page.locator("#plotInfo")).to_contain_text("664 numeric / 664 reference members")
            expect(page.locator("#tapVerdict")).to_contain_text("conditions match")
            if evidence:
                open_project_menu(page, "observationCard")
                expect(page.locator("#cardDialog")).to_be_visible(timeout=18000)
                page.locator("#saveCard").click()
                expect(page.locator("#status")).to_contain_text("card saved")
                (out / "comparison.png").write_bytes(path.with_suffix(".png").read_bytes())
            page.locator("#metric").select_option(alternate)
            expect(page.locator("#includeConditionMismatch")).not_to_be_checked()
            page.locator("#includeConditionMismatch").check()
            expect(page.locator("#plotInfo")).to_contain_text("differing conditions included")
            open_project_menu(page, "exportSnapshot")
            expect(page.locator("#status")).to_contain_text("snapshot saved")
            assert "Other definition" not in path.with_suffix(".aisnap").read_text(encoding="utf8")
            page.locator("#metric").select_option(metric)
            expect(page.locator("#tapVerdict")).to_contain_text("conditions match")
            open_project_menu(page, "importSnapshot")
            expect(page.locator("#status")).to_contain_text("View restored")
            expect(page.locator("#metric")).to_have_value(alternate)
            expect(page.locator("#includeConditionMismatch")).to_be_checked()
            expect(page.locator("#plotInfo")).to_contain_text("differing conditions included")
            expect(page.locator("#tempCompareValue")).to_be_hidden()
            page.wait_for_function("()=>document.getElementById('plot').data?.[1]?.x.join(',')==='53'")

        return run(path, out, False, exercise=exercise, observation_exports=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--evidence", action="store_true")
    args = parser.parse_args()
    result = {"selection": verify(args.output, args.evidence),
              "reference": verify_reference(args.output, args.evidence)}
    (args.output / "observation.json").write_text(json.dumps(result), encoding="utf8")
    print(result)
