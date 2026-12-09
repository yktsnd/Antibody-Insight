"""Replay verified SnapGene CDS registration and restart navigation in the Windows GUI."""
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

DNA_LABEL = "SnapGene plasmid"
PROTEIN_LABEL = "KanR protein"
FEATURE_INDEX = 6


def prepare(database, snapgene_file):
    packet = imports.parse_file(snapgene_file)
    if packet["mode"] != "sequence" or len(packet["records"]) != 1:
        raise ValueError("Provide one annotated SnapGene DNA record.")
    record = packet["records"][0]
    feature = record["features"][FEATURE_INDEX]
    if feature.get("type") != "CDS" or not feature.get("coding"):
        raise ValueError("The selected SnapGene feature is not a verified CDS.")
    project.create_project(database)
    project.commit(database, packet, [{"candidate": record["candidate"], "component": DNA_LABEL}])
    overview = project.summary(database)
    dna = next(item for item in overview["components"] if item["label"] == DNA_LABEL)
    return overview, project.component_detail(database, dna["id"])


def register_and_return(page, _pid, output, dna, feature):
    codon_positions = imports.codon_positions(feature, 1)
    first_base = codon_positions[0]
    first_residue = feature["translation"][0]
    page.locator("#tree .part").filter(has_text=DNA_LABEL).click()
    expect(page.locator("#identity")).to_contain_text(DNA_LABEL)
    page.locator("#cdsFeature").select_option(str(FEATURE_INDEX))
    page.locator("#pos").fill(str(first_base))
    page.locator("#pos").press("Enter")
    expect(page.locator("#pos")).to_have_value(str(first_base))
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
    expect(page.locator("#identity")).to_contain_text(DNA_LABEL)
    expect(page.locator("#pos")).to_have_value(str(first_base))
    page.evaluate("window.projectUI.flushAssistantView()")


def reopen_and_return(page, _pid, output, first_base):
    page.locator("#tree .part").filter(has_text=DNA_LABEL).click()
    expect(page.locator("#identity")).to_contain_text(DNA_LABEL)
    page.locator("#cdsFeature").select_option(str(FEATURE_INDEX))
    page.locator("#pos").fill(str(first_base))
    page.locator("#pos").press("Enter")
    expect(page.locator("#pos")).to_have_value(str(first_base))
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
    expect(page.locator("#identity")).to_contain_text(DNA_LABEL)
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
        overview, dna = prepare(database, snapgene_file)
        feature = dna["features"][FEATURE_INDEX]
        first_base = imports.codon_positions(feature, 1)[0]
        protein_sha = hashlib.sha256(feature["translation"].encode("ascii")).hexdigest()
        first = run(database, output, False, executable,
                    lambda page, pid: (page.on("request", track_request),
                                       register_and_return(page, pid, output, dna, feature)))
        after = project.summary(database)
        derived = next(item for item in after["components"] if item["kind"] == "AA")
        detail = project.component_detail(database, derived["id"])
        if (detail["seq"] != feature["translation"] or len(detail["seq"]) != 269
                or hashlib.sha256(detail["seq"].encode("ascii")).hexdigest() != protein_sha
                or detail["candidate"] != dna["candidate"]
                or detail["derivation"]["feature_index"] != FEATURE_INDEX):
            raise AssertionError("The registered protein, source candidate or annotation changed.")
        second = run(database, output, True, executable,
                     lambda page, pid: (page.on("request", track_request),
                                        reopen_and_return(page, pid, output, first_base)))
        if external_requests:
            raise AssertionError(f"The local GUI made external HTTP requests: {external_requests}")
        if first["errors"] or second["errors"]:
            raise AssertionError(f"The GUI raised page errors: {first['errors'] + second['errors']}")
        evidence = {
            "objective": "Register one verified CDS from a public SnapGene DNA file and return to its source codon after a separate-process restart.",
            "public_fixture": "Biopython Tests/SnapGene/pFA-KanMX4.dna",
            "fixture_url": "https://github.com/biopython/biopython/blob/master/Tests/SnapGene/pFA-KanMX4.dna",
            "fixture_file_sha256": hashlib.sha256(Path(snapgene_file).read_bytes()).hexdigest(),
            "dna_length_nt": len(dna["seq"]),
            "cds_feature_index_zero_based": FEATURE_INDEX,
            "cds_feature_location": feature["location"],
            "translation_length_aa_excluding_verified_stop": len(detail["seq"]),
            "translation_sha256": protein_sha,
            "same_candidate_and_source_annotation": True,
            "source_codon_to_protein_and_back": "passed",
            "separate_process_reopen_and_return": "passed",
            "external_http_requests": 0,
            "first_process": first,
            "second_process": second,
            "scope_limit": "Public plasmid fixture, not a researcher antibody plasmid; separate mismatching CDS remains unverified and rejected.",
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
