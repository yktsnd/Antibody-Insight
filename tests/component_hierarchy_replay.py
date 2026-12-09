"""Replay variable antibody component rows in the real Windows WebView2 app."""
import argparse
import json
import tempfile
from pathlib import Path

from Bio.Seq import Seq
from Bio.SeqFeature import FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord
from Bio import SeqIO
from playwright.sync_api import expect

from desktop_replay import drag_sequence_range, run
from antibody_insight import codon_metrics, imports, project


ROOT = Path(__file__).resolve().parents[1]
CODONS = {
    "A": ("GCT", "GCC", "GCA", "GCG"), "C": ("TGT", "TGC"),
    "D": ("GAT", "GAC"), "E": ("GAA", "GAG"), "F": ("TTT", "TTC"),
    "G": ("GGT", "GGC", "GGA", "GGG"), "H": ("CAT", "CAC"),
    "I": ("ATT", "ATC", "ATA"), "K": ("AAA", "AAG"),
    "L": ("TTA", "TTG", "CTT", "CTC", "CTA", "CTG"),
    "M": ("ATG",), "N": ("AAT", "AAC"), "P": ("CCT", "CCC", "CCA", "CCG"),
    "Q": ("CAA", "CAG"), "R": ("CGT", "CGC", "CGA", "CGG", "AGA", "AGG"),
    "S": ("TCT", "TCC", "TCA", "TCG", "AGT", "AGC"),
    "T": ("ACT", "ACC", "ACA", "ACG"), "V": ("GTT", "GTC", "GTA", "GTG"),
    "W": ("TGG",), "Y": ("TAT", "TAC"),
}
PROTEIN = "MADEFGHIKLMNPQRSTVWY"
FORMATS = {
    "Synthetic IgG": [("Heavy chain DNA", 0), ("Light chain DNA", 1)],
    "Synthetic VHH": [("VHH amino-acid sequence", "AA")],
    "Synthetic multispecific": [
        ("Binding domain A DNA", 0), ("Binding domain B DNA", 1),
        ("Common light chain DNA", 2), ("Unscored construct fragment", "AA"),
    ],
    "Synthetic ADC": [("Antibody heavy chain DNA", 2), ("Antibody light chain DNA", 1)],
}
ADC_DETAILS = {
    "molecule_format": "Synthetic IgG ADC",
    "payload": "Synthetic payload description; not experimental data",
    "linker": "Synthetic linker description",
    "conjugation_sites": "Heavy-chain K248 (numbering as reported)",
    "dar_distribution": "DAR 0: 10%; DAR 2: 40%; DAR 4: 50%",
    "source": "Synthetic replay fixture",
    "conditions": "No experimental conditions; fixture only",
    "notes": "Retain the reported notation verbatim.",
}


def coding_dna(variant):
    if variant is None:
        return "ACGTACGTACGT"
    codons = [CODONS[amino][(variant + index) % len(CODONS[amino])]
              for index, amino in enumerate(PROTEIN)]
    return "".join(codons) + "TAA"


def import_component(path, candidate, label, variant, ordinal):
    source = path.parent / f"component-{ordinal}.gb"
    if variant == "AA":
        source = source.with_suffix(".fasta")
        source.write_text(f">SYN{ordinal:04d} {label}\n{PROTEIN}\n", encoding="ascii")
        packet = imports.parse_file(source)
    else:
        sequence = coding_dna(variant)
        record = SeqRecord(Seq(sequence), id=f"SYN{ordinal:04d}.1", name=f"SYN{ordinal:04d}",
                           description="Synthetic component hierarchy UI fixture")
        record.annotations.update({"molecule_type": "DNA", "topology": "linear",
                                   "source": "synthetic fixture", "organism": "Synthetic fixture",
                                   "date": "01-JAN-2020", "accessions": [record.id.split(".")[0]]})
        protein = str(Seq(sequence[:-3]).translate(table=1))
        record.features.append(SeqFeature(
            FeatureLocation(0, len(sequence), strand=1), type="CDS",
            qualifiers={"label": [label], "codon_start": ["1"], "transl_table": ["1"],
                        "translation": [protein]},
        ))
        SeqIO.write(record, source, "genbank")
        packet = imports.parse_file(source)
    item = packet["records"][0]
    item["candidate"] = candidate
    item["component"] = label
    design_record = None
    if candidate == "Synthetic VHH":
        design_record = {
            "base_dataset": "Synthetic fixture",
            "base_label": "Synthetic VHH source",
            "base_hash": "synthetic-source-hash",
            "intent": "Compare synthetic paratope variants",
            "operations": [],
        }
    project.commit(path, packet, design_record=design_record)
    summary = project.summary(path)
    candidate_id = next(row["id"] for row in summary["candidates"] if row["label"] == candidate)
    component = next(row for row in summary["components"]
                     if row["candidate"] == candidate_id and row["label"] == label)
    if variant == "AA":
        return component, None
    detail = project.component_detail(path, component["id"])
    feature = next(index for index, value in enumerate(detail["features"])
                   if value["type"] == "CDS")
    analysis = codon_metrics.calculate(detail, feature, "human")
    project.commit_codon_analysis(path, component["id"], analysis)
    return component, {"CAI": analysis["cai"], "tAI": analysis["tai"]}


def metric_keys(page):
    return page.evaluate("""() => {
      const names=[...new Set(metricGroups.map(([, [row]])=>row.metric))];
      return Object.fromEntries(names.map(name=>{
        const values=name==="CAI"||name==="tAI"?componentMatrixValues:matrixValues;
        const entry=metricGroups.find(([key,[row]])=>row.metric===name&&
          [...values([key]).get(key).values()].some(rows=>rows.some(item=>item.value!=null)));
        return [name,entry?.[0]];
      }).filter(([,key])=>key));
    }""")


def exercise_factory(candidate_ids, components, expected, parent_values, reopen, screenshot):
    displayed = {}
    def exercise(page, _pid):
        expect(page.locator("#tree .candidate")).to_have_count(len(candidate_ids), timeout=20000)
        page.wait_for_function("metricGroups.length >= 3")
        keys = metric_keys(page)
        assert all(name in keys for name in ("Fixture parent value", "CAI", "tAI")), keys
        selected = next(part for part in components["Synthetic IgG"] if part["label"] == "Heavy chain DNA")
        adc_id=candidate_ids["Synthetic ADC"]
        adc_group=page.locator(f'.candidate[data-key="{adc_id}"]')
        details_button=adc_group.get_by_role("button",name="Molecular details for Synthetic ADC")
        details_button.click()
        expect(page.locator("#candidateDetailsName")).to_have_text("Synthetic ADC")
        for key,value in ADC_DETAILS.items():
            field=page.locator("#"+{
                "molecule_format":"candidateMoleculeFormat","payload":"candidatePayload",
                "linker":"candidateLinker","conjugation_sites":"candidateConjugationSites",
                "dar_distribution":"candidateDarDistribution","source":"candidateDetailsSource",
                "conditions":"candidateDetailsConditions","notes":"candidateDetailsNotes",
            }[key])
            if not reopen:
                field.fill(value)
            assert field.input_value()==value, (key,field.input_value(),value)
        assert "not mapped to sequence or structure" in page.locator(".candidate-details-boundary").inner_text()
        assert "DAR stays a distribution" in page.locator(".candidate-details-boundary").inner_text() or \
            "DAR remains a distribution" in page.locator(".candidate-details-boundary").inner_text()
        detail_screenshot=screenshot.with_name(screenshot.stem+"-molecular-details.png")
        page.screenshot(path=str(detail_screenshot))
        if not reopen:
            page.get_by_role("button",name="Save details").click()
            expect(page.locator("#candidateDetailsDialog")).not_to_be_visible()
            page.wait_for_function("project.candidates.find(c=>c.label==='Synthetic ADC')?.molecular_details?.dar_distribution")
        else:
            page.locator("#candidateDetailsDialog .close").click()
        observed={"candidate_molecular_details":ADC_DETAILS,"details_screenshot":detail_screenshot.name,
                  "reopened":reopen}
        if reopen:
            assert page.evaluate("view.component") == selected["id"]
            assert set(page.evaluate("view.tableColumns")) == set(keys.values())
        if not reopen:
            page.locator("#columnsMenu").click()
            labels = page.locator("#metricColumns label")
            for index in range(labels.count()):
                label = labels.nth(index)
                key=page.evaluate("index => metricGroups[index][0]",index)
                should_show=key in keys.values()
                checkbox=label.locator("input")
                if checkbox.is_checked()!=should_show:
                    if should_show: checkbox.check()
                    else: checkbox.uncheck()
            page.locator("#columnsDialog .close").click()
        expect(page.locator("#tree > .matrix-head .metric-column")).to_have_count(3)
        assert page.evaluate("metricColumns().length") == 3

        observed.update({"candidate_rows": {}, "component_rows": {}, "metrics": keys,
                        "synthetic_fixture": True, "reopened": reopen})

        # Candidate text search and exact sequence search are separate controls.
        text_search=page.locator("#filter")
        expect(text_search).to_have_attribute("placeholder","Text search")
        expect(text_search).to_have_attribute("aria-label","Search names, notes, and design intent")
        selection_before_text=page.evaluate("view.component")
        text_search.fill("REPORTED NOTATION")
        expect(page.locator("#tree .candidate")).to_have_count(1)
        adc_group=page.locator(f'.candidate[data-key="{candidate_ids["Synthetic ADC"]}"]')
        expect(adc_group).to_be_visible()
        adc_child_rows=adc_group.locator(":scope > .component-row").count()
        assert adc_child_rows==len(components["Synthetic ADC"])
        assert page.locator("#count").inner_text()=="1/4"
        text_search.fill("paratope variants")
        expect(page.locator("#tree .candidate")).to_have_count(1)
        expect(page.locator(f'.candidate[data-key="{candidate_ids["Synthetic VHH"]}"]')).to_be_visible()
        assert page.locator("#count").inner_text()=="1/4"
        text_search.fill("ATG")
        expect(page.locator("#tree .candidate")).to_have_count(0)
        expect(page.locator("#tree .filter-empty")).to_have_text("No matching candidates.")
        assert page.locator("#count").inner_text()=="0/4"
        text_search.fill("")
        expect(page.locator("#tree .candidate")).to_have_count(len(candidate_ids))
        assert page.evaluate("view.component")==selection_before_text
        observed["text_search"]={"notes_query":"REPORTED NOTATION","notes_match":"Synthetic ADC",
            "design_intent_query":"paratope variants","design_intent_match":"Synthetic VHH",
            "sequence_like_text_query":"ATG","sequence_like_text_matches":0,
            "case_insensitive":True,"selection_unchanged":True,
            "matching_parent_child_rows_preserved":adc_child_rows}

        sort_state = page.evaluate("view.tableSort")
        sort_desc = sort_state.get("desc", True) if isinstance(sort_state, dict) else True
        def expected_order(label):
            def sort_key(part):
                value=expected.get(part["id"],{}).get("CAI")
                return (value is None, (-value if sort_desc else value) if value is not None else 0.0)
            return [part["id"] for part in sorted(components[label],key=sort_key)]
        candidate_order = page.locator("#tree .candidate").evaluate_all(
            "els => els.map(row => row.dataset.key)")
        if reopen:
            assert sort_state.get("key") == keys["CAI"]
            sort_desc = sort_state["desc"]
            for label, candidate_id in candidate_ids.items():
                group = page.locator(f'.candidate[data-key="{candidate_id}"]')
                order = group.locator(":scope > .component-row").evaluate_all(
                    "els => els.map(row => row.dataset.key)")
                assert order == expected_order(label), (label, order, expected_order(label))
        for label, candidate_id in candidate_ids.items():
            group = page.locator(f'.candidate[data-key="{candidate_id}"]')
            expect(group).to_be_visible()
            cells = group.locator(":scope > summary .candidate-value").evaluate_all(
                "els => els.map(cell => ({metric:cell.dataset.metric,value:cell.textContent}))")
            by_key = {row["metric"]: row["value"] for row in cells}
            assert by_key[keys["CAI"]] == "—", (label, "CAI leaked to candidate", by_key)
            assert by_key[keys["tAI"]] == "—", (label, "tAI leaked to candidate", by_key)
            assert by_key[keys["Fixture parent value"]] == f'{parent_values[label]} fixture units', by_key
            observed["candidate_rows"][label] = by_key
            expect(group.locator(":scope > .component-row")).to_have_count(len(components[label]))
            for part in components[label]:
                row = group.locator(f'.component-row[data-key="{part["id"]}"]')
                values = row.locator(".component-value").evaluate_all(
                    "els => els.map(cell => ({metric:cell.dataset.metric,value:cell.textContent,title:cell.title}))")
                by_metric = {item["metric"]: item for item in values}
                assert set(by_metric) == set(keys.values()), (label, part, by_metric)
                assert by_metric[keys["Fixture parent value"]]["value"] == "—", (label, part, by_metric)
                analysis = expected.get(part["id"])
                for metric in ("CAI", "tAI"):
                    display = by_metric[keys[metric]]["value"]
                    if analysis is None:
                        assert display == "—", (label, part["label"], metric, display)
                    else:
                        target = format(analysis[metric], ".12g") + " index"
                        assert display == target, (label, part["label"], metric, display, target)
                observed["component_rows"][part["id"]] = {
                    "candidate": label, "label": part["label"],
                    "values": {metric: by_metric[keys[metric]]["value"] for metric in ("CAI", "tAI")},
                }

        headers = page.locator("#tree > .matrix-head .metric-column")
        cai_index = headers.evaluate_all("(els,key) => els.findIndex(row => row.dataset.metric===key)", keys["CAI"])
        assert cai_index >= 0
        sort_before = page.evaluate("view.tableSort")
        headers.nth(cai_index).locator(".metric-sort").click()
        page.wait_for_timeout(200)
        sort_state = page.evaluate("view.tableSort")
        assert sort_state["key"] == keys["CAI"], sort_state
        sort_desc = sort_state["desc"]
        if isinstance(sort_before,dict) and sort_before.get("key")==keys["CAI"]:
            assert sort_desc is not sort_before.get("desc"), (sort_before,sort_state)
        else:
            assert sort_desc is True, (sort_before,sort_state)
        assert page.locator("#tree .candidate").evaluate_all(
            "els => els.map(row => row.dataset.key)") == candidate_order
        for label, candidate_id in candidate_ids.items():
            group = page.locator(f'.candidate[data-key="{candidate_id}"]')
            order = group.locator(":scope > .component-row").evaluate_all(
                "els => els.map(row => row.dataset.key)")
            assert order == expected_order(label), (label, order, expected_order(label))
        observed["component_sort"] = "CAI descending inside each candidate; missing values last; candidate order unchanged"
        page.locator(f'#tree .component-row[data-key="{selected["id"]}"] button.part').click()
        expect(page.locator("#identity")).to_contain_text("Heavy chain DNA")
        page.wait_for_function("view.component !== null")
        assert page.evaluate("view.component") == selected["id"]
        text_search.fill("ATG")
        expect(page.locator("#tree .candidate")).to_have_count(0)
        page.locator("#motif").fill("ATG")
        page.locator("#motif").press("Enter")
        dna_positions=page.evaluate("""() => {
          const positions=[],sequence=detail.seq,motif="ATG";
          for(let index=sequence.indexOf(motif);index>=0;index=sequence.indexOf(motif,index+1))positions.push(index+1);
          return positions;
        }""")
        assert len(dna_positions)>=2, dna_positions
        expect(page.locator("#matchCount")).to_have_text(f"1/{len(dna_positions)}")
        expect(page.locator("#sequenceBody .motif-hit")).to_have_count(3)
        expect(page.locator("#pos")).to_have_value(str(dna_positions[0]))
        page.locator('#sequenceSearch button[aria-label="Next motif match"]').click()
        expect(page.locator("#matchCount")).to_have_text(f"2/{len(dna_positions)}")
        expect(page.locator("#pos")).to_have_value(str(dna_positions[1]))
        page.locator("#previousMatch").click()
        expect(page.locator("#matchCount")).to_have_text(f"1/{len(dna_positions)}")
        expect(page.locator("#pos")).to_have_value(str(dna_positions[0]))
        page.locator("#motifScope").select_option("selection")
        drag_sequence_range(page, 1, 10)
        assert page.evaluate("view.sequenceRange") == {
            "component": selected["id"], "start": 1, "end": 10,
        }
        page.locator("#motif").press("Enter")
        expect(page.locator("#matchCount")).to_have_text("1/2")
        expect(page.locator("#pos")).to_have_value("1")
        assert page.evaluate("view.sequenceRange.start===1&&view.sequenceRange.end===10")
        page.locator('#sequenceSearch button[aria-label="Next motif match"]').click()
        expect(page.locator("#matchCount")).to_have_text("2/2")
        expect(page.locator("#pos")).to_have_value("8")
        assert page.evaluate("view.sequenceRange.start===1&&view.sequenceRange.end===10")
        expect(page.locator("#sequenceBody .motif-hit")).to_have_count(3)
        text_search.fill("")
        selected_range_screenshot=screenshot.with_name(screenshot.stem+"-selected-range-search.png")
        page.screenshot(path=str(selected_range_screenshot))
        page.locator("#previousMatch").click()
        expect(page.locator("#matchCount")).to_have_text("1/2")
        expect(page.locator("#pos")).to_have_value("1")
        assert page.evaluate("view.sequenceRange.start===1&&view.sequenceRange.end===10")
        drag_sequence_range(page, 1, 7)
        assert page.evaluate("view.sequenceRange.start===1&&view.sequenceRange.end===7")
        expect(page.locator("#matchCount")).to_be_empty()
        page.locator("#motif").press("Enter")
        expect(page.locator("#matchCount")).to_have_text("1/1")
        expect(page.locator("#pos")).to_have_value("1")
        assert page.evaluate("view.sequenceRange.start===1&&view.sequenceRange.end===7")
        observed["dna_sequence_search"]={"motif":"ATG","match_positions":dna_positions,
                                          "highlighted_bases":3,
                                          "text_filter_matches":0}
        observed["selected_range_search"]={"range_1_10_hits":[1,8],"next_match_position":8,
            "previous_match_position":1,"range_persists_after_navigation":True,"range_1_7_hits":[1],
            "boundary_spanning_hits_excluded":True,"range_selected_by_pointer_drag":True,
            "screenshot":selected_range_screenshot.name}
        text_search.fill("")
        vhh=components["Synthetic VHH"][0]
        page.locator(f'#tree .component-row[data-key="{vhh["id"]}"] button.part').click()
        expect(page.locator("#identity")).to_contain_text("VHH amino-acid sequence")
        page.locator("#motif").fill("MADE")
        page.locator("#motif").press("Enter")
        expect(page.locator("#matchCount")).to_have_text("1/1")
        expect(page.locator("#sequenceBody .motif-hit")).to_have_count(4)
        observed["amino_acid_sequence_search"]={"motif":"MADE","matches":"1/1","highlighted_residues":4}
        page.locator("#motifScope").select_option("selection")
        page.locator("#motif").press("Enter")
        expect(page.locator("#matchCount")).to_have_text("Select a sequence range first.")
        observed["selected_range_without_selection"]="Shows a request to select a range; no search is run"
        page.locator("#motifScope").select_option("whole")
        page.locator("#motif").fill("YYYYYY")
        page.locator("#motif").press("Enter")
        expect(page.locator("#matchCount")).to_have_text("0 matches")
        expect(page.locator("#sequenceBody .motif-hit")).to_have_count(0)
        observed["sequence_search_no_match"]="0 matches; no position is selected by the query"
        page.locator("#motif").fill("")
        page.locator(f'#tree .component-row[data-key="{selected["id"]}"] button.part').click()
        expect(page.locator("#identity")).to_contain_text("Heavy chain DNA")
        page.evaluate("async () => await save()")
        page.screenshot(path=str(screenshot))
        displayed.update(observed)
        return observed
    return exercise, displayed


def build_project(path):
    project.create_project(path)
    components, expected, candidate_ids, parent_values = {}, {}, {}, {}
    ordinal = 0
    for candidate, definitions in FORMATS.items():
        components[candidate] = []
        for label, variant in definitions:
            ordinal += 1
            component, analysis = import_component(path, candidate, label, variant, ordinal)
            components[candidate].append(component)
            if analysis is not None:
                expected[component["id"]] = analysis
        candidate_ids[candidate] = components[candidate][0]["candidate"]
    source = path.parent / "synthetic-parent-values.csv"
    lines = ["candidate,metric,value,unit,kind,sample,conditions,source,event_time"]
    for index, candidate in enumerate(FORMATS, 1):
        parent_values[candidate] = index
        lines.append(f'{candidate},Fixture parent value,{index},fixture units,Computed,Synthetic GUI fixture,'
                     'not experimental,component hierarchy replay,')
    source.write_text("\n".join(lines) + "\n", encoding="utf-8")
    project.commit(path, imports.parse_file(source))
    return components, expected, candidate_ids, parent_values


def verify(output, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-component-matrix-") as tmp:
        path = Path(tmp) / "Synthetic component hierarchy.ais"
        components, expected, candidate_ids, parent_values = build_project(path)
        all_results = {}
        for label, app in (("source", None), ("package", executable)):
            if label == "package" and app is None:
                continue
            all_results[label] = {}
            for reopen in (False, True):
                run_label = "reopen" if reopen else "initial"
                evidence = output / f"{label}-{run_label}.png"
                exercise, displayed = exercise_factory(candidate_ids, components, expected, parent_values,
                                                       reopen, evidence)
                result = run(path, output, reopen, app, exercise, (1440, 920))
                all_results[label][run_label] = {**result, "displayed": displayed}
        result = {
            "pass": all(item["pass"] for app in all_results.values() for item in app.values()),
            "source": "Synthetic sequences and explicitly synthetic display values; not scientific results",
            "candidate_component_counts": {name: len(rows) for name, rows in components.items()},
            "codon_metrics": {components[label][index]["id"]: values
                              for label, defs in FORMATS.items() for index, (_, variant) in enumerate(defs)
                              if variant != "AA" and (values := expected.get(components[label][index]["id"]))},
            "candidate_molecular_details": ADC_DETAILS,
            "limitations": ["All ADC text is a synthetic fixture, not evidence about a real antibody or ADC.",
                            "Site numbering is retained as reported but is not mapped to sequence or structure.",
                            "DAR is stored as descriptive distribution text; no chemical structure or DAR inference is performed.",
                            "Q22 glycosylation, PTM, terminal processing, antigen and interaction annotations remain outside this replay."],
            "runs": all_results,
        }
        (output / "summary.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
        return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.output, args.executable), ensure_ascii=True))
