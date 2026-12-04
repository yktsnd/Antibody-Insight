"""Replay PCA using a small public GDPa1 subset and a real Windows GUI."""
import argparse
import csv
import hashlib
import json
import struct
import tempfile
from pathlib import Path

from playwright.sync_api import expect

from desktop_replay import run
from file_replay import choose_file
from gdpa1_real_data_replay import CASES, DATASET, DATA_URL, MEASUREMENT_CONDITIONS, METHOD_URL, genbank_features
from antibody_insight import codon_metrics, feature_space, imports, project


def build_project(path, data_dir):
    csv_path=data_dir/DATASET
    raw=csv_path.read_bytes()
    dataset_sha=hashlib.sha256(raw).hexdigest()
    data={row["antibody_name"].casefold():row for row in
          csv.DictReader(raw.decode("utf-8-sig").splitlines())}
    selected={name:row for name,row in data.items() if name in CASES}
    if set(selected)!=set(CASES):
        raise AssertionError("The local GDPa1 file does not contain the defined nine-antibody subset.")
    extra=next((row for row in csv.DictReader(raw.decode("utf-8-sig").splitlines())
                if row["antibody_name"].casefold() not in CASES),None)
    if extra is None:
        raise AssertionError("The public GDPa1 file has no additional candidate for the unrecorded-state check.")
    candidates=[*selected.values(),extra]
    records=[]
    for row in candidates:
        label=row["antibody_name"]
        row_id=row["antibody_id"]
        protein=row["hc_protein_sequence"].rstrip("*")
        dna=row["hc_dna_sequence"].upper()
        features=genbank_features(label,"Heavy chain",dna,protein,row_id)
        records.append(imports.record(label,"Heavy chain","AA",protein))
        records.append(imports.record(label,"Heavy chain DNA","DNA",dna,features=features))
    project.create_project(path)
    project.commit(path,dict(mode="sequence",records=records,filename=csv_path.name,
                             sha=dataset_sha,raw=raw))

    measurement_path=path.with_name("GDPa1 measured subset.csv")
    with measurement_path.open("w",newline="",encoding="utf-8") as handle:
        writer=csv.writer(handle)
        writer.writerow(imports.MEASUREMENT_COLUMNS)
        for name in CASES:
            row=selected[name]
            writer.writerow((row["antibody_name"],"Titer",row["Titer"],"mg/L","Reference measured","",
                MEASUREMENT_CONDITIONS["Titer"],f"{DATA_URL}; methods: {METHOD_URL}","","","Reported","","",""))
    project.commit(path,imports.parse_file(measurement_path))

    summary=project.summary(path)
    component_ids={(candidate["label"],component["label"]):component["id"]
                   for component in summary["components"] for candidate in summary["candidates"]
                   if component["candidate"]==candidate["id"]}
    for row in candidates:
        label=row["antibody_name"]
        dna_id=component_ids[(label,"Heavy chain DNA")]
        detail=project.component_detail(path,dna_id)
        feature_index=next(i for i,feature in enumerate(detail["features"])
                           if feature["type"]=="CDS" and feature.get("label")=="Heavy chain")
        calculation=codon_metrics.calculate(detail,feature_index,"human")
        project.commit_codon_analysis(path,dna_id,calculation)
    return dict(dataset_sha256=dataset_sha,candidate_names=[row["antibody_name"] for row in candidates],
                unrecorded_candidate=extra["antibody_name"],component_ids=component_ids)


def _series_key(page,metric,kind):
    options=page.locator("#featureSpaceFeatures input").evaluate_all("""elements=>elements.map(input=>({
      value:input.value,series:JSON.parse(input.value),label:input.closest('label').innerText}))""")
    match=next((option["value"] for option in options
                if option["series"][0]==metric and option["series"][2]==kind),None)
    if match is None:
        raise AssertionError({"missing_series":(metric,kind),"available":options,
            "project_metrics":page.evaluate("()=>project?.observations?.map(row=>[row.metric,row.kind])")})
    return match


def _status_key(page,metric):
    options=page.locator("#featureSpaceMeasurement option").evaluate_all("""elements=>elements.map(option=>({
      value:option.value,series:option.value.startsWith('[')?JSON.parse(option.value):null}))""")
    return next(option["value"] for option in options if option["series"] and option["series"][0]==metric)


def exercise_first(page,pid,output,feature_ids,unrecorded_candidate,plot_details):
    page.wait_for_function("""() => document.querySelector('#count')?.textContent==='10'
      && !document.querySelector('#featureSpaceToggle')?.disabled""",timeout=20000)
    expect(page.locator("#featureSpaceToggle")).to_be_enabled()
    before_toggle=page.evaluate("() => ({feature_space:view?.featureSpace, pressed:document.querySelector('#featureSpaceToggle')?.getAttribute('aria-pressed')})")
    page.locator("#featureSpaceToggle").click()
    after_toggle=page.evaluate("() => ({feature_space:view?.featureSpace, pressed:document.querySelector('#featureSpaceToggle')?.getAttribute('aria-pressed'), status:document.querySelector('#featureSpaceStatus')?.textContent})")
    plot_details["toggle_debug"]={"before":before_toggle,"after_click":after_toggle}
    if after_toggle["pressed"]!="true":
        raise AssertionError(plot_details["toggle_debug"])
    page.wait_for_function("()=>document.querySelectorAll('#featureSpaceFeatures input').length>=2",timeout=10000)
    cai=_series_key(page,"CAI","Sequence computed")
    tai=_series_key(page,"tAI","Sequence computed")
    for key in (cai,tai):
        index=page.locator("#featureSpaceFeatures input").evaluate_all("""(elements,key)=>
          elements.findIndex(input=>input.value===key)""",key)
        page.locator("#featureSpaceFeatures input").nth(index).check()
    status_key=_status_key(page,"Titer")
    page.locator("#featureSpaceMeasurement").select_option(status_key)
    page.wait_for_function("()=>document.querySelectorAll('#plot .point').length===10",timeout=60000)
    cluster_input=page.locator("#featureSpaceClusterCount")
    cluster_input.fill("3")
    cluster_input.press("Tab")
    page.wait_for_function("() => {const text=document.querySelector('#featureSpaceStatus')?.textContent||'';return text&&!text.includes('Calculating from saved computed values')}",timeout=60000)
    ward_status=page.locator("#featureSpaceStatus").inner_text()
    if "3 exploratory Ward groups" not in ward_status:
        plot_details["ward_failure_status"]=ward_status
        plot_details["cluster_input"]=page.evaluate("() => ({value:document.querySelector('#featureSpaceClusterCount')?.value, saved:view?.featureSpaceClusterCount})")
        page.screenshot(path=str(output/"ward-clustering-failure.png"))
        raise AssertionError(plot_details)
    expect(page.locator("#featureSpaceLoadingsPanel")).to_be_visible()
    expect(page.locator("#featureSpaceLoadings tr")).to_have_count(3)
    expect(page.locator("#featureSpaceStatus")).to_contain_text("1 without a measurement record")
    observed=page.locator("#plot").evaluate("element=>element.data[0].customdata")
    groups=page.locator("#plot").evaluate("element=>element.data[0].customdata.map(row=>row[10])")
    assert len(set(groups))==3 and all(value.startswith("Exploratory Ward group ") for value in groups),groups
    assert page.locator("#featureSpaceLegend .feature-space-key[data-kind='cluster']").count()==3
    plot_details["ward_groups"]=groups
    missing=[row for row in observed if row[1]==unrecorded_candidate]
    assert len(missing)==1 and missing[0][2]=="unmeasured",missing
    assert page.locator("#plot").evaluate("element=>element.layout.xaxis.title.text.startsWith('PC1 · ')")
    hover_values=page.locator("#plot").evaluate("element=>element.data[0].customdata[0][4]")
    assert "CAI" in hover_values and "tAI" in hover_values,hover_values
    plot_details["hover_feature_values"]=hover_values
    hover_marker=page.locator("#plot .point").first.bounding_box()
    assert hover_marker
    page.mouse.move(hover_marker["x"]+hover_marker["width"]/2,hover_marker["y"]+hover_marker["height"]/2)
    expect(page.locator("#plot .hoverlayer .hovertext")).to_contain_text("CAI",timeout=5000)
    expect(page.locator("#plot .hoverlayer .hovertext")).to_contain_text("tAI",timeout=5000)
    page.screenshot(path=str(output/"pca-public-gdpa1-hover.png"))
    plot_details["hover_screenshot"]="pca-public-gdpa1-hover.png"
    page.mouse.move(2,2)
    plot_details.update(page.evaluate("""() => ({
      description:renderedPlot?.description,featureSpace:renderedPlot?.featureSpace,
      candidate_count:renderedPlot?.candidates?.length,cluster_count:view?.featureSpaceClusterCount})"""))
    assert plot_details.get("description") and plot_details.get("featureSpace") is True,plot_details
    page.screenshot(path=str(output/"pca-public-gdpa1.png"))
    page.locator("#exportPlot").click()
    plot_file=output/"pca-public-gdpa1-export.png"
    choose_file(pid,plot_file)
    expect(page.locator("#status")).to_contain_text("Plot image saved")
    png=plot_file.read_bytes()
    assert png[:8]==b"\x89PNG\r\n\x1a\n" and struct.unpack(">II",png[16:24])==(1920,1200)
    point_index=next(i for i,row in enumerate(observed) if row[1]==unrecorded_candidate)
    marker=page.locator("#plot .point").nth(point_index).bounding_box()
    assert marker
    page.mouse.click(marker["x"]+marker["width"]/2,marker["y"]+marker["height"]/2)
    expect(page.locator("#identity")).to_contain_text(unrecorded_candidate)
    feature_ids.update(cai=cai,tai=tai,status=status_key)
    page.evaluate("() => window.projectUI.flushAssistantView()")


def exercise_reopen(page,pid,output,feature_ids,unrecorded_candidate):
    expect(page.locator("#featureSpaceToggle")).to_have_attribute("aria-pressed","true")
    expect(page.locator("#featureSpaceFeatures input:checked")).to_have_count(2)
    assert set(page.locator("#featureSpaceFeatures input:checked").evaluate_all("items=>items.map(x=>x.value)"))=={
        feature_ids["cai"],feature_ids["tai"]}
    expect(page.locator("#featureSpaceMeasurement")).to_have_value(feature_ids["status"])
    expect(page.locator("#featureSpaceClusterCount")).to_have_value("3")
    page.wait_for_function("()=>document.querySelectorAll('#plot .point').length===10",timeout=60000)
    expect(page.locator("#featureSpaceStatus")).to_contain_text("3 exploratory Ward groups")
    assert page.locator("#plot").evaluate("element=>new Set(element.data[0].customdata.map(row=>row[10])).size")==3
    expect(page.locator("#featureSpaceStatus")).to_contain_text("1 without a measurement record")
    expect(page.locator("#identity")).to_contain_text(unrecorded_candidate)
    page.screenshot(path=str(output/"pca-public-gdpa1-reopened.png"))


def verify(output,data_dir,executable=None):
    output.mkdir(parents=True,exist_ok=True)
    details=output/"replay.json"
    with tempfile.TemporaryDirectory(prefix="antibody-insight-pca-") as temp:
        db=Path(temp)/"GDPa1 feature space.ais"
        setup=build_project(db,data_dir)
        feature_ids={}
        plot_details={}
        def first(page,pid):exercise_first(page,pid,output,feature_ids,setup["unrecorded_candidate"],plot_details)
        source=run(db,output,False,executable,first)

        axes=[json.loads(feature_ids["cai"]),json.loads(feature_ids["tai"])]
        result=feature_space.calculate(db,axes,json.loads(feature_ids["status"]),3)
        ratios=result["explained_variance"]
        if len(result["scores"])!=10 or not 0<ratios[1]<=ratios[0]<1:
            raise AssertionError("The selected public calculated features do not produce a two-dimensional PCA.")
        def reopened(page,pid):exercise_reopen(page,pid,output,feature_ids,setup["unrecorded_candidate"])
        package=run(db,output,True,executable,reopened)
        details.write_text(json.dumps({
            "traceability":{"questions":["Q30"],"requirements":["R-27","R-28"],
                "acceptance":["AC-14","AC-17 partial"],"technical":["V-08","V-12 partial","V-17 partial"]},
            "dataset":{"name":DATASET,"url":DATA_URL,"sha256":setup["dataset_sha256"],
                "public_candidates_plotted":len(result["scores"])-1,
                "additional_candidate":"public sequence, no measurement record imported into this Project",
                "measurement_boundary":"The source dataset reports a Titer for the additional candidate; its omission here tests Project-level missingness and is not a claim that the study left it unmeasured."},
            "features":[{k:feature[k] for k in ("metric","unit","kind","conditions","source","region")}
                        for feature in result["features"]],
            "method":{"method":result["method"],"scaling":result["scaling"],"missing":result["missing"],
                "component_sign":result["component_sign"],"experimental_values_used_in_coordinates":False,
                "pca_is_clustering":False,"clustering":result["clustering"],
                "experimental_values_used_in_groups":False,
                "group_assignments":{row["label"]:row["cluster"] for row in result["scores"]},
                "explained_variance":ratios,
                "loadings":result["loadings"],"candidate_count":result["candidate_count"],
                "included_count":result["included_count"],"excluded_candidates":result["excluded_candidates"]},
            "gui":{"source_run":{key:source.get(key) for key in ("pass","webview","errors","observations")},
                "reopened_run":{key:package.get(key) for key in ("pass","webview","errors","observations")},
                "candidate_click_linked_to_sequence":True,"feature_and_status_choices_restored":True,
                "plot_snapshot":plot_details,
                "plot_png":"pca-public-gdpa1-export.png","plot_png_dimensions":[1920,1200],
                "screenshots_visually_inspected":False},
            "limits":["The additional public sequence is intentionally missing from this Project only; the source study contains a reported Titer.",
                "This replay validates the selected CAI/tAI feature path; it does not establish a universal biologically meaningful feature set or clustering validity.",
                "Ward groups are exploratory and are not validated as biologically meaningful, predictive, or candidate-ranking output.",
                "The full AC-14 acceptance and V-08 remain broader than this one real-data workflow."]},indent=2),encoding="utf-8")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("--data-dir",type=Path,required=True)
    parser.add_argument("--executable",type=Path)
    args=parser.parse_args()
    verify(args.output,args.data_dir,args.executable)
