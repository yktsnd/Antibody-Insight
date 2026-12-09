"""Verify Heavy/Light Design pairing against the published 3C1 Fab in WebView2."""
import argparse
import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import imports, project
from desktop_replay import check_replay_space, run
from file_replay import choose_file, close_project_window
from public_measurement_structure_replay import PDB_ENTRIES, build_project


def source_observations(summary, candidate_id):
    return sorted((row["metric"], row["value"], row["unit"], row["source"], row["conditions"])
                  for row in summary["observations"] if row["candidate"] == candidate_id)


def structure_snapshot(path, component_ids):
    placeholders = ",".join("?" for _ in component_ids)
    with project.connection(path) as db:
        return [tuple(row) for row in db.execute(
            f"SELECT id,component,hash FROM structure WHERE component IN ({placeholders}) ORDER BY rowid",
            component_ids)]


def build_case(path, source_dir, public_data):
    setup = build_project(path, source_dir, public_data)
    summary = project.summary(path)
    candidate_id = setup["candidate_ids"]["3C1"]
    components = {row["label"]: row for row in summary["components"] if row["candidate"] == candidate_id}
    heavy, light = components["Heavy chain"], components["Light chain"]
    details = [project.component_detail(path, components[label]["id"])
               for label in ("Heavy chain", "Light chain")]
    sequences = [detail["seq"] for detail in details]
    source_hashes = [detail["hash"] for detail in details]
    observations = source_observations(summary, candidate_id)
    structures = structure_snapshot(path, [heavy["id"], light["id"]])
    if len(observations) != 1 or observations[0][1:3] != (0.508, "µg/mL"):
        raise AssertionError(f"The published 3C1 measurement changed: {observations!r}")
    if len(structures) != 2 or len(sequences[0]) != 222 or len(sequences[1]) != 214:
        raise AssertionError((len(structures), [len(sequence) for sequence in sequences]))
    return setup, candidate_id, [heavy["id"], light["id"]], sequences, source_hashes, observations, structures


def run_pair(path, output, executable, candidate_id, source_ids, sequences, source_hashes, *, evidence):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    intent = "Pair the deposited 3C1 Heavy and Light sequences for review and sequence delivery."
    candidate_label = "3C1 paired design"
    preview_fasta = path.parent / (output.name + " preview.fasta")
    reopened_fasta = path.parent / (output.name + " reopened.fasta")
    sequence_hashes = [hashlib.sha256(sequence.encode("ascii")).hexdigest() for sequence in sequences]
    receipt = {"source_candidate": "3C1", "source_component_ids": source_ids,
               "source_sequence_lengths": [len(sequence) for sequence in sequences],
               "source_file_sha256": source_hashes,
               "source_sequence_sha256": sequence_hashes,
               "candidate_label": candidate_label, "intent": intent,
               "saved_after_reopen": False, "public_sequence_fixture": True}

    def pair(page, pid):
        page.locator("#designTab").click()
        page.wait_for_function("document.querySelector('#designWorkspace') && !document.querySelector('#designWorkspace').hidden")
        page.locator("#chainPairHeavy").select_option(source_ids[0])
        page.locator("#chainPairLight").select_option(source_ids[1])
        page.locator("#chainPairCandidate").fill(candidate_label)
        page.locator("#chainPairIntent").fill(intent)
        page.locator("#previewChainPair").click()
        expect(page.locator("#chainPairReview")).to_contain_text("AA pair")
        expect(page.locator("#chainPairReview")).to_contain_text("3C1")
        expect(page.locator("#saveChainPair")).to_be_enabled()
        page.get_by_text("Inspect exact chain sequences", exact=True).click()
        actual = [page.locator("#chainPairReview pre").nth(index).inner_text() for index in range(2)]
        if actual != sequences:
            raise AssertionError("Pair preview changed a deposited 3C1 chain sequence.")
        for index in range(2):
            card = page.locator("#chainPairReview .chain-pair-card").nth(index)
            card.locator("details summary").filter(has_text="Inspect provenance hashes").click()
            expect(card).to_contain_text("Source file SHA-256")
            expect(card).to_contain_text(source_hashes[index])
            expect(card).to_contain_text(sequence_hashes[index])
            expect(card).to_contain_text("Sequence SHA-256")
        if evidence:
            page.locator(".chain-pair-tools").screenshot(path=str(output / "public-chain-pair-controls.png"))
            page.locator("#chainPairReview").screenshot(path=str(output / "public-chain-pair-review.png"))
        page.locator("#saveChainPair").click()
        expect(page.locator("#chainPairStatus")).to_contain_text("Both chains were saved")
        page.locator("#exportChainPair").click()
        choose_file(pid, preview_fasta)
        expect(page.locator("#status")).to_contain_text("paired FASTA was exported", timeout=10000)
        exported = [row["sequence"] for row in imports.parse_file(preview_fasta, "AA")["records"]]
        if exported != sequences:
            raise AssertionError("Native-save paired FASTA differs from the deposited source sequences.")
        current = project.summary(path)
        pair_candidate = next(row["id"] for row in current["candidates"] if row["label"] == candidate_label)
        pair_components = [row for row in current["components"] if row["candidate"] == pair_candidate]
        if [row["label"] for row in pair_components] != ["Heavy chain", "Light chain"]:
            raise AssertionError(pair_components)
        if any(row["candidate"] == pair_candidate for row in current["observations"]):
            raise AssertionError("The original 3C1 measured value was copied onto the designed candidate.")
        if structure_snapshot(path, [row["id"] for row in pair_components]):
            raise AssertionError("Deposited 3C1 structures were copied onto the designed components.")
        receipt.update(pair_candidate_id=pair_candidate,
                       pair_component_ids=[row["id"] for row in pair_components],
                       observations_on_new_candidate=0, structures_on_new_candidate=0,
                       preview_export_lengths=[len(sequence) for sequence in exported])
        page.locator("#projectTab").click()
        page.locator(f'#tree .part[data-key="{pair_components[0]["id"]}"]').click()
        page.locator("#sequenceBody details summary").filter(has_text="Source").click()
        page.locator("#sequenceBody details summary").filter(has_text="Design history").click()
        expect(page.locator("#sequenceBody")).to_contain_text("Chain pair · Heavy / " + candidate_label)
        expect(page.locator("#sequenceBody")).to_contain_text("Paired with · Project / 3C1 / Light chain")
        if evidence:
            page.locator("#sequenceBody").evaluate("element => element.scrollTop = element.scrollHeight")
            page.wait_for_timeout(120)
            page.locator("#sequenceBody").screenshot(path=str(output / "public-chain-pair-history.png"))
        receipt["pair_id"] = next(row["chain_pair"]["pair_id"] for row in current["design_history"]
                                  if row.get("chain_pair", {}).get("candidate_label") == candidate_label)

    def restore(page, pid):
        page.locator("#designTab").click()
        expect(page.locator("#exportChainPair")).to_be_enabled()
        expect(page.locator("#chainPairStatus")).to_contain_text("Saved paired candidate")
        page.locator("#exportChainPair").click()
        choose_file(pid, reopened_fasta)
        expect(page.locator("#status")).to_contain_text("paired FASTA was exported", timeout=10000)
        exported = [row["sequence"] for row in imports.parse_file(reopened_fasta, "AA")["records"]]
        if exported != sequences:
            raise AssertionError("Reopened paired FASTA differs from the deposited source sequences.")
        receipt["saved_after_reopen"] = True
        receipt["reopened_export_lengths"] = [len(sequence) for sequence in exported]

    with patch.dict(os.environ, {"ANTIBODY_INSIGHT_REFERENCE_HOME": str(path.parent / "References")}):
        first = run(path, output, False, executable, pair, close_window=close_project_window)
        second = run(path, output, True, executable, restore, close_window=close_project_window)
    saved = project.summary(path)
    pair_records = [row for row in saved["design_history"]
                    if row.get("chain_pair", {}).get("pair_id") == receipt["pair_id"]]
    if {row["chain_pair"]["role"] for row in pair_records} != {"Heavy", "Light"}:
        raise AssertionError(pair_records)
    receipt.update(first=first, reopened=second, pair_history_records=len(pair_records),
                   source_measurement_still_present=any(row["candidate"] == candidate_id and
                       row["value"] == 0.508 and row["unit"] == "µg/mL" for row in saved["observations"]))
    receipt["history_visible"] = True
    return receipt


def verify(output, executable=None, public_data=None, *, evidence=False):
    output = Path(output).resolve()
    check_replay_space(output.parent)
    output.mkdir(parents=True, exist_ok=True)
    runs, provenance = {}, None
    with tempfile.TemporaryDirectory(prefix="antibody-insight-public-chain-pair-") as temporary:
        root = Path(temporary)
        source_dir = root / "sources"
        source_dir.mkdir()
        for mode, binary in (("source", None), ("package", executable)):
            if mode == "package" and binary is None:
                continue
            path = root / f"3C1 pair {mode}.ais"
            setup, candidate_id, source_ids, sequences, source_hashes, observations, structures = build_case(
                path, source_dir, public_data)
            if provenance is None:
                provenance = {key: setup[key] for key in ("pdb_entries", "sequence_source_sha256",
                                                            "measurement_source_sha256")}
            run_evidence = run_pair(path, output / mode, binary, candidate_id, source_ids, sequences, source_hashes,
                                    evidence=evidence)
            summary = project.summary(path)
            observations_after = source_observations(summary, candidate_id)
            structures_after = structure_snapshot(path, source_ids)
            if observations_after != observations or structures_after != structures:
                raise AssertionError("The source 3C1 measurement or deposited structures changed during pairing.")
            run_evidence.update(source_observation_values=[list(row) for row in observations_after],
                                source_structure_count=len(structures_after),
                                component_count=len(summary["components"]),
                                candidate_count=len(summary["candidates"]))
            runs[mode] = run_evidence
        record = {"public_source": {"study": "Zhang et al., Nature Communications 12:264 (2021), Fig. 1d; DOI 10.1038/s41467-020-20465-w",
                                    "structure": "7DCC, deposited 3C1 Fab chains",
                                    "sequence_source": "7DCC CIF polymer entities",
                                    "measurement": {"value": 0.508, "unit": "µg/mL", "state": "Reference measured"},
                                    "data_hashes": provenance},
                  "runs": runs,
                  "acceptance_boundary": {"verified_for_this_workflow": [
                      "explicit same-candidate 3C1 Heavy/Light pairing", "exact AA sequence preservation",
                      "native paired FASTA export and re-import", "pair history and process-restart export",
                      "original 3C1 measurement and structures remain on the source candidate",
                      "no measurement or deposited structure assigned to the new design candidate"],
                      "not_claimed": ["new affinity or biological compatibility prediction",
                                      "researcher acceptance", "full AC-16/17 or R-36 acceptance"]}}
        (output / "public-chain-pair-replay.json").write_text(
            json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")
        print(json.dumps(record, ensure_ascii=True))
        return record


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    parser.add_argument("--public-data", type=Path, help="Optional directory containing 7DK4.cif and 7DCC.cif.")
    parser.add_argument("--evidence", action="store_true")
    args = parser.parse_args()
    verify(args.output, args.executable, args.public_data, evidence=args.evidence)
