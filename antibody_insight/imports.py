"""Read local sequence records without inferring molecular identity or pairing."""
import csv
import hashlib
import io
import math
import re
import warnings
import zipfile

from Bio import SeqIO
from Bio.Data.CodonTable import TranslationError
from Bio.Seq import complement
from Bio.SeqFeature import AfterPosition, BeforePosition, ExactPosition
from Bio.SeqIO import SnapGeneIO
from Bio.SeqRecord import SeqRecord
from defusedxml.minidom import parseString
from openpyxl import Workbook, load_workbook
from openpyxl.comments import Comment
from openpyxl.styles import Font

LIMIT = 24 * 1024 * 1024
MAX_WORKBOOK_ROWS = 20_000
MAX_WORKBOOK_COLUMNS = 64
ALPHABETS = {"DNA": set("ACGTRYSWKMBDHVN"), "AA": set("ACDEFGHIKLMNPQRSTVWYBXZJUO*")}
SEQ_COLUMNS = ("candidate", "component", "kind", "sequence")
OBS_COLUMNS = ("candidate", "metric", "value", "unit", "kind", "sample", "conditions", "source", "event_time")
MEASUREMENT_COLUMNS = OBS_COLUMNS + ("replicate_set", "statistic", "error_type", "error", "n")
STRUCTURE_COLUMNS = ("metric","value","unit","region","conditions","source")
POSITION_METRIC_COLUMNS = ("position","symbol","metric","value","unit","conditions","source")
STRUCTURE_POSITION_METRIC_COLUMNS = ("chain","residue_number","insertion_code","symbol","metric","value","unit","conditions","source")


def template_workbook(kind):
    """Create a blank, single-sheet workbook using the exact supported import headings."""
    templates = {
        "sequence": ("Sequence import", SEQ_COLUMNS, {
            "candidate": "Candidate name shared by this candidate's sequence and measurement rows.",
            "component": "Sequence part, such as Heavy chain or Light chain.",
            "kind": "Use DNA or AA. FASTA-like text is not auto-detected in this template.",
            "sequence": "Sequence letters only. Use annotated .dna or DNA/protein GenBank for feature coordinates.",
        }),
        "measurement": ("Measurement import", MEASUREMENT_COLUMNS, {
            "candidate": "Must match a candidate name in the Project.",
            "metric": "Reported measurement name.",
            "value": "Leave blank when missing; zero is a recorded numeric value.",
            "unit": "Reported unit, for example mg/L or %.",
            "kind": "Use Measured, Computed, Reference measured, or Reference computed.",
            "sample": "Original sample or candidate identifier when reported.",
            "conditions": "Leave blank when the source does not report conditions.",
            "source": "Publication, dataset, or instrument source.",
            "event_time": "Optional ISO-8601 timestamp with a UTC offset.",
            "replicate_set": "Optional source replicate-group label.",
            "statistic": "Use Individual, Mean, or Reported; use Reported when the statistic is unstated.",
            "error_type": "Use SD or SEM only when the source defines the error.",
            "error": "Leave blank when no error is reported.",
            "n": "Leave blank when the sample count is not reported.",
        }),
    }
    if kind not in templates:
        raise ValueError("Choose the sequence or measurement import template.")
    title, columns, guidance = templates[kind]
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = title
    sheet.append(columns)
    sheet.freeze_panes = "A2"
    for index, name in enumerate(columns, 1):
        cell = sheet.cell(1, index)
        cell.font = Font(bold=True)
        cell.comment = Comment(guidance[name], "Antibody Insight")
        sheet.column_dimensions[cell.column_letter].width = min(34, max(14, len(name) + 3))
    output = io.BytesIO()
    workbook.save(output)
    workbook.close()
    return output.getvalue()


def sequence(value, kind):
    seq = "".join(value.split()).upper()
    if kind not in ALPHABETS or not seq or set(seq) - ALPHABETS[kind]:
        raise ValueError(f"Invalid {kind} sequence.")
    return seq


def record(candidate, component, kind, seq, features=None, topology=None):
    if not candidate.strip() or not component.strip():
        raise ValueError("Candidate key and component label are required.")
    return dict(candidate=candidate.strip(), component=component.strip(), kind=kind,
                sequence=sequence(seq, kind), features=features or [], topology=topology)


def _fasta_identity(header, seq, kind):
    """Keep FASTA's reported header while grouping only explicit candidate/chain names."""
    header = header.strip() or "Imported"
    candidate, chain_hint = header, ""
    if "|" in header:
        left, right = header.split("|", 1)
        if left.strip() and right.strip():
            candidate, chain_hint = left.strip(), right.strip()
    else:
        suffix = re.fullmatch(
            r"(.+?)[_\-\s]+(heavy(?:\s*chain)?|light(?:\s*chain)?|hc|lc|vh|vl|kappa|lambda|h|l)",
            header, flags=re.IGNORECASE,
        )
        if suffix:
            candidate, chain_hint = suffix.group(1).strip(), suffix.group(2).strip()

    role = None
    hint = chain_hint.casefold()
    if hint in {"heavy", "heavy chain", "hc", "vh", "h"} or re.search(r"\b(heavy|hc|vh)\b", header, re.I):
        role = "H"
    elif hint in {"light", "light chain", "lc", "vl", "kappa", "lambda", "l"} or re.search(
            r"\b(light|lc|vl|kappa|lambda)\b", header, re.I):
        role = "L"
    elif kind == "AA" and len(seq) >= 70:
        # Match Web's optional chain inference through the same local numbering engine.
        try:
            from . import numbering
            domains = numbering.domains(seq, "imgt")["domains"]
            if domains and domains[0]["chain"] == "H":
                role = "H"
            elif domains and domains[0]["chain"] in {"K", "L"}:
                role = "L"
        except (ValueError, RuntimeError):
            pass

    label = chain_hint or ("Heavy chain" if role == "H" else "Light chain" if role == "L" else header[:28])
    return candidate, label


def _fasta_kind(seq, header):
    """Apply the Web importer's conservative length/header rule for unambiguous DNA."""
    clean = "".join(seq.split()).upper()
    dna_header = re.search(r"\b(dna|cdna|rna|nucleotide|plasmid|construct)\b", header, re.I)
    if dna_header and set(clean) <= ALPHABETS["DNA"]:
        return "DNA"
    if set(clean) <= set("ACGTUN") and (len(clean) >= 12 or "U" in clean):
        return "DNA"
    if clean and set(clean) <= set("ACGTN") and not re.search(r"\b(aa|protein|peptide)\b", header, re.I):
        raise ValueError("FASTA sequence type is ambiguous; choose Protein (AA) or DNA.")
    if set(clean) <= ALPHABETS["AA"]:
        return "AA"
    if set(clean) <= ALPHABETS["DNA"] and len(clean) >= 12:
        raise ValueError("Ambiguous nucleotide symbols need an explicit DNA FASTA type.")
    raise ValueError("FASTA sequence type is ambiguous; choose Protein (AA) or DNA.")


def rows(data, extension):
    if extension == ".xlsx":
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if sum(info.file_size for info in archive.infolist()) > LIMIT:
                raise ValueError("Workbook exceeds the expanded size limit.")
            if len(archive.infolist()) > 1000:
                raise ValueError("Too many workbook parts.")
        workbook = load_workbook(io.BytesIO(data), read_only=True, data_only=False, keep_links=False)
        try:
            if len(workbook.worksheets) != 1:
                raise ValueError("Use a single worksheet matching the template.")
            sheet = workbook.worksheets[0]
            sheet.reset_dimensions()
            for row in sheet.rows:
                if any(cell.data_type in {"f", "e"} for cell in row):
                    raise ValueError("Replace formulas and spreadsheet errors with explicit values.")
                yield ["" if cell.value is None else str(cell.value).strip() for cell in row]
        finally:
            workbook.close()
    else:
        yield from csv.reader(io.StringIO(data.decode("utf-8-sig")), delimiter="\t" if extension == ".tsv" else ",")


def workbook_sheet_names(data):
    """List worksheet names after applying the importer's archive limits."""
    if len(data) > LIMIT:
        raise ValueError("Workbook exceeds 24 MiB.")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        if sum(info.file_size for info in archive.infolist()) > LIMIT:
            raise ValueError("Workbook exceeds the expanded size limit.")
        if len(archive.infolist()) > 1000:
            raise ValueError("Too many workbook parts.")
    workbook = load_workbook(io.BytesIO(data), read_only=True, data_only=False, keep_links=False)
    try:
        return list(workbook.sheetnames)
    finally:
        workbook.close()


def workbook_rows(data, sheet_name, limit=None):
    """Read bounded, explicit cell values from one worksheet without evaluating formulas."""
    if len(data) > LIMIT:
        raise ValueError("Workbook exceeds 24 MiB.")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        if sum(info.file_size for info in archive.infolist()) > LIMIT:
            raise ValueError("Workbook exceeds the expanded size limit.")
        if len(archive.infolist()) > 1000:
            raise ValueError("Too many workbook parts.")
    workbook = load_workbook(io.BytesIO(data), read_only=True, data_only=False, keep_links=False)
    try:
        if sheet_name not in workbook.sheetnames:
            raise ValueError("Choose a worksheet from the selected workbook.")
        sheet = workbook[sheet_name]
        sheet.reset_dimensions()
        for number, cells in enumerate(sheet.iter_rows(max_col=MAX_WORKBOOK_COLUMNS + 1), 1):
            if number > MAX_WORKBOOK_ROWS:
                raise ValueError(f"Worksheet exceeds {MAX_WORKBOOK_ROWS} rows.")
            if limit is not None and number > limit:
                break
            if cells[MAX_WORKBOOK_COLUMNS].value is not None:
                raise ValueError(f"Worksheet exceeds {MAX_WORKBOOK_COLUMNS} columns.")
            if any(cell.data_type in {"f", "e"} for cell in cells):
                raise ValueError(f"Row {number}: replace formulas and spreadsheet errors with explicit values.")
            yield number, ["" if cell.value is None else str(cell.value).strip()
                           for cell in cells[:MAX_WORKBOOK_COLUMNS]]
    finally:
        workbook.close()


def workbook_sample(data, sheet_name, limit=20):
    """Return a small, numbered sample for the user's review and local column mapping."""
    if type(limit) is not int or not 1 <= limit <= 20:
        raise ValueError("Workbook sample size is outside the supported range.")
    sample = []
    for number, values in workbook_rows(data, sheet_name, max(limit, 20)):
        if any(values):
            sample.append({"row": number, "cells": [value[:160] for value in values]})
            if len(sample) == limit:
                break
    if not sample:
        raise ValueError("The selected worksheet is empty.")
    width = max((index + 1 for row in sample for index, value in enumerate(row["cells"]) if value), default=0)
    for row in sample:
        row["cells"] = row["cells"][:width]
    return sample


def _workbook_headers(values):
    headers = [value.strip() or f"Column {index + 1}" for index, value in enumerate(values)]
    while headers and headers[-1].startswith("Column ") and not values[len(headers) - 1]:
        headers.pop()
    if not headers or not any(value.strip() for value in values):
        raise ValueError("Choose a non-empty header row.")
    if len(set(headers)) != len(headers):
        raise ValueError("The selected header row has duplicate headings; rename them in Excel first.")
    return headers


def mapped_workbook(data, filename, sha, sheet_name, header_row, mode, columns,
                    kind_default="", statistic_default=""):
    """Map source columns into existing validated Project records without creating values."""
    if mode not in {"sequence", "observation"}:
        raise ValueError("Choose sequence or measurement data.")
    if type(header_row) is not int or not 1 <= header_row <= 20:
        raise ValueError("The selected header row is outside the reviewed workbook sample.")
    if not isinstance(columns, dict):
        raise ValueError("Review the proposed column mapping.")
    targets = set(SEQ_COLUMNS if mode == "sequence" else MEASUREMENT_COLUMNS)
    if set(columns) - targets or any(value is not None and not isinstance(value, str) for value in columns.values()):
        raise ValueError("The proposed column mapping contains unsupported fields.")

    source_rows = workbook_rows(data, sheet_name)
    try:
        header_values = None
        for number, values in source_rows:
            if number == header_row:
                header_values = values
                break
        if header_values is None:
            raise ValueError("The selected header row is not present in this worksheet.")
        headers = _workbook_headers(header_values)
        if any(name not in headers for name in columns.values() if name):
            raise ValueError("A mapped source heading is no longer present. Suggest the mapping again.")
        required = {"candidate", "component", "sequence"} if mode == "sequence" else {
            "candidate", "metric", "value", "unit", "source"
        }
        if required - {key for key, value in columns.items() if value}:
            raise ValueError("Map every required field: " + ", ".join(sorted(required - {
                key for key, value in columns.items() if value
            })) + ".")
        if not columns.get("kind") and not kind_default:
            raise ValueError("Choose a molecule type or measurement kind explicitly.")
        if mode == "sequence" and kind_default not in {"", "DNA", "AA"}:
            raise ValueError("Choose DNA or AA for sequence rows.")
        if mode == "observation" and kind_default not in {
            "", "Measured", "Computed", "Reference measured", "Reference computed"
        }:
            raise ValueError("Choose a supported measurement kind.")
        extra_keys = set(MEASUREMENT_COLUMNS[9:])
        has_measurement_details = bool(extra_keys.intersection(key for key, value in columns.items() if value)
                                       or statistic_default)
        if has_measurement_details and not columns.get("statistic") and statistic_default not in {
            "Individual", "Mean", "Reported"
        }:
            raise ValueError("Choose a record statistic explicitly when mapping measurement details.")

        records = []
        for number, values in source_rows:
            if number <= header_row or not any(values):
                continue
            row = {field: values[headers.index(source)].strip() if source else ""
                   for field, source in columns.items()}
            if mode == "sequence":
                kind = row.get("kind") or kind_default
                item = record(row.get("candidate", ""), row.get("component", ""), kind.upper(),
                              row.get("sequence", ""))
            else:
                kind = row.get("kind") or kind_default
                normalized = dict(candidate=row.get("candidate", ""), metric=row.get("metric", ""),
                                  value=row.get("value", ""), unit=row.get("unit", ""), kind=kind,
                                  sample=row.get("sample", ""), conditions=row.get("conditions", ""),
                                  source=row.get("source", ""), event_time=row.get("event_time", ""))
                if has_measurement_details:
                    normalized.update(replicate_set=row.get("replicate_set", ""),
                                      statistic=row.get("statistic") or statistic_default,
                                      error_type=row.get("error_type", ""), error=row.get("error", ""),
                                      n=row.get("n", ""))
                item = observation(normalized)
            item["row_no"] = number
            records.append(item)
        if not records:
            raise ValueError("No data records were found below the selected header row.")
    except ValueError as error:
        raise ValueError(f"{sheet_name}: {error}") from error
    finally:
        source_rows.close()
    return dict(mode=mode, records=records, filename=filename, sha=sha, raw=data)


def observation(row):
    from datetime import datetime
    value = float(row["value"]) if row["value"] else None
    if value is not None and not math.isfinite(value):
        raise ValueError("Observation values must be finite or blank.")
    kind = row["kind"]
    if kind not in {"Measured", "Computed", "Reference measured", "Reference computed"}:
        raise ValueError("Specify the observation kind from the template.")
    if not all(row[k] for k in ("candidate", "metric", "unit", "source")):
        raise ValueError("Candidate, metric, unit and source are required.")
    statistic = row.get("statistic","Individual")
    if statistic == "Individual" and kind in {"Measured", "Reference measured"} and not row["sample"]:
        raise ValueError("A measured record requires its original sample.")
    if row["event_time"] and datetime.fromisoformat(row["event_time"]).utcoffset() is None:
        raise ValueError("Include a time zone or leave the event time blank.")
    if "statistic" not in row:
        return dict(row, value=value)
    if statistic not in {"Individual", "Mean", "Reported"} or kind not in {
        "Measured", "Reference measured", "Reference computed"
    }:
        raise ValueError("Use Individual, Mean or Reported for measured or referenced results.")
    if statistic == "Individual" and any(row[k] for k in ("error_type","error","n")):
        raise ValueError("An individual reading cannot carry summary statistics.")
    if statistic in {"Mean", "Reported"} and value is None:
        raise ValueError("A reported value needs a numeric value.")
    error_type = row["error_type"]
    error = float(row["error"]) if row["error"] else None
    if error_type not in {"","SD","SEM"} or bool(error_type) != (error is not None):
        raise ValueError("Supply an error together with its SD or SEM definition.")
    if error is not None and (not math.isfinite(error) or error < 0):
        raise ValueError("Error must be finite and nonnegative.")
    n = row["n"]
    if n and (not n.isascii() or not n.isdecimal() or not 1 <= int(n) <= 2**53-1):
        raise ValueError("Measurement count must be a positive whole number.")
    return dict(row,value=value,error=error,n=int(n) if n else None)


def structural_value(row):
    if not all(row[k] for k in STRUCTURE_COLUMNS):
        raise ValueError("Every structure metric field is required.")
    value=float(row["value"])
    if not math.isfinite(value):
        raise ValueError("Structure metrics must be finite.")
    return dict(row,value=value)


def positional_value(row):
    position=row["position"]
    if not position.isascii() or not position.isdecimal() or int(position)<1:
        raise ValueError("Position must be a positive 1-based integer.")
    symbol=row["symbol"].upper()
    if len(symbol)!=1 or not symbol.isascii() or not symbol.isalpha():
        raise ValueError("Supply the expected single DNA base or amino-acid symbol.")
    if not all(row[k] for k in ("metric","unit","conditions","source")):
        raise ValueError("Metric, unit, conditions and source are required; use 'Unknown' when unreported.")
    value=float(row["value"]) if row["value"] else None
    if value is not None and not math.isfinite(value):
        raise ValueError("Position metric values must be finite or blank.")
    return dict(position=int(position),symbol=symbol,metric=row["metric"],value=value,
                unit=row["unit"],conditions=row["conditions"],source=row["source"])


def structure_positional_value(row):
    chain=row["chain"].strip()
    if chain in {".","?"}:
        chain=" "
    if not chain:
        raise ValueError("Supply the structure's author chain; use '.' for a blank chain ID.")
    number=row["residue_number"]
    if not number.isascii() or not (number.isdecimal() or number.startswith("-") and number[1:].isdecimal()):
        raise ValueError("Author residue number must be a signed whole number.")
    insertion=row["insertion_code"]
    if insertion in {".","?"}:
        insertion=""
    if len(insertion)>1 or insertion and (not insertion.isascii() or not insertion.isalnum()):
        raise ValueError("Insertion code must be one ASCII letter or digit; use '.' when absent.")
    symbol=row["symbol"].upper()
    if len(symbol)!=1 or not symbol.isascii() or not symbol.isalpha():
        raise ValueError("Supply the expected single amino-acid symbol.")
    if not all(row[k] for k in ("metric","unit","conditions","source")):
        raise ValueError("Metric, unit, conditions and source are required; use 'Unknown' when unreported.")
    value=float(row["value"]) if row["value"] else None
    if value is not None and not math.isfinite(value):
        raise ValueError("Structure position metric values must be finite or blank.")
    return dict(chain=chain,residue_number=int(number),insertion_code=insertion,symbol=symbol,
                metric=row["metric"],value=value,unit=row["unit"],conditions=row["conditions"],source=row["source"])


def structured(data, ext):
    iterator = rows(data, ext)
    try:
        header = tuple(next(iterator, []))
        if header not in (SEQ_COLUMNS, OBS_COLUMNS, MEASUREMENT_COLUMNS, STRUCTURE_COLUMNS,
                          POSITION_METRIC_COLUMNS, STRUCTURE_POSITION_METRIC_COLUMNS):
            raise ValueError("Column headings must match a supported template.")
        mode = {SEQ_COLUMNS:"sequence",STRUCTURE_COLUMNS:"structure_metrics",
                POSITION_METRIC_COLUMNS:"position_metrics",
                STRUCTURE_POSITION_METRIC_COLUMNS:"structure_position_metrics"}.get(header,"observation")
        records = []
        seen_positions=set()
        for number, cells in enumerate(iterator, 2):
            if not any(cells):
                continue
            if len(cells) != len(header):
                raise ValueError(f"Row {number}: wrong column count.")
            row = dict(zip(header, (v.strip() for v in cells)))
            try:
                if mode=="sequence":
                    item=record(row["candidate"],row["component"],row["kind"],row["sequence"])
                elif mode=="structure_metrics":
                    item=structural_value(row)
                elif mode=="position_metrics":
                    item=positional_value(row)
                    identity=tuple(item[k] for k in ("position","metric","unit","conditions","source"))
                    if identity in seen_positions:
                        raise ValueError("Duplicate position and metric series row.")
                    seen_positions.add(identity)
                    item["row_no"]=number
                elif mode=="structure_position_metrics":
                    item=structure_positional_value(row)
                    identity=tuple(item[k] for k in ("chain","residue_number","insertion_code","metric","unit","conditions","source"))
                    if identity in seen_positions:
                        raise ValueError("Duplicate structure position and metric series row.")
                    seen_positions.add(identity)
                    item["row_no"]=number
                else:
                    item=observation(row)
                records.append(item)
            except ValueError as error:
                raise ValueError(f"Row {number}: {error}") from error
        return mode, records
    finally:
        iterator.close()


def codon_positions(feature, residue):
    """Three 1-based source bases in coding order; the terminal stop has its own slot."""
    coding = feature.get("coding")
    if not coding or type(residue) is not int or not 1 <= residue <= last_codon(feature):
        return []
    offset = coding["frame_offset"] + 3 * (residue - 1)
    positions = []
    for start, end, strand in feature["parts"]:
        length = end - start + 1
        if offset >= length:
            offset -= length
            continue
        for i in range(offset, min(length, offset + 3 - len(positions))):
            positions.append(start + i if strand == 1 else end - i)
        if len(positions) == 3:
            return positions
        offset = 0
    return []


def residue_at(feature, dna_position):
    coding = feature.get("coding")
    if not coding or type(dna_position) is not int:
        return None
    before = 0
    for start, end, strand in feature["parts"]:
        if start <= dna_position <= end:
            offset = before + (dna_position-start if strand == 1 else end-dna_position) - coding["frame_offset"]
            number = offset // 3 + 1
            return number if 1 <= number <= last_codon(feature) else None
        before += end-start+1
    return None


def last_codon(feature):
    return len(feature["translation"]) + int(feature["coding"].get("terminal_stop", True))


def coding_context(component, feature_index, position, residue=None):
    features = component["features"]
    if type(feature_index) is not int or not 0 <= feature_index < len(features):
        raise ValueError("Select a CDS annotation.")
    feature = features[feature_index]
    if not feature.get("coding"):
        raise ValueError("No verified codon correspondence for this annotation.")
    last = last_codon(feature)
    selected = residue_at(feature, position) if residue is None else residue
    if residue is not None and (type(residue) is not int or not 1 <= residue <= last):
        raise ValueError("Position outside this CDS.")
    start = max(1, min((selected or 1)-8, last-16))
    rows = []
    for n in range(start, min(start+17, last+1)):
        bases = codon_positions(feature, n)
        codon = "".join(component["seq"][b-1] for b in bases)
        if feature["parts"][0][2] == -1:
            codon = complement(codon)
        aa = feature["translation"][n-1] if n <= len(feature["translation"]) else "*"
        rows.append(dict(index=n, aa=aa, codon=codon, bases=bases))
    return dict(selected=selected, rows=rows, last=last)


def coding_range_context(component, feature_index, start, end, active_position=None):
    """Map an inclusive source-DNA range to only its annotated coding codons."""
    features = component.get("features", [])
    if type(feature_index) is not int or not 0 <= feature_index < len(features):
        raise ValueError("Select a CDS annotation.")
    feature = features[feature_index]
    if component.get("kind") != "DNA" or not feature.get("coding"):
        raise ValueError("No verified codon correspondence for this annotation.")
    sequence_length = len(component.get("seq", ""))
    if (type(start) is not int or type(end) is not int or start < 1 or end < start
            or end > sequence_length):
        raise ValueError("Select a valid DNA range.")

    frame = feature["coding"]["frame_offset"]
    last = last_codon(feature)
    selected_codons = set()
    offset_before_part = 0
    for part_start, part_end, strand in feature["parts"]:
        low = max(start, part_start)
        high = min(end, part_end)
        if low <= high:
            if strand == 1:
                first_offset = offset_before_part + low - part_start
                last_offset = offset_before_part + high - part_start
            else:
                first_offset = offset_before_part + part_end - high
                last_offset = offset_before_part + part_end - low
            first_residue = (first_offset - frame) // 3 + 1
            last_residue = (last_offset - frame) // 3 + 1
            selected_codons.update(range(max(1, first_residue), min(last, last_residue) + 1))
        offset_before_part += part_end - part_start + 1

    rows = []
    mapped_bases = set()
    translated_residues = []
    for index in sorted(selected_codons):
        bases = codon_positions(feature, index)
        selected_bases = [position for position in bases if start <= position <= end]
        mapped_bases.update(selected_bases)
        amino_acid = feature["translation"][index - 1] if index <= len(feature["translation"]) else "*"
        if amino_acid != "*":
            translated_residues.append(index)
        codon = "".join(component["seq"][position - 1] for position in bases)
        if feature["parts"][0][2] == -1:
            codon = complement(codon)
        rows.append(dict(index=index, aa=amino_acid, codon=codon, bases=bases,
                         selected_bases=selected_bases))

    active = residue_at(feature, active_position) if type(active_position) is int else None
    return dict(start=start, end=end, rows=rows, residues=translated_residues,
                active_residue=active,
                outside_translated_codon_bases=end - start + 1 - len(mapped_bases))


def read_feature(f, item, kind=None):
    label = next((f.qualifiers[k][0] for k in ("label", "gene", "product") if f.qualifiers.get(k)), f.type)
    feat = dict(label=label, type=f.type, location=str(f.location), parts=[], translation=None, coding=None)
    direction = getattr(f, "snapgene_direction", None)
    if direction not in {"forward", "reverse", "both", "unspecified"}:
        values = f.qualifiers.get("snapgene_direction", [])
        direction = values[0] if len(values) == 1 else None
    if f.qualifiers:
        feat["qualifiers"] = {
            str(key): [str(value) for value in values] if isinstance(values, (list, tuple)) else [str(values)]
            for key, values in f.qualifiers.items() if key != "snapgene_direction"
        }
        if not feat["qualifiers"]:
            feat.pop("qualifiers")
    if direction in {"forward", "reverse", "both", "unspecified"}:
        feat["snapgene_direction"] = direction
    if f.location is None:
        return feat
    partial_cds_start = False
    partial_cds_end = False
    for n,p in enumerate(f.location.parts):
        exact = type(p.start) is ExactPosition and type(p.end) is ExactPosition
        partial_start = (f.type == "CDS" and n == 0 and
                         ((p.strand == 1 and type(p.start) is BeforePosition)
                          or (p.strand == -1 and type(p.end) is AfterPosition)))
        partial_end = (f.type == "CDS" and n == len(f.location.parts)-1 and
                       ((p.strand == 1 and type(p.end) is AfterPosition)
                        or (p.strand == -1 and type(p.start) is BeforePosition)))
        known_prefix = (f.type == "mat_peptide" and n == len(f.location.parts)-1
                        and ((p.strand == 1 and type(p.start) is ExactPosition and type(p.end) is AfterPosition)
                             or (p.strand == -1 and type(p.start) is BeforePosition and type(p.end) is ExactPosition)))
        if (p.ref or p.ref_db or not (exact or known_prefix or partial_start or partial_end)
                or not 0 <= int(p.start) < int(p.end) <= len(item)):
            return feat
        partial_cds_start = partial_cds_start or partial_start
        partial_cds_end = partial_cds_end or partial_end
        if known_prefix:
            feat["open_peptide_end"] = True
    directional_strand = {"forward": 1, "reverse": -1}.get(direction)
    feat["parts"] = [[int(p.start)+1, int(p.end),
                       directional_strand if direction in {"forward", "reverse"}
                       else None if direction in {"both", "unspecified"} else p.strand]
                      for p in f.location.parts]
    if f.type == "mat_peptide" or len(f.location.parts) > 1:
        feat["ordered"] = getattr(f.location, "operator", "join") == "join"
    if f.type != "CDS" or kind == "AA":
        return feat
    intervals = sorted((start,end) for start,end,_ in feat["parts"])
    if (direction in {"both", "unspecified"}
            or getattr(f.location, "operator", "join") != "join" or f.location.strand not in (-1,1)
            or any(end >= next_start for (_,end),(next_start,_) in zip(intervals, intervals[1:]))
            or {"transl_except","exception","pseudo","pseudogene","ribosomal_slippage","trans_splicing","artificial_location"} & f.qualifiers.keys()):
        return feat
    try:
        frame = int(f.qualifiers.get("codon_start", ["1"])[0])-1
        table = int(f.qualifiers.get("transl_table", ["1"])[0])
        if any(len(f.qualifiers.get(k,[None])) != 1 for k in ("codon_start","transl_table","translation")):
            raise ValueError("Conflicting CDS qualifiers.")
        coding = dict(frame_offset=frame, table=table)
        if partial_cds_start:
            source = f.qualifiers.get("translation", [""])[0]
            protein_ids = f.qualifiers.get("protein_id", [])
            if not source or len(protein_ids) != 1 or not 0 <= frame <= 2:
                raise ValueError("A partial 5′ CDS requires one protein_id and a source translation.")
            extracted = f.extract(item.seq)[frame:]
            coding_length = len(source)*3
            extra = len(extracted)-coding_length
            terminal_stop = False
            if extra == 3:
                if str(extracted[coding_length:].translate(table=table)) != "*":
                    raise ValueError("A partial 5′ CDS has an unverified terminal codon.")
                terminal_stop = True
            elif extra not in (0, 1, 2):
                raise ValueError("A partial 5′ CDS does not match its source translation length.")
            protein = str(extracted[:coding_length].translate(table=table))
            if "*" in protein or protein != source:
                raise ValueError("Source translation differs from the calculated partial CDS.")
            coding.update(partial_start=True, terminal_stop=terminal_stop, protein_id=protein_ids[0])
        else:
            try:
                protein = str(f.translate(item.seq, cds=True))
            except TranslationError:
                # A deposited V segment may end inside a codon, without a termination codon.
                source = f.qualifiers.get("translation", [""])[0]
                if not source or not f.qualifiers.get("protein_id") or not 0 <= frame <= 2:
                    raise
                extracted = f.extract(item.seq)[frame:]
                coding_length = len(source)*3
                if not 0 <= len(extracted)-coding_length <= 2:
                    raise
                protein = str(extracted[:coding_length].translate(table=table))
                if "*" in protein or protein != source:
                    raise
                coding.update(terminal_stop=False, protein_id=f.qualifiers["protein_id"][0])
        if partial_cds_end:
            coding["partial_end"] = True
        source_translation = f.qualifiers.get("translation", [protein])[0]
        verified_terminal_stop = coding.get("terminal_stop", True)
        if source_translation != protein and not (
                verified_terminal_stop and source_translation == protein + "*"):
            raise ValueError("Source translation differs from the calculated CDS.")
        feat.update(translation=protein, coding=coding)
    except (ValueError, IndexError, TypeError, KeyError, TranslationError) as exc:
        feat["translation_issue"] = str(exc)
    return feat


def peptide_offsets(cds_parts, peptide_parts):
    """Inclusive zero-based offsets on the spliced CDS, in translation order."""
    if not peptide_parts:
        return None
    segments = []
    offset = 0
    for low, high, strand in cds_parts:
        segments.append((low, high, strand, offset))
        offset += high-low+1
    first = previous = None
    for left, right, strand in peptide_parts:
        hits = [(low,high,offset) for low,high,s,offset in segments
                if strand in (1,-1) and s == strand and low <= left <= right <= high]
        if len(hits) != 1:
            return None
        low, high, offset = hits[0]
        start = offset + (left-low if strand == 1 else high-right)
        if previous is not None and start != previous+1:
            return None
        if first is None:
            first = start
        previous = start + right-left
    return first, previous


def associate_mature_regions(features):
    sources = [f for f in features if f["type"]=="CDS"]
    for cds in sources:
        cds["mature_regions"] = []
        cds["mature_fragments"] = []
    for index, feature in enumerate(features):
        if feature["type"] != "mat_peptide" or not feature.get("ordered"):
            continue
        qualifiers = feature["qualifiers"]
        if "exception" in qualifiers:
            continue
        owners = [(cds,offsets) for cds in sources
                  if (offsets := peptide_offsets(cds["parts"], feature["parts"])) is not None]
        if len(owners) != 1:
            continue
        cds, (start,end) = owners[0]
        if not cds.get("coding") or not isinstance(cds.get("translation"), str):
            continue
        frame = cds["coding"]["frame_offset"]
        start, end = start-frame, end+1-frame
        partial = feature.get("open_peptide_end", False)
        if start < 0 or start%3 or (not partial and end%3) or end//3 > len(cds["translation"]) or end//3 <= start//3:
            continue
        peptide = cds["translation"][start//3:end//3]
        if qualifiers.get("translation",[peptide]) != [peptide]:
            continue
        bucket = "mature_fragments" if partial else "mature_regions"
        cds[bucket].append(dict(feature_index=index, start=start//3+1, end=end//3))


def snapgene_record(data):
    # Use the pinned Biopython packet readers for sequence, intervals and qualifiers.
    # Its feature reader assigns +1 to every direction other than a reverse arrow.
    reader = SnapGeneIO.SnapGeneIterator(io.BytesIO(data))
    record = SeqRecord(None)
    for kind,length,payload in reader.packets:
        handler = SnapGeneIO._packet_handlers.get(kind)
        if handler is None:
            continue
        start = len(record.features)
        directions = []
        if kind == 0x0A:
            with parseString(payload) as doc:
                directions = [SnapGeneIO._get_attribute_value(f,"directionality")
                              for f in doc.getElementsByTagName("Feature")]
        handler(length,payload,record)
        if kind == 0x0A:
            for feature,direction in zip(record.features[start:],directions,strict=True):
                feature.snapgene_direction = {"1":"forward","2":"reverse","3":"both"}.get(direction,"unspecified")
                if direction not in ("1","2"):
                    feature.location.strand = None
    if not record.seq:
        raise ValueError("No DNA packet in file.")
    return record


def annotated(data, ext, base):
    fmt = "snapgene" if ext == ".dna" else "genbank"
    handle = io.BytesIO(data) if ext == ".dna" else io.StringIO(data.decode("utf-8-sig"))
    records = []
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        source = [snapgene_record(data)] if ext == ".dna" else SeqIO.parse(handle, fmt)
        for item in source:
            molecule_type = item.annotations.get("molecule_type", "").upper()
            if "DNA" in molecule_type:
                kind = "DNA"
            elif ext != ".dna" and "PROTEIN" in molecule_type:
                kind = "AA"
            else:
                raise ValueError("Use an annotated DNA record or a protein GenBank record.")
            features = [read_feature(f, item, kind) for f in item.features]
            if kind == "DNA":
                associate_mature_regions(features)
            label = item.id if item.id not in ("<unknown id>", ".") else base
            records.append(record(label, base, kind, str(item.seq), features, item.annotations.get("topology")))
    return records


def parse_file(path, fasta_kind="AA"):
    if path.stat().st_size > LIMIT:
        raise ValueError("File exceeds 24 MiB.")
    data = path.read_bytes()
    if len(data) > LIMIT:
        raise ValueError("File exceeds 24 MiB.")
    ext = path.suffix.lower()
    if ext in {".csv", ".tsv", ".xlsx"}:
        mode, records = structured(data, ext)
    elif ext in {".gb", ".gbk", ".genbank", ".dna"}:
        mode, records = "sequence", annotated(data, ext, path.stem)
    elif ext in {".fa", ".faa", ".fna", ".fasta"}:
        text = data.decode("utf-8-sig")
        if not text.startswith(">"):
            raise ValueError("FASTA must begin with a record header.")
        if fasta_kind not in {"AA", "DNA", "auto"}:
            raise ValueError("Choose Protein (AA), DNA, or automatic FASTA typing.")
        mode = "sequence"
        records = []
        for item in SeqIO.parse(io.StringIO(text), "fasta"):
            header = item.description.strip() or item.id
            raw = str(item.seq)
            kind = _fasta_kind(raw, header) if fasta_kind == "auto" else fasta_kind
            candidate, component = _fasta_identity(header, raw, kind)
            records.append(record(candidate, component, kind, raw))
    else:
        raise ValueError("Unsupported file type.")
    if not records:
        raise ValueError("No records found.")
    return dict(mode=mode, records=records, filename=path.name, sha=hashlib.sha256(data).hexdigest(), raw=data)


def measurement_input(content):
    if isinstance(content,dict):
        if set(content)!=set(MEASUREMENT_COLUMNS) or not all(isinstance(v,str) for v in content.values()):
            raise ValueError("Invalid measurement fields.")
        buffer = io.StringIO(newline="")
        writer = csv.DictWriter(buffer,MEASUREMENT_COLUMNS,delimiter="\t")
        writer.writeheader()
        writer.writerow(content)
        text,filename = buffer.getvalue(),"Entered measurement.tsv"
    elif isinstance(content,str):
        text,filename = content,"Pasted measurements.tsv"
    else:
        raise ValueError("Provide a measurement table.")
    data = text.encode("utf-8")
    if len(data)>LIMIT:
        raise ValueError("Table exceeds 24 MiB.")
    mode,records = structured(data,".tsv")
    if mode!="observation" or not records:
        raise ValueError("Provide a measurement table with column headings and at least one data row.")
    return dict(mode=mode,records=records,filename=filename,sha=hashlib.sha256(data).hexdigest(),raw=data)


def position_metrics_input(content):
    if not isinstance(content,str):
        raise ValueError("Provide a tab-separated position track.")
    data=content.encode("utf-8")
    if len(data)>LIMIT:
        raise ValueError("Position track exceeds 24 MiB.")
    mode,records=structured(data,".tsv")
    if mode!="position_metrics" or not records:
        raise ValueError("Provide a position track with the required column headings and at least one data row.")
    return dict(mode=mode,records=records,filename="Pasted position metrics.tsv",
                sha=hashlib.sha256(data).hexdigest(),raw=data)


def structure_position_metrics_input(content):
    if not isinstance(content,str):
        raise ValueError("Provide a tab-separated structure position track.")
    data=content.encode("utf-8")
    if len(data)>LIMIT:
        raise ValueError("Structure position track exceeds 24 MiB.")
    mode,records=structured(data,".tsv")
    if mode!="structure_position_metrics" or not records:
        raise ValueError("Provide a structure position track with the required headings and at least one data row.")
    return dict(mode=mode,records=records,filename="Pasted structure position metrics.tsv",
                sha=hashlib.sha256(data).hexdigest(),raw=data)
