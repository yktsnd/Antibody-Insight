"""Exercise the production design on Windows with a saved synthetic project."""
import argparse
import json
import tempfile
from pathlib import Path

from playwright.sync_api import expect

from desktop_replay import open_project_menu, run
from antibody_insight import example, imports, project


def assert_matrix_boundaries(page):
    # Independent of column count and viewport width, the child-row button
    # and its length must not reach into the first measurement cell.
    assert page.locator("#tree").evaluate("""tree => {
        const count = document.querySelector('#count'), search = document.querySelector('#filter');
        if (count.scrollWidth > count.clientWidth + 1 ||
            count.getBoundingClientRect().right > search.getBoundingClientRect().left) return false;
        const buttons = [...tree.querySelectorAll('.candidate[open] .part')];
        return buttons.length > 0 && buttons.every(button => {
            const edge = button.nextElementSibling.getBoundingClientRect().left;
            return button.scrollWidth <= button.clientWidth + 1 &&
                button.getBoundingClientRect().right <= edge + 0.5 &&
                button.querySelector('.component-size').getBoundingClientRect().right <= edge;
        });
    }""")


def verify(output, executable=None):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        path = root / "Workspace design.ais"
        project.create_project(path)
        example.populate(path)
        source = root / "Additional candidate.csv"
        source.write_text("candidate,component,kind,sequence\nExample C,LongComponentLabelWithoutSeparators,AA,MA\n", encoding="utf-8")
        project.commit(path, imports.parse_file(source))
        measurements = root / "Additional metric.csv"
        measurements.write_text(
            "candidate,metric,value,unit,kind,sample,conditions,source,event_time\n"
            "Example A,Reference signal,1,AU,Reference measured,Demo reference,synthetic condition,Synthetic source,\n",
            encoding="utf-8",
        )
        project.commit(path, imports.parse_file(measurements))
        paired = root / "Paired metrics.csv"
        paired.write_text(
            "candidate,metric,value,unit,kind,sample,conditions,source,event_time\n"
            "Example A,X input,1,AU,Computed,,synthetic buffer,Fixture X,\n"
            "Example B,X input,2,AU,Computed,,synthetic buffer,Fixture X,\n"
            "Example C,X input,3,AU,Computed,,synthetic buffer,Fixture X,\n"
            "Example C,X input,5,AU,Computed,,synthetic buffer,Fixture X,\n"
            "Example A,Y output,2,mg,Measured,Sample A,synthetic buffer,Fixture Y,\n"
            "Example B,Y output,4,mg,Measured,Sample B,synthetic buffer,Fixture Y,\n"
            "Example C,Y output,6,mg,Measured,Sample C,synthetic buffer,Fixture Y,\n",
            encoding="utf-8",
        )
        project.commit(path, imports.parse_file(paired))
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
            assert_matrix_boundaries(page)
            page.get_by_role("button", name="Workspace help and shortcuts").click()
            expect(page.locator(".studio-help-dialog")).to_be_visible()
            page.keyboard.press("Escape")
            expect(page.locator(".studio-help-dialog")).to_be_hidden()
            selected = page.evaluate("[view.component, view.position]")
            page.get_by_role("button", name="Inspect candidate Example B", exact=True).click(modifiers=["Shift"])
            page.wait_for_function("()=>alignment && reference && reference.id===view.reference")
            assert page.evaluate("[view.component, view.position]") == selected
            assert page.evaluate("owner(reference.candidate)") == "Example B"
            observations["compare_without_moving"] = True
            page.locator("#reference").select_option("")
            page.wait_for_function("()=>!reference && !alignment")
            page.get_by_role("button", name="Sort by Example recovery", exact=False).click()
            expect(table.locator('.candidate-identity > button[aria-label^="Inspect candidate "]')).to_have_text(
                ["Example B", "Example A", "Example C"])
            page.get_by_role("button", name="Sort by Example recovery", exact=False).click()
            expect(table.locator('.candidate-identity > button[aria-label^="Inspect candidate "]')).to_have_text(
                ["Example A", "Example B", "Example C"])
            page.get_by_role("button", name="Columns", exact=True).click()
            page.get_by_role("checkbox", name="Reference signal", exact=False).uncheck()
            page.locator("#columnsDialog .close").click()
            expect(table.locator(".provenance")).to_have_text(["EXP"])
            page.get_by_role("button", name="Plot Example recovery", exact=False).click()
            page.locator("#plotStyleBar").click()
            expect(page.locator("#plotStyleBar")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("#studioLogControl button")).to_be_disabled()
            expect(page.locator("#plot .barlayer .point")).to_have_count(1)
            expect(page.locator("#plot .scatterlayer .point")).to_have_count(1)
            page.wait_for_function("()=>document.getElementById('plot').data?.flatMap(t=>t.y).sort((a,b)=>a-b).join(',')==='0,12.5'")
            assert page.evaluate("""() => {
              const traces=document.getElementById('plot').data;
              return traces.find(t=>t.type==='scatter')?.y[0]===0 &&
                     traces.find(t=>t.type==='bar')?.y[0]===12.5 &&
                     traces.every(point=>point.marker.color.every((color,i)=>{
                const key=point.customdata[i][0];
                const row=[...document.querySelectorAll('#tree .candidate')].find(item=>item.dataset.key===key);
                const hex=color.slice(1), rgb=`rgb(${parseInt(hex.slice(0,2),16)}, ${parseInt(hex.slice(2,4),16)}, ${parseInt(hex.slice(4,6),16)})`;
                return row && getComputedStyle(row.querySelector('.candidate-swatch')).backgroundColor===rgb;
              }));
            }""")
            # The same value must lead to the same component by all three routes.
            bar = page.locator("#plot .barlayer .point").first.bounding_box()
            assert bar
            page.mouse.click(bar["x"] + bar["width"] / 2, bar["y"] + bar["height"] / 2)
            expect(page.locator("#identity")).to_have_text("Example B / Peptide")
            page.get_by_role("button", name="Inspect candidate Example A", exact=True).click()
            expect(page.locator("#identity")).to_have_text("Example A / Peptide")
            b.locator("summary .candidate-value").first.click()
            page.locator("#plotMatrixSelection").click()
            expect(page.locator("#identity")).to_have_text("Example B / Peptide")
            expect(page.locator("#plot .barlayer .point")).to_have_count(1)
            assert page.locator("#plot").evaluate("el=>el.data[0].y") == [12.5]
            page.locator("#clearPlotMatrixSelection").click()
            page.get_by_role("button", name="Inspect candidate Example A", exact=True).click()
            expect(page.locator("#identity")).to_have_text("Example A / Peptide")
            observations["candidate_routes"] = {"component": "Peptide", "value": 12.5, "unit": "%",
                "routes": ["bar", "inspect candidate", "plot selection"]}
            page.locator("#motif").fill("A")
            page.locator("#motif").press("Enter")
            expect(page.locator("#matchCount")).to_have_text("1/1")
            expect(page.locator("#coordinate")).to_contain_text("10A · sequence 2")
            expect(page.locator('[data-base="2"]')).to_have_class("base motif-hit")
            page.get_by_role("button", name="Inspect candidate Example A", exact=True).click()
            expect(page.locator("#pos")).to_have_value("2")
            expect(page.locator("#coordinate")).to_contain_text("10A · sequence 2")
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
            page.locator("#themeToggle").click()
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
            open_project_menu(page, "layoutMenu")
            page.get_by_role("checkbox", name="Plots", exact=True).uncheck()
            page.locator("#layoutDialog .close").click()
            expect(page.locator("#plots")).to_be_hidden()
            page.wait_for_function("async()=>{const data=await window.pywebview.api.current();return data.state.presentation?.hidden?.includes('plots')}")

            def columns_only(names):
                page.get_by_role("button", name="Columns", exact=True).click()
                labels = page.locator("#metricColumns label")
                texts = labels.all_text_contents()
                for index, text in enumerate(texts):
                    keep = any(name in text for name in names)
                    checkbox = page.locator("#metricColumns label").nth(index).locator("input")
                    if checkbox.is_checked() != keep:
                        if keep:
                            checkbox.check()
                        else:
                            checkbox.uncheck()
                page.locator("#columnsDialog .close").click()

            def drag_cells(start, end):
                start.scroll_into_view_if_needed()
                end.scroll_into_view_if_needed()
                start_box = start.bounding_box()
                end_box = end.bounding_box()
                assert start_box and end_box
                target_id = end.get_attribute("data-candidate")
                hit_id = page.evaluate("point=>document.elementFromPoint(point.x,point.y)?.closest('.candidate-value')?.dataset.candidate",
                    {"x": end_box["x"] + end_box["width"] / 2, "y": end_box["y"] + end_box["height"] / 2})
                assert hit_id == target_id, {"target": target_id, "hit": hit_id, "box": end_box}
                page.mouse.move(start_box["x"] + start_box["width"] / 2,
                                start_box["y"] + start_box["height"] / 2)
                page.mouse.down()
                page.mouse.move(end_box["x"] + end_box["width"] / 2,
                                end_box["y"] + end_box["height"] / 2, steps=12)
                page.mouse.up()
                selected = page.evaluate("view.matrixSelection")
                assert selected["focus"]["candidate"] == target_id, {
                    "target": target_id, "selection": selected,
                    "start": start_box, "end": end_box,
                    "viewport": page.evaluate("({width:innerWidth,height:innerHeight,dpr:devicePixelRatio})"),
                }

            def extend_range(start, end):
                start.click()
                end.click(modifiers=["Shift"])

            columns_only(["Example recovery"])
            for row in table.locator(".candidate").all():
                if row.get_attribute("open") is not None:
                    row.locator("summary").click(position={"x": 5, "y": 15})
            expect(table.locator(".candidate[open]")).to_have_count(0)
            a_row = table.locator(".candidate").filter(has=page.get_by_role("button", name="Inspect candidate Example A", exact=True))
            c_row = table.locator(".candidate").filter(has=page.get_by_role("button", name="Inspect candidate Example C", exact=True))
            drag_cells(a_row.locator(".candidate-value"), c_row.locator(".candidate-value"))
            range_state = page.evaluate("view.matrixSelection")
            assert len(range_state["candidateIds"]) == 3, range_state
            expect(page.locator("#matrixSelectionStatus")).to_have_text("3 candidates · 1 metric selected")
            expect(table.locator('.candidate-value[aria-pressed="true"]')).to_have_count(3)
            page.locator("#plotMatrixSelection").click()
            expect(page.locator("#plotInfo")).to_have_text("2 observations · 1 candidate without a plotted value")
            assert page.locator("#plot").evaluate("el=>el.data.some(t=>t.y.includes(0))")
            plotted = page.locator("#plot").evaluate("el=>el.data.flatMap(t=>t.customdata.map(row=>row[2])).sort()")
            assert plotted == ["Example A", "Example B"], plotted
            page.screenshot(path=str(output.with_name("single-metric-selection.png")))
            observations["single_metric_range"] = {"candidates": ["Example A", "Example B", "Example C"],
                "plotted": plotted, "selection_method": "pointer drag", "drag_target": "Example C",
                "zero_preserved": True, "missing_candidate_excluded": True}

            columns_only(["X input", "Y output"])
            expect(c_row.locator(".candidate-value").first).to_have_text("2 values")
            page.get_by_role("button", name="Sort by X input", exact=False).click()
            expect(table.locator('.candidate-identity > button[aria-label^="Inspect candidate "]')).to_have_text(
                ["Example B", "Example A", "Example C"])
            b_row = table.locator(".candidate").filter(has=page.get_by_role("button", name="Inspect candidate Example B", exact=True))
            x_cell, y_cell = b_row.locator(".candidate-value").nth(0), a_row.locator(".candidate-value").nth(1)
            extend_range(x_cell, y_cell)
            expect(page.locator("#matrixSelectionStatus")).to_have_text("2 candidates · 2 metrics selected")
            expect(table.locator('.candidate-value[aria-pressed="true"]')).to_have_count(4)
            page.locator("#plotMatrixSelection").click()
            expect(page.locator("#axisContext")).to_contain_text("Y Y output · mg")
            expect(page.locator("#axisContext")).to_contain_text("X X input · AU")
            expect(page.locator("#plotInfo")).to_have_text("Pearson r (descriptive) not reported (<3 paired candidates) · 2 paired candidates · 0 excluded")
            expect(page.locator("#plot .scatterlayer .point")).to_have_count(2)
            assert page.locator("#plot").evaluate("el=>el.data[0].x.join(',')==='2,1'&&el.data[0].y.join(',')==='4,2'")
            page.screenshot(path=str(output.with_name("two-metric-selection.png")))
            observations["two_metric_range"] = {"candidate_order": ["Example B", "Example A"],
                "metrics": ["X input", "Y output"], "paired_candidates": 2, "pearson_r": None, "pearson_r_reported": False, "pearson_r_limit": "fewer than 3 paired candidates",
                "sorted_table_order_respected": True, "ambiguous_candidate_excluded": True}
            page.locator("#clearPlotMatrixSelection").click()
            expect(page.locator("#plotInfo")).to_have_text("Pearson r (descriptive) not reported (<3 paired candidates) · 2 paired candidates · 1 excluded")
            expect(page.locator("#plot .point")).to_have_count(2)
            expect(table.locator('.candidate-value[aria-pressed="true"]')).to_have_count(0)
            assert page.evaluate("async()=>{const data=await window.pywebview.api.current();return data.state.plotSelection===null&&data.state.matrixSelection===null}")
            page.screenshot(path=str(output.with_name("all-candidates-with-ambiguous-pair.png")))
            observations["all_candidates_restored"] = {"candidates_in_table": 3, "paired_candidates": 2,
                "ambiguous_candidates_excluded": 1, "selection_cleared": True}
            extend_range(x_cell, y_cell)
            page.locator("#plotMatrixSelection").click()
            expect(page.locator("#plotInfo")).to_have_text("Pearson r (descriptive) not reported (<3 paired candidates) · 2 paired candidates · 0 excluded")
            expect(page.locator("#plot .point")).to_have_count(2)
            if a_row.get_attribute("open") is None:
                a_row.locator("summary").click(position={"x": 5, "y": 15})
            a_row.locator(".part").filter(has_text="Peptide").click()
            expect(page.locator("#identity")).to_have_text("Example A / Peptide")
            expect(page.locator("#coordinate")).to_contain_text("Chain A")
            page.locator("#pos").fill("2")
            page.locator("#pos").press("Enter")
            expect(page.locator("#pos")).to_have_value("2")
            page.locator("#style").select_option("Cartoon")
            canvas = page.locator("#molecule canvas").bounding_box()
            assert canvas
            page.mouse.move(canvas["x"] + canvas["width"] / 2, canvas["y"] + canvas["height"] / 2)
            before_camera = page.evaluate("viewer.getView()")
            page.mouse.wheel(0, -120)
            page.wait_for_function("prior=>viewer.getView().some((value,index)=>Math.abs(value-prior[index])>1e-6)", arg=before_camera)
            observations["bookmark_camera"] = page.evaluate("viewer.getView()")
            open_project_menu(page, "note")
            page.locator("#noteText").fill("Full-state resume synthetic note")
            page.locator("#saveNote").click()
            expect(page.locator("#noteDialog")).not_to_be_visible()
            open_project_menu(page, "bookmarks")
            page.locator("#bookmarkName").fill("Range comparison with structure")
            page.locator("#addBookmark").click()
            expect(page.locator("#bookmarkStatus")).to_have_text("Observation saved.")
            page.locator("#bookmarkDialog .close").click()
            # A point still selects the same candidate in Sequences and Structures.
            point = page.locator("#plot .point").first.bounding_box()
            page.mouse.click(point["x"]+point["width"]/2, point["y"]+point["height"]/2)
            expect(page.locator("#identity")).to_have_text("Example B / Peptide")
            expect(page.locator("#coordinate")).to_have_text("No coordinates registered")
            expect(page.locator("#plotInfo")).to_have_text("Pearson r (descriptive) not reported (<3 paired candidates) · 2 paired candidates · 0 excluded")
            open_project_menu(page, "bookmarks")
            page.locator("#bookmarkList").select_option(label="Range comparison with structure")
            page.locator("#openBookmark").click()
            expect(page.locator("#identity")).to_have_text("Example A / Peptide")
            expect(page.locator("#coordinate")).to_contain_text("Chain A")
            expect(page.locator("#style")).to_have_value("Cartoon")
            restored_camera = page.evaluate("viewer.getView()")
            assert len(restored_camera) == len(observations["bookmark_camera"]) and all(
                abs(a - b) <= 1e-6 for a, b in zip(restored_camera, observations["bookmark_camera"])
            ), {"expected": observations["bookmark_camera"], "actual": restored_camera}
            expect(page.locator("#plotInfo")).to_have_text("Pearson r (descriptive) not reported (<3 paired candidates) · 2 paired candidates · 0 excluded")
            open_project_menu(page, "note")
            expect(page.locator("#noteText")).to_have_value("Full-state resume synthetic note")
            page.locator("#noteDialog .close").click()
            observations["bookmark_restored"] = {"component": "Example A / Peptide", "position": 2,
                "camera_restored": True, "plot_range_restored": True, "project_note_preserved": True}
            saved = page.evaluate("async()=>{const data=await window.pywebview.api.current();return data.state}")
            assert saved["plotSelection"]["candidateIds"] == saved["matrixSelection"]["candidateIds"]
            assert len(saved["plotSelection"]["candidateIds"]) == 2
            open_project_menu(page, "layoutMenu")
            page.get_by_role("checkbox", name="Plots", exact=True).uncheck()
            page.locator("#layoutDialog .close").click()
            expect(page.locator("#plots")).to_be_hidden()
            page.get_by_role("button", name="Maximize Structures").click()
            expect(page.locator("#sequences")).to_be_hidden()
            expect(page.locator("#structures .pane-focus")).to_have_attribute("aria-label", "Restore Structures")
            saved = page.evaluate("async()=>{await pendingSave;await save();await pendingSave;return (await window.pywebview.api.current()).state}")
            assert saved["presentation"]["maximizedPane"] == "structures", saved["presentation"]
            observations["maximized_pane_saved_before_restart"] = "structures"
            page.screenshot(path=str(output.with_name("workspace-maximized-before-restart.png")))

        def reopen(page, _pid):
            expect(page.locator("#identity")).to_have_text("Example A / Peptide", timeout=20000)
            expect(page.locator("#coordinate")).to_contain_text("Chain A")
            expect(page.locator("#pos")).to_have_value("2")
            expect(page.locator("#style")).to_have_value("Cartoon")
            expect(page.locator("html")).to_have_attribute("data-theme", "dark")
            expect(page.locator("#plots")).to_be_hidden()
            expect(page.locator("#sequences")).to_be_hidden()
            expect(page.locator("#structures .pane-focus")).to_have_attribute("aria-label", "Restore Structures")
            expect(page.locator("#structures .pane-focus")).to_have_attribute("aria-pressed", "true")
            resumed = page.evaluate("async()=>{const data=await window.pywebview.api.current();return data.state}")
            assert resumed["presentation"]["maximizedPane"] == "structures", resumed["presentation"]
            expect(page.locator("#splitColumns")).to_have_attribute("aria-valuenow", str(observations["left_width_percent"]))
            expect(page.locator("#tree .provenance")).to_have_text(["CALC", "EXP"])
            expect(page.locator("#tree .metric-sort")).to_have_text(["↓", "↕"])
            expect(page.locator('#tree .candidate-value[aria-pressed="true"]')).to_have_count(4)
            expect(page.locator("#matrixSelectionStatus")).to_have_text("2 candidates · 2 metrics selected")
            restored_camera = page.evaluate("viewer.getView()")
            assert len(restored_camera) == len(observations["bookmark_camera"]) and all(
                abs(a - b) <= 1e-6 for a, b in zip(restored_camera, observations["bookmark_camera"])
            ), {"expected": observations["bookmark_camera"], "actual": restored_camera}
            open_project_menu(page, "bookmarks")
            expect(page.locator("#bookmarkList")).to_have_value("Range comparison with structure")
            page.locator("#bookmarkDialog .close").click()
            open_project_menu(page, "note")
            expect(page.locator("#noteText")).to_have_value("Full-state resume synthetic note")
            page.locator("#noteDialog .close").click()
            observations["restart_state"] = {"component": "Example A / Peptide", "position": 2,
                "style": "Cartoon", "theme": "dark", "plot_hidden": True,
                "maximized_pane": "structures",
                "matrix_candidates": 2, "plot_candidates": 2, "camera_restored": True,
                "bookmark_restored": True, "project_note_restored": True}
            page.screenshot(path=str(output.with_name("workspace-maximized-after-restart.png")))
            open_project_menu(page, "layoutMenu")
            page.get_by_role("checkbox", name="Structures", exact=True).uncheck()
            expect(page.locator("#structures")).to_be_hidden()
            state = page.evaluate("async()=>{const data=await window.pywebview.api.current();return data.state}")
            assert "maximizedPane" not in state["presentation"], state["presentation"]
            page.get_by_role("checkbox", name="Structures", exact=True).check()
            expect(page.locator("#structures")).to_be_visible()
            page.get_by_role("checkbox", name="Plots", exact=True).check()
            page.get_by_role("button", name="Reset layout").click()
            page.locator("#layoutDialog .close").click()
            state = page.evaluate("async()=>{const data=await window.pywebview.api.current();return data.state}")
            assert "maximizedPane" not in state["presentation"], state["presentation"]
            observations["maximized_pane_hidden_and_reset"] = True
            expect(page.locator("#plots")).to_be_visible()
            expect(page.locator("#sequences")).to_be_visible()
            expect(page.locator("#structures .pane-focus")).to_have_attribute("aria-label", "Maximize Structures")
            page.screenshot(path=str(output.with_name("workspace-reopened.png")))
            observations["restart_state"]["screenshot"] = "workspace-reopened.png"
            expect(page.locator("#plotInfo")).to_have_text("Pearson r (descriptive) not reported (<3 paired candidates) · 2 paired candidates · 0 excluded")
            expect(page.locator("#plot .point")).to_have_count(2)
            page.screenshot(path=str(output.with_name("matrix-selection-restored.png")))
            page.set_viewport_size({"width": 820, "height": 600})
            page.wait_for_function("()=>{const box=document.getElementById('workspace');return box.scrollWidth===box.clientWidth}")
            page.wait_for_function("()=>{const box=document.getElementById('plot');return box._fullLayout?.width <= box.clientWidth + 1}")
            assert_matrix_boundaries(page)
            observations["component_cells_contained"] = True
            observations["narrow_plot_width"]=page.locator("#plot").evaluate("box=>box._fullLayout.width")
            expect(page.locator("#axisContext")).to_contain_text("Y Y output · mg")
            expect(page.locator("#axisContext")).to_contain_text("X X input · AU")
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
