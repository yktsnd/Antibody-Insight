"""Selection must preserve the deposited subject and the original coordinate record."""
import json
from pathlib import Path
import pytest
from Bio.Seq import Seq
from Bio.SeqFeature import FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord

from antibody_insight import imports, project, structures
from antibody_insight.desktop import Desktop
from antibody_insight.desktop import Desktop


ROOT = Path(__file__).resolve().parents[1]


def test_same_sequence_other_candidate_is_not_a_translation_target(tmp_path):
    from antibody_insight.example import populate
    db = tmp_path/"case.ais"
    project.create_project(db)
    populate(db)
    app = Desktop(db)
    s = app.current()
    plasmid = next(c for c in s["components"] if c["label"]=="Example plasmid")
    peptides = [c for c in s["components"] if c["label"]=="Peptide"]
    assert len(peptides)==2
    matches = app.protein_targets(s["session"],plasmid["id"],0)
    assert [r["id"] for r in matches]==[c["id"] for c in peptides if c["candidate"]==plasmid["candidate"]]


@pytest.mark.parametrize("filename", ["cds_codon_start_2.gb", "cds_reverse.gb", "cds_join_boundary.gb"])
def test_registers_exact_cds_translation_on_source_candidate(tmp_path, filename):
    database = tmp_path / "derived-protein.ais"
    project.create_project(database)
    project.commit(database, imports.parse_file(ROOT / "tests" / "fixtures" / filename))
    app = Desktop(database)
    overview = app.current()
    dna = next(row for row in overview["components"] if row["kind"] == "DNA")
    source = project.component_detail(database, dna["id"])
    index = next(i for i, feature in enumerate(source["features"])
                 if feature.get("type") == "CDS" and feature.get("coding"))
    feature = source["features"][index]
    assert app.protein_targets(overview["session"], dna["id"], index) == []

    result = app.register_cds_translation(overview["session"], dna["id"], index, "Translated protein")
    derived = project.component_detail(database, result["component_id"])
    assert derived["kind"] == "AA"
    assert derived["seq"] == feature["translation"]
    assert derived["candidate"] == source["candidate"]
    assert derived["hash"] == source["hash"] and derived["filename"] == source["filename"]
    assert derived["derivation"] == next(
        item for item in project.summary(database)["sequence_derivations"]
        if item["component"] == result["component_id"]
    )
    provenance = derived["derivation"]
    assert provenance["source_component"] == dna["id"]
    assert provenance["feature_index"] == index
    assert provenance["feature_location"] == feature["location"]
    assert provenance["feature_parts"] == feature["parts"]
    assert provenance["translation_length"] == len(feature["translation"])
    targets = app.protein_targets(overview["session"], dna["id"], index)
    assert [row["id"] for row in targets if row["region"] is None] == [result["component_id"]]

    coding_positions = imports.codon_positions(feature, 1)
    context = app.codons(overview["session"], dna["id"], index, coding_positions[0])
    assert context["selected"] == 1
    assert context["rows"][0]["aa"] == derived["seq"][0]
    assert context["rows"][0]["bases"] == coding_positions

    reopened = Desktop(database)
    reopened_detail = project.component_detail(database, result["component_id"])
    assert reopened_detail["derivation"] == provenance
    assert reopened.protein_targets(reopened.current()["session"], dna["id"], index)[0]["id"] == result["component_id"]

    with pytest.raises(ValueError, match="already exists"):
        reopened.register_cds_translation(reopened.current()["session"], dna["id"], index, "Translated protein")


@pytest.mark.parametrize("filename", ["cds_translation_mismatch.gb", "cds_incomplete.gb"])
def test_unverified_cds_translation_cannot_be_registered(tmp_path, filename):
    database = tmp_path / "unverified-cds.ais"
    project.create_project(database)
    project.commit(database, imports.parse_file(ROOT / "tests" / "fixtures" / filename))
    app = Desktop(database)
    dna = next(row for row in app.current()["components"] if row["kind"] == "DNA")
    source = project.component_detail(database, dna["id"])
    index = next(i for i, feature in enumerate(source["features"]) if feature.get("type") == "CDS")
    assert source["features"][index].get("coding") is None
    with pytest.raises(ValueError, match="translation|verified|stop codon"):
        app.register_cds_translation(app.current()["session"], dna["id"], index, "Unverified")


def test_snapgene_translation_qualifier_may_include_verified_terminal_stop():
    source = SeqRecord(Seq("ATGGCTTAA"))
    feature = SeqFeature(FeatureLocation(0, 9, strand=1), type="CDS",
                         qualifiers={"translation": ["MA*"]})

    parsed = imports.read_feature(feature, source, "DNA")

    assert parsed["coding"] == {"frame_offset": 0, "table": 1}
    assert parsed["translation"] == "MA"
    assert imports.codon_positions(parsed, 1) == [1, 2, 3]
    assert imports.codon_positions(parsed, 2) == [4, 5, 6]


@pytest.mark.parametrize("sequence,translation", [
    ("ATGGCTTAA", "MT*"),
    ("ATGGCTTAA", "MAA*"),
    ("ATGGCTGCT", "MAA*"),
])
def test_snapgene_terminal_stop_qualifier_does_not_rescue_mismatch_or_missing_stop(
        sequence, translation):
    source = SeqRecord(Seq(sequence))
    feature = SeqFeature(FeatureLocation(0, len(sequence), strand=1), type="CDS",
                         qualifiers={"translation": [translation]})

    parsed = imports.read_feature(feature, source, "DNA")

    assert parsed.get("coding") is None
    assert parsed.get("translation_issue")


def test_saved_annotations_recover_frame_from_retained_genbank(tmp_path):
    db = tmp_path/"case.ais"
    project.create_project(db)
    project.commit(db, imports.parse_file(ROOT/"tests/fixtures/cds_codon_start_2.gb"))
    component = project.summary(db)["components"][0]["id"]
    with project.connection(db) as cx:
        features = json.loads(cx.execute("SELECT features FROM component WHERE id=?",(component,)).fetchone()[0])
        for f in features:
            f.pop("coding",None)
        cx.execute("UPDATE component SET features=? WHERE id=?",(json.dumps(features),component))
    feat = next(f for f in project.component_detail(db,component)["features"] if f["type"]=="CDS")
    assert feat["coding"]["frame_offset"]==1


def test_mmCIF_conflicting_entity_refuses_correspondence(tmp_path):
    text = (ROOT/"tests/fixtures/partial.cif").read_text()
    assert "ALA L 1 3" in text
    file = tmp_path/"conflict.cif"
    file.write_text(text.replace("ALA L 1 3","ALA L 2 3"))
    result = structures.preview(file, {"id":"component","kind":"AA","seq":"MGA"})
    assert result["mappings"]=={} and result["display"]


def test_mmCIF_zero_occupancy_is_unobserved(tmp_path):
    text = (ROOT/"tests/fixtures/partial.cif").read_text()
    file = tmp_path/"zero.cif"
    file.write_text(text.replace("1.0 0.0 ? 10 ALA","0.0 0.0 ? 10 ALA"))
    packet = structures.preview(file, {"id":"component","kind":"AA","seq":"MGA"})
    assert packet["mappings"]["X"]==[[10,""],None,None]


def test_partial_chain_coverage_survives_project_save_and_reopen(tmp_path):
    db=tmp_path/"partial-chain.ais"
    project.create_project(db)
    source=tmp_path/"antibody.fasta"
    source.write_text(">Candidate|Heavy chain\nAMGAT\n",encoding="ascii")
    component=project.commit(db,imports.parse_file(source))[0]
    packet=structures.preview(ROOT/"tests/fixtures/partial.cif",project.component_detail(db,component))
    structures.save(db,packet,"X","Experimental")
    structure=project.component_detail(db,component)["structures"][0]["id"]

    app=Desktop(db)
    session=app.current()["session"]
    reopened=app.coordinates(session,component,structure)

    assert reopened["mapping"]==[None,[10,""],None,[10,"A"],None]
    assert reopened["coverage"]==[2,4]


def test_mature_export_contains_only_the_annotated_residues(tmp_path, monkeypatch):
    db=tmp_path/"synthetic.ais"
    project.create_project(db)
    project.commit(db, imports.parse_file(ROOT/"examples/processing-example.gb"))
    app=Desktop(db)
    overview=app.current()
    component=overview["components"][0]["id"]
    target=tmp_path/"selected.fasta"
    monkeypatch.setattr(app,"_choose",lambda *args: target)
    assert app.export_peptide(overview["session"],component,0,1)
    header,sequence=target.read_text().splitlines()
    assert sequence=="MA" and "translation_positions=3-4" in header and "source_sha256=" in header
    with pytest.raises(ValueError):
        app.export_peptide(overview["session"],component,0,0)


def test_open_end_annotation_cannot_be_exported_as_a_complete_chain(tmp_path):
    gb=(ROOT/"examples/processing-example.gb").read_text()
    assert "mat_peptide     7..12" in gb
    file=tmp_path/"open.gb"
    file.write_text(gb.replace("mat_peptide     7..12","mat_peptide     7..>12"))
    db=tmp_path/"open.ais"
    project.create_project(db)
    project.commit(db, imports.parse_file(file))
    component=project.summary(db)["components"][0]["id"]
    cds=project.component_detail(db,component)["features"][0]
    assert cds["mature_fragments"]==[dict(feature_index=1,start=3,end=4)]
    with pytest.raises(ValueError):
        project.mature_fasta(db,component,0,1)
