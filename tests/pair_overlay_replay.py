"""Local C098/C099 plot, alignment and overlay handoff. No downloads."""
import base64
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
                start = 1 if key == "C098" else 2
                chain = path.with_name(f"Test-fragment-{pdb}-H-{start}-90.pdb")
                chain.write_text("".join(line for line in source.read_text().splitlines(True)
                                         if line.startswith("ATOM  ") and line[21] == "H" and start <= int(line[22:26]) <= 90))
                # Test-only declaration of the extracted fragment, not the deposited polymer.
                # An undeclared fragment with insertion codes must not be matched by offset.
                atoms = chain.read_text()
                names = list(dict.fromkeys((s[22:27], s[17:20]) for s in atoms.splitlines() if s[12:16].strip() == "CA"))
                declaration = "".join(
                    f"SEQRES {i//13+1:3d} H {len(names):4d}  " + " ".join(name for _, name in names[i:i+13]) + "\n"
                    for i in range(0, len(names), 13))
                chain.write_text(declaration + atoms)
                packet = structures.preview(chain, component)
                assert packet["mappings"]["H"][26] == [27, ""]
                assert packet["mappings"]["H"][81:84] == [[82, ""], [82, "A"], [82, "B"]]
                assert packet["mappings"]["H"][0] == ([1, ""] if key == "C098" else None)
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
            for index, author in [(82,"82"), (84,"82B"), (83,"82A")]:
                page.locator("#pos").fill(str(index))
                page.locator("#pos").press("Enter")
                expect(page.locator("#coordinate")).to_contain_text(f"Chain H · {author} · sequence {index}")
                expect(page.locator("#fitSummary")).to_contain_text(f"Overlay H {author} · sequence {index}")
            open_project_menu(page, "exportSnapshot")
            expect(page.locator("#status")).to_contain_text("snapshot saved")
            raw = path.with_suffix(".aisnap").read_text(encoding="utf8")
            assert json.loads(raw)["schema"].endswith("/5")
            assert "7N3G" not in raw and "C098" not in raw and "Replay CSV" not in raw

        def save_preview(page, filename):
            preview = page.locator("#cardPreview").get_attribute("src")
            page.locator("#saveCard").click()
            # The status line can still contain the previous save notification.
            expect(page.locator("#cardDialog")).to_be_hidden(timeout=18000)
            expect(page.locator("#status")).to_contain_text("card saved")
            data = other.with_suffix(".png").read_bytes()
            assert data == base64.b64decode(preview.split(",", 1)[1])
            (out / filename).write_bytes(data)

        def recipient(page, pid):
            open_project_menu(page, "importSnapshot")
            expect(page.locator("#status")).to_contain_text("View restored", timeout=20000)
            expect(page.locator("#coordinate")).to_contain_text("Chain H · 82A · sequence 83")
            expect(page.locator("#fitSummary")).to_contain_text("Overlay H 82A · sequence 83")
            expect(page.locator("#fitFirst")).to_have_value("10")
            expect(page.locator("#fitLast")).to_have_value("60")
            open_project_menu(page, "observationCard")
            expect(page.locator("#cardDialog")).to_be_visible(timeout=18000)
            caption = page.locator("#cardPreview").get_attribute("alt")
            assert all(s in caption for s in ["C098", "C099", "7N3G", "7N3H", "Overlay H 82A · sequence 83", "Sequence fit 10–60", "Disordered Cα excluded"])
            save_preview(page, "pair.png")
            page.locator("#pos").fill("1")
            page.locator("#pos").press("Enter")
            expect(page.locator("#coordinate")).to_contain_text("sequence 1 · not in deposited construct")
            expect(page.locator("#fitSummary")).to_contain_text("Overlay H 1 · sequence 1")
            open_project_menu(page, "observationCard")
            expect(page.locator("#cardDialog")).to_be_visible(timeout=18000)
            caption = page.locator("#cardPreview").get_attribute("alt")
            assert "not in deposited construct" in caption and "Overlay H 1 · sequence 1" in caption
            save_preview(page, "missing.png")

        result = {"sender":run(path, out, False, exercise=sender, observation_exports=True)}
        shutil.copyfile(path.with_suffix(".aisnap"), other.with_suffix(".aisnap"))
        result["recipient"] = run(other, out, False, exercise=recipient, observation_exports=True)
        (out / "pair.json").write_text(json.dumps(result), encoding="utf8")
        return result


if __name__ == "__main__":
    print(verify(Path(sys.argv[1])))
