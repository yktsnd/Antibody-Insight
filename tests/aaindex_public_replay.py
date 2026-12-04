"""Replay local AAindex1 features with public antibody sequences and coordinates.

Inputs are supplied by the caller and remain outside the repository. This replay
stores only derived project data in a temporary Project and compact evidence.
"""
import argparse
import csv
import hashlib
import io
import json
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]

from playwright.sync_api import expect

from antibody_insight import cdr_features, imports, project, structures
from antibody_insight.aaindex import parse_source
from desktop_replay import run
from gdpa1_real_data_replay import independent_mapping_check


CASES = ("adalimumab", "bevacizumab", "trastuzumab")
ACCESSIONS = ("ARGP820101", "BHAR880101")
CHAIN_COLUMNS = (("Heavy chain", "hc_protein_sequence"),)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def _candidate_rows(dataset_bytes):
    rows = list(csv.DictReader(io.StringIO(dataset_bytes.decode("utf-8-sig"))))
    by_name = {row["antibody_name"].casefold(): row for row in rows}
    if len(by_name) != len(rows) or any(name not in by_name for name in CASES):
        raise ValueError("The GDPa1 CSV must contain unique records for the selected antibodies.")
    for name in CASES:
        for _, column in CHAIN_COLUMNS:
            sequence = by_name[name].get(column, "")
            protein = sequence[:-1] if sequence.endswith("*") else sequence
            if not protein or not protein.isascii() or not protein.isalpha():
                raise ValueError(f"GDPa1 {name} {column} is not a protein sequence.")
    return by_name


def _build_project(path, dataset_bytes, structure_path):
    rows = _candidate_rows(dataset_bytes)
    source = path.with_name("selected-gdpa1.csv")
    with source.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(("candidate", "component", "kind", "sequence"))
        for name in CASES:
            for label, column in CHAIN_COLUMNS:
                writer.writerow((name, label, "AA", rows[name][column]))

    project.create_project(path)
    project.commit(path, imports.parse_file(source))
    summary = project.summary(path)
    candidates = {row["label"]: row["id"] for row in summary["candidates"]}
    if set(candidates) != set(CASES) or len(summary["components"]) != 3:
        raise AssertionError("GDPa1 rows were not grouped into three antibodies with one heavy chain each.")
    components = {(row["candidate"], row["label"]): row["id"] for row in summary["components"]}
    heavy_id = components[(candidates["bevacizumab"], "Heavy chain")]
    detail = project.component_detail(path, heavy_id)
    packet = structures.preview(structure_path, detail)
    if "B" not in packet["mappings"]:
        raise AssertionError("7V5N author chain B did not map to the full GDPa1 bevacizumab heavy chain.")
    mapping_audit = independent_mapping_check(structure_path, "B", detail["seq"],
                                              packet["mappings"]["B"], packet["coverage"]["B"])
    structures.save(path, packet, "B", "Experimental")
    return rows, candidates, components, mapping_audit


def _entry_map(aaindex_bytes, file_name):
    source = parse_source(aaindex_bytes, file_name)
    entries = {entry["accession"]: entry for entry in source["entries"]}
    if source["issues"] or any(code not in entries for code in ACCESSIONS):
        raise ValueError("The official AAindex1 input must parse both selected accessions without issues.")
    return source, entries


def _feature_series(page, accession):
    options = page.locator("#featureSpaceFeatures input").evaluate_all(
        "items=>items.map(input=>({value:input.value,series:JSON.parse(input.value)}))")
    metric = f"Mean CDR AAindex · {accession}"
    found = next((row["value"] for row in options
                  if row["series"][0] == metric and row["series"][2] == "Sequence computed"
                  and row["series"][5].endswith("Heavy (H)")), None)
    if found is None:
        raise AssertionError(f"The saved {accession} series is unavailable.")
    return found


def _load_source_and_calculate(page, source_path, accession):
    page.locator("#aaindexSourceFile").set_input_files(str(source_path))
    expect(page.locator("#aaindexSourceStatus")).to_contain_text("566 entries loaded")
    page.locator("#aaindexAccession").select_option(accession)
    expect(page.locator("#aaindexEntryDetails")).not_to_be_empty()
    page.locator("#aaindexCdrScheme").select_option("imgt")
    page.locator("#aaindexCdrChain").select_option("heavy")
    page.locator("#aaindexCdrRegion").select_option("CDR3")
    page.locator("#aaindexAggregation").select_option("mean")
    page.locator("#calculateAaindexFeature").click()
    expect(page.locator("#aaindexSourceStatus")).to_contain_text("3 candidates with one usable Mean CDR AAindex")


def _select_plot_candidate(page, candidate_id):
    page.wait_for_function("""id=>{
      const traces=document.querySelector('#plot')?.data||[];
      return traces.some(trace=>(trace.customdata||[]).some(values=>values?.[0]===id));
    }""", arg=candidate_id, timeout=30000)
    points = page.locator("#plot").evaluate("el=>el.data.flatMap(trace=>trace.customdata||[])")
    index = next(i for i, values in enumerate(points) if values[0] == candidate_id)
    marker = page.locator("#plot .point").nth(index).bounding_box()
    if not marker:
        raise AssertionError("The selected PCA point is not visible.")
    page.mouse.click(marker["x"] + marker["width"] / 2, marker["y"] + marker["height"] / 2)


def _assert_linked_target(page, candidate_id, target_position, target_range, evidence):
    expect(page.locator("#pos")).to_have_value(str(target_position), timeout=30000)
    expect(page.locator("#sequencesTitle")).to_contain_text("bevacizumab")
    expect(page.locator("#sequencesTitle")).to_contain_text("Heavy chain")
    expect(page.locator("#structureEmpty")).to_be_hidden(timeout=30000)
    identity = page.locator("#structureIdentity").inner_text()
    coordinate = page.locator("#model").evaluate("select=>select.selectedOptions[0]?.textContent||''")
    if "7V5N" not in coordinate or "Chain B" not in coordinate:
        raise AssertionError(f"Selected candidate did not retain the expected coordinate: {coordinate}")
    coordinate_detail = page.locator("#coordinate").inner_text()
    if f"sequence {target_position}" not in coordinate_detail or "not in deposited construct" in coordinate_detail:
        raise AssertionError(f"The representative CDR3 residue is not connected to its deposited coordinate: {coordinate_detail}")
    expect(page.locator("#focusResidue")).to_be_enabled()
    evidence.update(candidate_id=candidate_id, sequence_position=target_position,
                    cdr_sequence_range=target_range, structure_identity=identity,
                    structure_model=coordinate,
                    sequence_title=page.locator("#sequencesTitle").inner_text(),
                    structure_coordinate=page.locator("#coordinate").inner_text())


def verify(output, dataset_path, aaindex_path, structure_path, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
    dataset_bytes = dataset_path.read_bytes()
    aaindex_bytes = aaindex_path.read_bytes()
    structure_bytes = structure_path.read_bytes()
    source, entries = _entry_map(aaindex_bytes, aaindex_path.name)
    evidence = {
        "確認範囲": "公開GDPa1配列、公式AAindex1、7V5N座標を使ったR-28 / AC-14・17 / V-08・12・17の実GUI再走。探索特徴の生物学的予測妥当性は評価しない。",
        "traceability": {"questions": ["Q30"], "requirements": ["R-28"],
                        "acceptance": ["AC-14 partial", "AC-17 partial"],
                        "technical": ["V-08 partial", "V-12 partial", "V-17 partial"]},
        "sources": {
            "GDPa1": {"url": "https://raw.githubusercontent.com/ginkgobioworks/abdev-benchmark/main/data/GDPa1_v1.2_20250814.csv",
                      "file": dataset_path.name, "sha256": sha256(dataset_bytes), "selected_candidates": list(CASES)},
            "AAindex1": {"url": "https://www.genome.jp/ftp/db/community/aaindex/aaindex1",
                         "file": aaindex_path.name, "sha256": source["source_sha256"],
                         "release": "9.2 (2017-02-13)",
                         "entry_count": len(source["entries"]), "parse_issues": len(source["issues"]),
                         "selected_entries": [{"accession": code, "description": entries[code]["description"],
                                               "reference_id": entries[code]["reference_id"]}
                                              for code in ACCESSIONS],
                         "bundled_or_transmitted_by_product": False},
            "structure": {"url": "https://files.rcsb.org/download/7V5N.cif",
                          "file": structure_path.name, "sha256": sha256(structure_bytes)},
        },
    }
    with tempfile.TemporaryDirectory(prefix="antibody-insight-aaindex-public-") as temp:
        root = Path(temp)
        db = root / "GDPa1 public AAindex.ais"
        rows, candidates, components, structure_audit = _build_project(db, dataset_bytes, structure_path)
        calculation_checks = []
        for name in CASES:
            sequence = rows[name]["hc_protein_sequence"].rstrip("*")
            for code in ACCESSIONS:
                entry = {**entries[code], "source_sha256": source["source_sha256"],
                         "file_name": aaindex_path.name}
                result = cdr_features.calculate(sequence, "imgt", "heavy", "CDR3",
                                                feature="aaindex", aaindex_entry=entry,
                                                aggregation="mean")
                domain = result["domains"][0]
                positions = domain["cdr_positions"]
                direct = [entry["values"][sequence[position - 1]] for position in positions]
                independent_mean = sum(direct) / len(direct)
                if not direct or abs(domain["value"] - independent_mean) > 1e-12:
                    raise AssertionError(f"Independent CDR mean check failed for {name} {code}.")
                calculation_checks.append({"candidate": name, "accession": code,
                    "cdr_positions": positions, "cdr_residues": len(direct),
                    "value": domain["value"], "independent_mean": independent_mean,
                    "agreement": "exact within 1e-12"})

        bev_id = candidates["bevacizumab"]
        heavy_id = components[(bev_id, "Heavy chain")]
        with project.connection(db) as connection:
            saved = connection.execute("SELECT id,mapping FROM structure WHERE component=? ORDER BY rowid DESC LIMIT 1",
                                       (heavy_id,)).fetchone()
            positions = json.loads(saved["mapping"])["positions"]
        target_check = CASES.index("bevacizumab") * len(ACCESSIONS)
        target_positions = calculation_checks[target_check]["cdr_positions"]
        if len(target_positions) != 16:
            raise AssertionError("GDPa1 bevacizumab IMGT CDR3 was expected to contain 16 mapped sequence positions.")
        target_position = target_positions[(len(target_positions) - 1) // 2]
        target_mapping = positions[target_position - 1]
        if not target_mapping:
            raise AssertionError("The representative CDR3 position has no observed 7V5N coordinate.")
        target = {"candidate": "bevacizumab", "sequence_position": target_position,
                  "cdr_sequence_range": [target_positions[0], target_positions[-1]],
                  "residue": rows["bevacizumab"]["hc_protein_sequence"][target_position - 1],
                  "7V5N_author_chain": "B", "author_residue": target_mapping}
        evidence["independent_calculation_checks"] = calculation_checks
        evidence["structure_mapping"] = {"mapped_chain": "B", "mapped_positions": sum(x is not None for x in positions),
                                          "component_sequence_length": len(positions), "selected_feature_target": target,
                                          "independent_coordinate_check": structure_audit}
        evidence["temporary_project"] = {"candidates": len(candidates), "components": len(components),
                                         "persistent_sources_copied": False}

        def initial(page, _pid):
            page.get_by_role("button", name="Inspect candidate bevacizumab").click()
            page.locator("#featureSpaceToggle").click()
            expect(page.locator("#featureSpaceControls")).to_be_visible()
            page.locator("#aaindexCdrPanel summary").scroll_into_view_if_needed()
            if not page.locator("#aaindexCdrPanel").evaluate("node=>node.open"):
                page.locator("#aaindexCdrPanel summary").click()
            expect(page.locator("#aaindexSourceFile")).to_be_visible()
            expect(page.locator("#aaindexSourceFile")).to_have_attribute(
                "accept", ".txt,.dat,.aaindex,.aaindex1,text/plain,application/octet-stream")
            axis_values = []
            for code in ACCESSIONS:
                _load_source_and_calculate(page, aaindex_path, code)
                axis = _feature_series(page, code)
                page.locator("#featureSpaceFeatures input").evaluate_all(
                    "(items,value)=>{const i=items.find(x=>x.value===value);if(!i)throw Error('Missing feature');i.checked=true;i.dispatchEvent(new Event('change',{bubbles:true}));}", axis)
                axis_values.append(json.loads(axis))
            expect(page.locator("#plot .point")).to_have_count(3, timeout=30000)
            expect(page.locator("#plotInfo")).to_contain_text("3 candidates")
            evidence["PCA_axes"] = axis_values
            evidence["PCA_description"] = page.locator("#plotInfo").inner_text()
            page.screenshot(path=str(output / "public-aaindex-pca.png"))
            _select_plot_candidate(page, bev_id)
            _assert_linked_target(page, bev_id, target_position, target["cdr_sequence_range"], evidence["GUI_link"])
            page.wait_for_timeout(250)
            page.screenshot(path=str(output / "public-aaindex-residue-structure.png"))
            page.evaluate("() => window.projectUI.flushAssistantView()")

        evidence["GUI_link"] = {}
        evidence["reopened_GUI_link"] = {}
        first = run(db, output, False, executable, initial)

        def reopened(page, _pid):
            expect(page.locator("#pos")).to_have_value(str(target_position), timeout=30000)
            _assert_linked_target(page, bev_id, target_position, target["cdr_sequence_range"], evidence["reopened_GUI_link"])
            expect(page.locator("#featureSpaceControls")).to_be_visible(timeout=30000)
            page.locator("#aaindexCdrPanel summary").scroll_into_view_if_needed()
            if not page.locator("#aaindexCdrPanel").evaluate("node=>node.open"):
                page.locator("#aaindexCdrPanel summary").click()
            page.locator("#aaindexSourceFile").set_input_files(str(aaindex_path))
            expect(page.locator("#aaindexSourceStatus")).to_contain_text("566 entries loaded")
            expect(page.locator("#aaindexAccession")).to_have_value(ACCESSIONS[-1])
            page.locator("#calculateAaindexFeature").click()
            expect(page.locator("#aaindexSourceStatus")).to_contain_text("0 calculated · 3 reused")
            page.screenshot(path=str(output / "public-aaindex-reopened.png"))
            evidence["reopen_status"] = page.locator("#aaindexSourceStatus").inner_text()
            evidence["restored_axes"] = page.locator("#featureSpaceFeatures input:checked").evaluate_all(
                "items=>items.map(input=>JSON.parse(input.value))")
            page.evaluate("() => window.projectUI.flushAssistantView()")

        second = run(db, output, True, executable, reopened)
        with project.connection(db) as connection:
            analyses = connection.execute("SELECT payload FROM sequence_region_analysis "
                "WHERE method_version LIKE 'cdr-aaindex1/1:%' ORDER BY metric,component").fetchall()
        payloads = [json.loads(row["payload"]) for row in analyses]
        if len(payloads) != 6 or not all(payload["domains"][0].get("aaindex_residues") for payload in payloads):
            raise AssertionError("Expected both real AAindex series with per-residue values for all three antibodies.")
        evidence["saved_series"] = len(payloads)
        evidence["runs"] = [first, second]
        evidence["product_limit"] = "CDR AAindex means and PCA are exploratory descriptors; no binding, activity, expression, or developability prediction is made."
        (output / "summary.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(evidence, ensure_ascii=True))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--aaindex", type=Path, required=True)
    parser.add_argument("--structure", type=Path, required=True)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.dataset, args.aaindex, args.structure, args.executable)
