"""Replay annotated CDS registration and DNA/protein navigation in the Windows GUI."""
import argparse
import hashlib
import json
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from antibody_insight import imports, project
from desktop_replay import run


def prepare(path):
    project.create_project(path)
    packet = imports.parse_file(ROOT / "tests" / "fixtures" / "cds_codon_start_2.gb")
    record = packet["records"][0]
    project.commit(path, packet, [{"candidate": record["candidate"], "component": "Plasmid DNA"}])
    overview = project.summary(path)
    dna = next(item for item in overview["components"] if item["label"] == "Plasmid DNA")
    return overview, project.component_detail(path, dna["id"])


def register_and_return(page, _pid, output):
    page.locator("#tree .part").filter(has_text="Plasmid DNA").click()
    expect(page.locator("#identity")).to_contain_text("Plasmid DNA")
    page.locator('#sequenceBody .base[data-base="2"]').click()
    expect(page.locator("#codonIdentity")).to_contain_text("Translation 1 · M · ATG · DNA 2, 3, 4")
    expect(page.locator("#registerCdsTranslation")).to_be_visible()
    page.locator("#cdsProteinComponentName").fill("Heavy chain translation")
    page.screenshot(path=str(output / "cds-registration.png"))
    page.locator("#registerCdsTranslation").click()
    expect(page.locator("#identity")).to_contain_text("Heavy chain translation")
    expect(page.locator("#sequenceBody")).to_contain_text("M")
    expect(page.locator("#sequenceBody")).to_contain_text("A")
    expect(page.locator("#sequenceBody")).to_contain_text("Go to source codon")
    page.locator("#sequenceBody").get_by_text("Source", exact=True).click()
    page.locator("#sequenceBody").get_by_text("CDS translation source", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text("CDS feature 2")
    page.locator("#sequenceBody").evaluate("element => {element.scrollTop = element.scrollHeight}")
    page.screenshot(path=str(output / "registered-protein-source.png"))
    state = page.evaluate("""() => ({component:view.component, position:view.position,
      codingLink:view.codingLink, candidateCount:project.candidates.length,
      componentCount:project.components.length,
      derivationCount:project.sequence_derivations.length})""")
    assert state["codingLink"]["feature"] == 1, state
    assert state["candidateCount"] == 1 and state["componentCount"] == 2 and state["derivationCount"] == 1, state
    page.get_by_role("button", name="Go to source codon", exact=True).click()
    expect(page.locator("#identity")).to_contain_text("Plasmid DNA")
    expect(page.locator("#pos")).to_have_value("2")
    expect(page.locator("#codonIdentity")).to_contain_text("Translation 1 · M")
    page.evaluate("window.projectUI.flushAssistantView()")


def reopen_and_return(page, _pid, output):
    expect(page.locator("#identity")).to_contain_text("Plasmid DNA")
    page.locator('#sequenceBody .base[data-base="2"]').click()
    button = page.get_by_role("button", name="Inspect Heavy chain translation", exact=True)
    expect(button).to_be_visible()
    button.click()
    expect(page.locator("#identity")).to_contain_text("Heavy chain translation")
    expect(page.locator("#sequenceBody")).to_contain_text("Go to source codon")
    page.locator("#sequenceBody").get_by_text("Source", exact=True).click()
    page.locator("#sequenceBody").get_by_text("CDS translation source", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text("translation table 1")
    page.locator("#sequenceBody").evaluate("element => {element.scrollTop = element.scrollHeight}")
    page.screenshot(path=str(output / "registered-protein-after-reopen.png"))
    page.get_by_role("button", name="Go to source codon", exact=True).click()
    expect(page.locator("#identity")).to_contain_text("Plasmid DNA")
    expect(page.locator("#pos")).to_have_value("2")
    page.evaluate("window.projectUI.flushAssistantView()")


def verify(output, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-cds-translation-") as temporary:
        database = Path(temporary) / "CDS translation.ais"
        overview, dna = prepare(database)
        feature = next(item for item in dna["features"] if item.get("type") == "CDS")
        digest = hashlib.sha256(feature["translation"].encode("ascii")).hexdigest()
        first = run(database, output, False, executable, lambda page, pid: register_and_return(page, pid, output))
        after_registration = project.summary(database)
        derived = next(item for item in after_registration["components"] if item["kind"] == "AA")
        detail = project.component_detail(database, derived["id"])
        assert detail["seq"] == feature["translation"] == "MA"
        assert detail["candidate"] == dna["candidate"]
        assert detail["hash"] == dna["hash"]
        assert detail["derivation"]["translation_sha256"] == digest
        second = run(database, output, True, executable, lambda page, pid: reopen_and_return(page, pid, output))
        result = {
            "source_fixture": "Synthetic nonfunctional GenBank CDS with codon_start=2",
            "candidate": overview["candidates"][0]["label"],
            "source_file_sha256": dna["hash"],
            "source_cds_location": feature["location"],
            "translated_sequence": detail["seq"],
            "translated_sequence_sha256": digest,
            "same_candidate": True,
            "source_codon_to_protein_and_back": "passed",
            "separate_process_reopen_and_return": "passed",
            "first_process": first,
            "second_process": second,
        }
        (output / "summary.json").write_text(json.dumps(result, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.executable)
