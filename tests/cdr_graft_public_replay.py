"""Replay a public antibody CDR graft through the local desktop GUI."""
import argparse
import hashlib
import json
import sys
import tempfile
from pathlib import Path

from Bio import SeqIO
from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import imports, project, structures
from antibody_insight.numbering import domains as numbered_domains
from desktop_replay import run
from file_replay import choose_file
from public_maturation_reference_replay import (
    ENTRIES, author_scheme, entity_data, fetch_entry, observed_positions,
)


def create_public_project(path, chain_label, structure_file=None, structure_data=None):
    project.create_project(path)
    packet = imports.parse_file(ROOT / "examples" / "public-maturation-pair.csv")
    project.commit(path, packet)
    summary = project.summary(path)
    candidates = {row["id"]: row["label"] for row in summary["candidates"]}
    target = next(row for row in summary["components"] if row["label"] == chain_label
                  and candidates[row["candidate"]].startswith("C098"))
    donor = next(row for row in summary["components"] if row["label"] == chain_label
                 and candidates[row["candidate"]].startswith("C099"))
    target = project.component_detail(path, target["id"])
    donor = project.component_detail(path, donor["id"])
    structure_evidence = None
    if structure_file is not None:
        if chain_label != "Heavy chain" or structure_data is None:
            raise ValueError("The validated C098 heavy-chain reference structure is required.")
        entity, deposited_sequence = entity_data(structure_data, ENTRIES["C098"]["heavy"])
        if deposited_sequence != target["seq"]:
            raise AssertionError("The C098 Heavy sequence differs from the deposited 7N3G polymer sequence.")
        packet = structures.preview(structure_file, target)
        mapping = packet["mappings"].get("H")
        scheme = author_scheme(structure_data, "H")
        observed = observed_positions(structure_data, entity, "H")
        if mapping is None or len(mapping) != len(deposited_sequence):
            raise AssertionError("The 7N3G author Chain H did not map to the complete C098 sequence.")
        for position, author_position in enumerate(mapping, 1):
            independent = scheme.get(position) if position in observed else None
            if author_position != independent:
                raise AssertionError(("7N3G H mapping", position, author_position, independent))
        if mapping[26] != [27, ""] or deposited_sequence[26] != "F":
            raise AssertionError("C098 sequence 27 did not independently map to observed Phe H:27 in 7N3G.")
        structures.save(path, packet, "H", "Experimental")
        target = project.component_detail(path, target["id"])
        coordinate_raw = structure_file.read_bytes()
        structure_evidence = {"entry": "7N3G", "url": "https://files.rcsb.org/download/7N3G.cif",
                              "coordinate_file": structure_file.name, "coordinate_bytes": len(coordinate_raw),
                              "coordinate_sha256": hashlib.sha256(coordinate_raw).hexdigest(),
                              "experimental_method": structure_data.get("_exptl.method", [""])[0],
                              "author_chain": "H", "entity": entity,
                              "sequence_sha256": hashlib.sha256(deposited_sequence.encode("ascii")).hexdigest(),
                              "observed_positions": len(observed), "sequence_position_27": "F",
                              "author_residue_27": mapping[26],
                              "structure_id": target["structures"][-1]["id"]}
    return summary, target, donor, candidates, structure_evidence


def verify(output, executable=None, chain_label="Heavy chain", with_structure=False):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-cdr-graft-project-") as temp:
        database = Path(temp) / "Public CDR graft.ais"
        structure_file = structure_data = None
        if with_structure:
            source_dir = Path(temp) / "public-structure"
            source_dir.mkdir()
            structure_file, _structure_raw, structure_data = fetch_entry("7N3G", source_dir)
        summary, target, donor, candidates, structure_evidence = create_public_project(
            database, chain_label, structure_file, structure_data)
        target_numbering = numbered_domains(target["seq"], "imgt")["domains"]
        donor_numbering = numbered_domains(donor["seq"], "imgt")["domains"]
        target_domain_index, target_domain = next((index, row) for index, row in enumerate(target_numbering)
                                                  if row["complete"])
        donor_domain_index, donor_domain = next((index, row) for index, row in enumerate(donor_numbering)
                                                  if row["complete"] and row["chain"] == target_domain["chain"])
        target_cdr_rows = [row for row in target_domain["residues"] if row["region"] == "CDR1"]
        donor_cdr_rows = [row for row in donor_domain["residues"] if row["region"] == "CDR1"]
        target_cdr = "".join(row["aa"] for row in target_cdr_rows)
        donor_cdr = "".join(row["aa"] for row in donor_cdr_rows)
        if target_cdr == donor_cdr:
            raise AssertionError("The public target and donor CDR1 sequences are identical.")
        design_name = f"C098 with C099 IMGT CDR1 {target_domain['chain']}"
        observations = {"input": "examples/public-maturation-pair.csv",
                        "target": f"C098 {chain_label}", "donor": f"C099 {chain_label}",
                        "numbering": "IMGT", "region": "CDR1",
                        "target_chain": target_domain["chain"],
                        "target_cdr": target_cdr, "donor_cdr": donor_cdr,
                        "causal_or_experimental_claim": False}
        if structure_evidence:
            observations["wild_type_structure"] = structure_evidence
        graft_start, graft_end = target_cdr_rows[0]["position"], target_cdr_rows[-1]["position"]
        expected = target["seq"][:graft_start - 1] + donor_cdr + target["seq"][graft_end:]
        observations["target_aa_positions"] = [graft_start, graft_end]
        observations["target_number_labels"] = [row["label"] for row in target_cdr_rows]
        observations["expected_sequence_sha256"] = hashlib.sha256(expected.encode("ascii")).hexdigest()
        phase = {"restart": False}

        def exercise(page, pid):
            requests = []
            page.on("request", lambda request: requests.append(request.url))
            expect(page.locator("#projectTitle")).to_contain_text("Public CDR graft", timeout=30000)
            page.locator("#designTab").click()
            if not phase["restart"]:
                page.locator("#newDesign").click()
                page.locator("#designBase").select_option(target["id"])
                page.locator("#loadDesignBase").click()
                expect(page.locator("#designCdrTools")).to_be_visible(timeout=30000)
                page.locator("#designCdrSource").select_option(donor["id"])
                page.locator("#loadDesignCdrDomains").click()
                expect(page.locator("#designCdrStatus")).to_contain_text("Immunum", timeout=30000)
                page.locator("#designCdrTargetDomain").select_option(str(target_domain_index))
                page.locator("#designCdrDonorDomain").select_option(str(donor_domain_index))
                expect(page.locator("#designCdrPreview")).to_contain_text(target_cdr)
                expect(page.locator("#designCdrPreview")).to_contain_text(donor_cdr)
                expect(page.locator("#applyDesignCdrGraft")).to_be_enabled()
                page.locator("#designName").fill(design_name)
                page.locator("#designIntent").fill(
                    f"Inspect an in-silico numbered CDR1 graft from public C099 {chain_label} into "
                    "C098; this is not a single-mutation experiment or binding prediction.")
                page.locator("#applyDesignCdrGraft").click()
                expect(page.locator("#designLedger")).to_contain_text("CDR graft", timeout=30000)
                expect(page.locator("#designLedger")).to_contain_text("IMGT CDR1 · " + target_domain["chain"])
                expect(page.locator("#designLedger")).to_contain_text(donor["hash"])
                expect(page.locator("#designLatestEdit")).to_contain_text(target_cdr)
                expect(page.locator("#designLatestEdit")).to_contain_text(donor_cdr)
                expect(page.locator("#designWarnings")).not_to_contain_text("Exact Project sequence duplicate")
                page.screenshot(path=str(output / "cdr-graft-numbered-preview.png"))
                with tempfile.TemporaryDirectory(prefix="antibody-insight-cdr-graft-export-") as export_temp:
                    fasta_path = Path(export_temp) / f"C098 {target_domain['chain']} CDR1 graft.faa"
                    revision = page.evaluate("statusRevision")
                    page.locator("#designExport").click()
                    choose_file(pid, fasta_path)
                    page.wait_for_function("value => statusRevision > value", arg=revision, timeout=30000)
                    expect(page.locator("#status")).to_contain_text("exported as FASTA")
                    exported = SeqIO.read(fasta_path, "fasta")
                    if str(exported.seq) != expected:
                        raise AssertionError("The exported FASTA differs from the numbered CDR preview.")
                    observations["fasta"] = {"sha256": hashlib.sha256(fasta_path.read_bytes()).hexdigest(),
                                             "exact_sequence_match": True}
                if with_structure:
                    structure_id = structure_evidence["structure_id"]
                    page.locator("#designBaseStructure").click()
                    expect(page.locator("#identity")).to_contain_text("C098 · 1.3 months / Heavy chain")
                    expect(page.locator("#model")).to_have_value(structure_id)
                    expect(page.locator("#model option:checked")).to_contain_text(
                        "7N3G.cif · Experimental · Chain H")
                    page.locator("#pos").fill("27")
                    page.locator("#pos").press("Enter")
                    expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")
                    expect(page.locator("#numberingToggle")).to_be_visible(timeout=30000)
                    page.locator("#numberingToggle").click()
                    region = page.locator('#numberingPanel select[aria-label="Numbered region"]')
                    expect(region).to_be_visible(timeout=30000)
                    region.select_option("CDR1")
                    residue = page.locator('#sequenceBody .base[data-base="27"]')
                    expect(residue).to_have_text("F")
                    residue.click()
                    expect(page.locator("#numberedPosition")).to_have_text(
                        "IMGT 28 · CDR1 · sequence 27")
                    expect(page.locator("#molecule canvas")).to_have_count(1)
                    page.locator("#focusResidue").click()
                    page.screenshot(path=str(output / "cdr-graft-base-wt-structure.png"))
                    page.locator("#designTab").click()
                    expect(page.locator("#designLatestEdit")).to_be_visible(timeout=30000)
                    expect(page.locator("#designLatestEdit")).to_contain_text(target_cdr)
                    expect(page.locator("#designLatestEdit")).to_contain_text(donor_cdr)
                    page.screenshot(path=str(output / "cdr-graft-returned-to-design.png"))
                    observations["design_to_wt_structure_and_back"] = {
                        "displayed_component": target["id"], "structure_id": structure_id,
                        "structure": "7N3G Chain H · Experimental",
                        "sequence_position": 27, "amino_acid": "F",
                        "numbered_position": "IMGT 28 · CDR1 · sequence 27",
                        "returned_design_base": target["id"], "graft_diff_visible": True,
                        "mutant_structure_generated": False,
                    }
                page.locator("#designCandidate").select_option(target["candidate"])
                page.locator("#designAdd").click()
                expect(page.locator("#status")).to_contain_text("Design added to the chosen candidate", timeout=30000)
                observations["candidate"] = candidates[target["candidate"]]
                observations["external_http_requests"] = [url for url in requests
                    if not url.startswith(("http://127.0.0.1", "http://localhost", "data:"))]
                if observations["external_http_requests"]:
                    raise AssertionError(f"Unexpected non-local GUI requests: {observations['external_http_requests']}")
                page.evaluate("save()")
                observations["registered"] = True
                return

            expect(page.locator("#designCdrTools")).to_be_visible(timeout=30000)
            state = page.evaluate("""() => {
                const draft=view?.designDraft;
                const operation=draft?.operations?.findLast?.(row => row.cdr_graft) ||
                    [...(draft?.operations||[])].reverse().find(row => row.cdr_graft);
                return {base:draft?.base?.id,component:draft?.committedComponent,
                    intent:draft?.intent,source:operation?.cdr_graft?.donor?.component_id,
                    sourceHash:operation?.cdr_graft?.donor?.source_sha256,
                    scheme:operation?.cdr_graft?.scheme,region:operation?.cdr_graft?.region,
                    targetLabels:operation?.cdr_graft?.target?.region_labels,
                    donorLabels:operation?.cdr_graft?.donor?.region_labels};
            }""")
            if (state["base"] != target["id"] or state["source"] != donor["id"]
                    or state["scheme"] != "imgt" or state["region"] != "CDR1"
                    or state["targetLabels"] != [row["label"] for row in target_cdr_rows]
                    or state["targetLabels"] != state["donorLabels"] or not state["component"]):
                raise AssertionError(f"The numbered CDR design did not reopen exactly: {state}")
            external_requests = [url for url in requests
                if not url.startswith(("http://127.0.0.1", "http://localhost", "data:"))]
            if external_requests:
                raise AssertionError(f"Unexpected non-local requests after reopening: {external_requests}")
            page.locator("#designLedger").wait_for(state="visible")
            expect(page.locator("#designLedger")).to_contain_text("CDR graft")
            expect(page.locator("#designLatestEdit")).to_be_visible(timeout=30000)
            expect(page.locator("#designLatestEdit")).to_contain_text(target_cdr)
            expect(page.locator("#designLatestEdit")).to_contain_text(donor_cdr)
            reopened_sequence = page.locator("#designFinalSequence").evaluate(
                "e => e.textContent.replace(/[\\s\\d]/g, '')")
            if reopened_sequence != expected:
                raise AssertionError("The reopened visible sequence differs from the public numbered CDR graft.")
            page.screenshot(path=str(output / "cdr-graft-after-reopen.png"))
            observations["restart"] = {"base": state["base"], "registered_component": state["component"],
                                       "source_component": state["source"], "source_sha256": state["sourceHash"],
                                       "numbering": state["scheme"], "region": state["region"],
                                       "labels_match": True, "intent_restored": bool(state["intent"]),
                                       "external_http_requests": external_requests}

        first = run(database, output, False, executable, exercise, evidence=False)
        phase["restart"] = True
        second = run(database, output, True, executable, exercise, evidence=False)
        summary_after = project.summary(database)
        component = next(row for row in summary_after["components"]
                         if row.get("label") == design_name)
        if component["candidate"] != target["candidate"]:
            raise AssertionError("The graft component was not saved under the selected C098 candidate.")
        saved_detail = project.component_detail(database, component["id"])
        observations["saved_component_sha256"] = hashlib.sha256(saved_detail["seq"].encode("ascii")).hexdigest()
        observations["saved_component_structure_count"] = len(saved_detail["structures"])
        if with_structure and saved_detail["structures"]:
            raise AssertionError("The in-silico graft unexpectedly acquired a mutant structure.")
        observations["saved_history"] = next(
            row for row in summary_after["design_history"] if row["component"] == component["id"]
        )["operations"][0]["cdr_graft"]
        receipt = {"pass": first["pass"] and second["pass"], "webview": first["webview"],
                   "page_errors": first["errors"] + second["errors"], "observations": observations}
        (output / "cdr-graft-replay.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
        print(json.dumps(receipt, ensure_ascii=True))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    parser.add_argument("--chain", choices=("Heavy chain", "Light chain"), default="Heavy chain")
    parser.add_argument("--with-structure", action="store_true",
                        help="Import validated public 7N3G Chain H and inspect the WT base structure.")
    arguments = parser.parse_args()
    verify(arguments.output, arguments.executable, arguments.chain, arguments.with_structure)
