import csv
import math

import pytest
from Bio.Seq import Seq
from Bio.SeqFeature import FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord
from Bio.SeqUtils.ProtParamData import kd
from Bio import SeqIO

from antibody_insight import cdr_features, feature_space, imports, numbering, project
from antibody_insight.desktop import Desktop


HEAVY = "QVQLVQSGAEVKRPGSSVTVSCKASGGSFSTYALSWVRQAPGRGLEWMGGVIPLLTITNYAPRFQGRITITADRSTSTAYLELNSLRPEDTAVYYCAREGTTGKPIGAFAHWGQGTLVTVSS"
LIGHT = "DIQMTQSPSSLSASVGDRVTITCRASQDVNTAVAWYQQKPGKAPKLLIYSASFLYSGVPSRFSGSRSGTDFTLTISSLQPEDFATYYCQQHYTTPPTFGQGTKVEIK"


def _save_feature(db, component, sequence, region, label):
    result = cdr_features.calculate(sequence, "imgt", "heavy", region)
    identity = dict(component=component, source_kind="protein", feature_index=-1,
        input_sha256=result["input_sha256"], scheme="imgt", chain_type="heavy", region=region,
        metric=cdr_features.METRIC, method_version=cdr_features.METHOD_VERSION,
        software_version=result["software_version"])
    result.update(identity)
    result["input_label"] = label
    return project.commit_sequence_region_analysis(db, identity, result)


def _sequence_project(path, sequences):
    project.create_project(path)
    source = path.with_name("CDR sequences.csv")
    with source.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(("candidate", "component", "kind", "sequence"))
        writer.writerows((name, "Heavy chain", "AA", sequence) for name, sequence in sequences)
    project.commit(path, imports.parse_file(source))
    overview = project.summary(path)
    return ({row["label"]: row["id"] for row in overview["candidates"]},
            {row["candidate"]: row["id"] for row in overview["components"]})


def test_cdr_hydropathy_uses_numbered_region_and_existing_scale():
    numbered = numbering.domains(HEAVY, "imgt")["domains"]
    result = cdr_features.calculate(HEAVY, "imgt", "heavy", "CDR3")

    assert len(numbered) == len(result["domains"]) == 1
    domain = numbered[0]
    residues = [row for row in domain["residues"] if row["region"] == "CDR3"]
    expected = math.fsum(kd[row["aa"]] for row in residues) / len(residues)
    assert result["metric"] == "Mean CDR hydropathy"
    assert result["unit"] == "Kyte-Doolittle index"
    assert result["domains"][0]["chain"] == "H"
    assert result["domains"][0]["cdr_positions"] == [row["position"] for row in residues]
    assert result["domains"][0]["cdr_residue_count"] == len(residues)
    assert result["domains"][0]["value"] == pytest.approx(expected)
    assert result["series_region"] == "IMGT CDR3 · Heavy (H)"


def test_light_chain_k_is_selected_and_wrong_chain_is_not_relabelled():
    light = cdr_features.calculate(LIGHT, "imgt", "light", "CDR3")
    heavy = cdr_features.calculate(LIGHT, "imgt", "heavy", "CDR3")

    assert len(light["domains"]) == 1
    assert light["domains"][0]["chain"] == "K"
    assert light["domains"][0]["value"] is not None
    assert heavy["domains"] == []
    assert heavy["missing_reason"] == "No complete variable domain for the selected chain type"


def test_terminal_stop_is_removed_but_internal_stop_is_rejected():
    stopped = cdr_features.calculate(HEAVY + "*", "imgt", "heavy", "CDR1")
    plain = cdr_features.calculate(HEAVY, "imgt", "heavy", "CDR1")
    assert stopped["input_sha256"] == plain["input_sha256"]
    assert stopped["domains"][0]["value"] == plain["domains"][0]["value"]
    with pytest.raises(ValueError, match="without an internal stop"):
        cdr_features.calculate(HEAVY[:40] + "*" + HEAVY[41:], "imgt", "heavy", "CDR1")


def test_nonstandard_cdr_residue_is_missing_and_not_imputed():
    positions = [row["position"] for row in numbering.domains(HEAVY, "imgt")["domains"][0]["residues"]
                if row["region"] == "CDR3"]
    position = positions[0]

    result = cdr_features.calculate(HEAVY[:position-1] + "X" + HEAVY[position:], "imgt", "heavy", "CDR3")

    assert result["domains"][0]["value"] is None
    assert result["domains"][0]["missing_reason"] == "Non-standard amino acid in selected CDR"


def test_kabat_scheme_uses_its_own_numbered_cdr_positions():
    numbered = numbering.domains(HEAVY, "kabat")["domains"][0]
    expected_positions = [row["position"] for row in numbered["residues"] if row["region"] == "CDR3"]

    result = cdr_features.calculate(HEAVY, "kabat", "heavy", "CDR3")

    assert result["domains"][0]["cdr_positions"] == expected_positions
    assert result["domains"][0]["cdr_residue_count"] == len(expected_positions)
    assert result["domains"][0]["value"] == pytest.approx(-0.3)


def test_cdr_analysis_is_saved_reused_and_returned_as_a_calculated_series(tmp_path):
    db = tmp_path / "CDR feature.ais"
    candidates, components = _sequence_project(db, [("Example antibody", HEAVY)])
    component = components[candidates["Example antibody"]]
    first = _save_feature(db, component, HEAVY, "CDR3", "Heavy chain · amino acid sequence")
    second = _save_feature(db, component, HEAVY, "CDR3", "Heavy chain · amino acid sequence")

    assert first["reused"] is False
    assert second["reused"] is True
    with project.connection(db) as connection:
        observations, _ = project.measurements(connection)
    rows = [row for row in observations if row["metric"] == cdr_features.METRIC]
    assert len(rows) == 1
    assert rows[0]["candidate"] == candidates["Example antibody"]
    assert rows[0]["component"] == component
    assert rows[0]["region"] == "IMGT CDR3 · Heavy (H)"
    assert rows[0]["sample"] == "Heavy chain · amino acid sequence · IMGT domain 1 · Chain H"
    assert "Mean CDR hydropathy" in project.results_csv(db)


def test_cdr_axes_keep_exact_sequence_components_for_pca_return_navigation(tmp_path):
    base = numbering.domains(HEAVY, "imgt")["domains"][0]["residues"]
    cdr1 = [row["position"] - 1 for row in base if row["region"] == "CDR1"]
    cdr3 = [row["position"] - 1 for row in base if row["region"] == "CDR3"]
    variants = [HEAVY,
        HEAVY[:cdr1[0]] + "W" + HEAVY[cdr1[0]+1:cdr3[0]] + "W" + HEAVY[cdr3[0]+1:],
        HEAVY[:cdr1[1]] + "A" + HEAVY[cdr1[1]+1:cdr3[-1]] + "E" + HEAVY[cdr3[-1]+1:]]
    names = ("Candidate A", "Candidate B", "Candidate C")
    db = tmp_path / "CDR feature space.ais"
    candidates, components = _sequence_project(db, list(zip(names, variants, strict=True)))
    for name, sequence in zip(names, variants, strict=True):
        _save_feature(db, components[candidates[name]], sequence, "CDR1", "Heavy chain · amino acid sequence")
        _save_feature(db, components[candidates[name]], sequence, "CDR3", "Heavy chain · amino acid sequence")

    with project.connection(db) as connection:
        observations, _ = project.measurements(connection)
    def axis(region):
        row = next(row for row in observations if row["metric"] == cdr_features.METRIC and row["region"] == region)
        return [row["metric"], row["unit"], row["kind"], row["conditions"], row["source"], row["region"]]
    result = feature_space.calculate(db, [axis("IMGT CDR1 · Heavy (H)"), axis("IMGT CDR3 · Heavy (H)")])

    assert result["included_count"] == 3
    assert [row["candidate"] for row in result["scores"]] == [candidates[name] for name in names]
    for row in result["scores"]:
        assert [target["component"] for target in row["feature_targets"]] == [components[row["candidate"]]] * 2
        assert [target["feature_index"] for target in row["feature_targets"]] == [None, None]
        sequence = next(sequence for name, sequence in zip(names, variants, strict=True)
                        if candidates[name] == row["candidate"])
        numbered = numbering.domains(sequence, "imgt")["domains"][0]["residues"]
        for target, region in zip(row["feature_targets"], ("CDR1", "CDR3"), strict=True):
            positions = [item["position"] for item in numbered if item["region"] == region]
            assert positions == list(range(positions[0], positions[-1] + 1))
            assert target["start"] == positions[0]
            assert target["end"] == positions[-1]
            assert target["position"] == positions[(len(positions) - 1) // 2]
    assert set(components.values()) == {target["component"] for score in result["scores"]
                                        for target in score["feature_targets"]}


def test_desktop_calculates_verified_cds_translation_and_reuses_identical_domain(tmp_path):
    db = tmp_path / "Protein and CDS.ais"
    protein = "M" + HEAVY
    candidates, components = _sequence_project(db, [("Same antibody", protein)])
    candidate = candidates["Same antibody"]
    codons = {"A":"GCT","C":"TGT","D":"GAT","E":"GAA","F":"TTT","G":"GGT","H":"CAT",
              "I":"ATT","K":"AAA","L":"CTG","M":"ATG","N":"AAT","P":"CCT","Q":"CAA",
              "R":"CGT","S":"TCT","T":"ACT","V":"GTT","W":"TGG","Y":"TAT"}
    coding = "".join(codons[residue] for residue in protein) + "TAA"
    dna = "GCCGCCACC" + coding
    record = SeqRecord(Seq(dna), id="same_antibody_heavy", name="same_antibody_heavy", description="")
    record.annotations["molecule_type"] = "DNA"
    record.features = [SeqFeature(FeatureLocation(9, len(dna), strand=1), type="CDS", qualifiers={
        "label":["Heavy chain"], "codon_start":["1"], "transl_table":["1"], "translation":[protein],
    })]
    source = tmp_path / "Heavy chain.gb"
    SeqIO.write(record, source, "genbank")
    packet = imports.parse_file(source)
    for item in packet["records"]:
        item["candidate"] = "Same antibody"
        item["component"] = "Heavy chain DNA"
    project.commit(db, packet)

    desktop = Desktop(db)
    first = desktop.calculate_cdr_feature(desktop._session, "imgt", "heavy", "CDR3")
    second = desktop.calculate_cdr_feature(desktop._session, "imgt", "heavy", "CDR3")

    assert first["calculated_analyses"] == 2
    assert first["reused_analyses"] == 0
    assert first["usable_candidates"] == 1
    assert second["calculated_analyses"] == 0
    assert second["reused_analyses"] == 2
    rows = [row for row in second["project"]["observations"] if row["metric"] == cdr_features.METRIC]
    assert len(rows) == 1
    assert rows[0]["candidate"] == candidate
    assert rows[0]["component"] == components[candidate]
    assert "Heavy chain · amino acid sequence" in rows[0]["sample"]
    assert "Heavy chain DNA · CDS Heavy chain" in rows[0]["sample"]
    assert len(rows[0]["source_lineage"]) == 2
