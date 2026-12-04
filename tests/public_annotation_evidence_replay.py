"""Replay evidence qualifier display with a public, annotated GenBank DNA record."""
import argparse
import hashlib
import json
import tempfile
from pathlib import Path

from Bio import SeqIO
from playwright.sync_api import expect

from desktop_replay import run as run_desktop
from antibody_insight import imports, project


ROOT=Path(__file__).resolve().parents[1]
DEFAULT_SOURCE=ROOT/"tests"/"data"/"NG_046887.1.gb"


def build_project(path,source):
    with source.open("r",encoding="utf-8") as handle:
        record=next(SeqIO.parse(handle,"genbank"))
    packet=imports.parse_file(source)
    if len(packet["records"])!=1 or packet["records"][0]["kind"]!="DNA":
        raise AssertionError("The public reference must import as one annotated DNA record.")
    item=packet["records"][0]
    item.update(candidate="OPSIN-LCR",component="NG_046887.1")
    features=item["features"]
    experiment_indexes=[index for index,feature in enumerate(features)
                        if (feature.get("qualifiers") or {}).get("experiment")]
    recognized_indexes=[index for index,feature in enumerate(features)
                        if any((feature.get("qualifiers") or {}).get(key)
                               for key in ("experiment","experimental","inference","evidence"))]
    if len(record.seq)!=6760 or len(experiment_indexes)!=15 or len(recognized_indexes)!=15:
        raise AssertionError(f"Unexpected NCBI reference record: {len(record.seq)} nt, "
                             f"{len(experiment_indexes)} experimental, {len(recognized_indexes)} evidence features.")
    project.create_project(path)
    project.commit(path,packet)
    component=next(row for row in project.summary(path)["components"]
                   if row["label"]=="NG_046887.1")
    detail=project.component_detail(path,component["id"])
    return component["id"],detail,experiment_indexes[0],record


def exercise_factory(component_id,feature_index,detail,output,reopen):
    expected_count=sum(bool(feature.get("parts")) for feature in detail["features"])

    def exercise(page,_pid):
        if not reopen:
            page.locator(f'.component-row[data-key="{component_id}"] button.part').click()
        expect(page.locator("#sequenceBody .feature-scale")).to_be_visible()
        page.locator("#sequenceZoom").evaluate(
            "element=>{element.value='0';element.dispatchEvent(new Event('input',{bubbles:true}));}")
        badges=page.locator(".feature-scale .feature-evidence")
        expect(badges).to_have_count(expected_count)
        statuses=badges.all_text_contents()
        if statuses.count("Experimental")!=15 or statuses.count("Status unknown")!=2:
            raise AssertionError(f"Unexpected evidence labels: {statuses}")
        if reopen:
            expect(page.locator("#activeContext")).to_contain_text("Experimental")
            assert page.evaluate("view.component")==component_id
            assert page.evaluate("view.featureSelection.feature")==feature_index
            page.screenshot(path=str(output/"reopened-ng-046887-experiment-track.png"))
            return

        bar=page.locator(f'.feature-bar[data-feature="{feature_index}"]')
        expect(bar).to_be_visible()
        tooltip=bar.get_attribute("title") or ""
        for text in ("Source file NG_046887.1.gb","experiment:","ECO:0001131","PMID:1524826"):
            if text not in tooltip:
                raise AssertionError(f"Original evidence provenance is missing {text!r} from {tooltip!r}.")
        bar.click()
        expect(page.locator("#activeContext")).to_contain_text("Experimental")
        assert page.evaluate("view.featureSelection.feature")==feature_index
        page.evaluate("async()=>await save()")
        page.screenshot(path=str(output/"ng-046887-experiment-track.png"))

    return exercise


def verify(output,source=DEFAULT_SOURCE):
    output.mkdir(parents=True,exist_ok=True)
    source=Path(source).resolve()
    raw=source.read_bytes()
    with tempfile.TemporaryDirectory(prefix="antibody-insight-public-feature-") as temp:
        path=Path(temp)/"OPSIN-LCR.ais"
        component_id,detail,feature_index,record=build_project(path,source)
        runs={}
        for reopen in (False,True):
            name="reopen" if reopen else "initial"
            runs[name]=run_desktop(path,output,reopen,exercise=exercise_factory(
                component_id,feature_index,detail,output,reopen),window_size=(1440,920))
        summary={
            "pass":all(result["pass"] for result in runs.values()),
            "fixture":"Public human OPSIN locus control region; not antibody data.",
            "requirement_scope":"R-23 annotated-feature evidence display only; partial evidence for Q20, AC-05, AC-17 and V-02.",
            "source":{"accession":record.id,"description":record.description,
                      "nucleotide_count":len(record.seq),"bytes":len(raw),
                      "sha256":hashlib.sha256(raw).hexdigest(),
                      "url":"https://www.ncbi.nlm.nih.gov/nuccore/NG_046887.1"},
            "features":{"total":len(detail["features"]),"experiment_qualifier":15,
                        "without_recognized_evidence_status":2,
                        "selected_feature_index":feature_index},
            "checks":["15 explicit /experiment features show Experimental",
                      "2 features without a recognized evidence qualifier remain Status unknown",
                      "source filename, original experiment qualifier, ECO code and PMID remain visible",
                      "feature selection and evidence status survive a fresh-process reopen"],
            "runs":runs,
        }
        (output/"public-annotation-evidence-replay.json").write_text(
            json.dumps(summary,indent=2),encoding="utf-8")
        return summary


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("--source",type=Path,default=DEFAULT_SOURCE)
    args=parser.parse_args()
    print(json.dumps(verify(args.output,args.source),ensure_ascii=True))
