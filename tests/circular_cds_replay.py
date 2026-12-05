"""Replay an origin-wrapping CDS codon through the Windows desktop UI."""
import argparse
import json
import re
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from antibody_insight import imports, project
from antibody_insight.desktop import Desktop
from desktop_replay import run

FIXTURES = Path(__file__).resolve().parent / "fixtures"


def build_project(path):
    project.create_project(path)
    project.commit(path, imports.parse_file(FIXTURES / "cds_circular_origin_wrap.gb"))
    project.commit(
        path,
        imports.parse_file(FIXTURES / "cds_circular_origin_wrap.faa"),
        [{"candidate": "origin_wrap_plasmid", "component": "origin_wrap_peptide"}],
    )
    snapshot = Desktop(path).current()
    candidate = next(item for item in snapshot["candidates"] if item["label"] == "origin_wrap_plasmid")
    components = [item for item in snapshot["components"] if item["candidate"] == candidate["id"]]
    dna = next(item for item in components if item["kind"] == "DNA")
    peptide = next(item for item in components if item["kind"] == "AA")
    return {"candidate": candidate["id"], "dna": dna["id"], "peptide": peptide["id"]}


def inspect_codon(page, ids, output, observations, reopened=False):
    page.locator("#tree .part").filter(has_text="cds_circular_origin_wrap").click()
    expect(page.locator("#identity")).to_contain_text("origin_wrap_plasmid")
    if not reopened:
        page.locator("#pos").fill("1")
        page.locator("#pos").press("Enter")
    expect(page.locator("#codonIdentity")).to_contain_text("ATG")
    expect(page.locator("#codonIdentity")).to_contain_text("14, 15, 1")
    for position in (1, 14, 15):
        expect(page.locator(f'#sequenceBody .base[data-base="{position}"]')).to_have_class(re.compile("in-codon"))
    codon_identity = page.locator("#codonIdentity")
    expect(codon_identity).to_be_visible()
    highlighted = page.locator("#sequenceBody .base.in-codon").evaluate_all(
        "nodes => nodes.map(node => Number(node.dataset.base))"
    )
    assert sorted(highlighted) == [1, 14, 15], highlighted
    observations["source_codon"] = {
        "identity": page.locator("#identity").inner_text(),
        "position": int(page.locator("#pos").input_value()),
        "translation_row": page.locator("#codonIdentity").inner_text(),
        "translation_row_visible": codon_identity.is_visible(),
        "translation_row_bounds": codon_identity.bounding_box(),
        "highlighted_source_bases": sorted(highlighted),
    }
    if not reopened:
        page.screenshot(path=str(output / "origin-wrapping-codon.png"))
        page.get_by_role("button", name="Inspect origin_wrap_peptide", exact=True).click()
        expect(page.locator("#identity")).to_contain_text("origin_wrap_peptide")
        expect(page.locator("#pos")).to_have_value("1")
        observations["translated_candidate"] = {
            "identity": page.locator("#identity").inner_text(),
            "position": int(page.locator("#pos").input_value()),
        }
        page.get_by_role("button", name="Go to source codon", exact=True).click()
    expect(page.locator("#identity")).to_contain_text("origin_wrap_plasmid")
    expect(page.locator("#pos")).to_have_value("1")
    expect(page.locator("#codonIdentity")).to_contain_text("14, 15, 1")
    state = page.evaluate("view.codingLink")
    assert state["dna"] == ids["dna"] and state["protein"] == ids["peptide"]
    assert state["sourcePosition"] == 1
    observations["returned_to_source"] = {"position": 1, "coding_link": state}
    page.screenshot(path=str(output / ("origin-wrapping-after-reopen.png" if reopened else "source-return.png")))


def replay(output, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-circular-cds-") as scratch:
        path = Path(scratch) / "Circular origin CDS.ais"
        ids = build_project(path)
        source_observations = {}
        reopen_observations = {}
        first = run(path, output, False, executable,
                    lambda page, _pid: inspect_codon(page, ids, output, source_observations))
        second = run(path, output, True, executable,
                     lambda page, _pid: inspect_codon(page, ids, output, reopen_observations, reopened=True))
        first["observations"] = source_observations
        second["observations"] = reopen_observations
    result = {
        "fixture": {"length": 15, "topology": "circular", "translation": "MAKF",
                    "codon_1": "ATG", "source_positions_in_translation_order": [14, 15, 1]},
        "gui": {"source": first, "reopen": second},
        "limits": ["Synthetic coordinate fixture only; not a functional plasmid or antibody construct."],
    }
    (output / "summary.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    print(json.dumps(replay(args.output, args.executable), ensure_ascii=True))
