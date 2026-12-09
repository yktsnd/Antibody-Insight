import hashlib
from pathlib import Path

import pytest

from antibody_insight import design, example, imports, library, project
from antibody_insight.desktop import Desktop


def test_replay_reports_one_based_substitution_insert_delete_and_reason():
    result = design.apply("MKW", "AA", [], [
        {"type": "replace", "start": 2, "end": 2, "value": "F", "reason": "Target hydrophobic contact."},
        {"type": "insert", "start": 3, "end": 2, "value": "A", "reason": "Add one residue."},
        {"type": "delete", "start": 1, "end": 1, "value": "", "reason": "Remove initiator."},
    ])
    assert result["sequence"] == "FAW"
    assert [(row["before"], row["after"], row["start"], row["end"]) for row in result["operations"]] == [
        ("K", "F", 2, 2), ("", "A", 3, 2), ("M", "", 1, 1)]
    replayed = design.apply("MKW", "AA", [], result["operations"])
    assert replayed["sequence"] == result["sequence"]
    assert replayed["operations"] == result["operations"]


def test_named_variants_use_positions_in_the_shared_edited_sequence():
    result = design.batch_variant_results("MA", "AA", [], [
        {"type": "insert", "start": 2, "end": 1, "value": "G", "reason": "Shared linker edit."},
    ], "Serine | A3S\nThreonine | A3T")
    assert result["baseline"]["sequence"] == "MGA"
    assert [row["result"]["sequence"] for row in result["variants"]] == ["MGS", "MGT"]
    assert result["variants"][0]["result"]["history_operations"][0]["type"] == "insert"
    assert result["variants"][0]["result"]["history_operations"][1]["coordinate_basis"].startswith(
        "displayed sequence")


def test_named_dna_variants_recalculate_annotated_translation_after_shared_indel():
    record = imports.parse_file(Path("examples/processing-example.gb"))["records"][0]
    result = design.batch_variant_results(record["sequence"], "DNA", record["features"], [
        {"type": "insert", "start": 4, "end": 3, "value": "GCT", "reason": "Shared in-frame insertion."},
    ], "Valine | A10G")
    baseline, variant = result["baseline"], result["variants"][0]["result"]
    assert next(row for row in baseline["features"] if row["type"] == "CDS")["translation"] == "MAPMA"
    assert next(row for row in variant["features"] if row["type"] == "CDS")["translation"] == "MAPVA"
    assert variant["operations"][0]["before"] == "A"
    assert variant["operations"][0]["after"] == "G"


@pytest.mark.parametrize("definitions, message", [
    ("", "at least one named variant"),
    ("A | A2G\na | A2S", "appears more than once"),
    ("A | A2A", "does not change"),
    ("A | M2G", "expects M2"),
    ("A | A3G", "outside the displayed sequence"),
    ("A | A2G, A2S", "changes position 2 more than once"),
    ("A G", "must use: name"),
])
def test_named_variant_rejects_ambiguous_or_invalid_substitutions(definitions, message):
    with pytest.raises(ValueError, match=message):
        design.batch_variant_results("MA", "AA", [], [], definitions)


def test_annotated_dna_substitution_recalculates_translation_and_flags_stops():
    packet = imports.parse_file(Path("examples/processing-example.gb"))
    record = packet["records"][0]
    changed = design.apply(record["sequence"], "DNA", record["features"], [
        {"type": "replace", "start": 5, "end": 5, "value": "A"},
    ])
    cds = next(feature for feature in changed["features"] if feature["type"] == "CDS")
    assert cds["translation"] == "MHMA"
    assert cds.get("translation_issue") is None
    assert changed["length"] == len(record["sequence"])

    stop = design.apply(record["sequence"], "DNA", record["features"], [
        {"type": "replace", "start": 15, "end": 15, "value": "C"},
    ])
    assert "terminal stop codon is absent" in next(
        feature for feature in stop["features"] if feature["type"] == "CDS")["translation_issue"]

    internal_stop = design.apply(record["sequence"], "DNA", record["features"], [
        {"type": "replace", "start": 4, "end": 6, "value": "TAA"},
    ])
    assert "internal stop codon" in next(
        feature for feature in internal_stop["features"] if feature["type"] == "CDS")["translation_issue"]


def test_annotated_cds_indels_refresh_coordinates_and_detect_frameshifts():
    record = imports.parse_file(Path("examples/processing-example.gb"))["records"][0]
    boundary = design.apply(record["sequence"], "DNA", record["features"], [
        {"type": "insert", "start": 1, "end": 0, "value": "A"},
    ])
    cds = next(feature for feature in boundary["features"] if feature["type"] == "CDS")
    assert cds["parts"] == [[2, 16, 1]]
    assert cds["translation"] == "MPMA"
    assert boundary["annotation_warnings"][0]["label"] == "Example precursor"

    frameshift = design.apply(record["sequence"], "DNA", record["features"], [
        {"type": "insert", "start": 4, "end": 3, "value": "A", "reason": "Synthetic frame check."},
    ])
    cds = next(feature for feature in frameshift["features"] if feature["type"] == "CDS")
    assert cds["parts"] == [[1, 16, 1]]
    assert cds.get("translation") is None
    assert "incomplete codon" in cds["translation_issue"]
    assert frameshift["frameshift_warnings"][0]["operation"] == 1

    in_frame = design.apply(record["sequence"], "DNA", record["features"], [
        {"type": "insert", "start": 4, "end": 3, "value": "GCT"},
    ])
    cds = next(feature for feature in in_frame["features"] if feature["type"] == "CDS")
    assert cds["parts"] == [[1, 18, 1]]
    assert cds["translation"].startswith("MAP")
    assert in_frame["frameshift_warnings"] == []


def test_signal_peptide_translation_recalculates_on_reverse_strand():
    features = [
        {"type": "CDS", "label": "Reverse CDS", "parts": [[1, 9, -1]],
         "coding": {"frame_offset": 0, "table": 1, "terminal_stop": True}, "translation": "MG"},
        {"type": "sig_peptide", "label": "Reverse signal peptide", "parts": [[4, 9, -1]],
         "qualifiers": {"translation": ["MG"]}},
    ]
    result = design.apply("TTAGCCCAT", "DNA", features, [
        {"type": "replace", "start": 6, "end": 6, "value": "T", "reason": "Synthetic reverse-strand check."},
    ])

    signal = next(feature for feature in result["features"] if feature["type"] == "sig_peptide")
    cds = next(feature for feature in result["features"] if feature["type"] == "CDS")
    assert result["sequence"] == "TTAGCTCAT"
    assert cds["translation"] == "MS"
    assert signal["qualifiers"]["translation"] == ["MS"]


def test_in_frame_signal_peptide_length_change_resizes_cds_and_downstream_peptide():
    sequence = "ATGCCTATGGCTTAA"
    features = [
        {"type": "CDS", "label": "Precursor CDS", "parts": [[1, 15, 1]],
         "coding": {"frame_offset": 0, "table": 1, "terminal_stop": True}, "translation": "MPMA"},
        {"type": "sig_peptide", "label": "Signal peptide", "parts": [[1, 6, 1]],
         "qualifiers": {"translation": ["MP"]}},
        {"type": "mat_peptide", "label": "Mature peptide", "parts": [[7, 12, 1]],
         "qualifiers": {"translation": ["MA"]}},
    ]
    result = design.apply(sequence, "DNA", features, [
        {"type": "replace", "start": 1, "end": 6, "value": "ATGGCTGCT",
         "reason": "Synthetic in-frame signal peptide replacement."},
    ])
    indexed = {feature["type"]: feature for feature in result["features"]}

    assert result["sequence"] == "ATGGCTGCTATGGCTTAA"
    assert indexed["CDS"]["parts"] == [[1, 18, 1]]
    assert indexed["CDS"]["translation"] == "MAAMA"
    assert indexed["sig_peptide"]["parts"] == [[1, 9, 1]]
    assert indexed["sig_peptide"]["qualifiers"]["translation"] == ["MAA"]
    assert indexed["mat_peptide"]["parts"] == [[10, 15, 1]]
    assert indexed["mat_peptide"]["qualifiers"]["translation"] == ["MA"]
    assert result["frameshift_warnings"] == []

    frameshift = design.apply(sequence, "DNA", features, [
        {"type": "insert", "start": 7, "end": 6, "value": "A",
         "reason": "Synthetic downstream frameshift boundary."},
    ])
    shifted = {feature["type"]: feature for feature in frameshift["features"]}
    assert shifted["sig_peptide"]["qualifiers"]["translation"] == ["MP"]
    assert "translation" not in shifted["mat_peptide"]["qualifiers"]
    assert "could not be verified" in shifted["mat_peptide"]["translation_issue"]
    assert frameshift["frameshift_warnings"]


def test_unverified_peptide_translation_is_cleared_only_when_its_sequence_changes(tmp_path):
    sequence = "ATGGCTTAACCC"
    features = [
        {"type": "CDS", "label": "CDS one", "parts": [[1, 9, 1]],
         "coding": {"frame_offset": 0, "table": 1, "terminal_stop": True}, "translation": "MA"},
        {"type": "CDS", "label": "CDS two", "parts": [[1, 9, 1]],
         "coding": {"frame_offset": 0, "table": 1, "terminal_stop": True}, "translation": "MA"},
        {"type": "sig_peptide", "label": "Signal peptide", "parts": [[1, 6, 1]],
         "qualifiers": {"translation": ["MA"]}},
    ]
    changed = design.apply(sequence, "DNA", features, [
        {"type": "replace", "start": 4, "end": 6, "value": "TCT", "reason": "Synthetic ambiguous-owner check."},
    ])
    changed_signal = next(feature for feature in changed["features"] if feature["type"] == "sig_peptide")
    assert "translation" not in changed_signal["qualifiers"]
    assert "could not be verified" in changed_signal["translation_issue"]
    assert any("could not be verified" in note for note in changed_signal["qualifiers"]["note"])
    base = {"dataset": "Project", "id": "ambiguous-cds", "label": "Ambiguous CDS source", "kind": "DNA",
            "seq": sequence, "features": features, "topology": "linear", "hash": "a" * 64}
    output = design.genbank_bytes(base, changed, "Ambiguous peptide test", "Synthetic unverified translation boundary.")
    destination = tmp_path / "ambiguous-peptide.gb"
    destination.write_bytes(output)
    imported = imports.parse_file(destination)["records"][0]
    imported_signal = next(feature for feature in imported["features"] if feature["type"] == "sig_peptide")
    assert "translation" not in imported_signal["qualifiers"]
    assert any("could not be verified" in note for note in imported_signal["qualifiers"]["note"])

    unrelated = design.apply(sequence, "DNA", features, [
        {"type": "replace", "start": 10, "end": 10, "value": "A", "reason": "Synthetic unchanged-feature check."},
    ])
    unchanged_signal = next(feature for feature in unrelated["features"] if feature["type"] == "sig_peptide")
    assert unchanged_signal["qualifiers"]["translation"] == ["MA"]


def test_in_frame_deletion_within_mature_peptide_refreshes_cds_and_region():
    record = imports.parse_file(Path("examples/processing-example.gb"))["records"][0]
    deleted = design.apply(record["sequence"], "DNA", record["features"], [
        {"type": "delete", "start": 10, "end": 12, "reason": "Synthetic mature-region deletion."},
    ])
    cds = next(feature for feature in deleted["features"] if feature["type"] == "CDS")
    peptide = next(feature for feature in deleted["features"] if feature["type"] == "mat_peptide")
    assert deleted["sequence"] == record["sequence"][:9] + record["sequence"][12:]
    assert deleted["length"] == 12
    assert cds["parts"] == [[1, 12, 1]]
    assert cds["translation"] == "MPM"
    assert peptide["parts"] == [[7, 9, 1]]
    assert deleted["cds"][0]["mature"] == [{"label": "Example mature peptide", "start": 3,
                                               "end": 3, "translation": "M"}]
    assert deleted["frameshift_warnings"] == []

    frameshift = design.apply(record["sequence"], "DNA", record["features"], [
        {"type": "delete", "start": 10, "end": 10, "reason": "Synthetic frame boundary."},
    ])
    assert frameshift["features"][0]["parts"] == [[1, 14, 1]]
    assert frameshift["features"][0].get("translation") is None
    assert "incomplete codon" in frameshift["features"][0]["translation_issue"]
    assert frameshift["frameshift_warnings"][0]["label"] == "Example precursor"


@pytest.mark.parametrize("peptide_type", ["mat_peptide", "sig_peptide"])
def test_length_change_in_peptide_annotation_without_unique_cds_owner_is_rejected(peptide_type):
    features = [
        {"type": "CDS", "label": "Unrelated CDS", "parts": [[1, 6, 1]],
         "coding": {"frame_offset": 0, "table": 1}},
        {"type": peptide_type, "label": "Unowned peptide", "parts": [[9, 12, 1]]},
    ]
    with pytest.raises(ValueError, match="cannot be safely resized"):
        design.apply("ATGCCCTGGTAA", "DNA", features, [
            {"type": "delete", "start": 10, "end": 10},
        ])


@pytest.mark.parametrize("peptide_type", ["mat_peptide", "sig_peptide"])
def test_length_change_in_peptide_annotation_without_codon_aligned_boundaries_is_rejected(peptide_type):
    features = [
        {"type": "CDS", "label": "CDS", "parts": [[1, 9, 1]],
         "coding": {"frame_offset": 0, "table": 1}, "translation": "MP"},
        {"type": peptide_type, "label": "Out-of-frame peptide", "parts": [[2, 7, 1]],
         "qualifiers": {"translation": ["XX"]}},
    ]
    with pytest.raises(ValueError, match="cannot be safely resized"):
        design.apply("ATGCCCTAA", "DNA", features, [
            {"type": "replace", "start": 2, "end": 7, "value": "ATGGCTGCT",
             "reason": "Synthetic non-codon-boundary test."},
        ])


def test_design_preview_checks_annotated_translation_against_explicit_candidate_aa(design_workspace):
    desktop, path, _, _ = design_workspace
    summary = project.summary(path)
    dna = next(row for row in summary["components"] if row["label"] == "Annotated precursor")
    base = desktop.design_source(desktop._session, dna["id"])
    preview = desktop.design_preview(desktop._session, base, [
        {"type": "replace", "start": 5, "end": 5, "value": "A"},
    ], base["candidate_id"])
    assert preview["cds"][0]["translation"] == "MHMA"
    assert preview["cds"][0]["mature"][0]["translation"] == "MA"
    assert preview["aa_candidate"] == "Example A"
    assert preview["aa_matches"] == [{"component_id": next(row["id"] for row in summary["components"]
            if row["label"] == "Peptide" and row["candidate"] == base["candidate_id"]),
        "component": "Peptide", "product": "Example precursor · Example mature peptide", "length": 2}]


def test_length_change_shifts_unaffected_features_and_rejects_coding_overlap():
    features = [{"type": "misc_feature", "label": "downstream", "location": "[3:6](+)",
                 "parts": [[4, 6, 1]], "coding": None}]
    shifted = design.apply("AACCGGTT", "DNA", features, [
        {"type": "insert", "start": 2, "end": 1, "value": "AAA"},
    ])
    assert shifted["sequence"] == "AAAAACCGGTT"
    assert shifted["features"][0]["parts"] == [[7, 9, 1]]
    assert shifted["features"][0]["location"] == "[6:9](+)"
    with pytest.raises(ValueError, match="cannot be safely resized"):
        design.apply("AACCGGTT", "DNA", features, [
            {"type": "delete", "start": 4, "end": 4},
        ])


def test_design_rejects_stop_marker_and_invalid_range():
    with pytest.raises(ValueError, match="stop marker"):
        design.apply("MA", "AA", [], [{"type": "replace", "start": 2, "end": 2, "value": "*"}])
    with pytest.raises(ValueError, match="outside the sequence"):
        design.apply("MA", "AA", [], [{"type": "insert", "start": 4, "end": 3, "value": "A"}])
    with pytest.raises(ValueError, match="valid range within the current sequence"):
        design.apply("MA", "AA", [], [{"type": "replace", "start": 3, "end": 3, "value": "A"}])


@pytest.fixture
def design_workspace(tmp_path, monkeypatch):
    monkeypatch.setenv("ANTIBODY_INSIGHT_REFERENCE_HOME", str(tmp_path / "References"))
    path = tmp_path / "Design.ais"
    project.create_project(path)
    example.populate(path)
    library_path = tmp_path / "Design parts.ail"
    library.create(library_path)
    source = tmp_path / "segment.fasta"
    source.write_text(">test segment\nG\n", encoding="ascii")
    packet = imports.parse_file(source, "AA")
    part_id = library.add_packet(library_path, packet, 0, {
        "label": "Glycine segment", "category": "Linker", "origin": "Synthetic test input",
    })
    desktop = Desktop()
    desktop._path = path
    desktop._library_path = library_path
    return desktop, path, library_path, part_id


@pytest.fixture
def public_cdr_workspace(tmp_path, monkeypatch):
    monkeypatch.setenv("ANTIBODY_INSIGHT_REFERENCE_HOME", str(tmp_path / "References"))
    path = tmp_path / "Public CDR graft.ais"
    project.create_project(path)
    source = Path(__file__).resolve().parents[1] / "examples" / "public-maturation-pair.csv"
    project.commit(path, imports.parse_file(source))
    desktop = Desktop()
    desktop._path = path
    summary = project.summary(path)
    candidate_labels = {row["id"]: row["label"] for row in summary["candidates"]}
    target = next(row for row in summary["components"]
                  if row["label"] == "Heavy chain" and candidate_labels[row["candidate"]].startswith("C098"))
    donor = next(row for row in summary["components"]
                 if row["label"] == "Heavy chain" and candidate_labels[row["candidate"]].startswith("C099"))
    return desktop, path, summary, target, donor


def test_numbered_cdr_graft_uses_public_domain_positions_and_commits_full_provenance(public_cdr_workspace):
    desktop, path, summary, target, donor = public_cdr_workspace
    base = desktop.design_source(desktop._session, target["id"])
    donor_source = desktop.design_source(desktop._session, donor["id"])
    options = desktop.design_cdr_graft_options(desktop._session, base, [], donor["id"], "imgt")
    target_domain = options["target_domains"][0]
    donor_domain = options["donor_domains"][0]
    assert options["numbering_method"].startswith("Immunum ")
    assert target_domain["chain"] == donor_domain["chain"] == "H"
    assert target_domain["complete"] and donor_domain["complete"]
    assert target_domain["regions"]["CDR1"]["sequence"] == "GFTVSSNY"
    assert donor_domain["regions"]["CDR1"]["sequence"] == "GITVSSNY"

    operation = desktop.design_cdr_graft(desktop._session, base, [], donor["id"], 0, 0,
                                         "imgt", "CDR1", "Public in-silico CDR comparison.")
    preview = desktop.design_preview(desktop._session, base, [operation], target["candidate"])
    expected = base["seq"][:operation["start"]-1] + operation["value"] + base["seq"][operation["end"]:]
    assert preview["sequence"] == expected
    assert preview["operations"][0]["before"] == "GFTVSSNY"
    assert preview["operations"][0]["after"] == "GITVSSNY"
    graft = preview["operations"][0]["cdr_graft"]
    assert graft["target"]["component_id"] == target["id"]
    assert graft["target"]["sequence_sha256"] == hashlib.sha256(base["seq"].encode("ascii")).hexdigest()
    assert graft["donor"]["component_id"] == donor["id"]
    assert graft["donor"]["source_sha256"] == donor_source["hash"]
    assert graft["numbering_method"] == options["numbering_method"]
    assert graft["target"]["region_labels"] == graft["donor"]["region_labels"]

    response = desktop.design_commit(desktop._session, base, [operation],
                                     "Inspect a public numbered CDR sequence graft.",
                                     target["candidate"], "C098 with C099 IMGT CDR1")
    component = project.component_detail(path, response["component_id"])
    history = next(row for row in response["project"]["design_history"]
                   if row["component"] == response["component_id"])
    assert component["seq"] == expected
    assert history["operations"][0]["cdr_graft"] == graft
    assert history["intent"] == "Inspect a public numbered CDR sequence graft."


def test_numbered_cdr_graft_rejects_mismatched_chain_noop_and_tampered_source(public_cdr_workspace):
    desktop, _path, summary, target, donor = public_cdr_workspace
    base = desktop.design_source(desktop._session, target["id"])
    operation = desktop.design_cdr_graft(desktop._session, base, [], donor["id"], 0, 0,
                                         "imgt", "CDR1")
    tampered = {**operation, "cdr_graft": {**operation["cdr_graft"],
        "donor": {**operation["cdr_graft"]["donor"], "source_sha256": "0" * 64}}}
    with pytest.raises(ValueError, match="source, numbering result or residue range changed"):
        desktop.design_preview(desktop._session, base, [tampered])

    light = next(row for row in summary["components"]
                 if row["label"] == "Light chain" and
                 next(candidate["label"] for candidate in summary["candidates"]
                      if candidate["id"] == row["candidate"]).startswith("C099"))
    light_source = desktop.design_source(desktop._session, light["id"])
    with pytest.raises(ValueError, match="same H, K or L chain type"):
        design.numbered_cdr_graft(base["seq"], base, 0, light_source["seq"], light_source,
                                  0, "imgt", "CDR1")
    with pytest.raises(ValueError, match="identical to the target"):
        design.numbered_cdr_graft(base["seq"], base, 0, base["seq"], base,
                                  0, "imgt", "CDR1")


def test_numbered_cdr_graft_supports_public_light_chain_regions(public_cdr_workspace):
    desktop, path, summary, _heavy_target, _heavy_donor = public_cdr_workspace
    labels = {row["id"]: row["label"] for row in summary["candidates"]}
    target_row = next(row for row in summary["components"] if row["label"] == "Light chain"
                      and labels[row["candidate"]].startswith("C098"))
    donor_row = next(row for row in summary["components"] if row["label"] == "Light chain"
                     and labels[row["candidate"]].startswith("C099"))
    base = desktop.design_source(desktop._session, target_row["id"])
    donor = desktop.design_source(desktop._session, donor_row["id"])
    options = desktop.design_cdr_graft_options(desktop._session, base, [], donor_row["id"], "imgt")
    target_domain, donor_domain = options["target_domains"][0], options["donor_domains"][0]
    target_cdr = target_domain["regions"]["CDR1"]
    donor_cdr = donor_domain["regions"]["CDR1"]
    assert target_domain["chain"] == donor_domain["chain"] == "K"
    assert target_domain["complete"] and donor_domain["complete"]
    assert target_cdr["labels"] == donor_cdr["labels"] == ["27", "28", "29", "30", "36", "37", "38"]
    assert target_cdr["sequence"] == "QSVSSSY"
    assert donor_cdr["sequence"] == "QSIGSSY"

    operation = desktop.design_cdr_graft(desktop._session, base, [], donor_row["id"], 0, 0,
                                         "imgt", "CDR1", "Inspect the public light-chain CDR difference.")
    preview = desktop.design_preview(desktop._session, base, [operation], target_row["candidate"])
    expected = base["seq"][:operation["start"] - 1] + donor_cdr["sequence"] + base["seq"][operation["end"]:]
    assert preview["sequence"] == expected
    assert preview["operations"][0]["before"] == "QSVSSSY"
    assert preview["operations"][0]["after"] == "QSIGSSY"
    graft = preview["operations"][0]["cdr_graft"]
    assert graft["chain"] == "K"
    assert graft["target"]["component_id"] == target_row["id"]
    assert graft["donor"]["component_id"] == donor_row["id"]
    assert graft["donor"]["source_sha256"] == donor["hash"]


def test_numbered_cdr_graft_rejects_incomplete_domains_and_ambiguous_cdrs():
    target = {"dataset": "Project", "id": "target", "label": "Target", "hash": "a" * 64}
    donor = {"dataset": "Project", "id": "donor", "label": "Donor", "hash": "b" * 64}
    with pytest.raises(ValueError, match="numbered domain is unavailable"):
        design.numbered_cdr_graft("MA", target, 0, "MA", donor, 0, "imgt", "CDR1")


def test_project_design_commit_retains_base_changes_intent_and_sequence(design_workspace):
    desktop, path, _, _ = design_workspace
    before = project.summary(path)
    source_component = next(row for row in before["components"] if row["kind"] == "AA")
    candidate = next(row for row in before["candidates"] if row["id"] == source_component["candidate"])
    base = desktop.design_source(desktop._session, source_component["id"])
    edits = [{"type": "replace", "start": 2, "end": 2, "value": "S", "reason": "Synthetic replay."}]
    assert desktop.design_preview(desktop._session, base, edits)["sequence"] == "MS"
    response = desktop.design_commit(desktop._session, base, edits, "Synthetic design verification.",
                                     candidate["id"], "Designed peptide")
    component = project.component_detail(path, response["component_id"])
    assert component["seq"] == "MS"
    history = next(row for row in response["project"]["design_history"] if row["component"] == component["id"])
    assert history["base_dataset"] == "Project"
    assert history["base_hash"] == base["hash"]
    assert history["intent"] == "Synthetic design verification."
    assert history["operations"][0]["before"] == "A"
    assert "base_sequence" not in history
    assert history["validation"]["frameshift_warnings"] == []
    snapshot = desktop.inspect_design_base(desktop._session, component["id"])
    assert snapshot["seq"] == base["seq"]
    assert desktop.align_design_base(desktop._session, component["id"], component["id"])["matches"] == 1
    with project.connection(path) as db:
        source = db.execute("SELECT bytes FROM source WHERE hash=?", (component["hash"],)).fetchone()[0]
    assert b">Designed%20peptide" in source
    assert hashlib.sha256(source).hexdigest() == component["hash"]


def test_named_variant_batch_commits_atomically_with_independent_history_and_fasta(design_workspace, tmp_path):
    desktop, path, _library_path, _part_id = design_workspace
    summary = project.summary(path)
    source_component = next(row for row in summary["components"] if row["kind"] == "AA")
    base = desktop.design_source(desktop._session, source_component["id"])
    assert base["seq"] == "MA"
    candidate = next(row for row in summary["candidates"] if row["id"] == source_component["candidate"])
    shared = [{"type": "insert", "start": 2, "end": 1, "value": "G", "reason": "Shared edit."}]
    definitions = "Serine | A3S\nThreonine | A3T\nSame sequence, separate history | A3S"
    preview = desktop.design_batch_preview(desktop._session, base, shared, definitions,
                                          candidate["id"], "Variant series")
    assert [row["result"]["sequence"] for row in preview["variants"]] == ["MGS", "MGT", "MGS"]
    assert preview["variants"][2]["result"]["batch_duplicate_of"] == "Serine"

    committed = desktop.design_batch_commit(desktop._session, base, shared, definitions,
                                            "Compare three explicitly listed substitutions.",
                                            candidate["id"], "Variant series")
    assert len(committed["variants"]) == 3
    ids = [row["component_id"] for row in committed["variants"]]
    assert len(set(ids)) == 3
    histories = {row["component"]: row for row in committed["project"]["design_history"]}
    for variant in committed["variants"]:
        component = project.component_detail(path, variant["component_id"])
        assert component["seq"] == variant["sequence"]
        assert component["candidate"] == candidate["id"]
        history = histories[variant["component_id"]]
        assert history["intent"] == "Compare three explicitly listed substitutions."
        assert history["base_hash"] == base["hash"]
        assert history["variant_batch"]["id"] == committed["batch_id"]
        assert history["variant_batch"]["mutations"] == variant["mutations"]
        assert history["operations"][0]["type"] == "insert"
        assert history["operations"][1]["coordinate_basis"].startswith("displayed sequence")

    fasta = tmp_path / "variants.fasta"
    fasta.write_text(project.fasta(path, ids), encoding="ascii")
    exported = imports.parse_file(fasta, "AA")["records"]
    assert {row["sequence"] for row in exported} == {"MGS", "MGT"}
    reopened = Desktop(path)
    for component_id in ids:
        assert reopened.inspect_design_base(reopened._session, component_id)["seq"] == base["seq"]

    before = project.summary(path)
    with pytest.raises(ValueError, match="already exists"):
        desktop.design_batch_commit(desktop._session, base, shared, definitions,
                                    "Duplicate save must be atomic.", candidate["id"], "Variant series")
    after = project.summary(path)
    assert len(after["components"]) == len(before["components"])
    assert len(after["design_history"]) == len(before["design_history"])


def test_named_variant_batch_exports_a_multi_record_fasta_with_provenance(
        design_workspace, tmp_path, monkeypatch):
    desktop, _path, _library_path, _part_id = design_workspace
    summary = project.summary(desktop._path)
    source = next(row for row in summary["components"] if row["kind"] == "AA")
    base = desktop.design_source(desktop._session, source["id"])
    candidate = next(row for row in summary["candidates"] if row["id"] == source["candidate"])
    shared = [{"type": "insert", "start": 2, "end": 1, "value": "G", "reason": "Shared edit."}]
    definitions = "Serine | A3S\nThreonine | A3T"
    output = tmp_path / "Variant batch.faa"
    monkeypatch.setattr(desktop, "_choose", lambda *_args: output)
    assert desktop.export_design_batch_fasta(
        desktop._session, base, shared, definitions, "Synthetic batch export.", candidate["id"], "Variant series")
    raw = output.read_bytes()
    assert b"base_source_sha256=" + base["hash"].encode("ascii") in raw
    assert b"mutations=A3S" in raw and b"mutations=A3T" in raw
    parsed = imports.parse_file(output, "AA")["records"]
    assert [row["sequence"] for row in parsed] == ["MGS", "MGT"]


def test_named_dna_variant_batch_persists_recalculated_cds_and_peptide_features(design_workspace):
    desktop, path, _library_path, _part_id = design_workspace
    source_id, = project.commit(path, imports.parse_file(Path("examples/processing-example.gb")))
    base = desktop.design_source(desktop._session, source_id)
    candidate = next(row for row in project.summary(path)["candidates"] if row["id"] == base["candidate_id"])
    shared = [{"type": "insert", "start": 4, "end": 3, "value": "GCT", "reason": "Shared in-frame insertion."}]
    preview = desktop.design_batch_preview(desktop._session, base, shared, "Valine | A10G",
                                          candidate["id"], "DNA series")
    assert preview["variants"][0]["result"]["sequence"] == "ATGGCTCCTGTGGCTTAA"
    assert preview["variants"][0]["result"]["cds"][0]["translation"] == "MAPVA"
    response = desktop.design_batch_commit(desktop._session, base, shared, "Valine | A10G",
                                           "Check a synthetic annotated DNA substitution.",
                                           candidate["id"], "DNA series")
    component_id = response["variants"][0]["component_id"]
    component = project.component_detail(path, component_id)
    cds = next(row for row in component["features"] if row["type"] == "CDS")
    mature = next(row for row in component["features"] if row["type"] == "mat_peptide")
    assert cds["translation"] == "MAPVA"
    assert mature["parts"] == [[10, 15, 1]]
    history = next(row for row in response["project"]["design_history"] if row["component"] == component_id)
    assert history["validation"]["cds"][0]["translation"] == "MAPVA"
    assert history["validation"]["cds"][0]["mature"][0]["translation"] == "VA"
    assert history["variant_batch"]["mutations"] == ["A10G"]


def test_cai_guided_design_candidate_is_previewed_committed_exported_and_traceable(
        design_workspace, tmp_path, monkeypatch):
    desktop, path, _, _ = design_workspace
    fixture = Path("tests/fixtures/cds_join_boundary.gb")
    component_id, = project.commit(path, imports.parse_file(fixture))
    source = project.component_detail(path, component_id)
    base = desktop.design_source(desktop._session, component_id)
    feature_index = next(index for index, feature in enumerate(source["features"])
                         if feature["type"] == "CDS")
    initial = desktop.design_preview(desktop._session, base, [])
    assert next(row for row in initial["codon_options"] if row["index"] == feature_index)["available"] is True

    operation = desktop.design_codon_candidate(desktop._session, base, [], feature_index, "human")
    preview = desktop.design_preview(desktop._session, base, [operation], source["candidate"])
    assert preview["sequence"] != source["seq"]
    assert preview["cds"][0]["translation"] == source["features"][feature_index]["translation"]
    assert preview["aa_component_count"] == 0
    assert preview["operations"][0]["changed_codons"] == operation["changed_codons"]
    assert preview["operations"][0]["reference_profile_matches"] is True

    committed = desktop.design_commit(desktop._session, base, [operation],
                                      "Compare a transparent host-reference codon design.",
                                      source["candidate"], "CAI-guided heavy chain")
    result = project.component_detail(path, committed["component_id"])
    assert result["seq"] == preview["sequence"]
    assert result["features"][feature_index]["parts"] == source["features"][feature_index]["parts"]
    history = next(row for row in committed["project"]["design_history"]
                   if row["component"] == result["id"])
    recorded = history["operations"][0]
    assert history["base_hash"] == base["hash"]
    assert history["intent"] == "Compare a transparent host-reference codon design."
    assert recorded["reference_profile_sha256"] == operation["reference_profile_sha256"]
    assert recorded["feature_sha256"] == operation["feature_sha256"]
    assert recorded["before_cds"] == operation["before_cds"]
    assert recorded["after_cds"] == operation["after_cds"]
    assert recorded["translation_sha256_before"] == recorded["translation_sha256_after"]

    fasta = tmp_path / "cai-guided.fna"
    monkeypatch.setattr(desktop, "_choose", lambda *_: fasta)
    assert desktop.export_design_fasta(desktop._session, base, [operation], history["intent"], result["label"])
    assert imports.parse_file(fasta, "DNA")["records"][0]["sequence"] == preview["sequence"]

    genbank = tmp_path / "cai-guided.gb"
    monkeypatch.setattr(desktop, "_choose", lambda *_: genbank)
    assert desktop.export_design_genbank(desktop._session, base, [operation], history["intent"], result["label"])
    exported = imports.parse_file(genbank)["records"][0]
    exported_cds = next(feature for feature in exported["features"] if feature["type"] == "CDS")
    assert exported["sequence"] == preview["sequence"]
    assert exported_cds["translation"] == source["features"][feature_index]["translation"]


def test_library_part_can_be_inserted_and_design_revalidates_source(design_workspace):
    desktop, path, library_path, part_id = design_workspace
    summary = project.summary(path)
    aa = next(row for row in summary["components"] if row["kind"] == "AA")
    candidate = next(row for row in summary["candidates"] if row["id"] == aa["candidate"])
    base = desktop.design_source(desktop._session, aa["id"])
    part = library.detail(library_path, part_id)
    operation = {"type": "insert", "start": 2, "end": 1, "value": part["seq"],
                 "reason": "Synthetic library assembly.", "source": {"id": part_id,
                 "label": part["label"], "category": part["category"], "source_hash": part["source_hash"]}}
    preview = desktop.design_preview(desktop._session, base, [operation])
    assert preview["sequence"] == "MGA"
    response = desktop.design_commit(desktop._session, base, [operation], "Synthetic linker test.",
                                     candidate["id"], "Designed linker peptide")
    record = next(row for row in response["project"]["design_history"]
                  if row["component"] == response["component_id"])
    assert record["library_insertions"][0]["source_hash"] == part["source_hash"]
    replace = {"type": "replace", "start": 2, "end": 2, "value": part["seq"],
               "reason": "Synthetic Library replacement.", "source": operation["source"]}
    replaced = desktop.design_preview(desktop._session, base, [replace])
    assert replaced["sequence"] == "MG"
    replaced_commit = desktop.design_commit(desktop._session, base, [replace], "Synthetic replacement test.",
                                            candidate["id"], "Designed replaced peptide")
    replaced_record = next(row for row in replaced_commit["project"]["design_history"]
                           if row["component"] == replaced_commit["component_id"])
    assert replaced_record["library_replacements"][0]["source_hash"] == part["source_hash"]

    stale = dict(base, seq="MAA")
    with pytest.raises(ValueError, match="source changed"):
        desktop.design_commit(desktop._session, stale, [operation], "Stale test.",
                              candidate["id"], "Rejected stale design")


def test_preview_reports_exact_project_duplicates_without_blocking(design_workspace):
    desktop, path, _, _ = design_workspace
    summary = project.summary(path)
    source = next(row for row in summary["components"] if row["kind"] == "AA")
    candidate = next(row for row in summary["candidates"] if row["id"] == source["candidate"])
    raw = b">Existing synthetic duplicate\nMS\n"
    import hashlib
    packet = {"mode": "sequence", "sha": hashlib.sha256(raw).hexdigest(), "raw": raw,
              "filename": "existing.fasta", "records": [imports.record(
                  candidate["label"], "Existing synthetic duplicate", "AA", "MS")]}
    project.commit(path, packet, [{"candidate": candidate["label"], "component": "Existing synthetic duplicate"}])
    base = desktop.design_source(desktop._session, source["id"])
    preview = desktop.design_preview(desktop._session, base, [
        {"type": "replace", "start": 2, "end": 2, "value": "S"},
    ], candidate["id"])
    assert preview["sequence"] == "MS"
    assert preview["duplicate_count"] == 1
    assert preview["duplicates"][0]["label"] == "Existing synthetic duplicate"
    saved = desktop.design_commit(desktop._session, base, [
        {"type": "replace", "start": 2, "end": 2, "value": "S"},
    ], "Verify persisted self-exclusion.", candidate["id"], "Designed duplicate")
    reopened = desktop.design_preview(desktop._session, base, [
        {"type": "replace", "start": 2, "end": 2, "value": "S"},
    ], candidate["id"], saved["component_id"])
    assert reopened["duplicate_count"] == 1
    assert [row["label"] for row in reopened["duplicates"]] == ["Existing synthetic duplicate"]


@pytest.mark.parametrize("dataset", ["Project", "Library"])
@pytest.mark.parametrize("change", [{"features": []}, {"topology": "circular"}, {"kind": "AA"}])
def test_annotated_design_rejects_only_metadata_changed(design_workspace, dataset, change, monkeypatch):
    desktop, path, library_path, _ = design_workspace
    before = project.summary(path)
    if dataset == "Project":
        source_id = next(row["id"] for row in before["components"] if row["label"] == "Annotated precursor")
    else:
        packet = imports.parse_file(Path(__file__).resolve().parents[1] / "examples" / "processing-example.gb")
        part_id = library.add_packet(library_path, packet, 0, {"label": "Annotated fixture", "category": "Synthetic"})
        source_id = "library:" + part_id
    base = desktop.design_source(desktop._session, source_id)
    assert base["features"] and base["topology"] != "circular"
    stale = dict(base, **change)
    edits = [{"type": "replace", "start": 6, "end": 6, "value": "C"}]
    monkeypatch.setattr(desktop, "_choose", lambda *_: pytest.fail("A stale draft opened a save dialog."))

    with pytest.raises(ValueError, match="source changed"):
        desktop.design_commit(desktop._session, stale, edits, "Synthetic verification.",
                              before["candidates"][0]["id"], "Rejected draft")
    with pytest.raises(ValueError, match="source changed"):
        desktop.export_design_genbank(desktop._session, stale, edits, "Synthetic verification.", "Rejected draft")
    assert project.summary(path) == before


def test_genbank_design_export_recalculates_cds_and_keeps_provenance(tmp_path):
    from Bio import SeqIO
    from Bio.Seq import Seq
    from Bio.SeqFeature import FeatureLocation, SeqFeature
    from Bio.SeqRecord import SeqRecord

    source = SeqRecord(Seq("ATGGCTTAA"), id="source-cds", name="source-cds", description="Synthetic CDS")
    source.annotations.update(molecule_type="DNA", topology="linear")
    source.features = [SeqFeature(FeatureLocation(0, 9, strand=1), type="CDS",
                                  qualifiers={"label": ["Synthetic CDS"], "translation": ["MA"]}),
                       SeqFeature(FeatureLocation(0, 6, strand=1), type="sig_peptide",
                                  qualifiers={"label": ["Synthetic signal peptide"], "translation": ["MA"]})]
    source_path = tmp_path / "source.gb"
    SeqIO.write(source, source_path, "genbank")
    packet = imports.parse_file(source_path)
    record = packet["records"][0]
    base = {"dataset": "Project", "id": "source-cds", "label": "Synthetic CDS",
            "kind": "DNA", "seq": record["sequence"], "features": record["features"],
            "topology": record["topology"], "hash": packet["sha"]}
    result = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "replace", "start": 4, "end": 6, "value": "TCT", "reason": "Synthetic translation check."},
    ])
    signal_after_design = next(feature for feature in result["features"] if feature["type"] == "sig_peptide")
    assert signal_after_design["qualifiers"]["translation"] == ["MS"]

    output = design.genbank_bytes(base, result, "Designed synthetic CDS", "Verify translated GenBank output.")
    destination = tmp_path / "designed.gb"
    destination.write_bytes(output)
    reopened = imports.parse_file(destination)["records"][0]
    cds = next(feature for feature in reopened["features"] if feature["type"] == "CDS")
    signal = next(feature for feature in reopened["features"] if feature["type"] == "sig_peptide")

    assert reopened["sequence"] == "ATGTCTTAA"
    assert reopened["topology"] == "linear"
    assert cds["parts"] == [[1, 9, 1]]
    assert cds["translation"] == "MS"
    assert cds["qualifiers"]["translation"] == ["MS"]
    assert signal["qualifiers"]["translation"] == ["MS"]
    assert packet["sha"].encode("ascii") in output
    assert b"Design intent" in output and b"Verify translated GenBank output." in output


def test_library_part_design_transfers_annotations_and_verifies_source_before_commit(tmp_path, monkeypatch):
    from Bio import SeqIO
    from Bio.Seq import Seq
    from Bio.SeqFeature import CompoundLocation, FeatureLocation, SeqFeature
    from Bio.SeqRecord import SeqRecord

    donor = SeqRecord(Seq("ATGGCTTAA"), id="synthetic-insert", name="synthetic-insert",
                      description="Synthetic annotated cassette")
    donor.annotations.update(molecule_type="DNA", topology="linear")
    donor.features = [
        SeqFeature(FeatureLocation(0, 9, strand=1), type="source",
                   qualifiers={"organism": ["Synthetic donor record"]}),
        SeqFeature(FeatureLocation(0, 9, strand=1), type="CDS",
                   qualifiers={"label": ["Insert CDS"], "translation": ["MA"]}),
        SeqFeature(FeatureLocation(0, 6, strand=1), type="sig_peptide",
                   qualifiers={"label": ["Insert signal"], "translation": ["MA"],
                               "note": ["Synthetic source annotation"]}),
        SeqFeature(CompoundLocation([FeatureLocation(0, 3, strand=1),
                                     FeatureLocation(6, 9, strand=1)], operator="join"),
                   type="misc_feature", qualifiers={"label": ["Joined cassette feature"]}),
        SeqFeature(FeatureLocation(3, 6, strand=-1), type="primer_bind",
                   qualifiers={"label": ["Reverse primer"]}),
    ]
    donor_path = tmp_path / "annotated-insert.gb"
    SeqIO.write(donor, donor_path, "genbank")
    donor_packet = imports.parse_file(donor_path)
    donor_record = donor_packet["records"][0]

    backbone = SeqRecord(Seq("AACCGGTTAACC"), id="synthetic-backbone", name="synthetic-backbone",
                         description="Synthetic circular backbone")
    backbone.annotations.update(molecule_type="DNA", topology="circular")
    backbone.features = [SeqFeature(FeatureLocation(6, 9, strand=1), type="misc_feature",
                                    qualifiers={"label": ["Backbone marker"]})]
    backbone_path = tmp_path / "backbone.gb"
    SeqIO.write(backbone, backbone_path, "genbank")
    backbone_packet = imports.parse_file(backbone_path)
    backbone_record = backbone_packet["records"][0]

    project_path = tmp_path / "Annotated part design.ais"
    project.create_project(project_path)
    project.commit(project_path, backbone_packet)
    candidate = project.summary(project_path)["candidates"][0]
    backbone_component = project.summary(project_path)["components"][0]
    library_path = tmp_path / "Annotated parts.ail"
    library.create(library_path)
    part_id = library.add_packet(library_path, donor_packet, 0,
                                 {"label": "Expression cassette", "category": "DNA"})
    part = library.detail(library_path, part_id)

    desktop = Desktop()
    desktop._path = project_path
    desktop._library_path = library_path
    base = desktop.design_source(desktop._session, backbone_component["id"])
    operation = {"type": "insert", "start": 5, "end": 4, "value": part["seq"],
                 "reason": "Synthetic cassette insertion at an explicit backbone position.",
                 "source": {"id": part["id"], "label": part["label"], "category": part["category"],
                            "source_hash": part["source_hash"]},
                 "source_features": part["features"]}
    preview = desktop.design_preview(desktop._session, base, [operation], candidate["id"])
    assert preview["sequence"] == "AACC" + donor_record["sequence"] + "GGTTAACC"
    inserted = {feature["label"]: feature for feature in preview["features"]}
    assert inserted["Insert CDS"]["parts"] == [[5, 13, 1]]
    assert inserted["Insert CDS"]["translation"] == "MA"
    assert inserted["Insert signal"]["parts"] == [[5, 10, 1]]
    assert inserted["Insert signal"]["qualifiers"]["translation"] == ["MA"]
    assert inserted["Joined cassette feature"]["parts"] == [[5, 7, 1], [11, 13, 1]]
    assert inserted["Reverse primer"]["parts"] == [[8, 10, -1]]
    assert inserted["Backbone marker"]["parts"] == [[16, 18, 1]]
    assert not any(feature["type"] == "source" for feature in preview["features"])

    committed = desktop.design_commit(desktop._session, base, [operation],
                                      "Assemble a synthetic annotated Library insert.",
                                      candidate["id"], "Backbone with cassette")
    stored = project.component_detail(project_path, committed["component_id"])
    assert stored["seq"] == preview["sequence"]
    assert stored["topology"] == "circular"
    stored_features = {feature["label"]: feature for feature in stored["features"]}
    assert stored_features["Insert signal"]["qualifiers"]["note"] == ["Synthetic source annotation"]
    history = next(row for row in committed["project"]["design_history"]
                   if row["component"] == committed["component_id"])
    assert history["operations"][0]["source"]["source_hash"] == part["source_hash"]
    assert history["operations"][0]["source_features"] == part["features"]

    output_path = tmp_path / "annotated-assembly.gb"
    monkeypatch.setattr(desktop, "_choose", lambda *_: output_path)
    assert desktop.export_design_genbank(desktop._session, base, [operation],
                                         history["intent"], "Backbone with cassette")
    reopened = imports.parse_file(output_path)["records"][0]
    reopened_features = {feature["label"]: feature for feature in reopened["features"]}
    assert reopened["sequence"] == preview["sequence"]
    assert reopened["topology"] == "circular"
    assert reopened_features["Insert CDS"]["translation"] == "MA"
    assert reopened_features["Insert signal"]["qualifiers"]["translation"] == ["MA"]
    assert reopened_features["Joined cassette feature"]["parts"] == [[5, 7, 1], [11, 13, 1]]
    assert reopened_features["Reverse primer"]["parts"] == [[8, 10, -1]]
    assert not any(feature["type"] == "source" for feature in reopened["features"])

    tampered = {**operation, "source_features": [{**part["features"][0], "label": "Changed locally"}]}
    before = project.summary(project_path)
    with pytest.raises(ValueError, match="annotations changed"):
        desktop.design_commit(desktop._session, base, [tampered],
                              "Reject a changed Library annotation snapshot.", candidate["id"], "Rejected insert")
    assert project.summary(project_path)["components"] == before["components"]


def test_library_insert_rejects_uncertain_part_feature_coordinates():
    with pytest.raises(ValueError, match="uncertain or unsupported coordinates"):
        design.apply("AACCGG", "DNA", [], [{"type": "insert", "start": 2, "end": 1,
            "value": "ATGC", "source": {"id": "part", "label": "Uncertain", "source_hash": "a" * 64},
            "source_features": [{"type": "misc_feature", "label": "unknown", "parts": [],
                                 "location": "unknown"}]}])


def test_genbank_design_export_preserves_circular_origin_part_order(tmp_path):
    from Bio import SeqIO
    from Bio.Seq import Seq
    from Bio.SeqFeature import CompoundLocation, FeatureLocation, SeqFeature
    from Bio.SeqRecord import SeqRecord

    source = SeqRecord(Seq("AAACCCGGTT"), id="circular-source", name="circular-source",
                       description="Synthetic origin-spanning feature")
    source.annotations.update(molecule_type="DNA", topology="circular")
    source.features = [SeqFeature(CompoundLocation([
        FeatureLocation(8, 10, strand=1), FeatureLocation(0, 2, strand=1),
    ], operator="join"), type="misc_feature", qualifiers={"label": ["Origin-spanning"]})]
    source_path = tmp_path / "circular.gb"
    SeqIO.write(source, source_path, "genbank")
    packet = imports.parse_file(source_path)
    record = packet["records"][0]
    base = {"dataset": "Project", "id": "circular-source", "label": "Circular source",
            "kind": "DNA", "seq": record["sequence"], "features": record["features"],
            "topology": record["topology"], "hash": packet["sha"]}
    result = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "insert", "start": 5, "end": 4, "value": "A", "reason": "Synthetic origin check."},
    ])
    output = design.genbank_bytes(base, result, "Circular design", "Verify joined feature coordinates.")
    destination = tmp_path / "circular-designed.gb"
    destination.write_bytes(output)
    reopened = imports.parse_file(destination)["records"][0]
    feature = reopened["features"][0]

    assert reopened["sequence"] == "AAACACCGGTT"
    assert reopened["topology"] == "circular"
    assert feature["parts"] == [[10, 11, 1], [1, 2, 1]]
    assert feature["ordered"] is True
    assert feature["qualifiers"]["label"] == ["Origin-spanning"]


def test_circular_design_insert_before_first_base_updates_crossing_and_unrelated_features(tmp_path):
    base = {"dataset": "Library", "id": "library:circular", "label": "Circular source",
            "kind": "DNA", "seq": "AAACCCGGTT", "topology": "circular", "hash": "a" * 64,
            "features": [
                {"type": "misc_feature", "label": "Origin-spanning", "location": "join",
                 "parts": [[8, 10, 1], [1, 2, 1]], "ordered": True,
                 "qualifiers": {"label": ["Origin-spanning"]}},
                {"type": "misc_feature", "label": "Unrelated", "location": "[2:4](+)",
                 "parts": [[3, 4, 1]], "qualifiers": {"label": ["Unrelated"]}},
            ]}
    result = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "insert", "start": 1, "end": 0, "value": "C", "reason": "Insert at circular origin."},
    ], topology=base["topology"])

    assert result["sequence"] == "CAAACCCGGTT"
    assert result["features"][0]["parts"] == [[9, 11, 1], [1, 3, 1]]
    assert result["features"][1]["parts"] == [[4, 5, 1]]
    assert result["annotation_warnings"] == []

    output = design.genbank_bytes(base, result, "Circular design", "Preserve origin-spanning feature membership.")
    destination = tmp_path / "circular-origin-insert.gb"
    destination.write_bytes(output)
    reopened = imports.parse_file(destination)["records"][0]
    assert reopened["sequence"] == result["sequence"]
    assert reopened["topology"] == "circular"
    assert reopened["features"][0]["parts"] == result["features"][0]["parts"]
    assert reopened["features"][0]["qualifiers"]["label"] == ["Origin-spanning"]


def test_circular_design_seam_insert_at_end_and_reverse_origin_order(tmp_path):
    sequence = "AAACCCGGTT"
    forward = [{"type": "misc_feature", "label": "Forward wrap", "parts": [[8, 10, 1], [1, 2, 1]]}]
    at_end = design.apply(sequence, "DNA", forward, [
        {"type": "insert", "start": 11, "end": 10, "value": "C"},
    ], topology="circular")
    assert at_end["sequence"] == sequence + "C"
    assert at_end["features"][0]["parts"] == [[8, 11, 1], [1, 2, 1]]
    assert at_end["annotation_warnings"] == []

    reverse = [{"type": "misc_feature", "label": "Reverse wrap", "parts": [[1, 2, -1], [8, 10, -1]]}]
    at_start = design.apply(sequence, "DNA", reverse, [
        {"type": "insert", "start": 1, "end": 0, "value": "C"},
    ], topology="circular")
    assert at_start["features"][0]["parts"] == [[2, 3, -1], [1, 1, -1], [9, 11, -1]]
    assert design._feature_nt(sequence, reverse[0]) == "TTAAC"
    assert design._feature_nt(at_start["sequence"], at_start["features"][0]) == "TTGAAC"

    base = {"dataset": "Library", "id": "library:reverse-circular", "label": "Reverse circular source",
            "kind": "DNA", "seq": sequence, "topology": "circular", "hash": "b" * 64,
            "features": reverse}
    output = design.genbank_bytes(base, at_start, "Reverse circular design", "Preserve reverse origin order.")
    destination = tmp_path / "reverse-circular-origin-insert.gb"
    destination.write_bytes(output)
    reopened = imports.parse_file(destination)["records"][0]
    assert reopened["features"][0]["parts"] == at_start["features"][0]["parts"]
    assert design._feature_nt(reopened["sequence"], reopened["features"][0]) == "TTGAAC"


def test_desktop_genbank_export_uses_circular_topology_for_origin_insertion(tmp_path):
    base = {"dataset": "Library", "id": "library:circular", "label": "Circular source",
            "kind": "DNA", "seq": "AAACCCGGTT", "topology": "circular", "hash": "a" * 64,
            "features": [{"type": "misc_feature", "label": "Origin-spanning",
                          "location": "join{[7:10](+), [0:2](+)}",
                          "parts": [[8, 10, None], [1, 2, None]], "ordered": True,
                          "snapgene_direction": "unspecified",
                          "qualifiers": {"label": ["Origin-spanning"]}}]}
    destination = tmp_path / "circular-origin-export.gb"
    desktop = Desktop()
    desktop._check_design_base = lambda *_args, **_kwargs: None
    desktop._choose = lambda *_args: destination

    assert desktop.export_design_genbank(desktop._session, base, [
        {"type": "insert", "start": 1, "end": 0, "value": "C", "reason": "Circular seam."},
    ], "Preserve the circular origin annotation.", "Circular seam design")
    reopened = imports.parse_file(destination)["records"][0]
    assert reopened["sequence"] == "CAAACCCGGTT"
    assert reopened["topology"] == "circular"
    assert reopened["features"][0]["parts"] == [[9, 11, None], [1, 3, None]]
    assert reopened["features"][0]["snapgene_direction"] == "unspecified"


def test_circular_design_does_not_extend_nonwrapping_or_linear_boundary_annotations():
    feature = [{"type": "misc_feature", "label": "Starts at origin", "parts": [[1, 3, 1]]}]
    circular = design.apply("AAACCCGGTT", "DNA", feature, [
        {"type": "insert", "start": 1, "end": 0, "value": "C"},
    ], topology="circular")
    linear = design.apply("AAACCCGGTT", "DNA", feature, [
        {"type": "insert", "start": 1, "end": 0, "value": "C"},
    ], topology="linear")
    assert circular["features"][0]["parts"] == [[2, 4, 1]]
    assert linear["features"][0]["parts"] == [[2, 4, 1]]

    ambiguous = [{"type": "misc_feature", "label": "Unoriented wrap", "parts": [[1, 2, None], [8, 10, None]]}]
    with pytest.raises(ValueError, match="unknown direction"):
        design.apply("AAACCCGGTT", "DNA", ambiguous, [
            {"type": "insert", "start": 1, "end": 0, "value": "C"},
        ], topology="circular")


def test_genbank_design_export_drops_unverified_stale_cds_translation(tmp_path):
    from Bio import SeqIO
    from Bio.Seq import Seq
    from Bio.SeqFeature import FeatureLocation, SeqFeature
    from Bio.SeqRecord import SeqRecord

    source = SeqRecord(Seq("ATGGCTTAA"), id="pseudo-cds", name="pseudo-cds", description="Synthetic unverified CDS")
    source.annotations.update(molecule_type="DNA", topology="linear")
    source.features = [SeqFeature(FeatureLocation(0, 9, strand=1), type="CDS",
        qualifiers={"label": ["Unverified CDS"], "pseudo": [""], "translation": ["MA"]})]
    source_path = tmp_path / "pseudo.gb"
    SeqIO.write(source, source_path, "genbank")
    packet = imports.parse_file(source_path)
    record = packet["records"][0]
    base = {"dataset": "Project", "id": "pseudo-cds", "label": "Pseudo CDS",
            "kind": "DNA", "seq": record["sequence"], "features": record["features"],
            "topology": record["topology"], "hash": packet["sha"]}
    result = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "replace", "start": 4, "end": 6, "value": "GAT", "reason": "Synthetic stale qualifier check."},
    ])
    output = design.genbank_bytes(base, result, "Pseudo CDS design", "Avoid stale translation.")
    destination = tmp_path / "pseudo-designed.gb"
    destination.write_bytes(output)
    reopened = imports.parse_file(destination)["records"][0]
    cds = next(feature for feature in reopened["features"] if feature["type"] == "CDS")

    assert reopened["sequence"] == "ATGGATTAA"
    assert "translation" not in cds["qualifiers"]
    assert any("could not be verified" in note for note in cds["qualifiers"]["note"])


def test_genbank_design_export_rejects_unknown_feature_coordinates():
    base = {"dataset": "Project", "id": "unknown", "label": "Unknown feature",
            "kind": "DNA", "seq": "ATGC", "topology": "linear", "hash": "a" * 64,
            "features": [{"type": "misc_feature", "label": "uncertain", "parts": [], "qualifiers": {}}]}
    result = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "replace", "start": 1, "end": 1, "value": "C", "reason": "Synthetic boundary."},
    ])
    with pytest.raises(ValueError, match="no exact exportable coordinates"):
        design.genbank_bytes(base, result, "Uncertain design", "Do not invent feature coordinates.")


def test_genbank_design_export_rejects_fuzzy_feature_boundaries():
    base = {"dataset": "Project", "id": "fuzzy", "label": "Fuzzy feature",
            "kind": "DNA", "seq": "ATGC", "topology": "linear", "hash": "a" * 64,
            "features": [{"type": "misc_feature", "label": "Partial boundary",
                          "location": "[<0:4](+)", "parts": [[1, 4, 1]], "qualifiers": {}}]}
    result = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "replace", "start": 1, "end": 1, "value": "C"},
    ])
    with pytest.raises(ValueError, match="uncertain boundary"):
        design.genbank_bytes(base, result, "Fuzzy design", "Preserve coordinate uncertainty.")


def test_genbank_design_export_refuses_unknown_topology():
    base = {"dataset": "Project", "id": "unknown", "label": "Unknown topology",
            "kind": "DNA", "seq": "ATGC", "topology": None, "hash": "a" * 64,
            "features": [{"type": "misc_feature", "label": "Known region",
                          "location": "[0:4](+)", "parts": [[1, 4, 1]], "qualifiers": {}}]}
    result = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "replace", "start": 1, "end": 1, "value": "C"},
    ])
    with pytest.raises(ValueError, match="topology is unknown"):
        design.genbank_bytes(base, result, "Unknown topology design", "Do not infer topology.")


def test_genbank_export_roundtrip_restores_unoriented_snapgene_feature(tmp_path):
    base = {"dataset": "Library", "id": "library:unknown-strand", "label": "Unoriented source",
            "kind": "DNA", "seq": "ATGC", "topology": "linear", "hash": "a" * 64,
            "features": [{"type": "misc_feature", "label": "Unoriented annotation",
                          "location": "[0:4]", "parts": [[1, 4, None]],
                          "snapgene_direction": "unspecified", "qualifiers": {"label": ["Unoriented annotation"]}}]}
    result = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "replace", "start": 1, "end": 1, "value": "C"},
    ])
    output = design.genbank_bytes(base, result, "Unoriented design", "Preserve an unspecified feature direction.")
    destination = tmp_path / "unoriented.gb"
    destination.write_bytes(output)
    reopened = imports.parse_file(destination)["records"][0]

    assert reopened["features"][0]["parts"] == [[1, 4, None]]
    assert reopened["features"][0]["snapgene_direction"] == "unspecified"
    assert any("GenBank location syntax cannot express that state exactly" in note
               for note in reopened["features"][0]["qualifiers"]["note"])


def test_genbank_keeps_unoriented_cds_translation_only_while_its_bases_are_unchanged(tmp_path):
    base = {"dataset": "Library", "id": "library:unoriented-cds", "label": "Unoriented CDS",
            "kind": "DNA", "seq": "ATGGCTTAAA", "topology": "linear", "hash": "a" * 64,
            "features": [{"type": "CDS", "label": "Unoriented CDS", "location": "[0:9]",
                          "parts": [[1, 9, None]], "snapgene_direction": "unspecified",
                          "qualifiers": {"label": ["Unoriented CDS"], "translation": ["MA"]}}]}
    unchanged = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "replace", "start": 10, "end": 10, "value": "C"},
    ])
    unchanged_output = design.genbank_bytes(base, unchanged, "Unoriented CDS", "Edit outside the feature.")
    unchanged_path = tmp_path / "unoriented-cds-unchanged.gb"
    unchanged_path.write_bytes(unchanged_output)
    reopened = imports.parse_file(unchanged_path)["records"][0]["features"][0]
    assert reopened["snapgene_direction"] == "unspecified"
    assert reopened["parts"] == [[1, 9, None]]
    assert reopened["qualifiers"]["translation"] == ["MA"]

    changed = design.apply(base["seq"], "DNA", base["features"], [
        {"type": "replace", "start": 4, "end": 6, "value": "GAT"},
    ])
    changed_output = design.genbank_bytes(base, changed, "Unoriented CDS", "Edit within the feature.")
    changed_path = tmp_path / "unoriented-cds-changed.gb"
    changed_path.write_bytes(changed_output)
    changed_feature = imports.parse_file(changed_path)["records"][0]["features"][0]
    assert "translation" not in changed_feature["qualifiers"]
    assert any("could not be verified" in note for note in changed_feature["qualifiers"]["note"])


def test_chain_pair_keeps_project_and_library_dna_annotations_and_exports_after_reopen(
        design_workspace, tmp_path, monkeypatch):
    from Bio import SeqIO
    from Bio.Seq import Seq

    desktop, path, library_path, _ = design_workspace
    source_path = Path(__file__).resolve().parents[1] / "examples" / "processing-example.gb"
    heavy_packet = imports.parse_file(source_path)
    heavy_packet["records"][0]["candidate"] = "Synthetic Heavy Source"
    heavy_packet["records"][0]["component"] = "Heavy template"
    project.commit(path, heavy_packet)
    heavy_row = next(row for row in project.summary(path)["components"]
                     if row["label"] == "Heavy template")

    light_record = SeqIO.read(source_path, "genbank")
    light_record.id = "synthetic-light"
    light_record.name = "synthetic-light"
    light_record.description = "Synthetic synonymous Light chain source"
    light_record.seq = Seq(str(light_record.seq).replace("GCT", "GCC", 1))
    light_path = tmp_path / "synthetic-light.gb"
    SeqIO.write(light_record, light_path, "genbank")
    light_packet = imports.parse_file(light_path)
    light_part_id = library.add_packet(library_path, light_packet, 0, {
        "label": "Light template", "category": "Light chain", "origin": "Synthetic test input"})

    heavy = project.component_detail(path, heavy_row["id"])
    light = library.detail(library_path, light_part_id)
    assert heavy["seq"] != light["seq"]
    assert next(feature for feature in heavy["features"] if feature["type"] == "CDS")["translation"] == "MPMA"
    assert next(feature for feature in light["features"] if feature["type"] == "CDS")["translation"] == "MPMA"
    preview = desktop.design_chain_pair_preview(desktop._session, heavy_row["id"], "library:" + light_part_id,
                                               "Synthetic paired antibody", "Verify explicit chain assembly.")
    assert preview["kind"] == "DNA"
    for role, source in (("heavy", heavy), ("light", light)):
        assert preview[role]["feature_summary"] == [
            {"type": feature["type"], "label": feature.get("label", ""),
             "location": feature.get("location", "")}
            for feature in source["features"]]
        assert preview[role]["feature_count"] == len(source["features"])
        assert preview[role]["sequence_sha256"] == hashlib.sha256(source["seq"].encode("ascii")).hexdigest()

    saved = desktop.design_chain_pair_commit(desktop._session, heavy_row["id"], "library:" + light_part_id,
                                             "Synthetic paired antibody", "Verify explicit chain assembly.",
                                             preview["signature"])
    assert [row["label"] for row in saved["project"]["candidates"] if row["id"] ==
            next(component["candidate"] for component in saved["project"]["components"]
                 if component["id"] == saved["component_ids"][0])] == ["Synthetic paired antibody"]
    pair_records = [row for row in saved["project"]["design_history"]
                    if row.get("chain_pair", {}).get("pair_id") == saved["pair_id"]]
    assert {row["chain_pair"]["role"] for row in pair_records} == {"Heavy", "Light"}
    assert all(row["intent"] == "Verify explicit chain assembly." for row in pair_records)
    heavy_saved, light_saved = [project.component_detail(path, component_id)
                                for component_id in saved["component_ids"]]
    assert [heavy_saved["seq"], light_saved["seq"]] == [heavy["seq"], light["seq"]]
    assert [heavy_saved["features"], light_saved["features"]] == [heavy["features"], light["features"]]
    heavy_history = next(row for row in pair_records if row["chain_pair"]["role"] == "Heavy")
    assert heavy_history["chain_pair"]["source"]["id"] == heavy_row["id"]
    assert heavy_history["chain_pair"]["partner"]["id"] == "library:" + light_part_id
    assert heavy_history["chain_pair"]["partner"]["library_file"] == library_path.name

    output = tmp_path / "paired.fasta"
    monkeypatch.setattr(desktop, "_choose", lambda *_: output)
    assert desktop.export_design_chain_pair_fasta(desktop._session, saved["pair_id"])
    exported = imports.parse_file(output, "DNA")["records"]
    assert [record["sequence"] for record in exported] == [heavy["seq"], light["seq"]]
    contents = output.read_text(encoding="ascii")
    assert f"pair_id={saved['pair_id']}" in contents
    assert f"source_sha256={heavy['hash']}" in contents
    assert f"source_sha256={light['source_hash']}" in contents

    reopened = Desktop(path)
    project_state = reopened.current()
    assert [row["component"] for row in project_state["design_history"]
            if row.get("chain_pair", {}).get("pair_id") == saved["pair_id"]] == saved["component_ids"]
    reopened_output = tmp_path / "paired-after-reopen.fasta"
    monkeypatch.setattr(reopened, "_choose", lambda *_: reopened_output)
    assert reopened.export_design_chain_pair_fasta(reopened._session, saved["pair_id"])
    assert [record["sequence"] for record in imports.parse_file(reopened_output, "DNA")["records"]] == [
        heavy["seq"], light["seq"]]


def test_chain_pair_allows_explicit_same_source_after_warning(design_workspace):
    desktop, path, _library_path, _part_id = design_workspace
    source = next(row for row in project.summary(path)["components"] if row["kind"] == "AA")
    preview = desktop.design_chain_pair_preview(desktop._session, source["id"], source["id"],
                                               "Explicit homopair", "Synthetic pairing boundary.")
    assert preview["warnings"] == ["The same source is assigned to both chain roles."]
    saved = desktop.design_chain_pair_commit(desktop._session, source["id"], source["id"],
                                             "Explicit homopair", "Synthetic pairing boundary.",
                                             preview["signature"])
    assert [project.component_detail(path, key)["seq"] for key in saved["component_ids"]] == ["MA", "MA"]


def test_chain_pair_rejects_mismatched_kinds_existing_candidate_and_stale_preview(design_workspace):
    desktop, path, library_path, library_part_id = design_workspace
    before = project.summary(path)
    dna_path = Path(__file__).resolve().parents[1] / "examples" / "processing-example.gb"
    dna_packet = imports.parse_file(dna_path)
    dna_packet["records"][0]["candidate"] = "Synthetic DNA source"
    dna_packet["records"][0]["component"] = "DNA chain"
    project.commit(path, dna_packet)
    dna = next(row for row in project.summary(path)["components"] if row["label"] == "DNA chain")
    with pytest.raises(ValueError, match="same molecule type"):
        desktop.design_chain_pair_preview(desktop._session, dna["id"], "library:" + library_part_id,
                                          "Rejected mixed pair", "Molecule type boundary.")
    with pytest.raises(ValueError, match="already exists"):
        desktop.design_chain_pair_preview(desktop._session, dna["id"], dna["id"],
                                          "Synthetic DNA source", "Candidate collision boundary.")

    amino_acid = next(row for row in before["components"] if row["kind"] == "AA")
    preview = desktop.design_chain_pair_preview(desktop._session, amino_acid["id"],
        "library:" + library_part_id, "Stale pair preview", "Reject changed Library metadata.")
    library.update(library_path, library_part_id, {"label": "Changed glycine segment", "category": "Linker",
                                                   "origin": "Synthetic test", "notes": "Changed after preview"})
    current_components = project.summary(path)["components"]
    with pytest.raises(ValueError, match="changed after review"):
        desktop.design_chain_pair_commit(desktop._session, amino_acid["id"], "library:" + library_part_id,
            "Stale pair preview", "Reject changed Library metadata.", preview["signature"])
    assert project.summary(path)["components"] == current_components
