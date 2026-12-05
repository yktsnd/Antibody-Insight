"""Offline interoperability check against Biopython's published SnapGene fixtures."""
import argparse
import hashlib
import json
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from openpyxl import Workbook
from playwright.sync_api import expect
from file_replay import choose_file
from desktop_replay import drag_sequence_range, run
from antibody_insight import imports, project
from antibody_insight.properties import estimate_primer_tm


def verify(directory,output,executable=None):
    output=Path(output).resolve()
    output.parent.mkdir(parents=True,exist_ok=True)
    sample=directory/"sample-d.dna"
    packet=imports.parse_file(sample)
    assert packet["sha"]=="9f2b69c06c2a49f23bd41d02672fbd4ee037ce8b575e754be79bac9834130fa3"
    record,=packet["records"]
    # Intervals and arrow attributes checked against the raw source XML.
    expected=[[[500,700,None]],[[50,150,1]],[[701,720,None]],[[721,740,None]]]
    assert [f["parts"] for f in record["features"]]==expected
    assert record["topology"]=="linear" and len(record["sequence"])==1000
    start,end=50,71
    primer_sequence=record["sequence"][start-1:end]
    tm_reference=estimate_primer_tm(primer_sequence)
    expected_tm=tm_reference["tm_c"]
    circles={}
    for name,intervals in [("looped_feature",[(3,10),(1,2)]),("looped_feature_origin",[(1,10)])]:
        p=imports.parse_file(directory/(name+".dna"))
        item,=p["records"]
        assert item["topology"]=="circular"
        assert [tuple(part[:2]) for part in item["features"][0]["parts"]]==intervals
        circles[name]=dict(sha256=p["sha"],ranges=intervals)
    with tempfile.TemporaryDirectory() as tmp:
        db=Path(tmp)/"Format comparison.ais"
        project.create_project(db)
        sheet=Path(tmp)/"Source length.xlsx"
        workbook=Workbook()
        workbook.active.append(imports.OBS_COLUMNS)
        workbook.active.append(["Sample","DNA length",1000,"nt","Computed","","","Published sample D fixture",""])
        workbook.save(sheet)
        web_requests=[]
        tm_evidence={}
        selected_component={}

        def exercise(page,pid):
            page.on("request",lambda request:web_requests.append(request.url)
                    if request.url.startswith(("https://","http://")) else None)
            for path in (sample,sheet):
                page.locator("#import").click()
                page.locator("#chooseFile").click()
                choose_file(pid,path)
                expect(page.locator("#preview")).to_contain_text(path.name)
                if path==sample:
                    page.locator("#preview summary").click()
                    expect(page.locator("#preview")).to_contain_text("500–700 (direction unspecified)")
                    expect(page.locator("#preview")).to_contain_text("50–150 (+)")
                page.locator("#confirm").click()
                expect(page.locator("#importDialog")).not_to_be_visible()
            page.locator("#tree .part").click()
            expect(page.locator("#identity")).to_contain_text("Sample / sample-d")
            page.locator("#metric").select_option(index=0)
            expect(page.locator("#plot .point")).to_have_count(1)
            page.get_by_text("Annotations (4)",exact=True).click()
            page.get_by_role("button",name="FeatureA · promoter",exact=True).click()
            expect(page.locator("#pos")).to_have_value("50")
            drag_sequence_range(page,start,end)
            page.locator("#propertiesToggle").click()
            page.locator("#propertiesScope").select_option("selection")
            expect(page.locator("#propertiesRange")).to_have_text(f"{start}–{end} nt")
            tm=page.locator(".dna-primer-tm")
            expect(tm).to_be_visible()
            tm.locator("summary").click()
            tm.get_by_role("button",name="Calculate Tm").click()
            expect(tm.locator("output")).to_contain_text(f"°C · {len(primer_sequence)} nt")
            tm_text=tm.locator("output").inner_text()
            shown_tm=float(tm_text.split(" °C",1)[0])
            assert shown_tm==round(expected_tm,2),(shown_tm,expected_tm,primer_sequence)
            tm.locator("output").screenshot(path=str(output.parent/"sample-d-primer-tm-value.png"))
            page.wait_for_function("() => !saving",timeout=10000)
            overview=project.summary(db)
            assert len(overview["candidates"])==len(overview["components"])==len(overview["observations"])==1
            selected_component["id"]=overview["components"][0]["id"]
            actual=project.component_detail(db,selected_component["id"])
            assert actual["seq"]==record["sequence"] and actual["hash"]==packet["sha"]
            assert overview["observations"][0]["value"]==len(actual["seq"])
            with project.connection(db) as connection:
                source_bytes=bytes(connection.execute("SELECT bytes FROM source WHERE hash=?",
                                                       (packet["sha"],)).fetchone()[0])
            assert source_bytes==sample.read_bytes()
            page.screenshot(path=str(output.parent/"sample-d-primer-tm-source-gui.png"))
            tm_evidence.update(sequence=primer_sequence,start=start,end=end,length=len(primer_sequence),
                               sodium_mM=50,primer_nM=250,tm_c=shown_tm,
                               method=tm_reference["method"],source_bytes_match=True)

        def restore(page,pid):
            page.on("request",lambda request:web_requests.append(request.url)
                    if request.url.startswith(("https://","http://")) else None)
            expect(page.locator("#identity")).to_contain_text("Sample / sample-d")
            expect(page.locator("#propertiesScope")).to_have_value("selection")
            expect(page.locator("#propertiesRange")).to_have_text(f"{start}–{end} nt")
            expect(page.locator("#pos")).to_have_value(str(end))
            expect(page.locator(f'#sequenceBody .base[data-base="{end}"]')).to_have_attribute(
                "data-range-selected","true")
            tm=page.locator(".dna-primer-tm")
            tm.locator("summary").click()
            tm.get_by_role("button",name="Calculate Tm").click()
            expect(tm.locator("output")).to_contain_text(f"°C · {len(primer_sequence)} nt")
            tm_text=tm.locator("output").inner_text()
            restored_tm=float(tm_text.split(" °C",1)[0])
            assert restored_tm==round(expected_tm,2),(restored_tm,expected_tm,primer_sequence)
            tm.locator("output").screenshot(path=str(output.parent/"sample-d-primer-tm-after-reopen-value.png"))
            page.screenshot(path=str(output.parent/"sample-d-primer-tm-after-reopen.png"))
            tm_evidence["recalculated_after_reopen"]=restored_tm

        result=run(db,output.parent,False,executable,exercise)
        saved=project.summary(db)["state"]
        assert saved["propertiesScope"]=="selection",saved
        assert saved["sequenceRange"]=={"component":selected_component["id"],"start":start,"end":end},saved
        reopened=run(db,output.parent,True,executable,restore)
        external=[url for url in web_requests if urlsplit(url).hostname not in {"127.0.0.1","localhost","::1"}]
        assert not external,external
        result.update(reopened=reopened,source="Biopython 1.88 test files",sha256=packet["sha"],length=1000,
                      sequence_sha256=hashlib.sha256(record["sequence"].encode()).hexdigest(),
                      features=expected,circular=circles,spreadsheet="Independently entered sequence length, no assay",
                      primer_tm=tm_evidence,external_http_requests=len(external),
                      public_parser_fixture=True,research_antibody_data=False)
        output.write_text(json.dumps(result,indent=2),encoding="utf-8")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--executable",type=Path)
    args=parser.parse_args()
    verify(args.directory,args.output,args.executable)
