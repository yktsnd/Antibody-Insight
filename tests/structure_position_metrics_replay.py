"""Replay structure-bound residue metrics in the Windows WebView2 workbench."""
import argparse
import csv
import hashlib
import io
import json
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
sys.path.insert(0,str(ROOT/"tests"))

from antibody_insight import project,structures
from desktop_replay import run
from snaggr_public_replay import chains_from_cif


def wait_for_js(page,predicate,timeout=20):
    for _ in range(int(timeout*10)):
        if page.evaluate("()=>"+predicate):
            return
        page.wait_for_timeout(100)
    raise AssertionError("Timed out waiting for browser state: "+predicate)


def verify(public,output,executable=None,metrics_path=None):
    cif_path=public/"6MXR.cif"
    raw=cif_path.read_bytes()
    chain=chains_from_cif(raw,cif_path.name)["H"]
    sequence=chain["sequence"]
    web_requests=[]
    with tempfile.TemporaryDirectory() as tmp:
        db=Path(tmp)/"StructurePositionMetrics.ais"
        project.create_project(db)
        sequence_raw=(">bH1 public heavy chain\n"+sequence+"\n").encode("ascii")
        packet={"mode":"sequence","records":[dict(candidate="bH1 public",component="Heavy chain",kind="AA",
            sequence=sequence,features=[],topology=None)],"filename":"6MXR-chain-H.faa",
            "sha":hashlib.sha256(sequence_raw).hexdigest(),"raw":sequence_raw}
        component=project.commit(db,packet)[0]
        coordinate_packet=structures.preview(cif_path,project.component_detail(db,component))
        if coordinate_packet["mappings"].get("H") is None:
            raise AssertionError("6MXR author chain H did not map exactly to the deposited sequence.")
        structures.save(db,coordinate_packet,"H","Experimental")
        structures.save(db,coordinate_packet,"H","Reference")
        structures_for_component=project.component_detail(db,component)["structures"]
        structure_id=structures_for_component[0]["id"]
        other_structure_id=structures_for_component[1]["id"]
        mapping=coordinate_packet["mappings"]["H"]
        insertion_position=next((i for i,key in enumerate(mapping,1) if key and key[1]),None)
        if insertion_position is None:
            raise AssertionError("The public test structure has no insertion-coded author residue.")
        second_position=next((i for i in range(insertion_position+1,len(mapping)+1) if mapping[i-1]),None)
        if second_position is None:
            raise AssertionError("The public test structure has no following mapped residue.")
        first_key=mapping[insertion_position-1]
        second_key=mapping[second_position-1]
        metric="Structure-linked fixture"
        unit="fixture score"
        conditions="Synthetic fixture; not an experimental or published prediction"
        source="Local GUI replay"
        if metrics_path:
            content=Path(metrics_path).read_text(encoding="utf-8")
            rows=list(csv.DictReader(io.StringIO(content),delimiter="\t"))
            assert rows, "The external metric input is empty."
            first_row=next(row for row in rows if row["chain"]=="H"
                and int(row["residue_number"])==first_key[0]
                and ("" if row["insertion_code"]=="." else row["insertion_code"])==first_key[1])
            second_row=next(row for row in rows if row["chain"]=="H"
                and int(row["residue_number"])==second_key[0]
                and ("" if row["insertion_code"]=="." else row["insertion_code"])==second_key[1])
            assert all(row["metric"]==first_row["metric"] and row["unit"]==first_row["unit"]
                       and row["conditions"]==first_row["conditions"] and row["source"]==first_row["source"]
                       for row in rows)
            metric,unit,conditions,source=(first_row["metric"],first_row["unit"],
                first_row["conditions"],first_row["source"])
            first_value,second_value=float(first_row["value"]),float(second_row["value"])
            expected_rows=len(rows)
        else:
            content=("chain\tresidue_number\tinsertion_code\tsymbol\tmetric\tvalue\tunit\tconditions\tsource\n"
                f"H\t{first_key[0]}\t{first_key[1]}\t{sequence[insertion_position-1]}\t{metric}\t0.25\t{unit}\t{conditions}\t{source}\n"
                f"H\t{second_key[0]}\t{second_key[1] or '.'}\t{sequence[second_position-1]}\t{metric}\t0.75\t{unit}\t{conditions}\t{source}\n")
            first_value,second_value,expected_rows=0.25,0.75,2
        track_key=project.position_track_key(metric,unit,conditions,source,structure_id)
        coordinate_hash=hashlib.sha256(raw).hexdigest()
        boundary_evidence={}
        parsed_rows=list(csv.DictReader(io.StringIO(content),delimiter="\t"))
        insertion_row=next(row for row in parsed_rows if row["chain"]=="H"
            and int(row["residue_number"])==first_key[0]
            and ("" if row["insertion_code"]=="." else row["insertion_code"])==first_key[1])
        wrong_insertion_rows=[row for row in parsed_rows if not (
            row["chain"]=="H" and int(row["residue_number"])==first_key[0]
            and row["insertion_code"] in {".",first_key[1]})]
        wrong_insertion_rows.append({**insertion_row,"insertion_code":"."})
        wrong_insertion_stream=io.StringIO()
        wrong_insertion_writer=csv.DictWriter(wrong_insertion_stream,
            fieldnames=parsed_rows[0].keys(),delimiter="\t",lineterminator="\n")
        wrong_insertion_writer.writeheader()
        wrong_insertion_writer.writerows(wrong_insertion_rows)
        wrong_insertion_content=wrong_insertion_stream.getvalue()

        def exercise(page,_pid):
            page.on("request",lambda request:web_requests.append(request.url)
                    if request.url.startswith(("https:","http:")) else None)
            page.locator(f'#tree .part[data-key="{component}"]').click()
            page.locator("#model").select_option(value=structure_id)
            expect(page.locator("#coordinate")).to_contain_text("Chain H",timeout=30000)
            incorrect_symbol="A" if sequence[insertion_position-1]!="A" else "C"
            boundary_errors=page.evaluate("""async inputs=>{
              const errors={};
              for(const [name,text] of Object.entries(inputs)){
                try{await pywebview.api.preview_structure_position_metrics(project.session,view.component,view.model,text);errors[name]="accepted";}
                catch(error){errors[name]=error.message||String(error);}
              }
              return errors;
            }""",{
                "wrong_chain":content.replace("\nH\t","\nX\t",1),
                "unmapped_author_residue":content.replace(f"H\t{first_key[0]}\t", "H\t99999\t",1),
                "wrong_residue_symbol":content.replace(f"\t{sequence[insertion_position-1]}\t{metric}\t",
                    f"\t{incorrect_symbol}\t{metric}\t",1),
                "wrong_insertion_code":wrong_insertion_content,
            })
            assert "author chain does not match" in boundary_errors["wrong_chain"],boundary_errors
            assert "unmapped or absent" in boundary_errors["unmapped_author_residue"],boundary_errors
            assert "residue symbol does not match" in boundary_errors["wrong_residue_symbol"],boundary_errors
            assert "residue symbol does not match" in boundary_errors["wrong_insertion_code"],boundary_errors
            boundary_evidence.update(boundary_errors)
            page.locator("#propertiesToggle").click()
            expect(page.locator("#importStructurePositionMetrics")).to_be_enabled()
            page.locator("#importStructurePositionMetrics").click()
            expect(page.locator("#inputKind")).to_have_value("Structure position metrics")
            page.locator("#manualEntry > summary").click()
            page.locator("#measurementText").fill(content)
            page.get_by_role("button",name="Review position track").click()
            expect(page.locator("#preview")).to_contain_text("Selected structure · 6MXR.cif · chain H")
            expect(page.locator("#preview")).to_contain_text(coordinate_hash)
            table=page.locator("#preview table").last
            expect(table.locator("tr").nth(1).locator("td").nth(3)).to_have_text(first_key[1])
            expect(table.locator("tr").nth(1).locator("td").nth(4)).to_have_text(str(insertion_position))
            expect(page.locator("#preview")).to_contain_text(conditions)
            page.screenshot(path=str(output.with_name("structure-position-preview.png")))
            page.locator("#confirm").click()
            expect(page.locator(f'#positionMetric option[value="{track_key}"]')).to_have_count(1,timeout=20000)
            page.locator("#positionMetric").select_option(value=track_key)
            page.locator("#pos").fill(str(insertion_position))
            page.locator("#pos").press("Enter")
            page.locator(f'.property-track [data-source-position="{insertion_position}"]').click()
            expect(page.locator("#propertyReadout")).to_contain_text(
                f"{metric} · Structure position track · {insertion_position} {sequence[insertion_position-1]} · {first_value:g} {unit}")
            page.locator("#structureColor").select_option("positionMetric")
            expect(page.locator("#structurePalette")).to_contain_text("6MXR.cif · chain H",timeout=20000)
            color=page.evaluate("""()=>{
              const key=coordinates.mapping[view.position-1];
              const atom=fixedModel.selectedAtoms({chain:coordinates.chain,resi:key[0],icode:key[1]||" ",atom:"CA"})[0];
              return {structureId:activeStructurePositionMetric.structureId,
                author:[key[0],key[1]],color:structurePositionMetricColor(coordinates,activeStructurePositionMetric)(atom)};
            }""")
            assert color["structureId"]==structure_id and color["author"]==first_key,color
            assert isinstance(color["color"],str) and color["color"].startswith("#"),color
            page.screenshot(path=str(output.with_name("structure-position-linked.png")))
            page.locator("#style").select_option("Cartoon")
            page.locator("#fit").click()
            page.wait_for_timeout(250)
            page.screenshot(path=str(output.with_name("structure-position-fit.png")))
            page.locator("#focusResidue").click()
            page.wait_for_timeout(250)
            page.screenshot(path=str(output.with_name("structure-position-focused.png")))

            page.locator("#model").select_option(value=other_structure_id)
            expect(page.locator("#coordinate")).to_contain_text("Chain H",timeout=30000)
            wait_for_js(page,"view.positionMetric==='' && view.structureColor==='default'")
            assert page.locator(f'#positionMetric option[value="{track_key}"]').count()==0
            page.locator("#model").select_option(value=structure_id)
            expect(page.locator(f'#positionMetric option[value="{track_key}"]')).to_have_count(1,timeout=20000)
            page.locator("#positionMetric").select_option(value=track_key)
            page.locator("#structureColor").select_option("positionMetric")
            wait_for_js(page,"!saving")
            page.locator("#propertiesToggle").click()
            wait_for_js(page,"!saving")

        def restore(page,_pid):
            expect(page.locator("#model")).to_have_value(structure_id,timeout=30000)
            expect(page.locator("#coordinate")).to_contain_text("Chain H",timeout=30000)
            wait_for_js(page,"document.querySelector('#structureColor').value==='positionMetric' && !saving")
            page.locator("#propertiesToggle").click()
            expect(page.locator("#positionMetric")).to_have_value(track_key,timeout=20000)
            expect(page.locator("#propertyReadout")).to_contain_text(
                f"{metric} · Structure position track · {insertion_position} {sequence[insertion_position-1]} · {first_value:g} {unit}")
            expect(page.locator("#structurePalette")).to_contain_text("6MXR.cif · chain H",timeout=20000)

        first=run(db,output.parent,False,executable,exercise)
        second=run(db,output.parent,True,executable,restore)
        with project.connection(db) as database:
            stored=project.position_metrics(database,component,insertion_position,second_position,track_key,structure_id)
            other=project.position_metrics(database,component,insertion_position,second_position,track_key,other_structure_id)
            row=database.execute("SELECT hash FROM structure_position_metric WHERE structure_id=? LIMIT 1",
                                 (structure_id,)).fetchone()
            source_bytes=database.execute("SELECT bytes FROM source WHERE hash=?",(row["hash"],)).fetchone()[0]
        assert [value["value"] for value in stored["values"]]==[first_value,second_value]
        assert [value["position"] for value in stored["values"]]==[insertion_position,second_position]
        assert stored["values"][0]["insertion_code"]==first_key[1]
        assert other["selected"] is None and other["tracks"]==[]
        assert source_bytes==content.encode("utf-8")
        with project.connection(db) as database:
            imported_rows=database.execute("SELECT COUNT(*) FROM structure_position_metric WHERE structure_id=?",
                                           (structure_id,)).fetchone()[0]
        assert imported_rows==expected_rows,(imported_rows,expected_rows)
        external=[url for url in web_requests if urlsplit(url).hostname not in {"127.0.0.1","localhost","::1"}]
        assert not external,external
        output.write_text(json.dumps({"source_gui":first,"reopen_gui":second,"coordinate_file":cif_path.name,
            "coordinate_sha256":coordinate_hash,"sequence_length":len(sequence),"structure_id":structure_id,
            "other_structure_id":other_structure_id,"author_chain":"H","author_residue":first_key,
            "sequence_position":insertion_position,"residue":sequence[insertion_position-1],
            "metric":metric,"metric_unit":unit,"metric_row_count":imported_rows,
            "metric_input_sha256":hashlib.sha256(content.encode("utf-8")).hexdigest(),
            "real_external_output":bool(metrics_path),"synthetic_fixture":not bool(metrics_path),
            "individual_metric_values_in_evidence":False,"structure_specific_scope":True,
            "boundary_errors":boundary_evidence,"wrong_chain_and_residue_rejected":True,
            "other_structure_track_hidden":True,"source_bytes_match":True,"external_network_requests":external},
            indent=2),encoding="utf-8")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("public",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--executable",type=Path)
    parser.add_argument("--metrics-file",type=Path)
    args=parser.parse_args()
    verify(args.public,args.output,args.executable,args.metrics_file)
