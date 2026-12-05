"""Replay restriction-site search, map navigation, and project resume in WebView2."""
import argparse
import hashlib
import json
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect

from desktop_replay import run
from antibody_insight import imports, project
from antibody_insight.restriction_sites import find_restriction_sites


def wait_for_save(page):
    page.wait_for_function("() => !saving", timeout=10000)


def verify(input_path, output, enzyme_name="EcoRI", expected_start=None, expected_cut_after=None,
           executable=None, source_url=None):
    input_path=Path(input_path).resolve()
    output=Path(output).resolve()
    output.mkdir(parents=True,exist_ok=True)
    source_bytes=input_path.read_bytes()
    source_sha256=hashlib.sha256(source_bytes).hexdigest()
    requests=[]
    with tempfile.TemporaryDirectory(prefix="antibody-insight-restriction-replay-") as folder:
        database=Path(folder)/"Restriction map.ais"
        project.create_project(database)
        project.commit(database,imports.parse_file(input_path))
        initial=project.summary(database)
        component=next(row for row in initial["components"] if row["kind"]=="DNA")
        detail=project.component_detail(database,component["id"])
        reference=find_restriction_sites(detail["seq"],enzyme_name,detail.get("topology") or "unknown")
        matching=[site for site in reference["sites"]
                  if expected_start is None or site["start"]==expected_start]
        assert matching,reference
        target=matching[0]
        if expected_cut_after is not None:
            assert expected_cut_after in [cut["cut_after"] for cut in target["cuts"]],target
        observed={}

        def exercise(page,_pid):
            page.on("request",lambda request:requests.append(request.url)
                    if request.url.startswith(("https://","http://")) else None)
            page.locator(f'#tree .part[data-key="{component["id"]}"]').click()
            page.locator("#mapToggle").click()
            expect(page.locator("#mapPanel")).to_be_visible()
            if detail["topology"]=="circular":
                expect(page.locator("#plasmidCircle")).to_be_visible()
            page.locator("#restrictionEnzyme").fill(enzyme_name)
            page.get_by_role("button",name="Find sites").click()
            expect(page.locator("#restrictionStatus")).to_contain_text(
                f"{reference['enzyme']} · {len(reference['sites'])} site")
            page.locator("#restrictionEnzyme").fill("not-an-enzyme")
            page.get_by_role("button",name="Find sites").click()
            expect(page.locator("#restrictionStatus")).to_contain_text("Unknown restriction enzyme")
            expect(page.locator("#restrictionSites")).to_be_disabled()
            page.locator("#restrictionEnzyme").fill(enzyme_name)
            page.get_by_role("button",name="Find sites").click()
            expect(page.locator("#restrictionStatus")).to_contain_text(
                f"{reference['enzyme']} · {len(reference['sites'])} site")
            page.locator("#restrictionSites").select_option("0")
            expect(page.locator("#pos")).to_have_value(str(target["start"]))
            if target["wraps_origin"]:
                assert page.evaluate("view.sequenceRange") is None
            else:
                for position in (target["start"],target["end"]):
                    expect(page.locator(f'#sequenceBody .base[data-base="{position}"]')).to_have_attribute(
                        "data-range-selected","true")
            assert_visible=(page.locator("#plasmidCircle").is_visible() if detail["topology"]=="circular"
                            else page.locator("#linearMap .restriction-track").is_visible())
            assert assert_visible
            observed["selection"]={
                "enzyme":reference["enzyme"],"sequence_range":[target["start"],target["end"]],
                "orientation":target["orientation"],"wraps_origin":target["wraps_origin"],
                "cut_after":[cut["cut_after"] for cut in target["cuts"]],
                "map_canvas_sites":len(reference["sites"]),
            }
            page.locator("#mapPanel").screenshot(path=str(output/"restriction-map-selection.png"))
            page.screenshot(path=str(output/"restriction-map-workspace.png"))
            wait_for_save(page)

        source=run(database,output,False,executable,exercise)
        saved=project.summary(database)["state"]
        assert saved["restrictionEnzymeByComponent"][component["id"]]==enzyme_name,saved
        expected_range=None if target["wraps_origin"] else {
            "component":component["id"],"start":target["start"],"end":target["end"]}
        assert saved.get("sequenceRange")==expected_range,saved
        assert saved["mapOpen"] is True,saved

        def restore(page,_pid):
            page.on("request",lambda request:requests.append(request.url)
                    if request.url.startswith(("https://","http://")) else None)
            expect(page.locator("#restrictionEnzyme")).to_have_value(enzyme_name)
            expect(page.locator("#restrictionStatus")).to_contain_text(
                f"{reference['enzyme']} · {len(reference['sites'])} site",timeout=10000)
            if target["wraps_origin"]:
                expect(page.locator("#pos")).to_have_value(str(target["start"]))
                assert page.evaluate("view.sequenceRange") is None
            else:
                for position in (target["start"],target["end"]):
                    expect(page.locator(f'#sequenceBody .base[data-base="{position}"]')).to_have_attribute(
                        "data-range-selected","true")
            observed["resume"]={"enzyme_restored":True,"sequence_selection_restored":True}
            page.locator("#mapPanel").screenshot(path=str(output/"restriction-map-after-reopen.png"))

        reopened=run(database,output,True,executable,restore)
        external=[url for url in requests if urlsplit(url).hostname not in {"127.0.0.1","localhost","::1"}]
        assert not external,external
        result={
            "source_gui":source,"reopen_gui":reopened,"input":input_path.name,
            "input_sha256":source_sha256,"sequence_length":len(detail["seq"]),
            "topology":detail.get("topology") or "unknown","enzyme":reference["enzyme"],
            "source_url":source_url,"site_count":len(reference["sites"]),
            "external_http_requests":len(external),
            "observations":observed,
        }
        (output/"summary.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
        return result


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--enzyme",default="EcoRI")
    parser.add_argument("--site-start",type=int)
    parser.add_argument("--cut-after",type=int)
    parser.add_argument("--executable",type=Path)
    parser.add_argument("--source-url")
    args=parser.parse_args()
    print(json.dumps(verify(args.input,args.output,args.enzyme,args.site_start,
                            args.cut_after,args.executable,args.source_url),ensure_ascii=True,indent=2))
