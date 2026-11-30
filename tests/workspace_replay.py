"""Exercise the production design on Windows with a saved synthetic project."""
import argparse
import json
import tempfile
from pathlib import Path

from playwright.sync_api import expect

from desktop_replay import run
from antibody_insight import example, imports, project


def verify(output, executable=None):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        path = root / "Workspace design.ais"
        project.create_project(path)
        example.populate(path)
        source = root / "Additional candidate.csv"
        source.write_text("candidate,component,kind,sequence\nExample C,Chain,AA,MA\n", encoding="utf-8")
        project.commit(path, imports.parse_file(source))
        measurements = root / "Additional metric.csv"
        measurements.write_text(
            "candidate,metric,value,unit,kind,sample,conditions,source,event_time\n"
            "Example A,Reference signal,1,AU,Reference measured,Demo reference,synthetic condition,Synthetic source,\n",
            encoding="utf-8",
        )
        project.commit(path, imports.parse_file(measurements))
        observations = {}

        def exercise(page, _pid):
            expect(page.locator("#coordinate")).to_contain_text("Chain A", timeout=20000)
            table = page.locator("#tree")
            a = table.locator(".candidate").filter(has=page.get_by_role("button", name="Inspect candidate Example A", exact=True))
            b = table.locator(".candidate").filter(has=page.get_by_role("button", name="Inspect candidate Example B", exact=True))
            c = table.locator(".candidate").filter(has=page.get_by_role("button", name="Inspect candidate Example C", exact=True))
            expect(a.locator("summary .candidate-value").first).to_have_text("0 %")
            expect(b.locator("summary .candidate-value").first).to_have_text("12.5 %")
            expect(c.locator("summary .candidate-value").first).to_have_text("—")
            expect(table.locator(".provenance")).to_have_text(["EXP", "REF"])
            page.get_by_role("button", name="Sort by Example recovery", exact=False).click()
            expect(table.locator("summary button")).to_have_text(["Example B", "Example A", "Example C"])
            page.get_by_role("button", name="Sort by Example recovery", exact=False).click()
            expect(table.locator("summary button")).to_have_text(["Example A", "Example B", "Example C"])
            page.get_by_role("button", name="Columns", exact=True).click()
            page.get_by_role("checkbox", name="Reference signal", exact=False).uncheck()
            page.locator("#columnsDialog .close").click()
            expect(table.locator(".provenance")).to_have_text(["EXP"])
            page.get_by_role("button", name="Plot Example recovery", exact=False).click()
            page.get_by_role("button", name="Bars", exact=True).click()
            page.wait_for_function("()=>document.getElementById('plot').data?.[0]?.type==='bar'")
            page.wait_for_function("()=>document.getElementById('plot').data?.[0]?.y.join(',')==='0,12.5'")
            page.get_by_role("button", name="Bars", exact=True).click()
            page.wait_for_function("()=>document.getElementById('plot').data?.[0]?.type==='scatter'")
            assert page.evaluate("""() => {
              const point=document.getElementById('plot').data[0];
              return point.marker.color.every((color,i)=>{
                const key=point.customdata[i][0];
                const row=[...document.querySelectorAll('#tree .candidate')].find(item=>item.dataset.key===key);
                const hex=color.slice(1), rgb=`rgb(${parseInt(hex.slice(0,2),16)}, ${parseInt(hex.slice(2,4),16)}, ${parseInt(hex.slice(4,6),16)})`;
                return row && getComputedStyle(row.querySelector('.candidate-swatch')).backgroundColor===rgb;
              });
            }""")
            page.get_by_role("button", name="Inspect candidate Example A", exact=True).click()
            expect(page.locator("#identity")).to_contain_text("Peptide")
            page.locator("#motif").fill("A")
            page.locator("#motif").press("Enter")
            expect(page.locator("#matchCount")).to_have_text("1/1")
            expect(page.locator("#coordinate")).to_contain_text("10A · sequence 2")
            expect(page.locator('[data-base="2"]')).to_have_class("base motif-hit")
            page.get_by_role("button", name="Maximize Structures").click()
            expect(page.locator("#sequences")).to_be_hidden()
            expect(page.locator("#coordinate")).to_contain_text("10A · sequence 2")
            page.get_by_role("button", name="Restore Structures").click()
            page.locator("#motif").fill("YYYY")
            page.locator("#motif").press("Enter")
            expect(page.locator("#matchCount")).to_have_text("0 matches")
            page.locator("#motif").fill("")
            page.screenshot(path=str(output.with_name("workspace-light.png")))

            page.get_by_role("button", name="Example plasmid", exact=False).click()
            page.locator("#mapToggle").click()
            expect(page.locator("#plasmidCircle")).to_be_visible()
            ring=page.locator("#plasmidCircle").bounding_box()
            page.mouse.click(ring["x"]+ring["width"]*.86,ring["y"]+ring["height"]*.60)
            expect(page.locator("#pos")).to_have_value("4")
            page.locator("#mapFeature").select_option(index=1)
            expect(page.locator("#mapIntervals button")).to_have_count(2)
            page.locator("#motif").fill("ATTTA")
            page.locator("#motif").press("Enter")
            expect(page.locator("#pos")).to_have_value("11")
            expect(page.locator("#matchCount")).to_have_text("1/1")
            expect(page.locator(".motif-hit")).to_have_count(5)
            page.get_by_role("button", name="Dark mode", exact=True).click()
            expect(page.locator("html")).to_have_attribute("data-theme", "dark")
            page.screenshot(path=str(output.with_name("workspace-dark-plasmid.png")))

            splitter=page.locator("#splitColumns")
            rect=splitter.bounding_box()
            page.mouse.move(rect["x"]+rect["width"]/2,rect["y"]+25)
            page.mouse.down()
            page.mouse.move(rect["x"]+125,rect["y"]+25,steps=5)
            page.mouse.up()
            width=int(splitter.get_attribute("aria-valuenow"))
            assert width>39
            observations["left_width_percent"]=width
            page.get_by_role("button", name="Maximize Sequences").click()
            expect(page.locator("#plots")).to_be_hidden()
            expect(page.locator("#pos")).to_have_value("11")
            page.get_by_role("button", name="Restore Sequences").click()
            expect(page.locator("#plots")).to_be_visible()
            page.get_by_role("button", name="View", exact=True).click()
            page.get_by_role("checkbox", name="Plots", exact=True).uncheck()
            page.locator("#layoutDialog .close").click()
            expect(page.locator("#plots")).to_be_hidden()
            page.wait_for_function("async()=>{const data=await window.pywebview.api.current();return data.state.presentation?.hidden?.includes('plots')}")

        def reopen(page, _pid):
            expect(page.locator("#mapPosition")).to_have_text("11 / 12 nt", timeout=20000)
            expect(page.locator("html")).to_have_attribute("data-theme", "dark")
            expect(page.locator("#plots")).to_be_hidden()
            expect(page.locator("#splitColumns")).to_have_attribute("aria-valuenow", str(observations["left_width_percent"]))
            expect(page.locator("#tree .provenance")).to_have_text(["EXP"])
            expect(page.locator("#tree .metric-sort")).to_have_text("↑")
            page.get_by_role("button", name="View", exact=True).click()
            page.get_by_role("checkbox", name="Plots", exact=True).check()
            page.get_by_role("button", name="Reset layout").click()
            page.locator("#layoutDialog .close").click()
            expect(page.locator("#plots")).to_be_visible()
            page.set_viewport_size({"width": 820, "height": 600})
            page.wait_for_function("()=>{const box=document.getElementById('workspace');return box.scrollWidth===box.clientWidth}")
            page.wait_for_function("()=>{const box=document.getElementById('plot');return box._fullLayout?.width <= box.clientWidth + 1}")
            observations["narrow_plot_width"]=page.locator("#plot").evaluate("box=>box._fullLayout.width")
            expect(page.locator("#axisContext")).to_have_text("Y Example recovery (%)")
            assert page.locator("#axisContext").evaluate("el=>el.getBoundingClientRect().bottom < document.getElementById('plots').getBoundingClientRect().bottom")
            page.screenshot(path=str(output.with_name("workspace-narrow.png")))

        result = dict(
            operation=run(path, output.parent, False, executable, exercise),
            restored=run(path, output.parent, True, executable, reopen),
            column_values=["0 %", "12.5 %", None], source_badges=["EXP", "REF"],
            motif="Circular match at 11,12,1,2,3", structure_residue="A 10A",
            narrow_viewport=[820,600], **observations,
        )
        output.write_text(json.dumps(result, indent=2), encoding="utf-8")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("--executable",type=Path)
    args=parser.parse_args()
    verify(args.output,args.executable)
