"""Replay reported means and individual measurements through the desktop UI."""
import argparse
import csv
import io
import json
import math
import os
import tempfile
from pathlib import Path
from unittest.mock import patch

from playwright.sync_api import expect
from desktop_replay import ROOT, run
from antibody_insight import imports, project, references


def verify(output, executable=None):
    with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {
        "ANTIBODY_INSIGHT_REFERENCE_HOME": str(Path(tmp) / "references")
    }):
        # A local measured cohort, separate from the shipped computed TAP-2 values.
        cohort = references.parse_bytes(json.dumps({
            "schema": references.SCHEMA,
            "dataset": {"title": "Demo measurement cohort", "version": "Test", "citation": "Synthetic",
                        "source_url": "https://example.invalid/test", "license": "Test only",
                        "license_url": "https://example.invalid/license", "population": "Demo"},
            "distributions": [{"id":"demo", "label":"Demo signal", "metric":"Demo signal",
                               "unit":"AU", "kind":"Measured", "conditions":"Demo buffer",
                               "members":[{"id":str(value),"value":value} for value in range(5)]}],
        }).encode())
        references.save(cohort)
        db = Path(tmp) / "Measurement comparison.ais"
        project.create_project(db)
        project.commit(db, imports.parse_file(ROOT / "examples/sequences.csv"))
        text = io.StringIO()
        with (ROOT / "examples/measurement-series.csv").open(newline="") as records:
            csv.writer(text, delimiter="\t").writerows(csv.reader(records))

        def exercise(page, _pid):
            def enter():
                page.locator("#import").click()
                page.locator("#manualEntry summary").click()

            enter()
            page.locator("#measurementText").fill(text.getvalue())
            page.locator("#reviewPaste").click()
            expect(page.locator("#preview")).to_contain_text("Submitted result")
            page.locator("#confirm").click()
            expect(page.locator("#importDialog")).not_to_be_visible()
            page.locator("#metric").select_option(index=0)
            expect(page.locator("#plotInfo")).to_contain_text("2 summary values")
            expect(page.locator("#plot .point")).to_have_count(2)
            expect(page.locator("#tree .candidate")).to_have_count(2)
            expect(page.locator("#tree summary").first).to_contain_text("2 AU")
            page.locator("#measureView").select_option("SEM")
            expect(page.locator("#measureView option:checked")).to_contain_text("SEM if reported")
            page.wait_for_function("document.querySelector('#plot').data.some(trace => trace.name === 'Reported uncertainty')")
            errors = page.locator("#plot").evaluate("el => el.data.find(trace => trace.name === 'Reported uncertainty').error_y.array")
            assert sorted(errors) == [0.5, 2/math.sqrt(3)]
            assert page.locator("#plot").evaluate("el => el.data[0].error_y?.visible !== true")
            page.screenshot(path=str(output.with_name("measurement-means.png")))
            page.locator("#plotStyleBar").click()
            assert page.locator("#plot").evaluate("el => el.data[0].type === 'bar'")
            assert sorted(page.locator("#plot").evaluate("el => el.data.find(trace => trace.name === 'Reported uncertainty').error_y.array")) == [0.5, 2/math.sqrt(3)]
            page.screenshot(path=str(output.with_name("measurement-summary-bars.png")))
            page.locator("#tree .part").first.click()
            page.locator("#referenceDistribution").select_option(cohort["sha"] + ":demo")
            verdict = page.locator("#tapVerdict")
            expect(verdict).to_be_visible()
            expect(verdict).to_contain_text("P60")
            page.locator("#measureView").select_option("individual")
            # The calculated mean has rank P60. No single rank describes [0, 2, 4].
            expect(verdict).to_be_hidden()
            expect(verdict).to_have_text("")
            expect(page.locator("#plot .point")).to_have_count(3)
            plot = page.locator("#plot")
            expect(page.locator("#plotInfo")).to_contain_text("1 summary only")
            expect(page.locator("#plotInfo")).to_contain_text("1 blank reading")
            assert plot.evaluate("el => el.data[0].type === 'scatter' && el.data[0].y.join(',') === '0,2,4'")
            page.locator("#plotStyleBox").click()
            expect(page.locator("#plotInfo")).to_contain_text("3 individual observations")
            expect(verdict).to_be_hidden()
            # Check the SVG, not just data[0].type. Plotly Basic accepts a "box"
            # declaration but renders it as a connected scatter trace.
            expect(plot.locator(".scatterlayer .points path")).to_have_count(3)
            expect(plot.locator(".scatterlayer path.js-line")).to_have_count(0)
            assert plot.evaluate("el => el.data.length === 1 && el.data[0].y.join(',') === '0,2,4'")
            assert plot.evaluate("""el => {
                const box = el.layout.shapes.find(s => s.name === 'Reading quartiles');
                const median = el.layout.shapes.find(s => s.name === 'Reading median');
                const whiskers = el.layout.shapes.find(s => s.name === 'Reading range');
                if (box?.y0 !== 1 || box.y1 !== 3 || median?.y0 !== 2 ||
                    whiskers?.y0 !== 0 || whiskers.y1 !== 4) return false;
                const index = el.layout.shapes.indexOf(box);
                const rect = el.querySelector('.shapelayer path[data-index="' + index + '"]');
                return rect?.getBBox().width > 2 && rect.getBBox().height > 2;
            }""")
            assert plot.evaluate("el => el.data[0].hovertemplate.includes('<br>0 / 1 / 2 / 3 / 4')")
            page.get_by_role("button", name="Inspect candidate Example B", exact=True).click()
            page.locator('#tree .candidate[data-selected="true"] button.part').filter(has_text="Peptide").click()
            expect(page.locator("#identity")).to_contain_text("Example B / Peptide")
            plot.locator(".scatterlayer .points path").nth(1).click(force=True)
            expect(page.locator("#identity")).to_contain_text("Example A / Peptide")
            expect(page.locator("#plotStyleBox")).to_have_attribute("aria-pressed", "true")
            expect(verdict).to_be_hidden()
            page.locator("#plotStyleDist").click()
            expect(verdict).to_be_visible()
            expect(verdict).to_contain_text("P60")
            page.locator("#referenceDistribution").select_option("")
            expect(page.locator("#axisContext")).to_contain_text("Candidates per bin")
            assert plot.evaluate("el => el.data[0].y.reduce((a,b)=>a+b,0) === 2 && el.data[1].x.join(',') === '2,5'")
            labels = plot.evaluate("el => el.data[1].text")
            assert "Calculated mean" in labels[0] and "n=3" in labels[0]
            assert "Reported mean" in labels[1] and "SEM 0.5" in labels[1] and "n=unknown" in labels[1]
            page.locator("#plotStyleProfile").click()
            expect(page.locator("#plot .xtitle")).to_contain_text("Project range")
            assert plot.evaluate("el => el.data.map(t=>t.x[0]).join(',') === '0,100'")
            profile_labels = plot.evaluate("el => el.data.map(t=>t.text[0])")
            assert "2 AU" in profile_labels[0] and "Calculated mean" in profile_labels[0]
            assert "5 AU" in profile_labels[1] and "Reported mean" in profile_labels[1]
            page.locator("#plotStyleBar").click()
            page.locator("#tree .part").first.click()
            page.locator("#measurementDetails").click()
            expect(page.locator("#recordRows")).to_contain_text("Demo aliquot A4")
            expect(page.locator("#recordRows")).not_to_contain_text("Submitted result")
            page.screenshot(path=str(output.with_name("measurement-records.png")))
            page.locator("#recordsDialog .close").click()
            enter()
            form=page.locator("#measurementFields")
            for key,value in {"metric":"Input check","value":"9","unit":"AU","source":"Synthetic note"}.items():
                form.locator(f'[name="{key}"]').fill(value)
            form.locator('[name="statistic"]').select_option("Mean")
            page.locator("#reviewEntry").click()
            expect(page.locator("#preview")).to_contain_text("Entered measurement.tsv")
            page.locator("#confirm").click()
            expect(page.locator("#importDialog")).not_to_be_visible()
            rows=project.summary(db)
            assert len(rows["candidates"])==2 and len(rows["observations"])==6
            reported=next(r for r in rows["summaries"] if r["metric"]=="Input check")
            assert reported["origin"]=="Reported" and reported["value"]==9 and reported["n"] is None
            page.locator("#measureView").select_option("SD")
            metric=page.locator("#metric").evaluate("select => [...select.options].find(option => option.text.startsWith('Input check'))?.value")
            page.locator("#metric").select_option(metric)
            expect(page.locator("#plotInfo")).to_contain_text("1 summary value")
            plotted_values=page.locator("#plot").evaluate("el => el.data.flatMap(trace => trace.y || [])")
            assert plotted_values==[9], plotted_values
            expect(page.locator("#measureView option:checked")).to_contain_text("SD if reported")
            assert page.locator("#plot").evaluate("el => el.data.every(trace => !trace.error_y?.visible)")
            page.locator("#plotStyleBox").click()
            expect(page.locator("#plotInfo")).to_contain_text("No individual readings")
            expect(page.locator("#plotInfo")).to_contain_text("1 missing")
            expect(page.locator("#exportPlot")).to_be_disabled()
            assert plot.evaluate("el => el.data.length === 0")
            page.locator("#plotStyleDist").click()
            expect(page.locator("#plotInfo")).to_contain_text("1 missing")
            assert plot.evaluate("el => el.data[1].x.join() === '9'")
            page.evaluate("()=>window.projectUI.flushAssistantView()")

        result=run(db,output.parent,False,executable,exercise)

        def reopened(page, _pid):
            expect(page.locator("#plotStyleDist")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("#plotInfo")).to_contain_text("1 missing")
            assert page.locator("#plot").evaluate("el => el.data[1].x.join() === '9'")
            page.locator("#metric").select_option(index=0)
            expect(page.locator("#plotInfo")).to_contain_text("2 candidate values")
            assert page.locator("#plot").evaluate("el => el.data[1].x.join(',') === '2,5'")

            # A second run is not another replicate of Run 1. Reusing that
            # set name in a different buffer is a separate series altogether.
            extra = io.StringIO()
            writer = csv.writer(extra,delimiter="\t")
            writer.writerow(imports.MEASUREMENT_COLUMNS)
            for sample,conditions,run_name,value in [
                ("A5","Demo buffer","Run 2",9),("A6","Other buffer","Run 1",90),
            ]:
                writer.writerow(["Example A","Demo signal",value,"AU","Measured",
                                 sample,conditions,"Synthetic worksheet","",run_name,"Individual","","",""])
            page.locator("#import").click()
            page.locator("#manualEntry summary").click()
            page.locator("#measurementText").fill(extra.getvalue())
            page.locator("#reviewPaste").click()
            expect(page.locator("#preview")).to_contain_text("Run 2")
            page.locator("#confirm").click()
            expect(page.locator("#importDialog")).not_to_be_visible()
            expect(page.locator("#plotInfo")).to_contain_text("1 ambiguous")
            plot = page.locator("#plot")
            assert plot.evaluate("el => el.data[1].x.join() === '5' && el.data[0].y.reduce((a,b)=>a+b,0) === 1")
            page.locator("#plotStyleBox").click()
            expect(page.locator("#plotInfo")).to_contain_text("4 individual observations")
            assert plot.evaluate("el => el.data.map(t => t.y).join('|') === '0,2,4|9'")
            page.locator("#plotStyleBar").click()
            expect(page.locator("#plotInfo")).to_contain_text("1 ambiguous")
            assert plot.evaluate("el => el.data[0].y.join() === '5'")
            page.locator("#plotStyleDist").click()
            other = page.locator("#metric option").filter(has_text="Other buffer")
            page.locator("#metric").select_option(other.get_attribute("value"))
            expect(page.locator("#plotInfo")).to_contain_text("Other buffer")
            assert plot.evaluate("el => el.data[1].x.join() === '90'")

        run(db,output.parent,True,executable,reopened)
        result.update(candidates=2,individual_points=3,calculated_mean=2,calculated_sd=2,
                      calculated_sem=2/math.sqrt(3),reported_sem=0.5,missing_observations=1,
                      reported_value_without_error_plot_has_no_error_bars=True,
                      reported_uncertainty_retained_in_bar_plot=True,
                      raw_replicates_do_not_show_the_mean_percentile=True,
                      rendered_box_min_quartiles_max=[0,1,2,3,4], box_selection="Example A / Peptide",
                      box_individual_values=[0,2,4],local_distribution_candidates=[2,5],
                      profile_project_range=[0,100],summary_only_box_empty=True,
                      reopened_local_distribution=True,separate_runs_and_conditions=True)
        output.write_text(json.dumps(result,indent=2),encoding="utf-8")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("--executable",type=Path)
    args=parser.parse_args()
    verify(args.output,args.executable)
