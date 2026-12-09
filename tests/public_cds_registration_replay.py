"""Replay CDS translation registration on a local GDPa1 public sequence pair.

The caller supplies the original CSV path. The CSV and sequence text are not
copied into the repository or evidence directory.
"""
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
from codon_design_replay import (
    CANDIDATES, COMPONENTS, DATASET, ROW_ID, SOURCE, genbank_packet, load_source,
)
from desktop_replay import run

EXPECTED_DATASET_SHA256 = "4fed9d17118d587a46b369e2dd40941f42506e40a7850d8d896de37742a29c37"
DNA_LABEL = COMPONENTS[1]
PROTEIN_LABEL = "Heavy chain translation"


def prepare(path, dataset_csv):
    dataset_csv = Path(dataset_csv).resolve()
    if dataset_csv.name != DATASET:
        raise ValueError(f"Expected the caller-supplied {DATASET} file.")
    csv_path, dataset_sha256, protein, dna, _recoded = load_source(dataset_csv.parent)
    if dataset_sha256 != EXPECTED_DATASET_SHA256:
        raise ValueError(f"Unexpected GDPa1 source bytes: {dataset_sha256}")
    if ROW_ID != "GDPa1-230" or SOURCE not in CANDIDATES:
        raise AssertionError("The public sequence replay identity changed unexpectedly.")

    project.create_project(path)
    packet = genbank_packet(
        SOURCE, dna, protein,
        f"Sequence source: GDPa1 v1.2 row {ROW_ID}. The CDS starts at base 10, derived by exact full translation match to the published heavy-chain protein. The original CSV is kept outside this project.",
        f"{ROW_ID}-translation-verified.gb",
    )
    dna_record = next(record for record in packet["records"] if record["kind"] == "DNA")
    packet["records"] = [dna_record]
    project.commit(path, packet)
    snapshot = project.summary(path)
    if len(snapshot["candidates"]) != 1 or len(snapshot["components"]) != 1:
        raise AssertionError("The registration path must start with DNA only.")
    dna_component = snapshot["components"][0]
    detail = project.component_detail(path, dna_component["id"])
    feature_index = next(i for i, feature in enumerate(detail["features"])
                         if feature.get("type") == "CDS" and feature.get("coding"))
    feature = detail["features"][feature_index]
    if feature["translation"] != protein:
        raise AssertionError("The generated CDS does not exactly translate to GDPa1-230 heavy chain.")
    if feature["location"] != f"[9:{len(dna)}](+)":
        raise AssertionError(f"Unexpected derived CDS boundary: {feature['location']}")
    first_codon_positions = imports.codon_positions(feature, 1)
    first_codon = "".join(detail["seq"][position - 1] for position in first_codon_positions)
    return {
        "dataset_sha256": dataset_sha256,
        "row_id": ROW_ID,
        "candidate": SOURCE,
        "candidate_id": snapshot["candidates"][0]["id"],
        "dna_length": len(dna),
        "protein_length": len(protein),
        "protein_sha256": hashlib.sha256(protein.encode("ascii")).hexdigest(),
        "genbank_sha256": packet["sha"],
        "source_component": dna_component["id"],
        "source_label": DNA_LABEL,
        "feature_index": feature_index,
        "feature_label": feature["label"],
        "feature_location": feature["location"],
        "first_codon_positions": first_codon_positions,
        "first_codon": first_codon,
        "first_residue": protein[0],
    }


def register_and_return(page, _pid, output, setup):
    page.locator(f'#tree .part[data-key="{setup["source_component"]}"]').click()
    expect(page.locator("#identity")).to_contain_text(f'{SOURCE} / {DNA_LABEL}')
    base = setup["first_codon_positions"][0]
    page.locator("#pos").fill(str(base))
    page.locator("#pos").press("Enter")
    page.locator(f'#sequenceBody .base[data-base="{base}"]').click()
    expect(page.locator("#codonIdentity")).to_contain_text(
        f'Translation 1 · {setup["first_residue"]} · {setup["first_codon"]} · DNA ' +
        ", ".join(map(str, setup["first_codon_positions"])))
    expect(page.locator("#registerCdsTranslation")).to_be_visible()
    page.locator("#cdsProteinComponentName").fill(PROTEIN_LABEL)
    page.screenshot(path=str(output / "registered-from-public-cds.png"))
    page.locator("#registerCdsTranslation").click()
    expect(page.locator("#identity")).to_contain_text(f"{SOURCE} / {PROTEIN_LABEL}")
    expect(page.locator("#sequenceBody")).to_contain_text("Go to source codon")
    page.locator("#sequenceBody").get_by_text("Source", exact=True).click()
    page.locator("#sequenceBody").get_by_text("CDS translation source", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text(
        f'CDS feature {setup["feature_index"] + 1}')
    expect(page.locator("#sequenceBody")).to_contain_text(
        f'{setup["protein_length"]} aa')
    page.locator("#sequenceBody").evaluate("element => {element.scrollTop = element.scrollHeight}")
    page.screenshot(path=str(output / "public-protein-source-provenance.png"))
    state = page.evaluate("""() => ({component:view.component, position:view.position,
      link:view.codingLink, candidateCount:project.candidates.length,
      componentCount:project.components.length, derivationCount:project.sequence_derivations.length,
      selectedSize:project.components.find(row=>row.id===view.component)?.size})""")
    assert state["link"]["feature"] == setup["feature_index"], state
    assert state["candidateCount"] == 1 and state["componentCount"] == 2, state
    assert state["derivationCount"] == 1 and state["selectedSize"] == setup["protein_length"], state
    page.get_by_role("button", name="Go to source codon", exact=True).click()
    expect(page.locator("#identity")).to_contain_text(f'{SOURCE} / {DNA_LABEL}')
    expect(page.locator("#pos")).to_have_value(str(base))
    page.evaluate("window.projectUI.flushAssistantView()")


def reopen_and_return(page, _pid, output, setup):
    base = setup["first_codon_positions"][0]
    expect(page.locator("#identity")).to_contain_text(f'{SOURCE} / {DNA_LABEL}')
    expect(page.locator("#pos")).to_have_value(str(base))
    page.locator(f'#sequenceBody .base[data-base="{base}"]').click()
    inspect = page.get_by_role("button", name=f"Inspect {PROTEIN_LABEL}", exact=True)
    expect(inspect).to_be_visible()
    inspect.click()
    expect(page.locator("#identity")).to_contain_text(f"{SOURCE} / {PROTEIN_LABEL}")
    page.locator("#sequenceBody").get_by_text("Source", exact=True).click()
    page.locator("#sequenceBody").get_by_text("CDS translation source", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text(
        f'{setup["protein_length"]} aa')
    page.locator("#sequenceBody").evaluate("element => {element.scrollTop = element.scrollHeight}")
    page.screenshot(path=str(output / "public-protein-after-reopen.png"))
    state = page.evaluate("""() => ({component:view.component, position:view.position,
      link:view.codingLink, selectedSize:project.components.find(row=>row.id===view.component)?.size})""")
    assert state["link"]["protein"] == state["component"], state
    assert state["selectedSize"] == setup["protein_length"], state
    page.get_by_role("button", name="Go to source codon", exact=True).click()
    expect(page.locator("#identity")).to_contain_text(f'{SOURCE} / {DNA_LABEL}')
    expect(page.locator("#pos")).to_have_value(str(base))
    page.evaluate("window.projectUI.flushAssistantView()")


def verify(output, dataset_csv, executable=None):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    external_requests = []

    def track_request(request):
        parsed = urlsplit(request.url)
        if (parsed.scheme in {"https", "http"}
                and parsed.hostname not in {"127.0.0.1", "localhost", "::1"}):
            external_requests.append(request.url)

    with tempfile.TemporaryDirectory(prefix="antibody-insight-public-cds-") as temporary:
        database = Path(temporary) / "GDPa1 CDS registration.ais"
        setup = prepare(database, dataset_csv)
        result = run(database, output, False, executable,
                     lambda page, pid: (page.on("request", track_request),
                                        register_and_return(page, pid, output, setup)))
        after_registration = project.summary(database)
        derived = next(row for row in after_registration["components"] if row["kind"] == "AA")
        detail = project.component_detail(database, derived["id"])
        if len(detail["seq"]) != setup["protein_length"]:
            raise AssertionError("The registered protein length differs from the public protein.")
        if hashlib.sha256(detail["seq"].encode("ascii")).hexdigest() != setup["protein_sha256"]:
            raise AssertionError("The registered AA sequence differs from the public protein sequence.")
        if detail["candidate"] != setup["candidate_id"]:
            raise AssertionError("The protein component was not kept on its source candidate.")
        if detail["derivation"]["translation_sha256"] != setup["protein_sha256"]:
            raise AssertionError("The saved translation hash differs from the public protein hash.")
        restored = run(database, output, True, executable,
                       lambda page, pid: (page.on("request", track_request),
                                          reopen_and_return(page, pid, output, setup)))
        if external_requests:
            raise AssertionError(f"The local GUI made external HTTP requests: {external_requests}")
        evidence = {
            "objective": "Register a publicly paired, full-length antibody DNA/protein sequence through the local UI and preserve exact codon navigation after process restart.",
            "public_dataset": DATASET,
            "dataset_url": "https://github.com/ginkgobioworks/abdev-benchmark/blob/main/data/GDPa1_v1.2_20250814.csv",
            "source_license_note": "The dataset is not redistributed. The caller-supplied CSV is kept outside the repository and removed by the caller after replay.",
            "source_row_id": setup["row_id"],
            "source_csv_sha256": setup["dataset_sha256"],
            "source_boundary": "CDS begins at base 10, derived by exact full translation match to the published protein; not a physical plasmid annotation.",
            "dna_length_nt": setup["dna_length"],
            "protein_length_aa": setup["protein_length"],
            "source_genbank_sha256": setup["genbank_sha256"],
            "protein_sequence_sha256": setup["protein_sha256"],
            "registered_sequence_matches_public_protein_exactly": True,
            "same_candidate_and_one_derivation_record": True,
            "codon_to_protein_and_back": "passed",
            "separate_process_reopen_and_back": "passed",
            "external_http_requests": 0,
            "first_process": result,
            "second_process": restored,
        }
        (output / "summary.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--csv", required=True, type=Path,
                        help="Original GDPa1 CSV, kept outside the repository.")
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.csv, args.executable)
