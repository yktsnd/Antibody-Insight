"""Local C098/C099 plot, alignment and overlay handoff. No downloads."""
import csv
import json
import shutil
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect
from desktop_replay import ROOT, open_project_menu, run
from antibody_insight import imports, project, structures


def verify(out):
    out.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "Pair.ais"
        project.create_project(path)
        project.commit(path, imports.parse_file(ROOT / "examples/public-maturation-pair.csv"))
        summary = project.summary(path)
        ids, models, candidates = {}, {}, {}
        table = path.with_suffix(".csv")
        with table.open("w", encoding="utf8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(imports.OBS_COLUMNS)
            for item in summary["candidates"]:
                key = item["label"][:4]
                candidates[key] = item["id"]
                ids[key] = next(c["id"] for c in summary["components"]
                                if c["candidate"] == item["id"] and c["label"] == "Heavy chain")
                component = project.component_detail(path, ids[key])
                pdb = {"C098": "7N3G", "C099": "7N3H"}[key]
                source = ROOT / "web/public/structures" / (pdb + ".pdb")
                chain = path.with_name(pdb + "-H-2-80.pdb")
                chain.write_text("".join(line for line in source.read_text().splitlines(True)
                                         if line.startswith("ATOM  ") and line[21] == "H" and 2 <= int(line[22:26]) <= 80))
                packet = structures.preview(chain, component)
                assert packet["mappings"]["H"][26] == [27, ""]
                structures.save(path, packet, "H", "Experimental")
                models[key] = project.component_detail(path, ids[key])["structures"][-1]["id"]
                # Fixed engineering input for two equal-valued points.
                writer.writerow([item["label"], "Equal point check", 46, "aa", "Computed",
                                 "Fixture", "Synthetic", "Replay CSV", ""])
        project.commit(path, imports.parse_file(table))
        with project.connection(path) as db:
            state = project.saved_view(db)
            state.update(component=ids["C099"], reference=ids["C098"], position=27, alignRecords=True,
                         model=models["C099"], plotStyle="dist")
            db.execute("INSERT OR REPLACE INTO meta(key,value) VALUES ('view',?)", (json.dumps(state),))
        other = path.with_name("Copy.ais")
        shutil.copyfile(path, other)

        def check(page, key):
            aa = "I" if key == "C099" else "F"
            expect(page.locator("#identity")).to_contain_text(key)
            expect(page.locator("#pos")).to_have_value("27")
            expect(page.locator("#sequenceBody .base[aria-pressed=true]")).to_have_text(aa)
            expect(page.locator("#fitSummary")).to_contain_text("Overlay H 27", timeout=20000)
            expect(page.locator("#reference")).to_have_value(ids["C098" if key == "C099" else "C099"])

        def pick(page, key):
            plot = page.locator("#plot")
            index = plot.evaluate("""(el,id)=>el.data.find(t=>t.mode==='markers').customdata
                    .findIndex(d=>d.candidate===id)""", candidates[key])
            assert index >= 0
            marker = page.locator("#plot .scatterlayer .point").nth(index)
            box = marker.bounding_box()
            page.mouse.click(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
            check(page, key)

        def sender(page, pid):
            expect(page.locator("#movingModel option")).to_have_count(2, timeout=20000)
            page.locator("#movingModel").select_option(index=1)
            check(page, "C099")
            expect(page.locator("#plot .scatterlayer .point")).to_have_count(2)
            pick(page, "C098")
            pick(page, "C099")
            page.locator("#fitFirst").fill("10")
            page.locator("#fitLast").fill("60")
            page.locator("#overlayRange button").click()
            expect(page.locator("#fitSummary")).to_contain_text("41/51 paired positions with Cα · RMSD 0.816 Å")
            open_project_menu(page, "exportSnapshot")
            expect(page.locator("#status")).to_contain_text("snapshot saved")
            raw = path.with_suffix(".aisnap").read_text(encoding="utf8")
            assert json.loads(raw)["schema"].endswith("/5")
            assert "7N3G" not in raw and "C098" not in raw and "Replay CSV" not in raw

        def recipient(page, pid):
            open_project_menu(page, "importSnapshot")
            expect(page.locator("#status")).to_contain_text("View restored", timeout=20000)
            check(page, "C099")
            expect(page.locator("#fitFirst")).to_have_value("10")
            expect(page.locator("#fitLast")).to_have_value("60")
            open_project_menu(page, "observationCard")
            expect(page.locator("#cardDialog")).to_be_visible(timeout=18000)
            caption = page.locator("#cardPreview").get_attribute("alt")
            assert all(s in caption for s in ["C098", "C099", "7N3G", "7N3H", "Overlay H 27", "Sequence fit 10–60", "Disordered Cα excluded"])
            page.locator("#saveCard").click()
            expect(page.locator("#status")).to_contain_text("card saved")
            shutil.copyfile(other.with_suffix(".png"), out / "pair.png")

        result = {"sender":run(path, out, False, exercise=sender, observation_exports=True)}
        shutil.copyfile(path.with_suffix(".aisnap"), other.with_suffix(".aisnap"))
        result["recipient"] = run(other, out, False, exercise=recipient, observation_exports=True)
        (out / "pair.json").write_text(json.dumps(result), encoding="utf8")
        return result


if __name__ == "__main__":
    print(verify(Path(sys.argv[1])))
