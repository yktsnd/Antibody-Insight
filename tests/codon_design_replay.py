"""Replay a public-data, synonymous codon design in the desktop app.

The caller supplies an unmodified GDPa1 v1.2 CSV kept outside the repository.
The GUI generates human- and mouse-reference candidates. They are in-silico,
unmeasured designs and are not expression predictions.
"""
import argparse
import csv
import hashlib
import io
import json
import sys
import tempfile
from pathlib import Path

from Bio import SeqIO
from Bio.Data import CodonTable
from Bio.Seq import Seq
from Bio.SeqFeature import FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord
from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import codon_metrics, imports, project
from desktop_replay import run
from file_replay import choose_file


DATASET = "GDPa1_v1.2_20250814.csv"
DATASET_URL = "https://github.com/ginkgobioworks/abdev-benchmark/blob/main/data/GDPa1_v1.2_20250814.csv"
ROW_ID = "GDPa1-230"
SOURCE = "Trastuzumab · GDPa1 source"
HUMAN = "Trastuzumab · Human recode (in silico)"
MOUSE = "Trastuzumab · Mouse recode (in silico)"
CANDIDATES = (SOURCE, HUMAN, MOUSE)
COMPONENTS = ("Heavy chain", "Heavy chain DNA")
HOSTS = ("human", "mouse")
TABLE = CodonTable.unambiguous_dna_by_id[1]


def frequency_recode(dna, protein, host):
    """Replace each coding codon with the most frequent synonymous profile codon."""
    if len(dna) < 12 or dna[9:12] != "ATG":
        raise AssertionError("The source does not have the expected verified CDS start.")
    coding = dna[9:]
    if len(coding) % 3 or str(Seq(coding).translate(table=1)) != protein + "*":
        raise AssertionError("The source heavy-chain CDS does not translate to the published protein.")
    counts = codon_metrics.reference(host)["codon_reference"]["codon_counts"]
    encoded = []
    for start in range(0, len(coding) - 3, 3):
        codon = coding[start:start + 3]
        amino_acid = TABLE.forward_table.get(codon)
        if amino_acid is None:
            raise AssertionError(f"Unexpected internal stop or invalid codon at CDS position {start + 1}.")
        synonymous = [candidate for candidate, residue in TABLE.forward_table.items()
                      if residue == amino_acid]
        maximum = max(counts[candidate] for candidate in synonymous)
        encoded.append(codon if counts[codon] == maximum else
                       min(candidate for candidate in synonymous if counts[candidate] == maximum))
    result = dna[:9] + "".join(encoded) + coding[-3:]
    if result[:9] != dna[:9] or result[-3:] != dna[-3:]:
        raise AssertionError("The in-silico recode changed a non-CDS base or the stop codon.")
    if str(Seq(result[9:]).translate(table=1)) != protein + "*":
        raise AssertionError("A synonymous recode changed the translated chain.")
    return result


def genbank_packet(candidate, dna, protein, note, filename):
    record_id = candidate.lower().replace(" ", "-").replace("·", "-")[:24]
    record = SeqRecord(Seq(dna), id=record_id, name=record_id[:16],
                       description="GDPa1-derived coding sequence; source boundary is translation-verified")
    record.annotations["molecule_type"] = "DNA"
    record.features = [SeqFeature(
        FeatureLocation(9, len(dna), strand=1), type="CDS",
        qualifiers={"label": ["Heavy chain"], "codon_start": ["1"], "transl_table": ["1"],
                    "translation": [protein], "note": [note]},
    )]
    handle = io.StringIO()
    SeqIO.write(record, handle, "genbank")
    raw = handle.getvalue().encode("ascii")
    parsed = imports.annotated(raw, ".gb", filename)
    if len(parsed) != 1 or len(parsed[0].get("features", [])) != 1:
        raise AssertionError(f"Could not parse the translation-verified CDS for {candidate}.")
    features = parsed[0]["features"]
    if features[0].get("mature_regions"):
        raise AssertionError("The generated input must not invent an unreported maturation boundary.")
    records = [imports.record(candidate, COMPONENTS[0], "AA", protein),
               imports.record(candidate, COMPONENTS[1], "DNA", dna, features=features)]
    return {"mode": "sequence", "records": records, "filename": filename,
            "sha": hashlib.sha256(raw).hexdigest(), "raw": raw}


def load_source(data_dir):
    csv_path = Path(data_dir).resolve() / DATASET
    raw = csv_path.read_bytes()
    source_sha = hashlib.sha256(raw).hexdigest()
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        row = next((item for item in csv.DictReader(handle) if item["antibody_id"] == ROW_ID), None)
    if row is None:
        raise ValueError(f"{DATASET} does not contain the expected {ROW_ID} row.")
    protein = row["hc_protein_sequence"].rstrip("*")
    dna = row["hc_dna_sequence"].upper()
    if not protein or not dna:
        raise ValueError("GDPa1 source protein and DNA sequences must both be present.")

    recoded = {host: frequency_recode(dna, protein, host) for host in HOSTS}
    if any(recoded[host] == dna for host in HOSTS):
        raise AssertionError("The host-frequency test sequence did not differ from the source DNA.")
    return csv_path, source_sha, protein, dna, recoded


def build_project(path, data_dir):
    csv_path, source_sha, protein, dna, recoded = load_source(data_dir)
    project.create_project(path)
    source_note = (f"Sequence source: GDPa1 v1.2 row {ROW_ID}; the heavy-chain DNA/protein pair is public. "
                   f"The CDS start at base 10 is a derived boundary verified by full translation. "
                   f"Source CSV SHA-256: {source_sha}. Source: {DATASET_URL}")
    source_packet = genbank_packet(SOURCE, dna, protein, source_note,
                                   f"{ROW_ID}-translation-verified.gb")
    project.commit(path, source_packet)

    for candidate in (HUMAN, MOUSE):
        raw_label = candidate.replace("·", "-")
        raw = f">{raw_label} {COMPONENTS[0]}\n{protein}\n".encode("ascii")
        packet = {"mode": "sequence", "sha": hashlib.sha256(raw).hexdigest(), "raw": raw,
                  "filename": f"{ROW_ID}-{candidate.lower().split('·')[-1].strip().replace(' ', '-')}.fasta",
                  "records": [imports.record(candidate, COMPONENTS[0], "AA", protein)]}
        project.commit(path, packet)

    snapshot = project.summary(path)
    candidate_ids = {item["label"]: item["id"] for item in snapshot["candidates"]}
    candidate_labels = {item["id"]: item["label"] for item in snapshot["candidates"]}
    component_ids = {(candidate_labels[item["candidate"]], item["label"]): item["id"]
                     for item in snapshot["components"]}
    if set(candidate_ids) != set(CANDIDATES) or len(component_ids) != 4:
        raise AssertionError("Expected source AA/DNA and target AA components before GUI Design generation.")
    if snapshot["observations"]:
        raise AssertionError("No experimental values may be assigned to the derived sequences.")

    source_dna = project.component_detail(path, component_ids[(SOURCE, COMPONENTS[1])])
    source_protein = project.component_detail(path, component_ids[(SOURCE, COMPONENTS[0])])
    feature_index = next(index for index, feature in enumerate(source_dna["features"])
                         if feature["type"] == "CDS")
    _feature, _coding, translated, _codons = codon_metrics._codon_sequence(source_dna, feature_index)
    if translated != source_protein["seq"] or translated != protein:
        raise AssertionError("The public source CDS does not match its registered protein sequence.")
    return {"project_path": str(path), "dataset_path": str(csv_path), "dataset_sha256": source_sha,
            "protein": protein, "dna": dna, "recoded": recoded, "candidate_ids": candidate_ids,
            "component_ids": {f"{candidate} / {label}": value
                              for (candidate, label), value in component_ids.items()},
            "source_feature_index": feature_index,
            "sequences": {}, "expected_metrics": {}, "differences": {}}


def refresh_design_setup(setup):
    path = Path(setup["project_path"])
    summary = project.summary(path)
    candidate_ids = {item["label"]: item["id"] for item in summary["candidates"]}
    candidate_labels = {item["id"]: item["label"] for item in summary["candidates"]}
    component_ids = {(candidate_labels[item["candidate"]], item["label"]): item["id"]
                      for item in summary["components"]}
    if set(candidate_ids) != set(CANDIDATES) or len(component_ids) != 6:
        raise AssertionError("GUI Design must add one DNA component to each recode candidate.")
    if summary["observations"]:
        raise AssertionError("No measured values may be assigned to the in-silico recodes.")

    sequences, expected_metrics, feature_indices, differences = {}, {}, {}, {}
    source_dna = project.component_detail(path, component_ids[(SOURCE, COMPONENTS[1])])
    _source_feature, _source_coding, source_protein, source_codons = codon_metrics._codon_sequence(
        source_dna, setup["source_feature_index"])
    for candidate in CANDIDATES:
        protein_detail = project.component_detail(path, component_ids[(candidate, COMPONENTS[0])])
        dna_detail = project.component_detail(path, component_ids[(candidate, COMPONENTS[1])])
        feature_index = next(index for index, feature in enumerate(dna_detail["features"])
                             if feature["type"] == "CDS")
        feature_indices[candidate] = feature_index
        _feature, _coding, translation, codons = codon_metrics._codon_sequence(dna_detail, feature_index)
        if translation != protein_detail["seq"] or translation != setup["protein"]:
            raise AssertionError(f"The registered sequence pair for {candidate} does not translate exactly.")
        expected_dna = setup["dna"] if candidate == SOURCE else setup["recoded"]["human" if candidate == HUMAN else "mouse"]
        if dna_detail["seq"] != expected_dna:
            raise AssertionError(f"GUI Design output for {candidate} differs from the deterministic reference result.")
        sequences[candidate] = {"dna": dna_detail["seq"], "protein": translation,
                                "dna_sha256": hashlib.sha256(dna_detail["seq"].encode("ascii")).hexdigest(),
                                "protein_sha256": hashlib.sha256(translation.encode("ascii")).hexdigest(),
                                "mature_region_annotation": bool(dna_detail["features"][feature_index].get("mature_regions"))}
        expected_metrics[candidate] = {host: codon_metrics.calculate(dna_detail, feature_index, host)
                                       for host in HOSTS}
        if candidate == SOURCE:
            continue
        changed = [(residue, before, after) for residue, (before, after) in
                   enumerate(zip(source_codons, codons, strict=True), 1) if before != after]
        if any(TABLE.forward_table[before] != TABLE.forward_table[after]
               for _residue, before, after in changed):
            raise AssertionError("A Design recoding changed an amino acid.")
        host = "human" if candidate == HUMAN else "mouse"
        profile_counts = codon_metrics.reference(host)["codon_reference"]["codon_counts"]
        if any(profile_counts[after] != max(profile_counts[item] for item, aa in TABLE.forward_table.items()
                                             if aa == TABLE.forward_table[after]) for _residue, _before, after in changed):
            raise AssertionError("A host-frequency recode did not maximize the chosen reference.")
        first_difference = next(index + 1 for index, (before, after) in
                                enumerate(zip(setup["dna"], dna_detail["seq"], strict=True)) if before != after)
        differences[candidate] = {"changed_codons": len(changed),
                                  "changed_nucleotides": sum(a != b for a, b in
                                                             zip(setup["dna"], dna_detail["seq"], strict=True)),
                                  "first_nucleotide_difference": first_difference,
                                  "difference_positions": [residue for residue, _before, _after in changed],
                                  "all_changes_synonymous": True,
                                  "start_and_stop_preserved": setup["dna"][9:12] == dna_detail["seq"][9:12]
                                  and setup["dna"][-3:] == dna_detail["seq"][-3:]}

    setup.update(candidate_ids=candidate_ids,
                 component_ids={f"{candidate} / {label}": value
                                for (candidate, label), value in component_ids.items()},
                 feature_indices=feature_indices, sequences=sequences,
                 expected_metrics=expected_metrics, differences=differences)
    design_operations = {}
    for history in summary.get("design_history", []):
        for operation in history.get("operations", []):
            if operation.get("type") != "codon_recode":
                continue
            host = operation["host"]
            design_operations[host] = {
                "candidate": history["candidate"], "component": history["label"],
                "intent": history["intent"], "base_sha256": history["base_hash"],
                "reference_profile_sha256": operation["reference_profile_sha256"],
                "reference_source_sha256": operation["reference_source_sha256"],
                "reference_population": operation["reference_population"],
                "method_version": operation["method_version"],
                "changed_codons": operation["changed_codons"],
                "changed_bases": operation["changed_bases"],
                "scores_before": operation["scores_before"], "scores_after": operation["scores_after"],
                "translation_sha256_before": operation["translation_sha256_before"],
                "translation_sha256_after": operation["translation_sha256_after"],
                "reference_profile_matches_on_reopen": operation["reference_profile_matches"],
            }
    if set(design_operations) != set(HOSTS):
        raise AssertionError("Both host-reference Design operations must remain in Project history.")
    setup["design_operations"] = design_operations


def select_component(page, component_id, identity):
    page.locator(f'#tree .part[data-key="{component_id}"]').click()
    expect(page.locator("#identity")).to_contain_text(identity, timeout=30000)


def show_codon_metrics(page, setup, candidate, host):
    component_id = setup["component_ids"][f"{candidate} / {COMPONENTS[1]}"]
    select_component(page, component_id, candidate + " / " + COMPONENTS[1])
    if page.locator("#propertiesPanel").is_hidden():
        page.locator("#propertiesToggle").click()
    expect(page.locator("#codonMetricControls")).to_be_visible(timeout=30000)
    page.locator("#codonMetricHost").select_option(host)
    page.locator("#codonMetricFeature").select_option(str(setup["feature_indices"][candidate]))
    page.locator("#calculateCodonMetrics").click()
    expected = setup["expected_metrics"][candidate][host]
    formatted = [f'{expected["cai"]:.4f}', f'{expected["tai"]:.4f}', f'{expected["gc_percent"]:.4f}%']
    expect(page.locator("#codonMetricResult .codon-values dd")).to_have_text(formatted, timeout=30000)
    expect(page.locator("#codonMetricResult")).to_contain_text("CAI source")
    expect(page.locator("#codonMetricResult")).to_contain_text("tAI source")
    return formatted


def plot_values(page, metric, host, setup):
    option = page.locator("#metric").evaluate(
        "(select, target) => [...select.options].find(item => item.text.startsWith(target.metric) "
        "&& JSON.parse(item.value)[3]?.includes('Host: ' + target.host))?.value",
        {"metric": metric, "host": host.title()},
    )
    if not option:
        raise AssertionError(f"The {metric} series for {host} is unavailable in Plots.")
    page.locator("#metric").select_option(option)
    expect(page.locator("#plot .point")).to_have_count(len(CANDIDATES), timeout=30000)
    selected = page.locator("#metric option:checked")
    expect(selected).to_contain_text(f"{host.title()} · index")
    if "Host: " + host.title() not in selected.get_attribute("title"):
        raise AssertionError(f"The plot option lost the full host conditions: {selected.get_attribute('title')}")
    expect(page.locator("#axisContext")).to_contain_text(f"Y {metric} · {host.title()} · index")
    plotted = page.locator("#plot").evaluate(
        "element => { const norm=value => { const el=document.createElement('span'); "
        "el.style.backgroundColor=value; document.body.append(el); const color=getComputedStyle(el).backgroundColor; "
        "el.remove(); return color; }; return element.data.flatMap(trace => (trace.customdata || []).map((row,index) => "
        "({id:row[0],label:row[2],value:trace.y[index],color:norm(Array.isArray(trace.marker.color) "
        "? trace.marker.color[index] : trace.marker.color)}))); }"
    )
    if {item["label"] for item in plotted} != set(CANDIDATES):
        raise AssertionError(f"{metric} / {host} does not show all three sequence candidates: {plotted}")
    expected = {candidate: setup["expected_metrics"][candidate][host]["cai" if metric == "CAI" else "tai"]
                for candidate in CANDIDATES}
    if {item["label"]: item["value"] for item in plotted} != expected:
        raise AssertionError(f"The {metric} plot differs from the saved candidate calculations: {plotted}")
    swatches = page.locator("#tree .candidate").evaluate_all(
        "groups => groups.map(group => [group.dataset.key, "
        "getComputedStyle(group.querySelector('.candidate-swatch')).backgroundColor])"
    )
    expected_colors = dict(swatches)
    if any(item["color"] != expected_colors.get(item["id"]) for item in plotted):
        raise AssertionError(f"Candidate colors differ between the list and Plot: {plotted}, {swatches}")
    return plotted


def select_plot_candidate(page, candidate, plotted, setup):
    index = next(index for index, item in enumerate(plotted) if item["label"] == candidate)
    point = page.locator("#plot .point").nth(index)
    bounds = point.bounding_box()
    if not bounds:
        raise AssertionError(f"The plot marker is not visible for {candidate}.")
    page.mouse.click(bounds["x"] + bounds["width"] / 2, bounds["y"] + bounds["height"] / 2)
    row = page.locator(f'#tree .candidate[data-key="{setup["candidate_ids"][candidate]}"]')
    expect(row).to_have_attribute("data-selected", "true")


def reveal_codon_metrics(page):
    page.locator("#propertiesPanel").evaluate("""panel => {
      const values=panel.querySelector('#codonMetricResult .codon-values');
      if(values)panel.scrollTop=Math.max(0,panel.scrollTop+values.getBoundingClientRect().bottom-panel.getBoundingClientRect().bottom+8);
    }""")


def screenshot_without_sequence_letters(page, path):
    style = page.add_style_tag(content=(
        "#sequenceBody .base { color: transparent !important; "
        "-webkit-text-fill-color: transparent !important; text-shadow: none !important; }"
    ))
    try:
        page.screenshot(path=str(path))
    finally:
        style.evaluate("element => element.remove()")


def screenshot_codon_design(page, path):
    style = page.add_style_tag(content=(
        "#designBaseSequence,#designFinalSequence,#designLatestEdit details { visibility:hidden !important; }"
    ))
    try:
        page.screenshot(path=str(path))
    finally:
        style.evaluate("element => element.remove()")


def apply_cai_design(page, pid, setup, host, candidate, output):
    page.locator("#designTab").click()
    expect(page.locator("#designTab")).to_have_attribute("aria-pressed", "true")
    page.locator("#newDesign").click()
    expect(page.locator("#designForm")).to_be_hidden()
    expect(page.locator("#designBase")).to_be_visible()
    page.locator("#designBase").select_option(setup["component_ids"][f"{SOURCE} / {COMPONENTS[1]}"])
    page.locator("#loadDesignBase").click()
    expect(page.locator("#designForm")).to_be_visible(timeout=30000)
    expect(page.locator("#designCodonTools")).to_be_visible(timeout=30000)
    page.locator("#designCodonFeature").select_option(str(setup["source_feature_index"]))
    page.locator("#designCodonHost").select_option(host)
    changed = sum(setup["dna"][index:index + 3] != setup["recoded"][host][index:index + 3]
                  for index in range(9, len(setup["dna"]) - 3, 3))
    if not changed:
        raise AssertionError(f"The public source has no {host} reference-relative codons to change.")
    page.locator("#generateDesignCodons").click()
    expect(page.locator("#designLatestEdit")).to_contain_text("CAI-guided synonymous recoding", timeout=30000)
    expect(page.locator("#designLatestEdit")).to_contain_text("protein translation SHA-256 unchanged")
    expect(page.locator("#designLatestEdit details summary")).to_contain_text(str(changed))
    expect(page.locator("#designLatestEdit tbody tr")).to_have_count(changed)
    scores = page.locator("#designLatestEdit").inner_text()
    if "CAI " not in scores or "tAI " not in scores or "CDS GC " not in scores:
        raise AssertionError(f"The Design preview omits reference-relative metric changes: {scores}")
    screenshot_codon_design(page, output / f"codon-design-preview-{host}.png")

    expected_dna = setup["recoded"][host]
    design_intent = (
        f"Compare {host.title()} reference-relative synonymous codon choices; "
        "in silico only, no expression prediction."
    )
    page.locator("#designName").fill(COMPONENTS[1])
    page.locator("#designIntent").fill(design_intent)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-cai-export-") as temp:
        fasta_path = Path(temp) / f"{host}-candidate.fasta"
        genbank_path = Path(temp) / f"{host}-candidate.gb"
        fasta_revision = page.evaluate("statusRevision")
        page.locator("#designExport").click()
        choose_file(pid, fasta_path)
        page.wait_for_function("revision => statusRevision > revision", arg=fasta_revision, timeout=30000)
        expect(page.locator("#status")).to_contain_text("exported as FASTA", timeout=30000)
        fasta = SeqIO.read(fasta_path, "fasta")
        if str(fasta.seq) != expected_dna:
            raise AssertionError(f"The {host} FASTA export differs from the previewed DNA candidate.")
        revision = page.evaluate("statusRevision")
        page.locator("#designExportGenbank").click()
        page.wait_for_function("revision => statusRevision > revision", arg=revision)
        expect(page.locator("#status")).to_contain_text("source topology is unknown")
        if genbank_path.exists():
            raise AssertionError("GenBank export must not invent topology for the public CSV source.")
        exports = {
            "fasta_sha256": hashlib.sha256(fasta_path.read_bytes()).hexdigest(),
            "fasta_roundtrip_exact": True,
            "genbank_export_refused_unknown_topology": True,
            "genbank_output_absent": True,
            "temporary_exports_removed": True,
        }

    page.locator("#designCandidate").select_option(setup["candidate_ids"][candidate])
    page.locator("#designName").fill(COMPONENTS[1])
    page.locator("#designIntent").fill(design_intent)
    page.locator("#designAdd").click()
    expect(page.locator("#identity")).to_contain_text(candidate + " / " + COMPONENTS[1], timeout=30000)
    expect(page.locator("#status")).to_contain_text("Design added to the chosen candidate", timeout=30000)
    return {"host": host, "candidate": candidate, "changed_codons": changed, "exports": exports,
            "translation_preserved": True, "metric_changes_visible": True}


def exercise(page, pid, setup, output):
    page_errors = []
    external_requests = []
    page.on("pageerror", lambda error: page_errors.append(str(error)))

    def capture_request(request):
        from urllib.parse import urlparse
        parsed = urlparse(request.url)
        if parsed.scheme in {"http", "https"} and parsed.hostname not in {"127.0.0.1", "localhost"}:
            external_requests.append(request.url)
    page.on("request", capture_request)

    expect(page.locator("#tree .candidate")).to_have_count(len(CANDIDATES), timeout=30000)
    label_parts = page.evaluate("label => candidateLabelParts(label)", HUMAN)
    if label_parts != {"lead": "Trastuzumab", "variant": "Human recode (in silico)"}:
        raise AssertionError(f"The compound candidate label was not split for display only: {label_parts}")
    candidate_label_boundary_checks = []
    for label, expected in (("", {"lead": "", "variant": ""}),
                            ("mAb-01 WT", {"lead": "mAb-01 WT", "variant": ""}),
                            (" · Variant", {"lead": " · Variant", "variant": ""}),
                            ("Parent · ", {"lead": "Parent · ", "variant": ""}),
                            ("Alpha · Variant · suffix", {"lead": "Alpha", "variant": "Variant · suffix"})):
        actual = page.evaluate("value => candidateLabelParts(value)", label)
        if actual != expected:
            raise AssertionError(f"The candidate display parser changed a boundary label: {label!r} -> {actual}")
        candidate_label_boundary_checks.append({"label": label, "visible_parts": actual})
    simple_view = page.evaluate("label => { const el=candidateLabelView(label); "
                                 "return {className:el.className,text:el.textContent}; }", "mAb-01 WT")
    if simple_view != {"className": "candidate-label-single", "text": "mAb-01 WT"}:
        raise AssertionError(f"A candidate name without hierarchy was changed: {simple_view}")
    long_parent = page.evaluate("label => { const row=document.createElement('div'); row.className='candidate-identity'; "
                                "row.style.width='133px'; const swatch=document.createElement('span'); "
                                "swatch.className='candidate-swatch'; const button=document.createElement('button'); "
                                "button.append(candidateLabelView(label)); row.append(swatch,button); document.body.append(row); "
                                "const lead=button.querySelector('.candidate-target'); const result={text:lead.textContent, "
                                "width:lead.clientWidth,content:lead.scrollWidth}; row.remove(); return result; }",
                                "A Very Long Antibody Display Name · Variant")
    if (long_parent["text"] != "A Very Long Antibody Display Name"
            or long_parent["width"] < long_parent["content"]):
        raise AssertionError(f"A long antibody name is not fully wrapped in the candidate column: {long_parent}")
    identities = page.locator("#tree .candidate-identity button").evaluate_all(
        "els => els.map(el => ({title:el.title, aria:el.getAttribute('aria-label'), "
        "lead:el.querySelector('.candidate-target')?.textContent||'', "
        "variant:el.querySelector('.candidate-variant')?.textContent||'', "
        "single:el.querySelector('.candidate-label-single')?.textContent||'', "
        "leadWidth:el.querySelector('.candidate-target')?.clientWidth||0, "
        "leadContent:el.querySelector('.candidate-target')?.scrollWidth||0, "
        "variantWidth:el.querySelector('.candidate-variant')?.clientWidth||0, "
        "variantContent:el.querySelector('.candidate-variant')?.scrollWidth||0}))"
    )
    for candidate, suffix in ((SOURCE, "GDPa1 source"),
                              (HUMAN, "Human recode (in silico)"),
                              (MOUSE, "Mouse recode (in silico)")):
        identity = next((item for item in identities if item["title"] == candidate), None)
        if (not identity or identity["aria"] != "Inspect candidate " + candidate
                or identity["lead"] != "Trastuzumab" or identity["variant"] != suffix
                or identity["leadWidth"] < identity["leadContent"]
                or identity["variantWidth"] < identity["variantContent"]):
            raise AssertionError(f"Candidate identity is clipped or missing from the visible list: {identities}")
    design_candidates = [
        apply_cai_design(page, pid, setup, "human", HUMAN, output),
        apply_cai_design(page, pid, setup, "mouse", MOUSE, output),
    ]
    refresh_design_setup(setup)
    observed_metrics = {}
    for candidate in CANDIDATES:
        for host in HOSTS:
            observed_metrics[f"{candidate} / {host}"] = show_codon_metrics(page, setup, candidate, host)

    page.locator("#columnsMenu").click()
    expect(page.locator("#columnsDialog")).to_be_visible()
    labels = page.locator("#metricColumns label").all_text_contents()
    for metric in ("CAI", "tAI"):
        for host in ("Human", "Mouse"):
            if not any(label.startswith(metric) and f"Host: {host}" in label for label in labels):
                raise AssertionError(f"The metric column chooser hides the {host} {metric} conditions: {labels}")
    for index in range(page.locator("#metricColumns input").count()):
        checkbox = page.locator("#metricColumns input").nth(index)
        if not checkbox.is_checked():
            checkbox.check()
    contexts = page.locator("#tree .metric-column .metric-context").evaluate_all(
        "els => els.map(el => ({text: el.textContent, width: el.clientWidth, content: el.scrollWidth}))"
    )
    for label in ("Human · index", "Mouse · index"):
        match = next((item for item in contexts if item["text"] == label), None)
        if not match or match["width"] < match["content"]:
            raise AssertionError(f"Host and unit must both be fully visible in the matrix header: {contexts}")
    page.get_by_role("button", name="Close").click()

    # Verify the actual sequence comparison pane exposes nucleotide changes.
    human_dna = setup["component_ids"][f"{HUMAN} / {COMPONENTS[1]}"]
    source_dna = setup["component_ids"][f"{SOURCE} / {COMPONENTS[1]}"]
    select_component(page, human_dna, HUMAN + " / " + COMPONENTS[1])
    page.locator("#reference").select_option(source_dna)
    first_different_base = setup["differences"][HUMAN]["first_nucleotide_difference"]
    page.locator("#pos").fill(str(first_different_base))
    page.locator("#pos").press("Enter")
    expect(page.locator("#pos")).to_have_value(str(first_different_base))
    nucleotide_differences = page.locator("#sequenceBody .base.diff").count()
    if nucleotide_differences < 1:
        raise AssertionError("The synonymous DNA recode is not visibly different in Sequences.")
    screenshot_without_sequence_letters(page, output / "synonymous-dna-comparison.png")

    # The translated heavy-chain sequence must remain identical across candidates.
    human_protein = setup["component_ids"][f"{HUMAN} / {COMPONENTS[0]}"]
    source_protein = setup["component_ids"][f"{SOURCE} / {COMPONENTS[0]}"]
    select_component(page, human_protein, HUMAN + " / " + COMPONENTS[0])
    page.locator("#reference").select_option(source_protein)
    page.get_by_role("button", name="Align sequences", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text("100.0% letter identity", timeout=30000)
    if page.locator("#sequenceBody .base.diff").count():
        raise AssertionError("A synonymous design candidate differs at the translated amino-acid level.")
    screenshot_without_sequence_letters(page, output / "protein-translation-identity.png")

    # Return to a host-matched codon plot and preserve the measured-free variant.
    mouse_dna = setup["component_ids"][f"{MOUSE} / {COMPONENTS[1]}"]
    formatted = show_codon_metrics(page, setup, MOUSE, "mouse")
    verified_plot_series = {
        f"{metric}/{host}": plot_values(page, metric, host, setup)
        for metric in ("CAI", "tAI")
        for host in ("human", "mouse")
    }
    plotted = plot_values(page, "CAI", "mouse", setup)
    select_plot_candidate(page, MOUSE, plotted, setup)
    select_component(page, mouse_dna, MOUSE + " / " + COMPONENTS[1])
    page.locator("#codonMetricHost").select_option("mouse")
    selected_base = setup["differences"][MOUSE]["first_nucleotide_difference"]
    page.locator("#pos").fill(str(selected_base))
    page.locator("#pos").press("Enter")
    expect(page.locator("#pos")).to_have_value(str(selected_base))
    reveal_codon_metrics(page)
    screenshot_without_sequence_letters(page, output / "host-specific-codon-metrics-and-plot.png")
    page.evaluate("async () => { await save(); return true; }")
    return {"metrics_displayed": observed_metrics,
            "design_candidates": design_candidates,
            "candidate_labels": [{"full_label": item["title"], "visible_parent": item["lead"],
                                  "visible_variant": item["variant"]} for item in identities],
            "candidate_label_boundary_checks": candidate_label_boundary_checks,
            "synonymous_dna_visible_difference_count": nucleotide_differences,
            "protein_translation_identity_percent": 100.0,
            "plot_host": "mouse", "plot_metric": "CAI", "plot_values": plotted,
            "verified_plot_series": verified_plot_series,
            "saved_component": MOUSE + " / " + COMPONENTS[1],
            "saved_metrics": formatted, "external_requests": external_requests,
            "javascript_errors": page_errors}


def resume(page, _pid, setup, output):
    candidate = MOUSE
    expect(page.locator("#identity")).to_contain_text(candidate + " / " + COMPONENTS[1], timeout=30000)
    candidate_row = page.locator(f'#tree .candidate[data-key="{setup["candidate_ids"][candidate]}"]')
    expect(candidate_row).to_have_attribute("data-selected", "true")
    expect(candidate_row.locator(".candidate-identity > button:not(.candidate-details-button)")).to_have_attribute("title", candidate)
    expect(candidate_row.locator(".candidate-variant")).to_contain_text("Mouse recode (in silico)")
    expect(page.locator("#codonMetricControls")).to_be_visible(timeout=30000)
    expect(page.locator("#codonMetricHost")).to_have_value("mouse")
    expect(page.locator("#pos")).to_have_value(
        str(setup["differences"][MOUSE]["first_nucleotide_difference"]))
    result = setup["expected_metrics"][candidate]["mouse"]
    expected_metrics = [f'{result["cai"]:.4f}', f'{result["tai"]:.4f}', f'{result["gc_percent"]:.4f}%']
    expect(page.locator("#codonMetricResult .codon-values dd")).to_have_text(expected_metrics, timeout=30000)
    expect(page.locator("#metric option:checked")).to_contain_text("CAI")
    expect(page.locator("#metric option:checked")).to_contain_text("Mouse · index")
    if "Host: Mouse" not in page.locator("#metric option:checked").get_attribute("title"):
        raise AssertionError("The saved plot series lost its full Host: Mouse conditions.")
    expect(page.locator("#axisContext")).to_contain_text("Y CAI · Mouse · index")
    expect(page.locator("#plot .point")).to_have_count(len(CANDIDATES), timeout=30000)
    reveal_codon_metrics(page)
    screenshot_without_sequence_letters(page, output / "codon-workflow-after-restart.png")
    return {"restored_component": candidate + " / " + COMPONENTS[1],
            "restored_host": "mouse", "restored_metrics": expected_metrics,
            "restored_plot_values": page.locator("#plot").evaluate(
                "element => element.data[0].y")}


def verify(output, data_dir, executable=None):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    runs = {}
    with tempfile.TemporaryDirectory(prefix="antibody-insight-codon-design-") as temp:
        root = Path(temp)
        for name, binary in (("source", None), ("package", executable)):
            if name == "package" and binary is None:
                continue
            path = root / f"{name}.ais"
            setup = build_project(path, data_dir)
            initial_dir = output / name
            initial_dir.mkdir(parents=True, exist_ok=True)
            interaction = {}
            initial_run = run(path, initial_dir, False, binary,
                              lambda page, pid: interaction.update(exercise(page, pid, setup, initial_dir)),
                              window_size=(1360, 900))
            reopened = {}
            restart_dir = output / f"{name}-restart"
            restart_dir.mkdir(parents=True, exist_ok=True)
            restart_run = run(path, restart_dir, True, binary,
                              lambda page, pid: reopened.update(resume(page, pid, setup, restart_dir)),
                              window_size=(1360, 900))

            summary = project.summary(path)
            computed = [row for row in summary["observations"] if row["kind"] == "Sequence computed"]
            if len(computed) != len(CANDIDATES) * 2 * len(HOSTS):
                raise AssertionError("The GUI did not save CAI and tAI for each candidate/host pair.")
            if any(row["kind"] in {"Measured", "Reference measured"} for row in summary["observations"]):
                raise AssertionError("The derived sequence candidates must have no experimental measurements.")
            runs[name] = {"initial_gui": initial_run, "interaction": interaction,
                          "restart_gui": restart_run, "reopen": reopened,
                          "saved_sequence_computations": len(computed),
                          "experimental_measurements": 0}

        # Evidence contains hashes and calculated scalars only, never a sequence or raw CSV.
        final_setup = setup
        evidence = {
            "dataset": DATASET, "dataset_url": DATASET_URL, "source_row": ROW_ID,
            "source_csv_sha256": final_setup["dataset_sha256"],
            "source_data_handling": "GDPa1 CSV and sequence files stay outside the repository; no measurement rows are imported.",
            "candidates": {candidate: {
                "dna_sha256": final_setup["sequences"][candidate]["dna_sha256"],
                "protein_sha256": final_setup["sequences"][candidate]["protein_sha256"],
                "translation_exact": final_setup["sequences"][candidate]["protein"] == final_setup["protein"],
                "mature_region_annotation_present": final_setup["sequences"][candidate]["mature_region_annotation"],
            } for candidate in CANDIDATES},
            "synonymous_differences": {candidate: {
                key: value for key, value in difference.items() if key != "difference_positions"
            } for candidate, difference in final_setup["differences"].items()},
            "design_generation": final_setup["design_operations"],
            "codon_metrics": {candidate: {host: {
                "cai": metrics["cai"], "tai": metrics["tai"], "gc_percent": metrics["gc_percent"],
                "codon_count": metrics["codon_count"],
                "profile_sha256": metrics["reference"]["profile_sha256"],
                "sequence_sha256": metrics["input"]["sequence_sha256"],
                "conditions": metrics["conditions"],
            } for host, metrics in final_setup["expected_metrics"][candidate].items()}
                            for candidate in CANDIDATES},
            "interpretation": [
                "Human- and mouse-reference DNA candidates were generated through the Design workbench, previewed, and explicitly added to the Project.",
                "The rule independently selects the maximum-frequency synonym from a bundled genome-wide RefSeq CDS profile; it optimizes this reference-relative CAI score only.",
                "CAI and tAI are reference-relative computed indices, not measured expression or host-specific expression predictions.",
                "The GDPa1 source row does not annotate a mature cleavage boundary; this replay verifies full registered-chain translation identity only.",
                "No experimental values are assigned to either derived sequence.",
            ],
            "screenshot_policy": "Residue letters are masked in GUI evidence screenshots after interaction checks; no sequence string is stored in evidence.",
            "runs": runs,
        }
    (output / "codon-design-replay.json").write_text(
        json.dumps(evidence, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"pass": True, "output": str(output / "codon-design-replay.json"),
                      "candidates": len(CANDIDATES), "source_gui": "pass",
                      "package_gui": "pass" if executable else "not run"}, ensure_ascii=True))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--data", required=True, type=Path,
                        help="Directory containing the locally downloaded GDPa1 v1.2 CSV.")
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.data, args.executable)
