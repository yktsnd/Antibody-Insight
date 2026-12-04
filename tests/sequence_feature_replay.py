"""Exercise annotated protein feature selection against mapped structure residues."""
import argparse
import hashlib
import json
import tempfile
import zipfile
from pathlib import Path

from Bio import SeqIO
from Bio.Seq import Seq
from Bio.SeqFeature import CompoundLocation, FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord
from playwright.sync_api import expect

from desktop_replay import run as run_desktop
from antibody_insight import imports, project, structures


ROOT=Path(__file__).resolve().parents[1]


def distribution_check(executable):
    executable=Path(executable).resolve()
    archive=executable.parent.parent/"AntibodyInsight-Windows-x64.zip"
    comparisons={}
    with zipfile.ZipFile(archive) as bundle:
        bad=bundle.testzip()
        if bad is not None:
            raise AssertionError(f"Corrupt ZIP member: {bad}")
        names=bundle.namelist()
        for filename in ("index.html","workbench.js","workspace.js","workspace.css","screen.css"):
            entry="AntibodyInsight/_internal/antibody_insight/ui/"+filename
            matches=[name for name in names if name==entry]
            if len(matches)!=1:
                raise AssertionError(f"Expected exactly one packaged UI resource: {entry}")
            source=hashlib.sha256((ROOT/"antibody_insight/ui"/filename).read_bytes()).hexdigest()
            packaged=hashlib.sha256(bundle.read(entry)).hexdigest()
            if source!=packaged:
                raise AssertionError(f"Source and packaged {filename} differ.")
            comparisons[filename]={"entry":entry,"sha256":source,"matches":True}
        exe_entry="AntibodyInsight/AntibodyInsight.exe"
        if bundle.read(exe_entry)!=executable.read_bytes():
            raise AssertionError("ZIP executable does not match the launched executable.")
        return {
            "zip_entries":len(names),"zip_testzip":bad,
            "zip_sha256":hashlib.sha256(archive.read_bytes()).hexdigest(),
            "zip_bytes":archive.stat().st_size,
            "executable_sha256":hashlib.sha256(executable.read_bytes()).hexdigest(),
            "executable_bytes":executable.stat().st_size,"ui_resource_comparisons":comparisons,
        }


def annotated_source(path):
    record=SeqRecord(Seq("MA"),id="SYNTHETIC.1",name="SYNTHETIC",
                     description="Synthetic protein position-feature fixture")
    record.annotations.update({"molecule_type":"protein","data_file_division":"SYN",
                               "date":"01-JAN-2020","organism":"Synthetic fixture"})
    record.features=[
        SeqFeature(FeatureLocation(1,2),type="Site",qualifiers={
            "label":["Synthetic PTM site"],"note":["Synthetic GUI fixture only"]}),
        SeqFeature(CompoundLocation([FeatureLocation(0,1),FeatureLocation(1,2)],operator="join"),
                   type="Region",qualifiers={"label":["Synthetic split annotation"]}),
        SeqFeature(FeatureLocation(0,2),type="Region",qualifiers={"label":["Synthetic domain"]}),
    ]
    SeqIO.write(record,path,"genbank")


def build_project(path):
    project.create_project(path)
    source=path.parent/"annotated-protein.gb"
    annotated_source(source)
    packet=imports.parse_file(source)
    packet["records"][0].update(candidate="Synthetic annotations",component="Annotated protein")
    project.commit(path,packet)
    component=next(row for row in project.summary(path)["components"] if row["label"]=="Annotated protein")
    detail=project.component_detail(path,component["id"])
    coordinates=structures.preview(ROOT/"examples"/"synthetic-peptide.pdb",detail)
    if coordinates["mappings"]!={"A":[[10,""],[10,"A"]]}:
        raise AssertionError(f"Unexpected coordinate mapping: {coordinates['mappings']}")
    structures.save(path,coordinates,"A","Unknown")
    return detail["id"]


def selected_atoms(page,sequence_positions):
    return page.evaluate("""positions => {
      const selectors=positions.map(index=>coordinates.mapping[index-1]).filter(Boolean).map(position=>({
        chain:coordinates.chain,resi:position[0],icode:position[1]||" ",hetflag:false
      }));
      const atoms=fixedModel.selectedAtoms({or:selectors});
      return [...new Set(atoms.map(atom=>String(atom.resi)+(atom.icode||"").trim()))];
    }""",sequence_positions)


def exercise_factory(component_id, output, reopen):
    def exercise(page,_pid):
        if reopen:
            expect(page.locator("#identity")).to_contain_text("Annotated protein")
            expect(page.locator("#coordinate")).to_contain_text("Range 1–2 · 2/2 positions with coordinates")
            assert page.evaluate("view.sequenceRange") == {
                "component":component_id,"start":1,"end":2,
            }
            expect(page.locator('#sequenceBody .base[data-base="1"]')).to_have_attribute(
                "data-range-selected","true")
            expect(page.locator('#sequenceBody .base[data-base="2"]')).to_have_attribute(
                "data-range-selected","true")
            expect(page.locator("#activeContext")).to_contain_text("Synthetic domain")
            assert selected_atoms(page,[1,2])==["10","10A"]
            page.screenshot(path=str(output/"reopened-feature-range.png"))
            return

        page.locator(f'.component-row[data-key="{component_id}"] button.part').click()
        expect(page.locator("#identity")).to_contain_text("Annotated protein")
        page.locator("#sequenceZoom").evaluate("""element=>{
          element.value="1000";
          element.dispatchEvent(new Event("input",{bubbles:true}));
        }""")
        expect(page.locator("#sequenceBody .base")).to_have_count(1)
        expect(page.locator("#sequenceBody .feature-scale")).to_be_visible()
        page.locator("#pos").fill("2")
        page.locator("#pos").press("Enter")

        site=page.locator('.feature-bar[data-feature="0"][data-low="2"]')
        expect(site).to_be_visible()
        title=site.get_attribute("title") or ""
        assert "Source file annotated-protein.gb" in title and "note: Synthetic GUI fixture only" in title,title
        site.click()
        expect(page.locator("#activeContext")).to_contain_text("Synthetic PTM site")
        expect(page.locator("#coordinate")).to_contain_text("10A · sequence 2")
        assert page.evaluate("view.sequenceRange") is None
        assert selected_atoms(page,[2])==["10A"]
        page.screenshot(path=str(output/"single-residue-feature-to-structure.png"))

        domain=page.locator('.feature-bar[data-feature="2"][data-low="1"]')
        domain.click()
        expect(page.locator("#coordinate")).to_contain_text("Range 1–2 · 2/2 positions with coordinates")
        assert page.evaluate("view.sequenceRange") == {"component":component_id,"start":1,"end":2}
        expect(page.locator("#activeContext")).to_contain_text("Synthetic domain")
        assert selected_atoms(page,[1,2])==["10","10A"]
        page.screenshot(path=str(output/"feature-range-to-structure.png"))

        # A click on the second joined part selects only its source interval.
        joined_part=page.locator('.feature-bar[data-feature="1"][data-low="2"]')
        joined_part.click()
        assert page.evaluate("view.sequenceRange") is None
        assert page.evaluate("view.position")==2
        expect(page.locator("#coordinate")).to_contain_text("10A · sequence 2")
        expect(page.locator("#activeContext")).to_contain_text("Synthetic split annotation")
        assert selected_atoms(page,[2])==["10A"]

        domain=page.locator('.feature-bar[data-feature="2"][data-low="1"]')
        domain.click()
        assert page.evaluate("view.sequenceRange") == {"component":component_id,"start":1,"end":2}
        page.evaluate("async()=>await save()")
        page.screenshot(path=str(output/"saved-feature-range.png"))
    return exercise


def verify(output,executable=None):
    output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-feature-track-") as tmp:
        path=Path(tmp)/"Synthetic annotation project.ais"
        component_id=build_project(path)
        runs={}
        for app,application in (("source",None),("package",executable)):
            if app=="package" and application is None:
                continue
            runs[app]={}
            for reopen in (False,True):
                name="reopen" if reopen else "initial"
                result=run_desktop(path,output,reopen,application,
                    exercise_factory(component_id,output,reopen),(1440,920))
                runs[app][name]=result
        summary={
            "pass":all(run["pass"] for app in runs.values() for run in app.values()),
            "fixture":"Synthetic two-residue protein and invented coordinates; not scientific evidence",
            "source_features":[
                {"type":"Site","label":"Synthetic PTM site","part":[2,2]},
                {"type":"Region","label":"Synthetic split annotation","parts":[[1,1],[2,2]]},
                {"type":"Region","label":"Synthetic domain","part":[1,2]},
            ],
            "coordinate_mapping":{"sequence_positions":[1,2],"author_residues":["10","10A"]},
            "checks":["feature bars remain visible at single-residue zoom",
                      "source filename and original qualifiers are exposed in the feature tooltip",
                      "single-site click selects only its mapped author residue",
                      "range click maps both exact author residues",
                      "joined-part click selects only the clicked source interval",
                      "selected range is restored in a fresh process"],
            "runs":runs,
        }
        if executable:
            summary["distribution"]=distribution_check(executable)
        (output/"feature-track-replay.json").write_text(json.dumps(summary,indent=2),encoding="utf-8")
        return summary


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("--executable",type=Path)
    args=parser.parse_args()
    print(json.dumps(verify(args.output,args.executable),ensure_ascii=True))
