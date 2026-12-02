"""Verify range properties, residue linkage, and surface geometry in Windows WebView2."""
import argparse
import json
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from Bio import SeqIO
from playwright.sync_api import expect

from desktop_replay import run
from antibody_insight import example, imports, project, structures


def wait_for_js(page, predicate, timeout=10):
    for _ in range(int(timeout * 10)):
        if page.evaluate("() => "+predicate):
            return
        page.wait_for_timeout(100)
    raise AssertionError("Timed out waiting for browser state: "+predicate)


def verify(public, output, executable=None):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        db = root / "Properties.ais"
        project.create_project(db)
        example.populate(db)
        fasta = root / "1IGT-heavy.faa"
        heavy = next(r for r in SeqIO.parse(public / "1IGT.faa", "fasta") if len(r.seq) == 444)
        fasta.write_text(">1IGT heavy\n" + str(heavy.seq) + "\n", encoding="utf-8")
        project.commit(db, imports.parse_file(fasta), [dict(candidate="1IGT", component="Heavy chain")])
        dna = root / "gc-control.fna"
        dna.write_text(">GC control\n" + "G"*10 + "N" + "A"*14 + "\n", encoding="utf-8")
        project.commit(db, imports.parse_file(dna, "DNA"), [dict(candidate="Control", component="GC control")])
        component = next(row["id"] for row in project.summary(db)["components"] if row["label"] == "Heavy chain")
        sequence=project.component_detail(db,component)["seq"]
        position_track_key=project.position_track_key("GUI replay track","fixture units",
            "Synthetic fixture; not an experimental measurement","Local GUI replay")
        track_content=("position\tsymbol\tmetric\tvalue\tunit\tconditions\tsource\n"
                       f"52\t{sequence[51]}\tGUI replay track\t\tfixture units\tSynthetic fixture; not an experimental measurement\tLocal GUI replay\n"
                       f"53\t{sequence[52]}\tGUI replay track\t1.25\tfixture units\tSynthetic fixture; not an experimental measurement\tLocal GUI replay\n"
                       f"54\t{sequence[53]}\tGUI replay track\t-0.5\tfixture units\tSynthetic fixture; not an experimental measurement\tLocal GUI replay\n")
        packet = structures.preview(public / "1IGT.cif", project.component_detail(db, component))
        structures.save(db, packet, "D", "Experimental")
        structures.save(db, packet, "B", "Experimental")
        comparison_id = project.component_detail(db, component)["structures"][1]["id"]
        web_requests = []
        surface_evidence = {}
        structure_track_colors = {}

        def exercise(page, _pid):
            page.on("request", lambda request: web_requests.append(request.url) if request.url.startswith(("https:", "http:")) else None)
            expect(page.locator("#coordinate")).to_contain_text("Chain A", timeout=20000)
            page.locator("#propertiesToggle").click()
            expect(page.locator(".property-values")).to_contain_text("220.29 Da")
            expect(page.locator(".property-values")).to_contain_text("5.27")
            page.locator('.property-track [data-source-position="2"]').click()
            expect(page.locator("#propertyReadout")).to_contain_text("2 A · 1.8")
            expect(page.locator("#coordinate")).to_have_text("Chain A · 10A · sequence 2")
            page.get_by_role("button", name="GC control", exact=False).click()
            expect(page.locator(".property-values")).to_contain_text("41.7%")
            expect(page.locator(".property-values")).to_contain_text("24/25")
            expect(page.locator("#propertyReadout")).to_contain_text("1 G · 100.0% · 10/10")

            page.locator(f'#tree .part[data-key="{component}"]').click()
            expect(page.locator("#coordinate")).to_contain_text("Chain D", timeout=20000)
            page.locator("#pos").fill("53")
            page.locator("#pos").press("Enter")
            page.locator("#propertiesScope").select_option("visible")
            expect(page.locator("#propertiesRange")).to_have_text("1–96 aa")
            expect(page.locator(".property-values")).to_contain_text("96/96")
            expect(page.locator("#propertyReadout")).to_contain_text("53 N · -3.5")
            expect(page.locator("#coordinate")).to_have_text("Chain D · 52A · sequence 53")
            page.locator("#structureColor").select_option("hydropathy")
            expect(page.locator("#structurePalette")).to_contain_text("Gray unassigned")
            page.locator("#style").select_option("Surface")
            expect(page.locator("#surfaceScope")).to_have_text("Van der Waals surface · chain D", timeout=30000)
            mapped_surface=page.evaluate("""()=>{
              const job=surfaceJobs.get(fixedModel);
              const surface=viewer.getSurface(job.id);
              const color=surface.style.colorfunc;
              const asn=fixedModel.selectedAtoms({chain:"D",resi:52,icode:"A",atom:"CA"})[0];
              return {
                geometry:Array.from(surface).flatMap(mesh=>mesh.geo.geometryGroups.map(group=>group.vertices)),
                complete:surface.every(mesh=>mesh.done), residue:asn.resn, insertion:asn.icode,
                assigned:color(asn), outside:color({...asn,chain:"A"})
              };
            }""")
            assert mapped_surface["complete"] and sum(mapped_surface["geometry"])>0, mapped_surface
            assert (mapped_surface["residue"], mapped_surface["insertion"]) == ("ASN", "A"), mapped_surface
            assert (mapped_surface["assigned"], mapped_surface["outside"]) == ("#79b3d5", "#aebbbb"), mapped_surface
            surface_evidence.update(vertices=sum(mapped_surface["geometry"]), color=mapped_surface["assigned"])
            page.locator('.property-track [data-source-position="54"]').click()
            expect(page.locator("#coordinate")).to_have_text("Chain D · 53 · sequence 54")
            page.locator('.property-track [data-source-position="53"]').click()
            expect(page.locator("#coordinate")).to_have_text("Chain D · 52A · sequence 53")
            page.locator("#importPositionMetrics").click()
            expect(page.locator("#importDialog")).to_be_visible()
            page.locator("#manualEntry > summary").click()
            page.locator("#measurementText").fill(track_content)
            page.get_by_role("button",name="Review position track").click()
            expect(page.locator("#preview")).to_contain_text("1IGT / Heavy chain · AA · 444 positions")
            expect(page.locator("#preview")).to_contain_text("Synthetic fixture; not an experimental measurement")
            expect(page.locator("#preview")).to_contain_text("Missing")
            page.screenshot(path=str(output.with_name("position-track-preview.png")))
            page.locator("#confirm").click()
            expect(page.locator("#importDialog")).to_be_hidden()
            expect(page.locator("#positionMetric option")).to_have_count(2)
            page.locator("#positionMetric").select_option(value=position_track_key)
            expect(page.locator("#propertyReadout")).to_contain_text("GUI replay track · Imported position track · 53 N · 1.25 fixture units")
            page.locator('.property-track [data-source-position="52"]').click()
            expect(page.locator("#propertyReadout")).to_contain_text("52 "+sequence[51]+" · No value recorded")
            page.locator('.property-track [data-source-position="53"]').click()
            expect(page.locator("#coordinate")).to_have_text("Chain D · 52A · sequence 53")
            expect(page.locator("#propertyReadout")).to_contain_text("1.25 fixture units")
            wait_for_js(page,'!document.querySelector(\'#structureColor option[value="positionMetric"]\').hidden')
            page.locator("#structureColor").select_option("positionMetric")
            expect(page.locator("#structurePalette")).to_contain_text("GUI replay track · -0.5–1.25 fixture units · Gray missing/unmapped")
            for _ in range(300):
                surface_ready=page.evaluate("()=>surfaceJobs.get(fixedModel)?.colorMode==='positionMetric' && surfaceJobs.get(fixedModel)?.ready")
                if surface_ready:
                    break
                page.wait_for_timeout(100)
            assert surface_ready,page.evaluate("()=>({surface:surfaceJobs.get(fixedModel),mode:view.structureColor})")
            track_colors=page.evaluate("""()=>{
              const positions=[52,53,54];
              const trackColor=structurePositionMetricColor(coordinates,activeStructurePositionMetric);
              const surfaceColor=viewer.getSurface(surfaceJobs.get(fixedModel).id).style.colorfunc;
              const mapped=positions.map(position=>{
                const [resi,icode]=coordinates.mapping[position-1];
                const atom=fixedModel.selectedAtoms({chain:coordinates.chain,resi,icode:icode||" ",atom:"CA"})[0];
                return {position,authorResidue:String(resi)+(icode||"").trim(),
                  sequenceColor:trackColor(atom),surfaceColor:surfaceColor(atom)};
              });
              return {mapped,unassigned:trackColor({chain:"A",resi:52,icode:" ",hetflag:false})};
            }""")
            assert [(row["position"],row["sequenceColor"],row["surfaceColor"]) for row in track_colors["mapped"]]==[
                (52,"#aebbbb","#aebbbb"),(53,"#d88f4e","#d88f4e"),(54,"#76aec3","#76aec3")],track_colors
            assert track_colors["unassigned"]=="#aebbbb",track_colors
            structure_track_colors.update(track_colors)
            camera_before_focus=page.evaluate("viewer.getView()")
            page.locator("#focusResidue").click()
            camera_after_focus=page.evaluate("viewer.getView()")
            assert camera_after_focus!=camera_before_focus,{"before":camera_before_focus,"after":camera_after_focus}
            page.screenshot(path=str(output.with_name("position-track-structure-color.png")))
            page.screenshot(path=str(output.with_name("position-track-linked.png")))
            page.screenshot(path=str(output.with_suffix(".png")))
            page.locator("#movingModel").select_option(json.dumps([component, comparison_id], separators=(",", ":")))
            expect(page.locator("#surfaceScope")).to_have_text("Van der Waals surface · chain D / chain B", timeout=30000)
            expect(page.locator("#fitSummary")).to_contain_text("Overlay B 52A")
            page.locator("#structureLayout").select_option("parallel")
            expect(page.locator("#overlayMolecule canvas")).to_be_visible()
            expect(page.locator("#surfaceScope")).to_have_text("Van der Waals surface · chain D / chain B", timeout=30000)
            assert page.evaluate("""()=>{
              const job=surfaceJobs.get(movingModel);
              return job.holder===parallelViewer && job.ready && job.holder.getSurface(job.id).length>0;
            }""")
            page.locator("#movingModel").select_option("")
            expect(page.locator("#surfaceScope")).to_have_text("Van der Waals surface · chain D", timeout=30000)
            assert page.evaluate("surfaceJobs.size") == 1
            page.get_by_role("button", name="GC control", exact=False).click()
            expect(page.locator("#structureColor")).to_be_disabled()
            assert page.evaluate("surfaceJobs.size") == 0
            page.locator(f'#tree .part[data-key="{component}"]').click()
            page.locator("#pos").fill("53")
            page.locator("#pos").press("Enter")
            expect(page.locator("#surfaceScope")).to_contain_text("chain D", timeout=30000)
            expect(page.locator("#positionMetric option")).to_have_count(2)
            page.locator("#positionMetric").select_option(value=position_track_key)
            expect(page.locator("#propertyReadout")).to_contain_text("GUI replay track · Imported position track · 53 N · 1.25 fixture units")
            page.locator("#structureColor").select_option("positionMetric")
            wait_for_js(page,"!saving")
            page.locator("#propertiesToggle").click()
            expect(page.locator("#propertiesPanel")).to_be_hidden()
            wait_for_js(page,"!saving")
            saved_view=project.summary(db)["state"]
            assert saved_view.get("positionMetric")==position_track_key,saved_view
            assert saved_view.get("structureColor")=="positionMetric" and not saved_view.get("propertiesOpen"),saved_view

        def restore(page, _pid):
            expect(page.locator("#propertiesPanel")).to_be_hidden()
            for _ in range(200):
                restored_state=page.evaluate("""()=>({color:document.querySelector('#structureColor').value,
                  view:{component:view?.component,positionMetric:view?.positionMetric,structureColor:view?.structureColor},
                  detail:detail&&{id:detail.id,kind:detail.kind,length:detail.seq.length},
                  active:activeStructurePositionMetric&&{component:activeStructurePositionMetric.component,
                    key:activeStructurePositionMetric.key,count:activeStructurePositionMetric.values.length},
                  request:Boolean(structurePositionMetricRequest),optionHidden:document.querySelector('#structureColor option[value="positionMetric"]').hidden,
                  status:document.querySelector('#status').textContent})""")
                if restored_state["color"]=="positionMetric":
                    break
                page.wait_for_timeout(100)
            if restored_state["color"]!="positionMetric":
                restored_state["api"]=page.evaluate("""async()=>{
                  const result=await pywebview.api.position_metrics(project.session,detail.id,1,detail.seq.length,view.positionMetric);
                  return {selected:result.selected,tracks:result.tracks.map(track=>({key:track.key,metric:track.metric})),values:result.values.length};
                }""")
            assert restored_state["color"]=="positionMetric",restored_state
            expect(page.locator("#structurePalette")).to_contain_text("GUI replay track · -0.5–1.25 fixture units · Gray missing/unmapped",timeout=20000)
            wait_for_js(page,"surfaceJobs.get(fixedModel)?.colorMode==='positionMetric' && surfaceJobs.get(fixedModel)?.ready",timeout=30)
            restored_color=page.evaluate("""()=>{
              const [resi,icode]=coordinates.mapping[52];
              const atom=fixedModel.selectedAtoms({chain:coordinates.chain,resi,icode:icode||" ",atom:"CA"})[0];
              return viewer.getSurface(surfaceJobs.get(fixedModel).id).style.colorfunc(atom);
            }""")
            assert restored_color=="#d88f4e",restored_color
            page.locator("#propertiesToggle").click()
            expect(page.locator("#propertiesScope")).to_have_value("visible", timeout=20000)
            expect(page.locator("#positionMetric")).to_have_value(position_track_key, timeout=20000)
            expect(page.locator("#propertyReadout")).to_contain_text("GUI replay track · Imported position track · 53 N · 1.25 fixture units")
            expect(page.locator("#style")).to_have_value("Surface")
            expect(page.locator("#surfaceScope")).to_have_text("Van der Waals surface · chain D", timeout=30000)

        evidence = dict(
            gui=run(db, output.parent, False, executable, exercise),
            restored=run(db, output.parent, True, executable, restore),
            example_mass_da=220.29, gc_control_known=24, gc_control_fraction="10/24",
            public_structure="1IGT", sequence_position=53, author_residue="D 52A", residue="ASN",
            kyte_doolittle=-3.5, surface="VDW, mapped chain, nonempty geometry and assigned atom colors",
            surface_evidence=surface_evidence, overlay_surface=True, parallel_surface=True,
            http_requests_during_exercise=len(web_requests),
        )
        external_requests=[url for url in web_requests if urlsplit(url).hostname not in {"127.0.0.1","localhost","::1"}]
        assert not external_requests,external_requests
        evidence["external_network_requests_during_exercise"]=len(external_requests)
        with project.connection(db) as database:
            saved_track=project.position_metrics(database,component,52,54,position_track_key)
            source_hash=database.execute("SELECT hash FROM position_metric WHERE component=? LIMIT 1",(component,)).fetchone()[0]
            source_bytes=database.execute("SELECT bytes FROM source WHERE hash=?",(source_hash,)).fetchone()[0]
        assert [row["value"] for row in saved_track["values"]]==[None,1.25,-0.5]
        assert source_bytes==track_content.encode("utf-8")
        evidence.update(imported_position_track={
            "metric":"GUI replay track","target_component":component,"positions":[52,53,54],
            "selected_position":53,"mapped_author_residue":"D 52A","missing_position":52,
            "selected_value":1.25,"source_hash":source_hash,"source_bytes_match":True,
            "restored_selection_after_restart":True,
        })
        evidence["structure_track_colors"]=structure_track_colors
        output.write_text(json.dumps(evidence, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("public", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.public, args.output, args.executable)
