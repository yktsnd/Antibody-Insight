"""Exercise user-supplied AAindex1 CDR features in the Windows WebView2 GUI."""
import argparse
import csv
import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]

from playwright.sync_api import expect

from antibody_insight import imports, numbering, project
from desktop_replay import run
from test_cdr_features import HEAVY


ACCESSIONS = ("TEST000001", "TEST000002")
PAIRS = "A/L R/K N/M D/F C/P Q/S E/T G/W H/Y I/V"


def _source_text():
    pair_lines = ("  " + " ".join(map(str, range(1, 11))),
                  "  " + " ".join(map(str, range(11, 21))))
    square_values = [str(index * index) for index in range(20)]
    square_lines = ("  " + " ".join(square_values[:10]),
                    "  " + " ".join(square_values[10:]))
    def entry(accession, description, rows):
        return (f"H {accession}\nD {description}\nR PMID: 12345678\nA Synthetic, S.\n"
                f"T Software verification scale\nJ Synthetic fixture\nI {PAIRS}\n"
                + "\n".join(rows) + "\n//\n")
    return entry(ACCESSIONS[0], "Synthetic ordinal residue scale", pair_lines) + \
        entry(ACCESSIONS[1], "Synthetic squared ordinal residue scale", square_lines)


def _project(path):
    numbered = numbering.domains(HEAVY, "imgt")["domains"][0]
    positions = [row["position"] for row in numbered["residues"] if row["region"] == "CDR3"]
    order = "ARNDCQEGHILKMFPSTWYV"
    sequences = [HEAVY]
    for position, target_index in zip(positions[:2], (19, 9)):
        sequence = list(HEAVY)
        sequence[position - 1] = order[target_index]
        sequences.append("".join(sequence))
    project.create_project(path)
    source = path.with_name("AAindex replay sequences.csv")
    with source.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(("candidate", "component", "kind", "sequence"))
        writer.writerows((f"Synthetic {label}", "Heavy chain", "AA", sequence)
                         for label, sequence in zip(("A", "B", "C"), sequences))
    project.commit(path, imports.parse_file(source))
    return sequences


def _series(page, accession):
    options = page.locator("#featureSpaceFeatures input").evaluate_all(
        "items=>items.map(input=>({value:input.value,series:JSON.parse(input.value)}))")
    metric = f"Mean CDR AAindex · {accession}"
    result = next((row["value"] for row in options if row["series"][0] == metric
                   and row["series"][2] == "Sequence computed"), None)
    if result is None:
        raise AssertionError({"missing_series": metric, "available": options})
    return result


def _open_aaindex_controls(page):
    expect(page.locator("#featureSpaceControls")).to_be_visible()
    page.locator("#aaindexCdrPanel summary").scroll_into_view_if_needed()
    if page.locator("#aaindexCdrPanel").evaluate("panel=>panel.open") is not True:
        page.locator("#aaindexCdrPanel summary").click()
    expect(page.locator("#aaindexSourceFile")).to_be_visible()


def _load_and_calculate(page, source, accession):
    _open_aaindex_controls(page)
    page.locator("#aaindexSourceFile").set_input_files(str(source))
    expect(page.locator("#aaindexSourceStatus")).to_contain_text("2 entries loaded")
    page.locator("#aaindexAccession").scroll_into_view_if_needed()
    page.locator("#aaindexAccession").select_option(accession)
    expect(page.locator("#aaindexEntryDetails")).to_contain_text("Synthetic")
    page.locator("#aaindexAggregation").select_option("mean")
    page.locator("#aaindexCdrScheme").select_option("imgt")
    page.locator("#aaindexCdrChain").select_option("heavy")
    page.locator("#aaindexCdrRegion").select_option("CDR3")
    page.locator("#calculateAaindexFeature").scroll_into_view_if_needed()
    page.locator("#calculateAaindexFeature").click()
    expect(page.locator("#aaindexSourceStatus")).to_contain_text(
        "candidates with one usable Mean CDR AAindex")


def _initial(page, _pid, output, source, evidence):
    page.get_by_role("button", name="Inspect candidate Synthetic A").click()
    page.locator("#featureSpaceToggle").click()
    expect(page.locator("#featureSpaceControls")).to_be_visible()
    _open_aaindex_controls(page)
    _load_and_calculate(page, source, ACCESSIONS[0])
    first = _series(page, ACCESSIONS[0])
    page.locator("#aaindexAccession").select_option(ACCESSIONS[1])
    _load_and_calculate(page, source, ACCESSIONS[1])
    second = _series(page, ACCESSIONS[1])
    inputs = page.locator("#featureSpaceFeatures input")
    values = inputs.evaluate_all("items=>items.map(input=>input.value)")
    inputs.nth(values.index(first)).check()
    inputs.nth(values.index(second)).check()
    expect(page.locator("#plotInfo")).to_contain_text("standardized feature variance")
    expect(page.locator("#plotInfo")).to_contain_text("3 candidates")
    evidence["pca_summary"] = page.locator("#plotInfo").inner_text()
    page.wait_for_timeout(300)
    page.screenshot(path=str(output / "aaindex-feature-space.png"))
    evidence["axes"] = [json.loads(first), json.loads(second)]
    evidence["calculation_status"] = page.locator("#aaindexSourceStatus").inner_text()
    page.evaluate("() => window.projectUI.flushAssistantView()")


def _reopen(page, _pid, output, source, evidence):
    if not page.locator("#featureSpaceControls").is_visible():
        page.locator("#featureSpaceToggle").click()
    expect(page.locator("#featureSpaceControls")).to_be_visible()
    _open_aaindex_controls(page)
    expect(page.locator("#aaindexAccession")).to_be_disabled()
    expect(page.locator("#aaindexSourceStatus")).to_contain_text("not loaded")
    page.locator("#aaindexSourceFile").set_input_files(str(source))
    expect(page.locator("#aaindexSourceStatus")).to_contain_text("2 entries loaded")
    assert page.locator("#aaindexAccession").input_value() == ACCESSIONS[1]
    page.locator("#calculateAaindexFeature").click()
    expect(page.locator("#aaindexSourceStatus")).to_contain_text("0 calculated · 3 reused")
    page.wait_for_timeout(300)
    page.screenshot(path=str(output / "aaindex-feature-reopened.png"))
    evidence["reopen_status"] = page.locator("#aaindexSourceStatus").inner_text()
    evidence["restored_axes"] = page.locator("#featureSpaceFeatures input:checked").evaluate_all(
        "items=>items.map(input=>JSON.parse(input.value))")
    page.evaluate("() => window.projectUI.flushAssistantView()")


def verify(output, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
    evidence = {"traceability": {"questions": ["Q30"], "requirements": ["R-28"],
                                  "acceptance": ["AC-14 partial", "AC-17 partial"],
                                  "technical": ["V-08 partial", "V-12 partial", "V-17 partial"]},
                "scope": "Synthetic antibody variants and synthetic scale values; UI and persistence only."}
    with tempfile.TemporaryDirectory(prefix="antibody-insight-aaindex-replay-") as temp:
        root = Path(temp)
        db, source = root / "AAindex CDR.ais", root / "synthetic.aaindex"
        sequences = _project(db)
        source_bytes = _source_text().encode("ascii")
        source.write_bytes(source_bytes)
        evidence["source"] = {"file_name": source.name,
                              "sha256": hashlib.sha256(source_bytes).hexdigest(),
                              "bundled": False, "network_transmission": False}
        evidence["candidate_count"] = len(sequences)
        first = run(db, output, False, executable,
                    lambda page, pid: _initial(page, pid, output, source, evidence))
        reopened = run(db, output, True, executable,
                       lambda page, pid: _reopen(page, pid, output, source, evidence))
        with project.connection(db) as connection:
            rows = connection.execute("SELECT payload FROM sequence_region_analysis "
                "WHERE method_version LIKE 'cdr-aaindex1/1:%' ORDER BY metric,component").fetchall()
        payloads = [json.loads(row["payload"]) for row in rows]
        evidence["saved_analyses"] = [{"metric": item["metric"], "accession": item["aaindex_source"]["accession"],
            "source_sha256": item["aaindex_source"]["source_sha256"],
            "candidate_value_count": len(item["domains"]),
            "per_residue_values_saved": all("aaindex_residues" in domain for domain in item["domains"])}
            for item in payloads]
        if len(payloads) != 6 or not all(item["per_residue_values_saved"] for item in evidence["saved_analyses"]):
            raise AssertionError("Expected two AAindex series for three candidates with per-residue values saved.")
        evidence["runs"] = [first, reopened]
        evidence["scientific_validation"] = "Not assessed; synthetic scales are not biological evidence."
        (output / "summary.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(evidence, ensure_ascii=True))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.executable)
