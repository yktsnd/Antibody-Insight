"""Explicit, reproducible sequence design operations for the Design extension."""

import io
import hashlib
import re
from copy import deepcopy

from Bio import SeqIO
from Bio.Seq import Seq
from Bio.SeqFeature import CompoundLocation, FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord

from .imports import LIMIT, associate_mature_regions, peptide_offsets, sequence as normalize_sequence


MAX_OPERATIONS = 1000
MAX_TEXT = 20_000
CDR_GRAFT_METHOD = "numbered-cdr-graft-v1"
CANONICAL_AMINO_ACIDS = frozenset("ACDEFGHIKLMNPQRSTVWY")


def _text(value, field, limit=MAX_TEXT):
    if not isinstance(value, str):
        raise ValueError(f"Design {field} must be text.")
    value = value.strip()
    if len(value) > limit:
        raise ValueError(f"Design {field} exceeds {limit} characters.")
    return value


def _sequence_sha256(sequence):
    return hashlib.sha256(sequence.encode("ascii")).hexdigest()


def _numbered_cdr_rows(domain, region):
    if not domain.get("complete"):
        raise ValueError("CDR grafting requires a completely numbered variable domain.")
    rows = [row for row in domain.get("residues", []) if row.get("region") == region]
    if not rows:
        raise ValueError(f"The numbered domain has no {region} residues.")
    positions = [row.get("position") for row in rows]
    if (any(type(position) is not int for position in positions)
            or positions != list(range(positions[0], positions[0] + len(positions)))):
        raise ValueError("The numbered CDR does not map to one continuous sequence span.")
    if any(row.get("aa") not in CANONICAL_AMINO_ACIDS for row in rows):
        raise ValueError("CDR grafting requires unambiguous canonical amino acids in both CDRs.")
    return rows


def numbered_cdr_graft(target_sequence, target_identity, target_domain_index,
                       donor_sequence, donor_identity, donor_domain_index, scheme, region,
                       reason=""):
    """Build an exact replacement from two complete, same-chain numbered domains."""
    from .numbering import SCHEMES, domains as numbered_domains

    target_sequence = normalize_sequence(target_sequence, "AA")
    donor_sequence = normalize_sequence(donor_sequence, "AA")
    scheme = scheme.strip().lower() if isinstance(scheme, str) else ""
    region = region.strip().upper() if isinstance(region, str) else ""
    if scheme not in SCHEMES or region not in {"CDR1", "CDR2", "CDR3"}:
        raise ValueError("Choose IMGT or Kabat numbering and CDR1, CDR2 or CDR3.")
    if type(target_domain_index) is not int or target_domain_index < 0:
        raise ValueError("Choose a numbered target domain.")
    if type(donor_domain_index) is not int or donor_domain_index < 0:
        raise ValueError("Choose a numbered donor domain.")
    if not isinstance(target_identity, dict) or not isinstance(donor_identity, dict):
        raise ValueError("The target and donor sequence identities are unavailable.")
    target_domains = numbered_domains(target_sequence, scheme)["domains"]
    donor_domains = numbered_domains(donor_sequence, scheme)["domains"]
    if target_domain_index >= len(target_domains) or donor_domain_index >= len(donor_domains):
        raise ValueError("A selected numbered domain is unavailable.")
    target_domain = target_domains[target_domain_index]
    donor_domain = donor_domains[donor_domain_index]
    if target_domain["chain"] != donor_domain["chain"]:
        raise ValueError("Choose target and donor domains assigned to the same H, K or L chain type.")
    target_rows = _numbered_cdr_rows(target_domain, region)
    donor_rows = _numbered_cdr_rows(donor_domain, region)
    start, end = target_rows[0]["position"], target_rows[-1]["position"]
    before = target_sequence[start - 1:end]
    after = "".join(row["aa"] for row in donor_rows)
    if before != "".join(row["aa"] for row in target_rows):
        raise ValueError("The target CDR numbering does not match its registered sequence span.")
    if before == after:
        raise ValueError("The selected donor CDR is identical to the target; no design change was made.")

    def snapshot(sequence, identity, domain_index, domain, rows):
        if (not isinstance(identity.get("id"), str) or not isinstance(identity.get("label"), str)
                or not isinstance(identity.get("hash"), str)):
            raise ValueError("The target or donor source identity is incomplete.")
        return {"dataset": identity.get("dataset"), "component_id": identity["id"],
                "component_label": identity["label"], "candidate_label": identity.get("candidate_label", ""),
                "source_sha256": identity["hash"], "sequence_sha256": _sequence_sha256(sequence),
                "domain_index": domain_index, "domain_chain": domain["chain"],
                "domain_start": domain["start"], "domain_end": domain["end"],
                "domain_score": domain["score"],
                "region_positions": [row["position"] for row in rows],
                "region_labels": [row["label"] for row in rows],
                "region_sha256": _sequence_sha256("".join(row["aa"] for row in rows))}

    method = numbered_domains(target_sequence, scheme)["method"]
    graft = {"method": CDR_GRAFT_METHOD, "scheme": scheme, "region": region,
             "chain": target_domain["chain"], "numbering_method": method,
             "target": snapshot(target_sequence, target_identity, target_domain_index, target_domain, target_rows),
             "donor": snapshot(donor_sequence, donor_identity, donor_domain_index, donor_domain, donor_rows)}
    return {"type": "replace", "start": start, "end": end, "value": after,
            "reason": _text(reason, "change reason", 1000), "cdr_graft": graft}


def numbered_cdr_regions(sequence, scheme):
    """Return inspectable exact CDR spans from the existing local numbering engine."""
    from .numbering import domains as numbered_domains

    sequence = normalize_sequence(sequence, "AA")
    result = numbered_domains(sequence, scheme)
    rows = []
    for index, domain in enumerate(result["domains"]):
        regions = {}
        for region in ("CDR1", "CDR2", "CDR3"):
            try:
                selected = _numbered_cdr_rows(domain, region)
            except ValueError as error:
                regions[region] = {"available": False, "reason": str(error)}
                continue
            regions[region] = {"available": True, "start": selected[0]["position"],
                               "end": selected[-1]["position"],
                               "positions": [row["position"] for row in selected],
                               "labels": [row["label"] for row in selected],
                               "sequence": "".join(row["aa"] for row in selected)}
        rows.append({"index": index, "chain": domain["chain"], "complete": domain["complete"],
                     "start": domain["start"], "end": domain["end"], "score": domain["score"],
                     "regions": regions})
    return {"method": result["method"], "domains": rows}


def validate_cdr_graft_snapshot(sequence, start, end, before, after, graft):
    """Check that a saved CDR graft still describes the exact current replacement."""
    if not isinstance(graft, dict) or graft.get("method") != CDR_GRAFT_METHOD:
        raise ValueError("The saved CDR graft method is unavailable or unsupported.")
    if (graft.get("scheme") not in {"imgt", "kabat"}
            or graft.get("region") not in {"CDR1", "CDR2", "CDR3"}
            or graft.get("chain") not in {"H", "K", "L"}):
        raise ValueError("The saved CDR graft numbering identity is invalid.")
    target, donor = graft.get("target"), graft.get("donor")
    if not isinstance(target, dict) or not isinstance(donor, dict):
        raise ValueError("The saved CDR graft sources are unavailable.")
    if (target.get("domain_chain") != graft["chain"] or donor.get("domain_chain") != graft["chain"]
            or target.get("dataset") not in {"Project", "Library"} or donor.get("dataset") != "Project"):
        raise ValueError("The saved CDR graft chain or source dataset does not match.")
    if target.get("sequence_sha256") != _sequence_sha256(sequence):
        raise ValueError("The target sequence changed after the CDR graft was numbered.")
    target_positions, donor_positions = target.get("region_positions"), donor.get("region_positions")
    target_labels, donor_labels = target.get("region_labels"), donor.get("region_labels")
    if (not isinstance(target_positions, list) or not isinstance(donor_positions, list)
            or not isinstance(target_labels, list) or not isinstance(donor_labels, list)
            or not target_positions or not donor_positions
            or len(target_positions) != len(target_labels) or len(donor_positions) != len(donor_labels)
            or any(type(position) is not int for position in target_positions + donor_positions)
            or any(not isinstance(label, str) for label in target_labels + donor_labels)):
        raise ValueError("The saved CDR graft residue mapping is invalid.")
    if (target_positions != list(range(target_positions[0], target_positions[0] + len(target_positions)))
            or donor_positions != list(range(donor_positions[0], donor_positions[0] + len(donor_positions)))
            or (start, end) != (target_positions[0], target_positions[-1])
            or len(before) != len(target_positions) or len(after) != len(donor_positions)
            or target.get("region_sha256") != _sequence_sha256(before)
            or donor.get("region_sha256") != _sequence_sha256(after)
            or sequence[start - 1:end] != before
            or before == after):
        raise ValueError("The saved CDR graft sequence or residue range no longer matches its numbering.")


def _parts(feature):
    parts = feature.get("parts")
    if not isinstance(parts, list):
        return None
    result = []
    for part in parts:
        if not isinstance(part, (list, tuple)) or len(part) != 3:
            return None
        low, high, strand = part
        if not isinstance(low, int) or not isinstance(high, int) or low < 1 or high < low:
            return None
        if strand not in (-1, 1, None):
            return None
        result.append([low, high, strand])
    return result


def _library_features_at(features, source_length, start):
    if features is None:
        return []
    if not isinstance(features, list):
        raise ValueError("Library part annotations are invalid.")
    result = []
    for index, source in enumerate(features, 1):
        if not isinstance(source, dict):
            raise ValueError(f"Library part annotation {index} is invalid.")
        if source.get("type") == "source":
            continue
        parts = _parts(source)
        location = source.get("location")
        label = source.get("label") or index
        if (not parts or (isinstance(location, str) and any(mark in location for mark in "<>"))
                or any(high > source_length for _, high, _ in parts)):
            raise ValueError(
                f"Library part annotation {label!r} has uncertain or unsupported coordinates; "
                "resolve the annotation before inserting this part."
            )
        copied = deepcopy(source)
        shifted = [[low + start - 1, high + start - 1, strand] for low, high, strand in parts]
        copied["parts"] = shifted
        copied["location"] = _location(shifted, copied)
        result.append(copied)
    return result


def _merge_library_features(features, transferred, *, replace_exact=False):
    for donor in transferred:
        matches = [index for index, current in enumerate(features)
                   if current.get("type") == donor.get("type") and _parts(current) == _parts(donor)]
        if replace_exact and len(matches) == 1:
            features[matches[0]] = donor
        else:
            features.append(donor)


def _circular_origin_layout(parts, length, feature):
    """Identify a full-circle or ordered origin-spanning annotation without guessing its direction."""
    if len(parts) == 1 and parts[0][0] == 1 and parts[0][1] == length:
        return {"kind": "full", "low": 0, "high": 0}
    lows = [index for index, (low, _, _) in enumerate(parts) if low == 1]
    highs = [index for index, (_, high, _) in enumerate(parts) if high == length]
    if not lows or not highs:
        return None
    if len(lows) != 1 or len(highs) != 1 or lows[0] == highs[0]:
        raise ValueError("This circular-origin annotation is ambiguous. A length-changing edit cannot preserve it safely.")
    low_index, high_index = lows[0], highs[0]
    if feature.get("ordered") is False:
        raise ValueError("This circular-origin annotation has no defined part order. A length-changing edit cannot preserve it safely.")
    if high_index == 0 and low_index == len(parts) - 1:
        part_order = "high-low"
    elif low_index == 0 and high_index == len(parts) - 1:
        part_order = "low-high"
    else:
        raise ValueError("This circular-origin annotation has an ambiguous part order. A length-changing edit cannot preserve it safely.")
    if parts[low_index][2] != parts[high_index][2]:
        raise ValueError("This circular-origin annotation has inconsistent strand data. A length-changing edit cannot preserve it safely.")
    strand = parts[low_index][2]
    if any(part[2] != strand for part in parts):
        raise ValueError("This circular-origin annotation has inconsistent strand data. A length-changing edit cannot preserve it safely.")
    if part_order == "high-low" and strand in (1, None):
        return {"kind": "high-low", "low": low_index, "high": high_index}
    if part_order == "low-high" and strand == -1:
        return {"kind": "low-high", "low": low_index, "high": high_index}
    if part_order == "low-high" and strand is None:
        raise ValueError("This circular-origin annotation has an unknown direction. A length-changing edit cannot preserve it safely.")
    return None


def _location(parts, feature):
    locations = [FeatureLocation(low - 1, high, strand=strand) for low, high, strand in parts]
    operator = "order" if feature.get("ordered") is False else "join"
    return str(locations[0] if len(locations) == 1 else CompoundLocation(locations, operator=operator))


def _cds_boundary_warnings(features, position, topology=None, sequence_length=None):
    warnings = []
    for feature in features:
        if feature.get("type") != "CDS":
            continue
        parts = _parts(feature) or []
        if (topology == "circular" and sequence_length and position in (1, sequence_length + 1)
                and parts and _circular_origin_layout(parts, sequence_length, feature)):
            continue
        if any(position in (low, high + 1) for low, high, _ in parts):
            warnings.append({"label": feature.get("label", "CDS"),
                "message": "This insertion is at the CDS boundary and remains outside the current annotation."})
    return warnings


def _has_unique_cds_owner(feature, features):
    parts = _parts(feature)
    if not parts:
        return False
    owners = [coding_feature for coding_feature in features
              if coding_feature.get("type") == "CDS" and isinstance(coding_feature.get("coding"), dict)
              and peptide_offsets(_parts(coding_feature) or [], parts) is not None]
    if len(owners) != 1:
        return False
    coding = owners[0]["coding"]
    frame = coding.get("frame_offset", 0)
    table = coding.get("table", 1)
    offsets = peptide_offsets(_parts(owners[0]) or [], parts)
    if type(frame) is not int or frame not in (0, 1, 2) or type(table) is not int or not 1 <= table <= 33:
        return False
    start, end = offsets
    start, end = start - frame, end + 1 - frame
    return start >= 0 and start % 3 == 0 and end % 3 == 0 and end > start


def _shift_circular_seam(features, start, old_length, inserted):
    """Map an insertion at the circular origin while preserving joined-part order."""
    touched = []
    at_start = start == 1
    for feature in features:
        parts = _parts(feature)
        if not parts:
            if features:
                raise ValueError("A length-changing edit cannot preserve an annotation with unknown coordinates.")
            continue
        if any(mark in feature.get("location", "") for mark in ("<", ">")):
            raise ValueError("This source has an uncertain feature boundary. A length-changing edit cannot preserve it safely.")
        layout = _circular_origin_layout(parts, old_length, feature)
        if at_start:
            parts = [[low + inserted, high + inserted, strand] for low, high, strand in parts]
            if layout and layout["kind"] == "full":
                parts[0][0] = 1
                touched.append(feature)
            elif layout and layout["kind"] == "high-low":
                parts[layout["low"]][0] = 1
                touched.append(feature)
            elif layout and layout["kind"] == "low-high":
                index = layout["low"] + 1
                parts.insert(index, [1, inserted, parts[layout["low"]][2]])
                touched.append(feature)
        elif layout and layout["kind"] == "full":
            parts[0][1] += inserted
            touched.append(feature)
        elif layout:
            parts[layout["high"]][1] += inserted
            touched.append(feature)
        feature["parts"] = parts
        feature["location"] = _location(parts, feature)
    return touched


def _shift_features(features, start, end, inserted, *, topology=None, old_length=None):
    """Shift annotations and preserve an edited feature only when its geometry is unambiguous."""
    delta = inserted - (end - start + 1)
    if not delta:
        return []
    if (topology == "circular" and end < start and old_length
            and start in (1, old_length + 1)):
        return _shift_circular_seam(features, start, old_length, inserted)
    source_features = deepcopy(features)
    touched = []
    for feature_index, feature in enumerate(features):
        parts = _parts(feature)
        if not parts:
            if features:
                raise ValueError("A length-changing edit cannot preserve an annotation with unknown coordinates.")
            continue
        if any(mark in feature.get("location", "") for mark in ("<", ">")):
            raise ValueError("This source has an uncertain feature boundary. A length-changing edit cannot preserve it safely.")
        if end < start:  # insertion before `start`; include it only inside a part
            inside = [i for i, (low, high, _) in enumerate(parts) if low < start <= high]
            if len(inside) > 1:
                raise ValueError("This insertion falls across multiple joined annotation parts.")
            if inside:
                index = inside[0]
                parts[index][1] += delta
                touched.append(feature)
            for index, part in enumerate(parts):
                if part[0] >= start and index not in inside:
                    part[0] += delta
                    part[1] += delta
        else:
            overlaps = [i for i, (low, high, _) in enumerate(parts) if low <= end and high >= start]
            if len(overlaps) > 1:
                raise ValueError("This length-changing edit crosses joined annotation parts.")
            if overlaps:
                feature_type = feature.get("type")
                if feature_type not in {"CDS", "gene"} and not (
                        feature_type in {"mat_peptide", "sig_peptide"} and
                        _has_unique_cds_owner(source_features[feature_index], source_features)):
                    raise ValueError("This length-changing edit overlaps an annotation that cannot be safely resized; verify its coordinates and biological meaning first.")
                index = overlaps[0]
                part = parts[index]
                if start < part[0] or end > part[1]:
                    raise ValueError("This length-changing edit crosses an annotation boundary.")
                if part[1] + delta < part[0]:
                    raise ValueError("This edit would remove an entire annotated segment.")
                part[1] += delta
                if feature_type in {"CDS", "gene"}:
                    touched.append(feature)
            for index, part in enumerate(parts):
                if part[0] > end and index not in overlaps:
                    part[0] += delta
                    part[1] += delta
        feature["parts"] = parts
        feature["location"] = _location(parts, feature)
    return touched


def _refresh_cds(features, dna, source_features, source_dna):
    def unavailable(feature, message):
        # Do not leave an imported translation visible after its coordinates or
        # coding rules no longer permit an exact recomputation.
        feature.pop("translation", None)
        feature["translation_issue"] = message

    for feature in features:
        coding = feature.get("coding")
        if feature.get("type") != "CDS" or not isinstance(coding, dict):
            continue
        parts = _parts(feature)
        if not parts or any(strand not in (-1, 1) for _, _, strand in parts):
            unavailable(feature, "CDS orientation or coordinates are unavailable after editing.")
            continue
        nucleotide = "".join(
            str(Seq(dna[low - 1:high]).reverse_complement() if strand == -1 else dna[low - 1:high])
            for low, high, strand in parts
        )
        offset = coding.get("frame_offset", 0)
        table = coding.get("table", 1)
        if not isinstance(offset, int) or offset not in (0, 1, 2) or not isinstance(table, int) or not 1 <= table <= 33:
            unavailable(feature, "The CDS translation table or frame is unavailable.")
            continue
        translated_nt = nucleotide[offset:]
        if len(translated_nt) % 3:
            unavailable(feature, "The edited CDS has an incomplete codon; verify its reading frame.")
            continue
        try:
            amino_acids = str(Seq(translated_nt).translate(table=table))
        except (ValueError, KeyError, TypeError) as error:
            unavailable(feature, f"The edited CDS could not be translated: {error}")
            continue
        terminal_stop = coding.get("terminal_stop", True)
        issue = None
        if terminal_stop:
            if amino_acids.endswith("*"):
                amino_acids = amino_acids[:-1]
            else:
                issue = "The annotated terminal stop codon is absent after editing."
        if "*" in amino_acids:
            issue = "The edited CDS contains an internal stop codon."
        feature["translation"] = amino_acids
        if issue:
            feature["translation_issue"] = issue
        else:
            feature.pop("translation_issue", None)
    _refresh_peptide_translation_qualifiers(features, dna, source_features, source_dna)
    associate_mature_regions(features)


def apply(base, kind, features, operations, topology=None):
    """Replay one-based edits and retain verifiable source annotation geometry."""
    kind = kind.strip().upper() if isinstance(kind, str) else ""
    if kind not in {"AA", "DNA"}:
        raise ValueError("Design source must be AA or DNA.")
    current = normalize_sequence(base, kind)
    original_sequence = current
    if not isinstance(features, list):
        raise ValueError("Design annotations must be a list.")
    annotations = deepcopy(features)
    if not isinstance(operations, list) or len(operations) > MAX_OPERATIONS:
        raise ValueError(f"Design accepts at most {MAX_OPERATIONS} operations.")
    ledger = []
    frameshift_warnings = []
    annotation_warnings = []
    from . import codon_metrics

    for index, raw in enumerate(operations, 1):
        if not isinstance(raw, dict):
            raise ValueError(f"Design operation {index} is invalid.")
        operation = raw.get("type")
        start, end = raw.get("start"), raw.get("end")
        source_sequence = current
        reason = _text(raw.get("reason", ""), "change reason", 1000)
        value = raw.get("value", "")
        if not isinstance(start, int) or start < 1:
            raise ValueError(f"Design operation {index} needs a one-based position.")
        codon_recode = None
        if operation == "codon_recode":
            if kind != "DNA":
                raise ValueError("Codon recoding requires an annotated DNA source.")
            codon_recode = codon_metrics.replay_cai_recode(current, annotations, raw)
            start, end = codon_recode["start"], codon_recode["end"]
            before, after = codon_recode["before_cds"], codon_recode["after_cds"]
            recorded_end = end
            current = codon_recode["sequence"]
        elif operation == "insert":
            if start > len(current) + 1:
                raise ValueError(f"Design insertion {index} is outside the sequence.")
            insertion = normalize_sequence(value, kind)
            if not insertion:
                raise ValueError(f"Design insertion {index} needs sequence letters.")
            if kind == "AA" and "*" in insertion:
                raise ValueError("A protein design cannot insert a stop marker. Review the corresponding DNA CDS instead.")
            transferred_features = _library_features_at(raw.get("source_features"), len(insertion), start)
            before = ""
            after = insertion
            annotation_warnings.extend({"operation": index, **warning}
                                      for warning in _cds_boundary_warnings(
                                          annotations, start, topology, len(current)))
            delta = len(insertion)
            touched = _shift_features(annotations, start, start - 1, len(insertion),
                                      topology=topology, old_length=len(current))
            if kind == "DNA" and delta % 3:
                frameshift_warnings.extend({"operation": index, "label": feature.get("label", "CDS"),
                    "delta": delta, "message": "This insertion changes an annotated CDS frame by a non-multiple of three."}
                    for feature in touched if feature.get("type") == "CDS")
            current = current[:start - 1] + insertion + current[start - 1:]
            _merge_library_features(annotations, transferred_features)
            recorded_end = start - 1
        elif operation in {"replace", "delete"}:
            if not isinstance(end, int) or end < start or end > len(current):
                raise ValueError("Select a valid range within the current sequence.")
            before = current[start - 1:end]
            if operation == "delete":
                after = ""
            else:
                after = normalize_sequence(value, kind)
                if not after:
                    raise ValueError(f"Design replacement {index} needs sequence letters; use Delete range to remove residues.")
                if kind == "AA" and "*" in after and "*" not in before:
                    raise ValueError("A protein design cannot introduce a stop marker. Review the corresponding DNA CDS instead.")
                transferred_features = _library_features_at(raw.get("source_features"), len(after), start)
            if before == after:
                raise ValueError(f"Design operation {index} does not change the sequence.")
            if len(before) != len(after):
                delta = len(after) - len(before)
                touched = _shift_features(annotations, start, end, len(after),
                                          topology=topology, old_length=len(current))
                if kind == "DNA" and delta % 3:
                    frameshift_warnings.extend({"operation": index, "label": feature.get("label", "CDS"),
                        "delta": delta, "message": "This edit changes an annotated CDS frame by a non-multiple of three."}
                        for feature in touched if feature.get("type") == "CDS")
            current = current[:start - 1] + after + current[end:]
            if operation == "replace":
                _merge_library_features(annotations, transferred_features, replace_exact=True)
            recorded_end = end
        else:
            raise ValueError(f"Design operation {index} must be Replace, Insert or Delete.")
        if len(current.encode("ascii")) > LIMIT:
            raise ValueError("Designed sequence exceeds the 24 MiB input limit.")
        entry = {"type": operation, "start": start, "end": recorded_end,
                 "before": before, "after": after, "value": after, "reason": reason}
        graft = raw.get("cdr_graft")
        if graft is not None:
            if kind != "AA" or operation != "replace":
                raise ValueError("A numbered CDR graft must replace an amino acid range.")
            validate_cdr_graft_snapshot(source_sequence, start, recorded_end, before, after, graft)
            entry["cdr_graft"] = deepcopy(graft)
        if codon_recode is not None:
            entry.update({key: raw[key] for key in (
                "feature_index", "feature_label", "feature_location", "feature_sha256", "host", "host_label",
                "reference_profile_sha256", "reference_source", "reference_population",
                "reference_object_id", "reference_cds_count", "reference_source_sha256",
                "reference_source_url", "method_version", "method", "input_sequence_sha256",
                "protein_sha256", "before_cds", "after_cds", "translation_sha256_before", "translation_sha256_after",
                "scores_before", "scores_after") if key in raw})
            entry.update({key: codon_recode[key] for key in (
                "codon_changes", "changed_codons", "changed_bases", "scores_before",
                "scores_after", "translation_sha256_before", "translation_sha256_after")})
            entry["reference_profile_matches"] = codon_recode["reference_matches"]
        source = raw.get("source")
        if source is not None:
            if not isinstance(source, dict) or not all(isinstance(source.get(key), str) for key in ("id", "label", "source_hash")):
                raise ValueError("A Library insertion needs its source ID, name and SHA-256.")
            entry["source"] = {key: source[key] for key in ("id", "label", "category", "source_hash") if key in source}
        if "source_features" in raw:
            if source is None or not isinstance(raw["source_features"], list):
                raise ValueError("Library part annotations need a verified source reference and feature list.")
            entry["source_features"] = deepcopy(raw["source_features"])
        ledger.append(entry)
    if kind == "DNA":
        _refresh_cds(annotations, current, features, original_sequence)
    current = normalize_sequence(current, kind)
    cds_rows = []
    for feature in annotations:
        coding = feature.get("coding")
        if feature.get("type") != "CDS" or not coding:
            continue
        translation = feature.get("translation")
        mature = []
        if isinstance(translation, str):
            for region in feature.get("mature_regions", []):
                start, end = region.get("start"), region.get("end")
                index = region.get("feature_index")
                if not isinstance(start, int) or not isinstance(end, int) or not isinstance(index, int):
                    continue
                if index < 0 or index >= len(annotations) or start < 1 or end < start or end > len(translation):
                    continue
                mature.append({"label": annotations[index].get("label", "Mature peptide"),
                               "start": start, "end": end, "translation": translation[start - 1:end]})
        cds_rows.append({"label": feature.get("label", "CDS"), "translation": translation,
                         "issue": feature.get("translation_issue"), "mature": mature})
    return {"sequence": current, "features": annotations, "operations": ledger,
            "length": len(current), "gc_percent": (100 * (current.count("G") + current.count("C")) / len(current)
                                                       if kind == "DNA" and current else None),
            "cds": cds_rows,
            "frameshift_warnings": frameshift_warnings,
            "annotation_warnings": annotation_warnings}


def batch_variant_results(base, kind, features, operations, definitions, topology=None):
    kind = kind.strip().upper() if isinstance(kind, str) else ""
    if kind not in {"AA", "DNA"}:
        raise ValueError("Design source must be AA or DNA.")
    baseline = apply(base, kind, features, operations, topology=topology)
    if not isinstance(definitions, str) or len(definitions) > MAX_TEXT:
        raise ValueError(f"Variant definitions must be text no longer than {MAX_TEXT} characters.")
    alphabet = set("ACGT") if kind == "DNA" else set("ACDEFGHIKLMNPQRSTVWYBXZJUO")
    variants = []
    names = set()
    for line_number, line in enumerate(definitions.splitlines(), 1):
        if not line.strip():
            continue
        fields = line.split("|")
        if len(fields) != 2:
            raise ValueError(f"Variant line {line_number} must use: name | mutation, mutation.")
        name = _text(fields[0], "variant name", 120)
        name_key = name.casefold()
        if not name:
            raise ValueError(f"Variant line {line_number} needs a name.")
        if name_key in names:
            raise ValueError(f"Variant name {name!r} appears more than once.")
        names.add(name_key)
        tokens = [token.upper() for token in re.split(r"[,\s]+", fields[1].strip()) if token]
        if not tokens:
            raise ValueError(f"Variant {name!r} needs at least one substitution.")
        seen_positions = set()
        operations_for_variant = []
        for token in tokens:
            match = re.fullmatch(r"([A-Z])([1-9][0-9]*)([A-Z])", token)
            if match is None:
                raise ValueError(f"Variant {name!r} has invalid substitution {token!r}; use one-based notation such as M27I.")
            before, raw_position, after = match.groups()
            if before not in alphabet or after not in alphabet:
                allowed = "A/C/G/T" if kind == "DNA" else "one-letter amino acid symbols"
                raise ValueError(f"Variant {name!r} substitution {token!r} must use {allowed}.")
            position = int(raw_position)
            if position > len(baseline["sequence"]):
                raise ValueError(f"Variant {name!r} position {position} is outside the displayed sequence.")
            if position in seen_positions:
                raise ValueError(f"Variant {name!r} changes position {position} more than once.")
            seen_positions.add(position)
            actual = baseline["sequence"][position - 1]
            if actual != before:
                raise ValueError(
                    f"Variant {name!r} expects {before}{position}, but the displayed sequence has {actual}{position}."
                )
            if before == after:
                raise ValueError(f"Variant {name!r} substitution {token!r} does not change the residue/base.")
            operations_for_variant.append({"type": "replace", "start": position, "end": position,
                "value": after, "reason": f"Variant {name}: {token}"})
        if len(operations) + len(operations_for_variant) > MAX_OPERATIONS:
            raise ValueError(f"Variant {name!r} exceeds the {MAX_OPERATIONS}-operation Design limit.")
        result = apply(baseline["sequence"], kind, baseline["features"],
                       operations_for_variant, topology=topology)
        variant_ledger = [{**row, "coordinate_basis": "displayed sequence after shared Design edits"}
                          for row in result["operations"]]
        result["history_operations"] = [*baseline["operations"], *variant_ledger]
        variants.append({"name": name, "mutations": tokens,
                         "variant_operations": operations_for_variant, "result": result})
    if not variants:
        raise ValueError("Enter at least one named variant.")
    return {"baseline": baseline, "variants": variants}


def history_record(component, base, result, intent, name, candidate, created, validation=None):
    return {"component": component, "label": name, "candidate": candidate,
            "base_dataset": base["dataset"], "base_id": base["id"],
            "base_label": base["label"], "base_candidate": base.get("candidate_label", ""),
            "base_hash": base["hash"], "base_sequence": base["seq"], "kind": base["kind"],
            "intent": intent, "operations": result["operations"], "created": created,
            "library_sources": [row["source"] for row in result["operations"] if row.get("source")],
            "library_insertions": [row["source"] for row in result["operations"]
                                   if row.get("type") == "insert" and row.get("source")],
            "library_replacements": [row["source"] for row in result["operations"]
                                     if row.get("type") == "replace" and row.get("source")],
            "validation": validation or {"cds": result.get("cds", []),
                                         "frameshift_warnings": result.get("frameshift_warnings", []),
                                         "annotation_warnings": result.get("annotation_warnings", [])}}


def _feature_nt(sequence, feature):
    parts = _parts(feature)
    if not parts or any(strand not in (-1, 1, None) or high > len(sequence) for _, high, strand in parts):
        return None
    return "".join(
        str(Seq(sequence[low - 1:high]).reverse_complement() if strand == -1
            else sequence[low - 1:high])
        for low, high, strand in parts
    )


def _append_annotation_note(qualifiers, message):
    notes = qualifiers.get("note", [])
    if not isinstance(notes, list):
        notes = [str(notes)]
    note = "Antibody Insight: " + message
    if note not in notes:
        notes.append(note)
    qualifiers["note"] = notes


def _peptide_cds_owners(features, feature):
    parts = _parts(feature)
    if not parts:
        return []
    owners = []
    for index, coding in enumerate(features):
        coding_rules = coding.get("coding")
        if coding.get("type") != "CDS" or not isinstance(coding_rules, dict):
            continue
        offsets = peptide_offsets(_parts(coding) or [], parts)
        if offsets is not None:
            owners.append((index, coding, offsets))
    return owners


def _verified_peptide_translation(features, feature, dna):
    owners = _peptide_cds_owners(features, feature)
    if len(owners) != 1:
        return None
    _, coding, (start, end) = owners[0]
    coding_rules = coding["coding"]
    frame = coding_rules.get("frame_offset", 0)
    table = coding_rules.get("table", 1)
    nucleotide = _feature_nt(dna, coding)
    if (type(frame) is not int or frame not in (0, 1, 2)
            or type(table) is not int or not 1 <= table <= 33 or nucleotide is None):
        return None
    end += 1
    if (start < frame or end <= start or (start - frame) % 3 or (end - frame) % 3
            or end > len(nucleotide)):
        return None
    try:
        prefix_translation = str(Seq(nucleotide[frame:start]).translate(table=table))
        value = str(Seq(nucleotide[start:end]).translate(table=table))
    except (ValueError, KeyError, TypeError):
        return None
    if "*" in prefix_translation or "*" in value:
        return None
    return value or None


def _refresh_peptide_translation_qualifiers(features, dna, source_features, source_dna):
    peptide_types = {"mat_peptide", "sig_peptide"}
    for index, peptide in enumerate(features):
        if peptide.get("type") not in peptide_types:
            continue
        qualifiers = peptide.get("qualifiers")
        if not isinstance(qualifiers, dict) or "translation" not in qualifiers:
            continue

        source = source_features[index] if index < len(source_features) else None
        source_nt = _feature_nt(source_dna, source) if isinstance(source, dict) else None
        designed_nt = _feature_nt(dna, peptide)
        if source_nt is None or designed_nt is None:
            unchanged = source_dna == dna
        else:
            unchanged = source_nt == designed_nt

        recalculated = _verified_peptide_translation(features, peptide, dna)
        coding_indexes = {owner[0] for owner in _peptide_cds_owners(features, peptide)}
        if isinstance(source, dict):
            coding_indexes.update(owner[0] for owner in _peptide_cds_owners(source_features, source))
        coding_context_changed = False
        for coding_index in coding_indexes:
            source_coding = source_features[coding_index] if coding_index < len(source_features) else None
            designed_coding = features[coding_index] if coding_index < len(features) else None
            if not isinstance(source_coding, dict) or not isinstance(designed_coding, dict):
                coding_context_changed = source_dna != dna
            elif source_coding.get("coding") != designed_coding.get("coding"):
                coding_context_changed = True
            else:
                source_cds_nt = _feature_nt(source_dna, source_coding)
                designed_cds_nt = _feature_nt(dna, designed_coding)
                coding_context_changed = ((source_cds_nt is None or designed_cds_nt is None)
                                          and source_dna != dna)
                coding_context_changed = coding_context_changed or (
                    source_cds_nt is not None and designed_cds_nt is not None
                    and source_cds_nt != designed_cds_nt)
            if coding_context_changed:
                break
        if recalculated is not None:
            qualifiers["translation"] = [recalculated]
            peptide.pop("translation_issue", None)
        elif not unchanged or coding_context_changed:
            qualifiers.pop("translation", None)
            issue = "Peptide feature translation could not be verified after editing."
            peptide["translation_issue"] = issue
            _append_annotation_note(qualifiers, issue)


def genbank_bytes(base, result, label, intent):
    """Serialize a verified DNA Design as a loss-aware standard GenBank record."""
    if not isinstance(base, dict) or base.get("kind") != "DNA":
        raise ValueError("GenBank export requires a DNA Design source.")
    if not isinstance(result, dict) or not isinstance(result.get("sequence"), str):
        raise ValueError("The designed DNA sequence is unavailable.")
    sequence = normalize_sequence(result["sequence"], "DNA")
    source_sequence = normalize_sequence(base.get("seq"), "DNA")
    topology = base.get("topology")
    if topology not in {"linear", "circular"}:
        raise ValueError("The source topology is unknown. No GenBank topology will be inferred; use FASTA export instead.")
    label = re.sub(r"\s+", " ", _text(label, "component name", 200))
    intent = re.sub(r"\s+", " ", _text(intent, "intent", 20_000))
    if not label or not intent:
        raise ValueError("Enter a component name and design intent before GenBank export.")
    source_hash = base.get("hash")
    if not isinstance(source_hash, str) or not re.fullmatch(r"[0-9a-fA-F]{64}", source_hash):
        raise ValueError("The Design source SHA-256 is unavailable.")
    operations = result.get("operations")
    if not isinstance(operations, list):
        raise ValueError("The Design change record is unavailable.")
    expected_length = len(source_sequence) + sum(
        len(str(row.get("after", ""))) - len(str(row.get("before", "")))
        for row in operations if isinstance(row, dict)
    )
    if expected_length != len(sequence):
        raise ValueError("The designed length does not match its recorded operations.")

    source_features = base.get("features", [])
    features = result.get("features", [])
    if not isinstance(source_features, list) or not isinstance(features, list):
        raise ValueError("The source annotations are invalid.")
    record_features = []
    for index, feature in enumerate(features):
        if not isinstance(feature, dict):
            raise ValueError(f"Feature {index + 1} is invalid.")
        source_location = feature.get("location")
        if isinstance(source_location, str) and any(marker in source_location for marker in "<>"):
            raise ValueError(
                f"Feature {feature.get('label', index + 1)!r} has an uncertain boundary. "
                "Use FASTA export rather than converting it to an exact coordinate."
            )
        parts = _parts(feature)
        if not parts:
            feature_label = str(feature.get("label") or feature.get("type") or index + 1)
            raise ValueError(f"Feature {feature_label!r} has no exact exportable coordinates. Use FASTA export to avoid losing annotation.")
        if any(high > len(sequence) for _, high, _ in parts):
            raise ValueError(f"Feature {feature.get('label', index + 1)!r} lies outside the designed DNA sequence.")
        locations = [FeatureLocation(low - 1, high, strand=strand) for low, high, strand in parts]
        operator = "join" if feature.get("ordered", True) else "order"
        location = locations[0] if len(locations) == 1 else CompoundLocation(locations, operator=operator)

        raw_qualifiers = feature.get("qualifiers") or {}
        if not isinstance(raw_qualifiers, dict):
            raise ValueError(f"Feature {feature.get('label', index + 1)!r} has invalid qualifiers.")
        qualifiers = {
            str(key): [str(value) for value in values] if isinstance(values, (list, tuple)) else [str(values)]
            for key, values in raw_qualifiers.items()
        }
        direction = feature.get("snapgene_direction")
        if isinstance(direction, str) and direction in {"forward", "reverse", "both", "unspecified"}:
            qualifiers["snapgene_direction"] = [direction]
            if direction in {"both", "unspecified"}:
                _append_annotation_note(
                    qualifiers,
                    f"Source SnapGene direction is {direction}; GenBank location syntax cannot express that state exactly."
                )

        original = source_features[index] if index < len(source_features) else None
        source_nt = _feature_nt(source_sequence, original) if isinstance(original, dict) else None
        designed_nt = _feature_nt(sequence, feature)
        unchanged = source_nt is not None and source_nt == designed_nt
        if feature.get("type") == "CDS":
            current_translation = feature.get("translation")
            if isinstance(current_translation, str) and not feature.get("translation_issue"):
                qualifiers["translation"] = [current_translation]
            elif feature.get("translation_issue"):
                qualifiers.pop("translation", None)
                _append_annotation_note(qualifiers, str(feature["translation_issue"]))
            elif qualifiers.get("translation") and not unchanged:
                qualifiers.pop("translation", None)
                _append_annotation_note(
                    qualifiers, "Design edits changed this CDS; its translation could not be verified."
                )
        elif qualifiers.get("translation") and not unchanged:
            recalculated = (_verified_peptide_translation(features, feature, sequence)
                            if feature.get("type") in {"mat_peptide", "sig_peptide"} else None)
            if recalculated is not None:
                qualifiers["translation"] = [recalculated]
            else:
                qualifiers.pop("translation", None)
                _append_annotation_note(
                    qualifiers, "This feature translation could not be verified after editing."
                )

        record_features.append(SeqFeature(location, type=str(feature.get("type") or "misc_feature"),
                                          qualifiers=qualifiers))

    identifier = "AI_" + re.sub(r"[^A-Za-z0-9._-]+", "_", label).strip("._-")
    identifier = identifier[:16] if identifier.strip("._-") else "AI_Design"
    record = SeqRecord(Seq(sequence), id=identifier, name=identifier, description=label)
    record.annotations["molecule_type"] = "DNA"
    record.annotations["topology"] = topology
    record.annotations["comment"] = "\n".join((
        "Antibody Insight Design export.",
        "Base component: " + str(base.get("label", "")),
        "Base source SHA-256: " + source_hash.lower(),
        "Design operations: " + str(len(operations)),
        "Design intent: " + intent,
    ))
    record.features = record_features
    output = io.StringIO()
    SeqIO.write(record, output, "genbank")
    return output.getvalue().encode("utf-8")
