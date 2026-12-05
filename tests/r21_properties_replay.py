"""Verify pH charge and selected-range DNA Tm in the source WebView2 GUI."""
import argparse
import json
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect

from desktop_replay import drag_sequence_range, run
from antibody_insight import imports, project
from antibody_insight.properties import estimate_primer_tm, sequence_summary

ROOT=Path(__file__).resolve().parents[1]
EXAMPLES=ROOT/"examples"


def wait_for_save(page):
    page.wait_for_function("() => !saving", timeout=10000)


def verify(output,executable=None):
    output=Path(output).resolve()
    output.mkdir(parents=True,exist_ok=True)
    requests=[]
    with tempfile.TemporaryDirectory(prefix="antibody-insight-r21-gui-") as folder:
        database=Path(folder)/"R21 properties.ais"
        project.create_project(database)
        project.commit(database,imports.parse_file(EXAMPLES/"sequences.csv"))
        project.commit(database,imports.parse_file(EXAMPLES/"coordinate-example.gb"),
                       [{"candidate":"Example A","component":"Example plasmid"}])
        initial=project.summary(database)
        candidate=next(row["id"] for row in initial["candidates"] if row["label"]=="Example A")
        protein=next(row for row in initial["components"] if row["candidate"]==candidate and row["kind"]=="AA")
        dna=next(row for row in initial["components"] if row["candidate"]==candidate and row["label"]=="Example plasmid")
        sequence=project.component_detail(database,dna["id"])["seq"]
        start,end=3,11
        selected=sequence[start-1:end]
        tm_reference=estimate_primer_tm(selected)
        expected_tm=tm_reference["tm_c"]
        expected_charge=sequence_summary("MA","AA",ph=5)["charge_at_pH"]
        observed={}

        def exercise(page,_pid):
            page.on("request",lambda request:requests.append(request.url)
                    if request.url.startswith(("https://","http://")) else None)
            page.locator(f'#tree .part[data-key="{protein["id"]}"]').click()
            page.locator("#propertiesToggle").click()
            expect(page.locator("#proteinChargeControls")).to_be_visible()
            page.locator("#proteinChargePH").fill("5")
            page.locator("#proteinChargePH").press("Tab")
            expect(page.locator(".property-values")).to_contain_text("Charge at pH 5")
            charge_rows=page.locator(".property-values > div").evaluate_all(
                "items=>items.map(item=>[item.querySelector('dt').textContent,item.querySelector('dd').textContent])")
            charge_text=next(value for label,value in charge_rows if label=="Charge at pH 5")
            charge_value=float(charge_text.removesuffix(" e"))
            assert charge_value==round(expected_charge,2),(charge_value,expected_charge)
            observed["protein_charge"]={"sequence":"MA","pH":5,"charge_e":charge_value}
            page.locator(".property-values").screenshot(path=str(output/"protein-charge-metric.png"))
            page.screenshot(path=str(output/"protein-charge-pH5.png"))

            page.locator(f'#tree .part[data-key="{dna["id"]}"]').click()
            drag_sequence_range(page,start,end)
            page.locator("#propertiesScope").select_option("selection")
            expect(page.locator("#propertiesRange")).to_have_text(f"{start}–{end} nt")
            tm=page.locator(".dna-primer-tm")
            expect(tm).to_be_visible()
            tm.locator("summary").click()
            tm.get_by_role("button",name="Calculate Tm").click()
            expect(tm.locator("output")).to_contain_text(f"°C · {len(selected)} nt")
            text=tm.locator("output").inner_text()
            shown_tm=float(text.split(" °C",1)[0])
            assert shown_tm==round(expected_tm,2),(shown_tm,expected_tm,selected)
            observed["primer_tm"]={"sequence":selected,"start":start,"end":end,"length":len(selected),
                                   "na_mM":50,"primer_nM":250,"tm_c":shown_tm,
                                   "method":tm_reference["method"]}
            tm.locator("output").screenshot(path=str(output/"selected-range-primer-tm-value.png"))
            page.screenshot(path=str(output/"selected-range-primer-tm.png"))
            wait_for_save(page)

        source=run(database,output,False,executable,exercise)
        saved=project.summary(database)["state"]
        assert saved["propertyPH"]==5.0,saved
        assert saved["propertiesScope"]=="selection",saved
        assert saved["sequenceRange"]=={"component":dna["id"],"start":start,"end":end},saved

        def restore(page,_pid):
            page.on("request",lambda request:requests.append(request.url)
                    if request.url.startswith(("https://","http://")) else None)
            expect(page.locator("#propertiesScope")).to_have_value("selection")
            expect(page.locator("#propertiesRange")).to_have_text(f"{start}–{end} nt")
            for position in (start,end):
                expect(page.locator(f'#sequenceBody .base[data-base="{position}"]')).to_have_attribute(
                    "data-range-selected","true")
            page.locator(f'#tree .part[data-key="{protein["id"]}"]').click()
            expect(page.locator("#proteinChargePH")).to_have_value("5")
            expect(page.locator(".property-values")).to_contain_text("Charge at pH 5")
            page.screenshot(path=str(output/"charge-after-project-reopen.png"))
            observed["reopen"]={"selected_range":[start,end],"pH":5.0,"restored":True}

        reopened=run(database,output,True,executable,restore)
        external=[url for url in requests if urlsplit(url).hostname not in {"127.0.0.1","localhost","::1"}]
        assert not external,external
        result={"source_gui":source,"reopen_gui":reopened,"synthetic_fixture":True,
                "external_http_requests":len(external),"checks":observed}
        (output/"summary.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
        return result


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("--executable",type=Path)
    arguments=parser.parse_args()
    print(json.dumps(verify(arguments.output,arguments.executable),ensure_ascii=True,indent=2))
