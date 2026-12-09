"""Replay explicit Heavy/Light pairing, export, and reopen in Windows WebView2."""
import argparse
import json
import os
import tempfile
from pathlib import Path
from unittest.mock import patch

from Bio import SeqIO
from Bio.Seq import Seq
from playwright.sync_api import expect

from desktop_replay import check_replay_space, run
from file_replay import choose_file, close_project_window
from antibody_insight import imports, project


def verify(output, executable=None, *, evidence=False):
    output = Path(output)
    check_replay_space(output.parent)
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-chain-pair-") as temporary:
        root = Path(temporary)
        project_path = root / "Synthetic chain pair.ais"
        project.create_project(project_path)
        heavy_path = Path(__file__).resolve().parents[1] / "examples" / "processing-example.gb"
        heavy_packet = imports.parse_file(heavy_path)
        heavy_packet["records"][0]["candidate"] = "Synthetic Heavy Source"
        heavy_packet["records"][0]["component"] = "Heavy template"
        project.commit(project_path, heavy_packet)

        light_record = SeqIO.read(heavy_path, "genbank")
        light_record.id = "synthetic-light"
        light_record.name = "synthetic-light"
        light_record.description = "Synthetic synonymous Light chain source"
        light_record.seq = Seq(str(light_record.seq).replace("GCT", "GCC", 1))
        light_path = root / "Synthetic Light source.gb"
        SeqIO.write(light_record, light_path, "genbank")
        light_packet = imports.parse_file(light_path)
        light_packet["records"][0]["candidate"] = "Synthetic Light Source"
        light_packet["records"][0]["component"] = "Light template"
        project.commit(project_path, light_packet)

        before = project.summary(project_path)
        heavy = next(row for row in before["components"] if row["label"] == "Heavy template")
        light = next(row for row in before["components"] if row["label"] == "Light template")
        heavy_detail = project.component_detail(project_path, heavy["id"])
        light_detail = project.component_detail(project_path, light["id"])
        assert heavy_detail["seq"] != light_detail["seq"]
        preview_fasta = root / "Paired chains preview.fna"
        reopened_fasta = root / "Paired chains reopened.fna"
        receipt = {"heavy_source_id": heavy["id"], "light_source_id": light["id"],
                   "source_sequences": [heavy_detail["seq"], light_detail["seq"]],
                   "saved_after_reopen": False, "synthetic_fixture_only": True}

        def pair(page, pid):
            page.locator("#designTab").click()
            page.wait_for_function("document.querySelector('#designWorkspace') && !document.querySelector('#designWorkspace').hidden")
            page.locator("#chainPairHeavy").select_option(heavy["id"])
            page.locator("#chainPairLight").select_option(light["id"])
            page.locator("#chainPairCandidate").fill("Synthetic paired antibody")
            page.locator("#chainPairIntent").fill("Check explicit synthetic Heavy/Light assembly and provenance.")
            ready_state = page.evaluate("""() => ({
              heavy: document.querySelector('#chainPairHeavy').value,
              light: document.querySelector('#chainPairLight').value,
              candidate: document.querySelector('#chainPairCandidate').value,
              intent: document.querySelector('#chainPairIntent').value,
              disabled: document.querySelector('#previewChainPair').disabled,
              status: document.querySelector('#chainPairStatus').textContent
            })""")
            assert not ready_state["disabled"], ready_state
            page.locator("#previewChainPair").click()
            expect(page.locator("#chainPairReview")).to_contain_text("DNA pair")
            expect(page.locator("#chainPairReview")).to_contain_text("Heavy template")
            expect(page.locator("#chainPairReview")).to_contain_text("Light template")
            expect(page.locator("#chainPairReview")).to_contain_text("MPMA")
            expect(page.locator("#saveChainPair")).to_be_enabled()
            for index in range(2):
                card = page.locator("#chainPairReview .chain-pair-card").nth(index)
                card.locator("details summary").filter(has_text="Inspect provenance hashes").click()
                expect(card).to_contain_text("Source file SHA-256")
                expect(card).to_contain_text("Sequence SHA-256")
            page.locator("#chainPairReview details summary").filter(has_text="Inspect annotations").first.click()
            expect(page.locator("#chainPairReview")).to_contain_text("CDS")
            expect(page.locator("#chainPairReview")).to_contain_text("Location ·")
            page.get_by_text("Inspect exact chain sequences", exact=True).click()
            sequence_text = [page.locator("#chainPairReview pre").nth(index).inner_text() for index in range(2)]
            assert sequence_text == receipt["source_sequences"]
            if evidence:
                page.locator(".chain-pair-tools").screenshot(path=str(output / "chain-pair-controls.png"))
                page.locator("#chainPairReview").screenshot(path=str(output / "chain-pair-review.png"))
            page.locator("#saveChainPair").click()
            expect(page.locator("#chainPairStatus")).to_contain_text("Both chains were saved")
            page.locator("#exportChainPair").click()
            choose_file(pid, preview_fasta)
            expect(page.locator("#status")).to_contain_text("paired FASTA was exported", timeout=10000)
            assert preview_fasta.exists(), [item.name for item in root.iterdir()]
            receipt["preview_export_sequences"] = [row["sequence"]
                for row in imports.parse_file(preview_fasta, "DNA")["records"]]
            assert receipt["preview_export_sequences"] == receipt["source_sequences"]
            receipt["pair_id"] = next(row["chain_pair"]["pair_id"] for row in project.summary(project_path)["design_history"]
                                      if row.get("chain_pair", {}).get("candidate_label") == "Synthetic paired antibody")
            page.locator("#projectTab").click()
            page.get_by_role("button", name="Heavy chain", exact=False).click()
            page.locator("#sequenceBody details summary").filter(has_text="Source").click()
            page.locator("#sequenceBody details summary").filter(has_text="Design history").click()
            expect(page.locator("#sequenceBody")).to_contain_text("Chain pair · Heavy / Synthetic paired antibody")
            expect(page.locator("#sequenceBody")).to_contain_text("Paired with · Project / Synthetic Light Source / Light template")
            if evidence:
                page.locator("#sequenceBody").evaluate("element => element.scrollTop = element.scrollHeight")
                page.wait_for_timeout(120)
                page.locator("#sequenceBody").screenshot(path=str(output / "chain-pair-history.png"))

        with patch.dict(os.environ, {"ANTIBODY_INSIGHT_REFERENCE_HOME": str(root / "References")}):
            first = run(project_path, output, False, executable, pair, close_window=close_project_window)

            def restore(page, pid):
                page.locator("#designTab").click()
                expect(page.locator("#exportChainPair")).to_be_enabled()
                expect(page.locator("#chainPairStatus")).to_contain_text("Saved paired candidate")
                page.locator("#exportChainPair").click()
                choose_file(pid, reopened_fasta)
                expect(page.locator("#status")).to_contain_text("paired FASTA was exported", timeout=10000)
                assert reopened_fasta.exists(), [item.name for item in root.iterdir()]
                receipt["reopened_export_sequences"] = [row["sequence"]
                    for row in imports.parse_file(reopened_fasta, "DNA")["records"]]
                assert receipt["reopened_export_sequences"] == receipt["source_sequences"]
                receipt["saved_after_reopen"] = True

            second = run(project_path, output, True, executable, restore, close_window=close_project_window)

        saved = project.summary(project_path)
        pair_history = [row for row in saved["design_history"]
                        if row.get("chain_pair", {}).get("pair_id") == receipt["pair_id"]]
        assert {row["chain_pair"]["role"] for row in pair_history} == {"Heavy", "Light"}
        receipt.update(first=first, reopened=second, history_records=len(pair_history),
                       component_ids=[row["component"] for row in pair_history], history_visible=True)
        (output / "chain-pair-replay.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
        return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    parser.add_argument("--evidence", action="store_true")
    args = parser.parse_args()
    print(json.dumps(verify(args.output, args.executable, evidence=args.evidence), ensure_ascii=True))
