"""Source WebView2 replay with isolated local PNG and snapshot destinations."""
import argparse
import json
from pathlib import Path
import tempfile

from playwright.sync_api import expect

from desktop_replay import run, open_project_menu
from antibody_insight import atlas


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


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--evidence", action="store_true")
    args = parser.parse_args()
    result = verify(args.output, args.evidence)
    (args.output / "observation.json").write_text(json.dumps(result), encoding="utf8")
    print(result)
