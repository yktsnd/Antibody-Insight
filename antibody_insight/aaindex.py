"""Read user-supplied AAindex1 flat files without bundling database data."""

import hashlib
import math
import re


STANDARD_AA = frozenset("ACDEFGHIKLMNPQRSTVWY")
MAX_SOURCE_BYTES = 5 * 1024 * 1024
_ACCESSION = re.compile(r"^[A-Z0-9]{10}$")
_PAIR = re.compile(r"^([A-Z])/([A-Z])$")
_FIELD = re.compile(r"^[A-Z*]\s")


def parse_source(data, file_name=""):
    """Parse standard 20-residue AAindex1 entries from local source bytes.

    AAindex1 encodes ten residue pairs in its I line. The first numeric row
    belongs to the first residue in each pair and the second row to the
    second residue. Unsupported records are reported instead of guessed.
    """
    if not isinstance(data, bytes):
        raise ValueError("AAindex1 source must be read as file bytes.")
    if not data or len(data) > MAX_SOURCE_BYTES:
        raise ValueError("Choose a non-empty AAindex1 file no larger than 5 MiB.")
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValueError("AAindex1 file must use UTF-8 or ASCII encoding.") from exc

    source_sha256 = hashlib.sha256(data).hexdigest()
    entries = []
    issues = []
    seen = set()
    chunks = re.split(r"(?m)^[ \t]*//[ \t\r]*$", text)
    for record_number, chunk in enumerate(chunks, 1):
        lines = chunk.splitlines()
        accession = next((line[2:].strip() for line in lines if line.startswith("H ")), "")
        if not accession:
            continue
        try:
            if not _ACCESSION.fullmatch(accession):
                raise ValueError("invalid accession")
            if accession in seen:
                raise ValueError("duplicate accession")
            fields = {}
            index_line = None
            index_line_number = None
            active_field = None
            for line_number, line in enumerate(lines):
                if len(line) >= 2 and line[1] == " " and line[0].isalpha():
                    key = line[0]
                    value = line[2:].strip()
                    if key == "I":
                        index_line, index_line_number = value, line_number
                        active_field = None
                    elif key in {"D", "R", "A", "T", "J"}:
                        fields[key] = (fields.get(key, "") + " " + value).strip()
                        active_field = key
                    elif key == "*":
                        fields["*"] = (fields.get("*", "") + " " + value).strip()
                        active_field = "*"
                    else:
                        active_field = None
                elif active_field and line.strip():
                    fields[active_field] = (fields.get(active_field, "") + " " + line.strip()).strip()
            if index_line is None:
                raise ValueError("missing I line")

            pair_tokens = [token for token in index_line.split() if _PAIR.fullmatch(token)]
            value_tokens = []
            for line in lines[index_line_number + 1:]:
                if _FIELD.match(line):
                    break
                value_tokens.extend(line.split())
            if len(pair_tokens) != 10:
                raise ValueError("I line must define ten amino-acid pairs")
            left = "".join(_PAIR.fullmatch(token).group(1) for token in pair_tokens)
            right = "".join(_PAIR.fullmatch(token).group(2) for token in pair_tokens)
            order = left + right
            if len(order) != 20 or set(order) != STANDARD_AA:
                raise ValueError("I line must cover each standard amino acid exactly once")
            if len(value_tokens) != 20:
                raise ValueError("entry must contain twenty index values")

            values = {}
            for residue, token in zip(order, value_tokens):
                if token.upper() in {"NA", "N/A", "?", ".", "-"}:
                    values[residue] = None
                else:
                    try:
                        value = float(token)
                    except ValueError as exc:
                        raise ValueError("index contains a non-numeric value") from exc
                    if not math.isfinite(value):
                        values[residue] = None
                    else:
                        values[residue] = value

            description = fields.get("D", "").strip()
            if not description:
                raise ValueError("missing description")
            entries.append({
                "accession": accession,
                "description": description,
                "reference_id": fields.get("R", ""),
                "authors": fields.get("A", ""),
                "title": fields.get("T", ""),
                "journal": fields.get("J", ""),
                "comment": fields.get("*", ""),
                "values": values,
            })
            seen.add(accession)
        except ValueError as exc:
            issues.append({"record": record_number, "accession": accession,
                           "reason": str(exc)})

    if not entries:
        detail = issues[0]["reason"] if issues else "no AAindex1 records were found"
        raise ValueError(f"No usable standard AAindex1 entries were found: {detail}.")
    return {"source_sha256": source_sha256, "file_name": str(file_name),
            "entries": entries, "issues": issues}
