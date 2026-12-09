"""Replay verified SnapGene CDS registration and restart navigation in the Windows GUI."""
import argparse
import hashlib
import json
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from Bio.Seq import Seq
from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from antibody_insight import imports, project
from desktop_replay import run
from file_replay import choose_file

PROTEIN_LABEL = "KanR protein"
FEATURE_INDEX = 6
MISMATCH_FEATURE_INDEX = 7


def prepare(database, snapgene_file):
    packet = imports.parse_file(snapgene_file)
    if packet["mode"] != "sequence" or len(packet["records"]) != 1:
        raise ValueError("Provide one annotated SnapGene DNA record.")
    record = packet["records"][0]
    feature = record["features"][FEATURE_INDEX]
    if feature.get("type") != "CDS" or not feature.get("coding"):
        raise ValueError("The selected SnapGene feature is not a verified CDS.")
    mismatch = record["features"][MISMATCH_FEATURE_INDEX]
    if (mismatch.get("type") != "CDS" or mismatch.get("coding")
            or not mismatch.get("translation_issue")):
        raise ValueError("The boundary SnapGene CDS should remain visibly unverified.")
    source_translation = mismatch["qualifiers"]["translation"][0]
    table = int(mismatch["qualifiers"].get("transl_table", [1])[0])
    segments = []
    for low, high, strand in mismatch["parts"]:
        segment = Seq(record["sequence"][low - 1:high])
        if strand == -1:
            segment = segment.reverse_complement()
        elif strand != 1:
            raise ValueError("The boundary CDS has no explicit strand.")
        segments.append(segment)
    calculated_translation = str(Seq("").join(segments).translate(table=table))
    if (len(source_translation) != len(calculated_translation) + 1
            or not source_translation.endswith("*")
            or not calculated_translation.endswith("*")
            or source_translation[:23] != calculated_translation[:23]
            or source_translation[24:] != calculated_translation[23:]):
        raise ValueError("The public fixture's AmpR mismatch is no longer a single inserted residue after aa 23.")
    mismatch["diagnostic"] = {
        "qualifier_length_including_stop": len(source_translation),
        "sequence_translation_length_including_stop": len(calculated_translation),
        "single_residue_insertion_after_aa": 23,
    }
    project.create_project(database)
    return packet, record, feature, mismatch


def register_and_return(page, pid, output, input_file, record, feature, mismatch):
    codon_positions = imports.codon_positions(feature, 1)
    first_base = codon_positions[0]
    first_residue = feature["translation"][0]
    page.locator("#import").click()
    page.locator("#chooseFile").click()
    choose_file(pid, input_file)
    expect(page.locator("#preview")).to_contain_text(input_file.name)
    page.locator("#preview details summary").click()
    expect(page.locator("#preview")).to_contain_text("KanR")
    expect(page.locator("#preview")).to_contain_text(mismatch["label"])
    expect(page.locator("#preview")).to_contain_text(mismatch["translation_issue"])
    low, high, strand = feature["parts"][0]
    direction = "+" if strand == 1 else "−"
    expect(page.locator("#preview")).to_contain_text(f"{low}–{high} ({direction})")
    page.screenshot(path=str(output / "snapgene-import-preview.png"))
    page.locator("#preview").evaluate("element => {element.scrollTop=element.scrollHeight}")
    page.screenshot(path=str(output / "snapgene-ampR-unverified-preview.png"))
    page.locator("#confirm").click()
    expect(page.locator("#importDialog")).not_to_be_visible()
    expect(page.locator("#tree .part")).to_have_count(1)
    page.locator("#tree .part").first.click()
    expect(page.locator("#identity")).to_contain_text(
        f'{record["candidate"]} / {record["component"]}')
    page.locator("#wholeRecord").click()
    expect(page.locator("#visibleRange")).to_have_text(f'1–{len(record["sequence"])} nt')
    page.screenshot(path=str(output / "snapgene-whole-record.png"))
    page.locator("#sequenceBody details summary").filter(has_text="Annotations (").click()
    page.get_by_role("button", name="KanR · CDS", exact=True).click()
    expect(page.locator("#pos")).to_have_value(str(first_base))
    page.locator("#sequenceZoom").focus()
    page.locator("#sequenceZoom").press("End")
    expect(page.locator("#visibleRange")).to_have_text(f"{first_base}–{first_base} nt")
    expect(page.locator(f'#sequenceBody .base[data-base="{first_base}"]')).to_be_visible()
    page.locator("#sequenceBody details summary").filter(has_text="Annotations (").click()
    page.get_by_role("button", name="AmpR · CDS", exact=True).click()
    ampR_first_base = mismatch["parts"][0][1]
    expect(page.locator("#pos")).to_have_value(str(ampR_first_base))
    expect(page.locator("#visibleRange")).to_have_text(f"{ampR_first_base}–{ampR_first_base} nt")
    page.locator("#cdsFeature").select_option(str(MISMATCH_FEATURE_INDEX))
    expect(page.locator("#cdsFeature")).to_have_value(str(MISMATCH_FEATURE_INDEX))
    expect(page.locator("#sequenceBody")).to_contain_text(mismatch["translation_issue"])
    expect(page.locator("#registerCdsTranslation")).not_to_be_visible()
    page.screenshot(path=str(output / "snapgene-ampR-registration-blocked.png"))
    page.locator("#sequenceBody details summary").filter(has_text="Annotations (").click()
    page.get_by_role("button", name="KanR · CDS", exact=True).click()
    expect(page.locator("#pos")).to_have_value(str(first_base))
    page.locator("#cdsFeature").select_option(str(FEATURE_INDEX))
    expect(page.locator("#cdsFeature")).to_have_value(str(FEATURE_INDEX))
    page.locator(f'#sequenceBody .base[data-base="{first_base}"]').click()
    expect(page.locator("#codonIdentity")).to_contain_text(
        f"Translation 1 · {first_residue}")
    expect(page.locator("#registerCdsTranslation")).to_be_visible()
    page.locator("#cdsProteinComponentName").fill(PROTEIN_LABEL)
    page.screenshot(path=str(output / "snapgene-cds-before-registration.png"))
    page.locator("#registerCdsTranslation").click()
    expect(page.locator("#identity")).to_contain_text(PROTEIN_LABEL)
    expect(page.locator("#sequenceBody")).to_contain_text("Go to source codon")
    page.locator("#sequenceBody").get_by_text("Source", exact=True).click()
    page.locator("#sequenceBody").get_by_text("CDS translation source", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text(
        f"CDS feature {FEATURE_INDEX + 1}")
    expect(page.locator("#sequenceBody")).to_contain_text(
        f'{len(feature["translation"])} aa')
    state = page.evaluate("""() => ({component:view.component, position:view.position,
      link:view.codingLink, candidateCount:project.candidates.length,
      componentCount:project.components.length,
      derivationCount:project.sequence_derivations.length})""")
    assert state["link"]["feature"] == FEATURE_INDEX, state
    assert state["candidateCount"] == 1 and state["componentCount"] == 2, state
    assert state["derivationCount"] == 1, state
    page.get_by_role("button", name="Go to source codon", exact=True).click()
    expect(page.locator("#identity")).to_contain_text(record["component"])
    expect(page.locator("#pos")).to_have_value(str(first_base))
    page.evaluate("window.projectUI.flushAssistantView()")


def reopen_and_return(page, _pid, output, record, first_base):
    expect(page.locator("#identity")).to_contain_text(
        f'{record["candidate"]} / {record["component"]}')
    expect(page.locator("#pos")).to_have_value(str(first_base))
    expect(page.locator("#visibleRange")).to_have_text(f"{first_base}–{first_base} nt")
    expect(page.locator("#cdsFeature")).to_have_value(str(FEATURE_INDEX))
    page.locator("#cdsFeature").select_option(str(FEATURE_INDEX))
    page.locator(f'#sequenceBody .base[data-base="{first_base}"]').click()
    inspect = page.get_by_role("button", name=f"Inspect {PROTEIN_LABEL}", exact=True)
    expect(inspect).to_be_visible()
    inspect.click()
    expect(page.locator("#identity")).to_contain_text(PROTEIN_LABEL)
    expect(page.locator("#sequenceBody")).to_contain_text("Go to source codon")
    page.locator("#sequenceBody").get_by_text("Source", exact=True).click()
    page.locator("#sequenceBody").get_by_text("CDS translation source", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text("translation table 1")
    expect(page.locator("#sequenceBody")).to_contain_text("269 aa")
    page.locator("#sequenceBody").evaluate("element => {element.scrollTop = element.scrollHeight}")
    page.screenshot(path=str(output / "snapgene-cds-after-reopen.png"))
    page.get_by_role("button", name="Go to source codon", exact=True).click()
    expect(page.locator("#identity")).to_contain_text(record["component"])
    expect(page.locator("#pos")).to_have_value(str(first_base))
    page.evaluate("window.projectUI.flushAssistantView()")


def verify(output, snapgene_file, executable=None):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    external_requests = []

    def track_request(request):
        parsed = urlsplit(request.url)
        if parsed.scheme in {"https", "http"} and parsed.hostname not in {
                "127.0.0.1", "localhost", "::1"}:
            external_requests.append(request.url)

    with tempfile.TemporaryDirectory(prefix="antibody-insight-snapgene-cds-") as temporary:
        database = Path(temporary) / "SnapGene CDS registration.ais"
        packet, record, feature, mismatch = prepare(database, snapgene_file)
        first_base = imports.codon_positions(feature, 1)[0]
        protein_sha = hashlib.sha256(feature["translation"].encode("ascii")).hexdigest()
        first = run(database, output, False, executable,
                    lambda page, pid: (page.on("request", track_request),
                                       register_and_return(page, pid, output, snapgene_file,
                                                           record, feature, mismatch)))
        after = project.summary(database)
        if len(after["candidates"]) != 1 or len(after["components"]) != 2:
            raise AssertionError("Import and CDS registration should leave one candidate and two components.")
        dna_component = next(item for item in after["components"] if item["kind"] == "DNA")
        dna = project.component_detail(database, dna_component["id"])
        if dna["hash"] != packet["sha"] or dna["seq"] != record["sequence"]:
            raise AssertionError("The imported SnapGene bytes or sequence changed during UI import.")
        feature = dna["features"][FEATURE_INDEX]
        derived = next(item for item in after["components"] if item["kind"] == "AA")
        detail = project.component_detail(database, derived["id"])
        if (detail["seq"] != feature["translation"] or len(detail["seq"]) != 269
                or hashlib.sha256(detail["seq"].encode("ascii")).hexdigest() != protein_sha
                or detail["candidate"] != dna["candidate"]
                or detail["derivation"]["feature_index"] != FEATURE_INDEX):
            raise AssertionError("The registered protein, source candidate or annotation changed.")
        second = run(database, output, True, executable,
                     lambda page, pid: (page.on("request", track_request),
                                        reopen_and_return(page, pid, output, record, first_base)))
        if external_requests:
            raise AssertionError(f"The local GUI made external HTTP requests: {external_requests}")
        if first["errors"] or second["errors"]:
            raise AssertionError(f"The GUI raised page errors: {first['errors'] + second['errors']}")
        evidence = {
            "objective": "Register one verified CDS from a public SnapGene DNA file and return to its source codon after a separate-process restart.",
            "public_fixture": "Biopython Tests/SnapGene/pFA-KanMX4.dna",
            "fixture_url": "https://github.com/biopython/biopython/blob/master/Tests/SnapGene/pFA-KanMX4.dna",
            "fixture_file_sha256": hashlib.sha256(Path(snapgene_file).read_bytes()).hexdigest(),
            "product_import_dialog_preview_and_confirm": "passed",
            "dna_length_nt": len(dna["seq"]),
            "zoom_path": f'1–{len(dna["seq"])} nt → KanR CDS → {first_base}–{first_base} nt → codon 1',
            "cds_feature_index_zero_based": FEATURE_INDEX,
            "cds_feature_location": feature["location"],
            "translation_length_aa_excluding_verified_stop": len(detail["seq"]),
            "translation_sha256": protein_sha,
            "unverified_cds_feature": {
                "index_zero_based": MISMATCH_FEATURE_INDEX,
                "label": mismatch["label"],
                "translation_unavailable": True,
                "preview_issue": mismatch["translation_issue"],
                **mismatch["diagnostic"],
                "registration_attempted": False,
                "registration_control_available_in_GUI": False,
            },
            "same_candidate_and_source_annotation": True,
            "source_codon_to_protein_and_back": "passed",
            "separate_process_reopen_and_return": "passed",
            "component_position_zoom_and_CDS_restored_before_reopen_interaction": "passed",
            "external_http_requests": 0,
            "first_process": first,
            "second_process": second,
            "scope_limit": "Public non-antibody plasmid fixture, not a researcher antibody plasmid; the AmpR source translation differs by one inserted residue after amino acid 23 and remains unverified and unregistered.",
        }
        (output / "summary.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--input", required=True, type=Path,
                        help="Caller-supplied public or local .dna fixture.")
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.input, args.executable)
