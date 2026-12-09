"""Replay two public scFv plasmid imports, feature selection, CDS registration and restart."""
import argparse
import hashlib
import json
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from antibody_insight import imports, project
from desktop_replay import run
from file_replay import choose_file

CDS_CONTEXT_NOTES = (
    "unnamed protein product; scFv",
    "unnamed protein product; chloramphenicol resistance",
    "unnamed protein product; ampicillin resistance",
)


def load_dataset(path):
    path = Path(path).resolve()
    packet = imports.parse_file(path)
    if packet["mode"] != "sequence" or len(packet["records"]) != 1:
        raise ValueError("Each input must contain one annotated nucleotide sequence.")
    record = packet["records"][0]
    if record["kind"] != "DNA":
        raise ValueError("The public plasmid record was not parsed as DNA.")
    matches = [
        (index, feature)
        for index, feature in enumerate(record["features"])
        if feature.get("type") == "CDS"
        and any("scFv" in note for note in feature.get("qualifiers", {}).get("note", []))
    ]
    if len(matches) != 1:
        raise ValueError("Expected one CDS whose source note identifies it as scFv.")
    feature_index, feature = matches[0]
    if not feature.get("coding") or not feature.get("translation"):
        raise ValueError("The annotated scFv CDS does not have a verified translation.")
    notes = feature.get("qualifiers", {}).get("note", [])
    cds_context = []
    for index, item in enumerate(record["features"]):
        if item.get("type") != "CDS":
            continue
        cds_context.append({
            "feature_index_zero_based": index,
            "label": item["label"],
            "type": item["type"],
            "source_notes": item.get("qualifiers", {}).get("note", []),
            "location": item["location"],
            "verified_translation_length_aa": len(item["translation"]) if item.get("coding") else None,
            "translation_issue": item.get("translation_issue"),
        })
    if {note for item in cds_context for note in item["source_notes"]} != set(CDS_CONTEXT_NOTES):
        raise ValueError("The public record's three CDS context notes have changed.")
    if len(record["sequence"]) not in (4204, 4210):
        raise ValueError("Unexpected public plasmid length.")
    return {
        "path": path,
        "packet": packet,
        "record": record,
        "feature_index": feature_index,
        "feature": feature,
        "first_base": imports.codon_positions(feature, 1)[0],
        "notes": notes,
        "cds_context": cds_context,
        "translation_sha256": hashlib.sha256(feature["translation"].encode("ascii")).hexdigest(),
        "protein_label": record["candidate"] + " scFv",
    }


def import_dataset(page, pid, output, dataset):
    page.locator("#import").click()
    page.locator("#chooseFile").click()
    choose_file(pid, dataset["path"])
    preview = page.locator("#preview")
    expect(preview).to_contain_text(dataset["path"].name)
    preview.locator("details summary").click()
    for note in CDS_CONTEXT_NOTES:
        expect(preview).to_contain_text(note)
    preview.evaluate("element => {element.scrollTop = element.scrollHeight}")
    caption = " · ".join(dataset["notes"])
    expect(preview).to_contain_text(caption)
    page.screenshot(path=str(output / (dataset["record"]["candidate"] + "-import-preview.png")))
    page.locator("#confirm").click()
    expect(page.locator("#importDialog")).not_to_be_visible()


def register_sc_fv(page, output, dataset):
    captions = page.evaluate("""() => ({
      missing:featureCaption({label:'CDS',type:'CDS'}),
      empty:featureCaption({label:'CDS',type:'CDS',notes:[]}),
      supplied:featureCaption({label:'CDS',type:'CDS',notes:['source note']})
    })""")
    if captions != {"missing": "CDS", "empty": "CDS", "supplied": "CDS · source note"}:
        raise AssertionError(f"Source-note caption boundaries changed: {captions}")
    components = page.evaluate("""() => project.components
      .filter(item => item.kind === 'DNA')
      .map(item => ({id:item.id,label:item.label,kind:item.kind}))""")
    matches = [item for item in components if item["label"] == dataset["record"]["component"]]
    if len(matches) != 1:
        raise AssertionError(f"DNA component was not uniquely present: {matches}")
    page.locator(f'#tree .part[data-key="{matches[0]["id"]}"]').click()
    expect(page.locator("#identity")).to_contain_text(
        f'{dataset["record"]["candidate"]} / {dataset["record"]["component"]}')
    page.locator("#wholeRecord").click()
    expect(page.locator("#visibleRange")).to_have_text(f'1–{len(dataset["record"]["sequence"])} nt')

    annotation_summary = page.locator("#sequenceBody details summary").filter(has_text="Annotations (")
    annotation_summary.click()
    for note in CDS_CONTEXT_NOTES:
        expect(page.get_by_role("button", name="CDS · " + note, exact=True)).to_be_visible()
    annotation_summary.click()

    map_toggle = page.locator("#mapToggle")
    if map_toggle.get_attribute("aria-expanded") != "true":
        map_toggle.click()
    options = page.locator("#mapFeature option").evaluate_all(
        "nodes => nodes.map(option => ({value:option.value,text:option.textContent}))")
    for note in CDS_CONTEXT_NOTES:
        if not any(note in item["text"] for item in options):
            raise AssertionError(f"The map selector omits source feature context {note!r}: {options}")
    scfv_options = [item for item in options if "scFv" in item["text"]]
    if len(scfv_options) != 1:
        raise AssertionError(f"The map selector does not distinguish the scFv CDS: {options}")
    page.locator("#mapFeature").select_option(scfv_options[0]["value"])
    expect(page.locator("#pos")).to_have_value(str(dataset["first_base"]))
    expect(page.locator("#sequenceBody")).to_contain_text("unnamed protein product; scFv")
    page.screenshot(path=str(output / (dataset["record"]["candidate"] + "-circular-map-scfv-note.png")))
    map_toggle.click()
    expect(map_toggle).to_have_attribute("aria-expanded", "false")

    page.locator("#sequenceZoom").focus()
    page.locator("#sequenceZoom").press("End")
    expect(page.locator("#visibleRange")).to_have_text(
        f'{dataset["first_base"]}–{dataset["first_base"]} nt')
    expect(page.locator("#cdsFeature")).to_have_value(str(dataset["feature_index"]))
    page.locator(f'#sequenceBody .base[data-base="{dataset["first_base"]}"]').click()
    expect(page.locator("#codonIdentity")).to_contain_text(
        f'Translation 1 · {dataset["feature"]["translation"][0]}')
    expect(page.locator("#registerCdsTranslation")).to_be_visible()
    page.locator("#cdsProteinComponentName").fill(dataset["protein_label"])
    page.screenshot(path=str(output / (dataset["record"]["candidate"] + "-scfv-codon.png")))
    page.locator("#registerCdsTranslation").click()
    expect(page.locator("#identity")).to_contain_text(dataset["protein_label"])
    page.locator("#sequenceBody").get_by_text("Source", exact=True).click()
    page.locator("#sequenceBody").get_by_text("CDS translation source", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text(
        f'CDS feature {dataset["feature_index"] + 1}')
    expect(page.locator("#sequenceBody")).to_contain_text(
        f'{len(dataset["feature"]["translation"])} aa')
    page.locator("#sequenceBody").get_by_role("button", name="Go to source codon", exact=True).click()
    expect(page.locator("#identity")).to_contain_text(
        f'{dataset["record"]["candidate"]} / {dataset["record"]["component"]}')
    expect(page.locator("#pos")).to_have_value(str(dataset["first_base"]))
    expect(page.locator("#cdsFeature")).to_have_value(str(dataset["feature_index"]))
    page.evaluate("window.projectUI.flushAssistantView()")


def reopen_and_return(page, _pid, output, dataset):
    expect(page.locator("#identity")).to_contain_text(
        f'{dataset["record"]["candidate"]} / {dataset["record"]["component"]}')
    expect(page.locator("#pos")).to_have_value(str(dataset["first_base"]))
    expect(page.locator("#visibleRange")).to_have_text(
        f'{dataset["first_base"]}–{dataset["first_base"]} nt')
    expect(page.locator("#cdsFeature")).to_have_value(str(dataset["feature_index"]))
    page.locator(f'#sequenceBody .base[data-base="{dataset["first_base"]}"]').click()
    inspect = page.get_by_role("button", name=f'Inspect {dataset["protein_label"]}', exact=True)
    expect(inspect).to_be_visible()
    inspect.click()
    expect(page.locator("#identity")).to_contain_text(dataset["protein_label"])
    page.locator("#sequenceBody").get_by_text("Source", exact=True).click()
    page.locator("#sequenceBody").get_by_text("CDS translation source", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text(
        f'{len(dataset["feature"]["translation"])} aa')
    page.screenshot(path=str(output / "pQE2C11sFv-after-restart.png"))
    page.locator("#sequenceBody").get_by_role("button", name="Go to source codon", exact=True).click()
    expect(page.locator("#identity")).to_contain_text(
        f'{dataset["record"]["candidate"]} / {dataset["record"]["component"]}')
    expect(page.locator("#pos")).to_have_value(str(dataset["first_base"]))
    page.evaluate("window.projectUI.flushAssistantView()")
    if dataset["record"]["candidate"] == "LT727364.1":
        page.screenshot(path=str(output / "pQE2C11sFv-source-codon-after-restart.png"))


def verify(output, input_a, input_b, executable=None):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    datasets = [load_dataset(input_a), load_dataset(input_b)]
    if datasets[0]["record"]["candidate"] == datasets[1]["record"]["candidate"]:
        raise ValueError("The two public plasmids must remain separate candidates.")
    external_requests = []

    def track_request(request):
        parsed = urlsplit(request.url)
        if parsed.scheme in {"https", "http"} and parsed.hostname not in {
                "127.0.0.1", "localhost", "::1"}:
            external_requests.append(request.url)

    with tempfile.TemporaryDirectory(prefix="antibody-insight-public-plasmids-") as temporary:
        database = Path(temporary) / "public scFv plasmids.ais"
        project.create_project(database)
        first = run(database, output, False, executable,
                    lambda page, pid: (page.on("request", track_request),
                                      [import_dataset(page, pid, output, dataset) for dataset in datasets],
                                      [register_sc_fv(page, output, dataset) for dataset in datasets]))
        saved = project.summary(database)
        if len(saved["candidates"]) != 2 or len(saved["components"]) != 4:
            raise AssertionError("Two plasmids and their two registered scFv proteins should be saved.")
        dataset_evidence = []
        for dataset in datasets:
            record = dataset["record"]
            candidates = [item for item in saved["candidates"] if item["label"] == record["candidate"]]
            if len(candidates) != 1:
                raise AssertionError(f"Imported candidate was not unique in the project: {candidates}")
            candidate_id = candidates[0]["id"]
            dna_rows = [item for item in saved["components"]
                        if item["kind"] == "DNA" and item["label"] == record["component"]]
            if len(dna_rows) != 1 or dna_rows[0]["candidate"] != candidate_id:
                raise AssertionError(f"Imported plasmid was not unique on its candidate: {dna_rows}")
            dna = project.component_detail(database, dna_rows[0]["id"])
            derived_rows = [item for item in saved["components"]
                            if item["kind"] == "AA" and item["candidate"] == candidate_id]
            if len(derived_rows) != 1:
                raise AssertionError(f"Registered scFv was not retained with its source candidate: {derived_rows}")
            derived = project.component_detail(database, derived_rows[0]["id"])
            if (dna["hash"] != dataset["packet"]["sha"]
                    or dna["seq"] != record["sequence"]
                    or derived["seq"] != dataset["feature"]["translation"]
                    or derived["candidate"] != dna["candidate"]
                    or derived["derivation"]["feature_index"] != dataset["feature_index"]):
                raise AssertionError("The plasmid, scFv translation or same-candidate provenance changed.")
            dataset_evidence.append({
                "accession": record["candidate"],
                "source_url": f"https://www.ncbi.nlm.nih.gov/nuccore/{record['candidate']}",
                "plasmid_length_nt": len(record["sequence"]),
                "plasmid_sha256": dna["hash"],
                "feature_count": len(dna["features"]),
                "cds_annotation_context": dataset["cds_context"],
                "scfv_feature_index_zero_based": dataset["feature_index"],
                "scfv_location": dataset["feature"]["location"],
                "scfv_source_note": dataset["notes"],
                "scfv_translation_length_aa": len(derived["seq"]),
                "scfv_translation_sha256": dataset["translation_sha256"],
                "registered_same_candidate": True,
                "source_codon_round_trip": True,
            })
        if len(saved["sequence_derivations"]) != 2:
            raise AssertionError("Both scFv translations should retain a source derivation.")
        second = run(database, output, True, executable,
                     lambda page, pid: (page.on("request", track_request),
                                        reopen_and_return(page, pid, output, datasets[1])))
    if external_requests:
        raise AssertionError(f"The local GUI made external HTTP requests: {external_requests}")
    if first["errors"] or second["errors"]:
        raise AssertionError(f"The GUI raised page errors: {first['errors'] + second['errors']}")
    evidence = {
        "objective": "Import two complete public circular scFv plasmids and expose source CDS notes for selecting the correct GOI.",
        "public_records": dataset_evidence,
        "import_preview_and_feature_context": "passed",
        "source_note_caption_boundary": {
            "missing_or_empty_note": "generic CDS label remains unchanged",
            "provided_note": "displayed beside the generic CDS label",
        },
        "circular_map_and_note_based_scFv_selection": "passed",
        "whole_plasmid_to_single_codon": "passed",
        "same_candidate_cds_registration_and_return": "passed",
        "separate_process_reopen_and_return": "passed",
        "external_http_requests": 0,
        "first_process": first,
        "second_process": second,
        "scope_limit": "Two public bacterial scFv plasmids; no antigen specificity or affinity is inferred, and this is not researcher-provided pDNA or a full three-antibody CDR/FR acceptance run.",
    }
    (output / "summary.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--input-a", required=True, type=Path)
    parser.add_argument("--input-b", required=True, type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.input_a, args.input_b, args.executable)
