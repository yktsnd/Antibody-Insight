"""Portable local Library datasets for reusable biological components.

The Library is deliberately independent from a project ``.ais`` file.  A
part's category, origin, and notes are user supplied metadata; this module
does not infer a host, signal-peptide cleavage, metrics, or molecular role.
Source bytes are retained verbatim and addressed by SHA-256 so that a part
can be inspected again without relying on the original path.
"""

import hashlib
import json
import math
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from Bio.Seq import Seq

from .imports import LIMIT, sequence


FORMAT = "antibody-insight-library/1"
KINDS = {"AA", "DNA"}
_TEXT_LIMITS = {
    "label": 200,
    "category": 120,
    "origin": 500,
    "notes": 20_000,
    "filename": 500,
}
_KNOWN_METADATA = frozenset({"label", "name", "category", "type", "origin", "notes"})

SCHEMA = """
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE source(
    hash TEXT PRIMARY KEY,
    bytes BLOB NOT NULL,
    filename TEXT NOT NULL,
    imported TEXT NOT NULL
);
CREATE TABLE part(
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    category TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('AA','DNA')),
    seq TEXT NOT NULL,
    features TEXT NOT NULL,
    topology TEXT,
    origin TEXT NOT NULL,
    notes TEXT NOT NULL,
    metadata TEXT NOT NULL,
    source_hash TEXT NOT NULL REFERENCES source(hash),
    filename TEXT NOT NULL,
    imported TEXT NOT NULL
);
CREATE INDEX part_by_category ON part(category);
CREATE INDEX part_by_label ON part(label);
INSERT INTO meta VALUES('format','antibody-insight-library/1');
"""


def _now():
    return datetime.now(timezone.utc).isoformat()


def _uid():
    return uuid4().hex


def _path(path):
    value = Path(path).expanduser().resolve()
    if value.name in {"", ".", ".."}:
        raise ValueError("A Library file path is required.")
    return value


def _json(value, message):
    try:
        return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    except (TypeError, ValueError) as error:
        raise ValueError(message) from error


def _text(value, field, required=False):
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ValueError(f"Library {field} must be text.")
    value = value.strip()
    if required and not value:
        raise ValueError(f"Library {field} is required.")
    limit = _TEXT_LIMITS.get(field)
    if limit is not None and len(value) > limit:
        raise ValueError(f"Library {field} is limited to {limit} characters.")
    return value


def _metadata(metadata, *, required=False):
    if metadata is None:
        metadata = {}
    if not isinstance(metadata, dict):
        raise ValueError("Library metadata must be an object.")
    # Metadata is intentionally JSON-compatible, but limit its size so a
    # malformed import cannot turn a small local Library into an unbounded
    # store.  Known fields are normalized separately below.
    encoded = _json(metadata, "Library metadata must contain JSON values.")
    if len(encoded.encode("utf-8")) > 64 * 1024:
        raise ValueError("Library metadata exceeds 64 KiB.")
    return dict(metadata)


def _normalized_metadata(metadata, *, existing=None, label=None, category=None):
    incoming = _metadata(metadata)
    current = dict(existing or {})
    merged = dict(current)
    merged.update(incoming)
    if label is not None:
        merged.setdefault("label", label)
    if category is not None:
        merged.setdefault("category", category)
    # ``name`` and ``type`` are accepted aliases at the API boundary, but
    # stored output always exposes the canonical fields as well.
    final_label = _text(merged.get("label", merged.get("name", "")), "label", required=True)
    final_category = _text(merged.get("category", merged.get("type", "")), "category", required=True)
    final_origin = _text(merged.get("origin", ""), "origin")
    final_notes = _text(merged.get("notes", ""), "notes")
    extras = {key: value for key, value in merged.items() if key not in _KNOWN_METADATA}
    _json(extras, "Library metadata must contain JSON values.")
    return final_label, final_category, final_origin, final_notes, extras


def _features(value):
    if value is None:
        return []
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except json.JSONDecodeError as error:
            raise ValueError("Library annotations are not valid JSON.") from error
    if not isinstance(value, list):
        raise ValueError("Library annotations must be a list.")
    _json(value, "Library annotations must contain JSON values.")
    return value


def _kind_and_sequence(detail):
    kind = detail.get("kind")
    if not isinstance(kind, str):
        raise ValueError("Library sequence kind is required.")
    kind = kind.strip().upper()
    if kind not in KINDS:
        raise ValueError("Library sequence kind must be AA or DNA.")
    raw_sequence = detail.get("seq", detail.get("sequence"))
    if not isinstance(raw_sequence, str):
        raise ValueError("Library sequence is required.")
    return kind, sequence(raw_sequence, kind)


def feature_options(detail):
    """Summarize annotations that can safely be registered as sequence parts."""
    if not isinstance(detail, dict) or str(detail.get("kind", "")).upper() != "DNA":
        return []
    raw_sequence = detail.get("seq", detail.get("sequence", ""))
    if not isinstance(raw_sequence, str):
        return []
    size = len(raw_sequence)
    options = []
    for index, feature in enumerate(_features(detail.get("features", []))):
        if not isinstance(feature, dict):
            options.append({"index": index, "label": "Feature", "type": "annotation",
                            "location": "Coordinates unavailable", "parts": [], "size": None,
                            "strand": None, "extractable": False})
            continue
        parts = feature.get("parts")
        valid = (isinstance(parts, list) and len(parts) == 1 and
                 isinstance(parts[0], (list, tuple)) and len(parts[0]) == 3)
        start = end = strand = None
        if valid:
            start, end, strand = parts[0]
            valid = (type(start) is int and type(end) is int and type(strand) is int and
                     1 <= start <= end <= size and strand in (-1, 1))
        options.append({
            "index": index,
            "label": str(feature.get("label") or feature.get("type") or "Feature"),
            "type": str(feature.get("type") or "annotation"),
            "location": str(feature.get("location") or "Coordinates unavailable"),
            "parts": parts if isinstance(parts, list) else [],
            "size": end - start + 1 if valid else None,
            "strand": strand if valid else None,
            "extractable": bool(valid),
        })
    return options


def _feature_part(detail, feature_index):
    if type(feature_index) is not int:
        raise ValueError("Select an annotated DNA feature to register.")
    options = feature_options(detail)
    if not 0 <= feature_index < len(options):
        raise ValueError("The selected annotation is unavailable.")
    option = options[feature_index]
    if not option["extractable"]:
        raise ValueError("Only one exact interval on a defined DNA strand can be extracted.")
    kind, source_sequence = _kind_and_sequence(detail)
    feature = _features(detail.get("features", []))[feature_index]
    start, end, strand = feature["parts"][0]
    selected = source_sequence[start - 1:end]
    if strand == -1:
        selected = str(Seq(selected).reverse_complement())
    part = dict(detail)
    part["seq"] = selected
    part["sequence"] = selected
    part["kind"] = kind
    part["topology"] = None
    source_feature = {
        "label": option["label"], "type": option["type"],
        "location": option["location"], "parts": [[start, end, strand]],
    }
    normalized = dict(feature)
    normalized["parts"] = [[1, len(selected), 1]]
    normalized["location"] = f"[0:{len(selected)}]"
    if "snapgene_direction" in normalized:
        normalized["snapgene_direction"] = "forward"
    part["features"] = [normalized]
    base_label = detail.get("label", detail.get("component", "DNA"))
    part["label"] = f"{base_label} / {option['label']}"
    part["component"] = part["label"]
    part["source_feature"] = source_feature
    return part, source_feature


def _source(raw, filename):
    if not isinstance(raw, (bytes, bytearray, memoryview)):
        raise ValueError("Library source bytes are required.")
    raw = bytes(raw)
    if not raw or len(raw) > LIMIT:
        raise ValueError("Library source must be between 1 byte and 24 MiB.")
    filename = _text(filename, "filename", required=True)
    digest = hashlib.sha256(raw).hexdigest()
    return digest, raw, filename


def _validate_file(db):
    try:
        format_value = db.execute("SELECT value FROM meta WHERE key='format'").fetchone()
        if format_value is None or format_value[0] != FORMAT:
            raise ValueError("Unknown Library format.")
        tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {"meta", "source", "part"}.issubset(tables):
            raise ValueError("The Library is missing required tables.")
    except sqlite3.DatabaseError as error:
        raise ValueError("The Library file is not a valid SQLite database.") from error


@contextmanager
def connection(path, create=False):
    """Open and validate a Library SQLite file for one local transaction."""
    file = _path(path)
    mode = "rwc" if create else "rw"
    try:
        db = sqlite3.connect(file.as_uri() + "?mode=" + mode, uri=True)
    except sqlite3.Error as error:
        raise ValueError("The Library file could not be opened.") from error
    try:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        if not create:
            _validate_file(db)
        with db:
            yield db
    except sqlite3.DatabaseError as error:
        raise ValueError("The Library transaction failed.") from error
    finally:
        db.close()


def create(path):
    """Create an empty independent Library and return its resolved path."""
    file = _path(path)
    if file.suffix.lower() != ".ail":
        raise ValueError("Library datasets use the .ail extension.")
    if file.exists():
        raise FileExistsError(file)
    file.parent.mkdir(parents=True, exist_ok=True)
    with file.open("xb"):
        pass
    try:
        with connection(file, create=True) as db:
            db.executescript("BEGIN;\n" + SCHEMA)
    except BaseException:
        file.unlink(missing_ok=True)
        raise
    return file


def validate(path):
    """Validate a Library file and its source hashes without changing it."""
    with connection(path) as db:
        rows = db.execute("SELECT hash,bytes FROM source").fetchall()
        for row in rows:
            if hashlib.sha256(row[1]).hexdigest() != row[0]:
                raise ValueError("A Library source hash does not match its bytes.")
        for row in db.execute("SELECT kind,seq,features,metadata,filename FROM part"):
            sequence(row[1], row[0])
            _features(row[2])
            _metadata(json.loads(row[3]))
            _text(row[4], "filename", required=True)
    return True


def open_library(path):
    """Validate and return a resolved Library path for callers that reopen it."""
    if _path(path).suffix.lower() != ".ail":
        raise ValueError("Library datasets use the .ail extension.")
    validate(path)
    return _path(path)


def _part_row(row):
    value = dict(row)
    value["features"] = _features(value.pop("features"))
    extras = json.loads(value.pop("metadata"))
    value["metadata"] = {
        "label": value["label"], "category": value["category"],
        "origin": value["origin"], "notes": value["notes"], **extras,
    }
    return value


def summary(path, query="", category=None):
    """Return searchable part metadata without loading sequence or source bytes."""
    query = _text(query, "query")
    category = _text(category, "category") if category is not None else None
    with connection(path) as db:
        where = []
        args = []
        if query:
            pattern = "%" + query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            where.append("(label LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\' OR origin LIKE ? ESCAPE '\\' OR notes LIKE ? ESCAPE '\\' OR seq LIKE ? ESCAPE '\\')")
            args.extend([pattern] * 5)
        if category is not None:
            where.append("category=?")
            args.append(category)
        clause = " WHERE " + " AND ".join(where) if where else ""
        rows = db.execute("""SELECT id,label,category,kind,length(seq) AS size,
                                   topology,origin,notes,source_hash,filename,imported
                              FROM part""" + clause + " ORDER BY rowid", args).fetchall()
        categories = [row[0] for row in db.execute("SELECT DISTINCT category FROM part ORDER BY category")]
        total_count = db.execute("SELECT COUNT(*) FROM part").fetchone()[0]
        return {"title": _path(path).stem, "parts": [dict(row) for row in rows],
                "categories": categories, "count": len(rows), "total_count": total_count}


def detail(path, part_id):
    """Return one part, its annotations, and the exact retained source bytes."""
    if not isinstance(part_id, str) or not part_id.strip():
        raise ValueError("A Library part id is required.")
    with connection(path) as db:
        row = db.execute("SELECT * FROM part WHERE id=?", (part_id,)).fetchone()
        if row is None:
            raise ValueError("The Library part is unavailable.")
        value = _part_row(row)
        source = db.execute("SELECT bytes,filename,imported FROM source WHERE hash=?", (row["source_hash"],)).fetchone()
        if source is None or hashlib.sha256(source[0]).hexdigest() != row["source_hash"]:
            raise ValueError("The Library source is unavailable or corrupted.")
        value["source_bytes"] = bytes(source[0])
        value["source_filename"] = source[1]
        value["source_imported"] = source[2]
        return value


def _insert(path, detail_value, raw, filename, metadata):
    if not isinstance(detail_value, dict):
        raise ValueError("Library part detail must be an object.")
    kind, seq = _kind_and_sequence(detail_value)
    features = _features(detail_value.get("features", []))
    topology = detail_value.get("topology")
    if topology is not None:
        topology = _text(topology, "topology")
    digest, raw, filename = _source(raw, filename)
    label, category, origin, notes, extras = _normalized_metadata(
        metadata, label=detail_value.get("label", detail_value.get("component")),
    )
    imported = _now()
    part_id = _uid()
    with connection(path) as db:
        db.execute("INSERT OR IGNORE INTO source(hash,bytes,filename,imported) VALUES(?,?,?,?)",
                   (digest, sqlite3.Binary(raw), filename, imported))
        db.execute("""INSERT INTO part
                     (id,label,category,kind,seq,features,topology,origin,notes,metadata,
                      source_hash,filename,imported)
                     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                   (part_id, label, category, kind, seq, _json(features, "Library annotations must contain JSON values."),
                    topology, origin, notes, _json(extras, "Library metadata must contain JSON values."),
                    digest, filename, imported))
    return part_id


def add_component(path, detail_value, raw, filename, metadata=None, feature_index=None):
    """Add a parsed component and its exact source bytes to a Library."""
    supplied_hash = detail_value.get("hash") if isinstance(detail_value, dict) else None
    digest = hashlib.sha256(bytes(raw)).hexdigest() if isinstance(raw, (bytes, bytearray, memoryview)) else None
    if supplied_hash is not None and supplied_hash != digest:
        raise ValueError("Library source hash does not match the supplied bytes.")
    if feature_index is not None:
        detail_value, source_feature = _feature_part(detail_value, feature_index)
        metadata = _metadata(metadata)
        metadata["source_feature"] = source_feature
    return _insert(path, detail_value, raw, filename, metadata)


def add_packet(path, packet, index, metadata=None, feature_index=None):
    """Add one sequence record from an ``imports.parse_file`` packet."""
    if not isinstance(packet, dict) or packet.get("mode") != "sequence":
        raise ValueError("A sequence import packet is required.")
    records = packet.get("records")
    if not isinstance(records, list) or type(index) is not int or not 0 <= index < len(records):
        raise ValueError("The Library sequence record is unavailable.")
    if packet.get("sha") != hashlib.sha256(packet.get("raw", b"")).hexdigest():
        raise ValueError("Library packet source hash does not match its bytes.")
    return add_component(path, records[index], packet.get("raw"), packet.get("filename", ""), metadata,
                         feature_index)


def update(path, part_id, metadata):
    """Update user metadata while leaving sequence, annotations, and source intact."""
    if not isinstance(part_id, str) or not part_id.strip():
        raise ValueError("A Library part id is required.")
    with connection(path) as db:
        row = db.execute("SELECT * FROM part WHERE id=?", (part_id,)).fetchone()
        if row is None:
            raise ValueError("The Library part is unavailable.")
        current = _part_row(row)["metadata"]
        label, category, origin, notes, extras = _normalized_metadata(metadata, existing=current)
        db.execute("""UPDATE part SET label=?,category=?,origin=?,notes=?,metadata=? WHERE id=?""",
                   (label, category, origin, notes, _json(extras, "Library metadata must contain JSON values."), part_id))
    return detail(path, part_id)


def remove(path, part_id):
    """Remove a part. Retained source bytes are kept for audit and duplicate reuse."""
    if not isinstance(part_id, str) or not part_id.strip():
        raise ValueError("A Library part id is required.")
    with connection(path) as db:
        row = db.execute("SELECT 1 FROM part WHERE id=?", (part_id,)).fetchone()
        if row is None:
            raise ValueError("The Library part is unavailable.")
        db.execute("DELETE FROM part WHERE id=?", (part_id,))
    return True
