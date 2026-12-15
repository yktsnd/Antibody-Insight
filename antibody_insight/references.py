"""Local, versioned reference distributions kept outside project databases."""
import hashlib
import io
import json
import math
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import urlparse

from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell

from .imports import LIMIT

SCHEMA = "antibody-insight-reference/1"
KINDS = {"Measured", "Computed", "Reference measured", "Reference computed", "Structure computed"}
REFERENCE_FIELDS = ("metric", "unit", "kind", "conditions", "region")
SHA256 = re.compile(r"[0-9a-f]{64}\Z")


def library_dir():
    override = os.environ.get("ANTIBODY_INSIGHT_REFERENCE_HOME")
    if override:
        return Path(override).expanduser().resolve()
    if os.name == "nt":
        root = os.environ.get("LOCALAPPDATA")
        return Path(root or Path.home() / "AppData" / "Local") / "AntibodyInsight" / "References"
    if sys_platform() == "darwin":
        return Path.home() / "Library" / "Application Support" / "AntibodyInsight" / "References"
    return Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share")) / "AntibodyInsight" / "References"


def sys_platform():
    import sys
    return sys.platform


def parse_bytes(raw, filename="Reference.aipref.json"):
    if not isinstance(raw, bytes) or not raw or len(raw) > LIMIT:
        raise ValueError("Reference files must be non-empty and no larger than 24 MB.")
    try:
        document = json.loads(raw.decode("utf-8-sig"), parse_constant=lambda v: (_ for _ in ()).throw(ValueError(v)))
    except (UnicodeDecodeError, json.JSONDecodeError, ValueError) as error:
        raise ValueError("Use a valid UTF-8 Antibody Insight reference JSON file.") from error
    if not isinstance(document, dict) or document.get("schema") != SCHEMA:
        raise ValueError(f"Reference format must be {SCHEMA}.")
    dataset = document.get("dataset")
    required = ("title", "version", "citation", "source_url", "license", "license_url", "population")
    if (not isinstance(dataset, dict) or any(not isinstance(dataset.get(k), str) or not dataset[k].strip()
                                             or len(dataset[k]) > 10000 for k in required)):
        raise ValueError("Reference metadata must identify its title, version, citation, source, license and population.")
    for name in ("source_url", "license_url"):
        parsed = urlparse(dataset[name])
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError(f"{name} must be an HTTPS URL.")
    source_sha = dataset.get("source_sha256", "")
    if source_sha and (not isinstance(source_sha, str) or not SHA256.fullmatch(source_sha)):
        raise ValueError("source_sha256 must be a lowercase SHA-256 value or blank when unavailable.")
    for name in ("doi", "source_file", "snapshot", "attribution"):
        if name in dataset and (not isinstance(dataset[name], str) or len(dataset[name]) > 10000):
            raise ValueError(f"Invalid reference metadata field: {name}.")
    distributions = document.get("distributions")
    if not isinstance(distributions, list) or not 1 <= len(distributions) <= 100:
        raise ValueError("A reference file must contain 1 to 100 distributions.")
    identifiers = set()
    checked = []
    for number, source in enumerate(distributions, 1):
        if not isinstance(source, dict):
            raise ValueError(f"Distribution {number} must be an object.")
        key = source.get("id")
        if not isinstance(key, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,99}", key) or key in identifiers:
            raise ValueError(f"Distribution {number} needs a unique, stable identifier.")
        identifiers.add(key)
        for name in ("label", "metric", "unit", "kind", "conditions"):
            value = source.get(name)
            if not isinstance(value, str) or not value.strip() or len(value) > 1000:
                raise ValueError(f"Distribution {key} needs {name}.")
        if source["kind"] not in KINDS:
            raise ValueError(f"Distribution {key} has an unsupported value kind.")
        region = source.get("region", "")
        population = source.get("population", dataset["population"])
        description = source.get("description", "")
        if not isinstance(region, str) or len(region) > 1000 or not isinstance(population, str) or not population.strip():
            raise ValueError(f"Distribution {key} has invalid scope metadata.")
        if not isinstance(description, str) or len(description) > 10000:
            raise ValueError(f"Distribution {key} has an invalid description.")
        members = source.get("members")
        if not isinstance(members, list) or len(members) < 2 or len(members) > 1_000_000:
            raise ValueError(f"Distribution {key} must contain 2 to 1,000,000 named members.")
        names, values = set(), []
        for ordinal, member in enumerate(members, 1):
            if not isinstance(member, dict) or not isinstance(member.get("id"), str):
                raise ValueError(f"Distribution {key}, member {ordinal} needs a source identifier.")
            member_id = member["id"].strip()
            if not member_id or len(member_id) > 1000 or member_id in names:
                raise ValueError(f"Distribution {key} has an empty or duplicate member identifier.")
            names.add(member_id)
            value = member.get("value")
            if value is None:
                values.append({"id": member_id, "value": None})
            elif isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
                values.append({"id": member_id, "value": value})
            else:
                raise ValueError(f"Distribution {key}, member {member_id} has a non-finite or non-numeric value.")
        if sum(member["value"] is not None for member in values) < 2:
            raise ValueError(f"Distribution {key} needs at least two numeric members.")
        checked.append({"id": key, "label": source["label"].strip(), "metric": source["metric"].strip(),
                        "unit": source["unit"].strip(), "kind": source["kind"], "conditions": source["conditions"].strip(),
                        "region": region.strip(), "population": population.strip(), "description": description.strip(),
                        "members": values})
    return {"mode": "reference", "filename": Path(filename).name, "sha": hashlib.sha256(raw).hexdigest(),
            "raw": raw, "dataset": dataset, "distributions": checked}


def parse_file(path):
    path = Path(path)
    return parse_bytes(path.read_bytes(), path.name)


def _stored_path(directory, digest):
    return Path(directory) / f"{digest}.aipref.json"


def save(packet, directory=None):
    """Save a reviewed reference package once in the local shared reference library."""
    directory = Path(directory or library_dir())
    directory.mkdir(parents=True, exist_ok=True)
    dest = _stored_path(directory, packet["sha"])
    if dest.exists():
        if hashlib.sha256(dest.read_bytes()).hexdigest() != packet["sha"]:
            raise ValueError("A reference file with the same identity has changed on disk.")
        return dest
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=directory, prefix=".reference-", suffix=".tmp", delete=False) as stream:
            stream.write(packet["raw"])
            temp = Path(stream.name)
        os.replace(temp, dest)
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)
    return dest


def catalogue_status(default_dir=None, directory=None):
    """Read the local catalogue without letting a damaged reference block a project."""
    directory = Path(directory or library_dir())
    issues = []
    try:
        directory.mkdir(parents=True, exist_ok=True)
    except OSError as error:
        return {"items": [], "issues": ["Local reference library is unavailable: " + str(error)]}
    if default_dir:
        default_dir = Path(default_dir)
        if not default_dir.is_dir():
            issues.append("Built-in reference directory is unavailable.")
        else:
            try:
                sources = sorted(default_dir.glob("*.aipref.json"))
            except OSError as error:
                sources = []
                issues.append("Built-in reference directory could not be read: " + str(error))
            for source in sources:
                try:
                    save(parse_file(source), directory)
                except (OSError, ValueError) as error:
                    issues.append(source.name + " · " + str(error))
    entries = []
    try:
        paths = sorted(directory.glob("*.aipref.json"))
    except OSError as error:
        return {"items": [], "issues": issues + ["Local reference library could not be read: " + str(error)]}
    for path in paths:
        try:
            packet = parse_file(path)
            if path.name != packet["sha"] + ".aipref.json":
                raise ValueError("Stored checksum does not match the package filename; re-import the original file.")
            for distribution in packet["distributions"]:
                values = [member["value"] for member in distribution["members"]]
                entries.append({"key": packet["sha"] + ":" + distribution["id"],
                                "hash": packet["sha"], "filename": path.name,
                                "dataset": packet["dataset"],
                                "id": distribution["id"],
                                **{field: distribution[field] for field in
                                   ("label", "metric", "unit", "kind", "conditions", "region", "population", "description")},
                                "n": sum(value is not None for value in values),
                                "missing": sum(value is None for value in values),
                                "members_total": len(values)})
        except (OSError, ValueError) as error:
            issues.append(path.name + " · " + str(error))
    return {"items": entries, "issues": issues}


def catalogue(default_dir=None, directory=None):
    """Expose metadata only; member values are read when a comparison is requested."""
    return catalogue_status(default_dir, directory)["items"]


def _resolve(key, default_dir=None, directory=None):
    if not isinstance(key, str) or ":" not in key:
        raise ValueError("The selected reference version is unavailable.")
    digest, distribution_id = key.split(":", 1)
    if not SHA256.fullmatch(digest):
        raise ValueError("The selected reference version is unavailable.")
    path = _stored_path(directory or library_dir(), digest)
    if not path.is_file() and default_dir:
        catalogue_status(default_dir, directory)
    unavailable = "The selected reference version is unavailable. Re-import the exact file or choose another version."
    try:
        packet = parse_file(path)
    except (ValueError, OSError) as error:
        raise ValueError(unavailable) from error
    distribution = next((item for item in packet["distributions"] if item["id"] == distribution_id), None)
    if packet["sha"] != digest or distribution is None:
        raise ValueError(unavailable)
    return packet, distribution


def classify_reference_value(sorted_values, value):
    """Describe a value's position in a matched reference cohort, without implying clinical risk."""
    if len(sorted_values) == 0 or value is None:
        return None
    import numpy as np
    quantiles = np.percentile(sorted_values, [5, 95])
    percentile = max(1, min(99, int(100 * int(np.searchsorted(sorted_values, value, side="right")) / len(sorted_values) + 0.5)))
    if value < sorted_values[0] or value > sorted_values[-1]:
        zone = "Flag"
    elif value < quantiles[0] or value > quantiles[1]:
        zone = "Borderline"
    else:
        zone = "Normal"
    return {"percentile": percentile, "zone": zone}


def profile(key, default_dir=None, directory=None):
    """Return one verified reference package's numeric series for Profile plotting."""
    packet, _ = _resolve(key, default_dir, directory)
    return {
        "key": packet["sha"],
        "dataset": packet["dataset"],
        "distributions": [
            {**_metadata(packet, item, packet["sha"]),
             "values": [member["value"] for member in item["members"]
                        if member["value"] is not None]}
            for item in packet["distributions"]
        ],
    }


def package_bytes(key, directory=None):
    """Return the verified bytes of the exact package used in the comparison."""
    packet, _ = _resolve(key, directory=directory)
    return packet["raw"]


def preview(packet):
    return {"filename": packet["filename"], "mode": "reference", "token": None,
            "dataset": packet["dataset"], "sha": packet["sha"],
            "distributions": [{"id": item["id"], "label": item["label"], "metric": item["metric"],
                               "unit": item["unit"], "kind": item["kind"], "region": item["region"],
                               "conditions": item["conditions"], "members": len(item["members"]),
                               "n": sum(member["value"] is not None for member in item["members"]),
                               "missing": sum(member["value"] is None for member in item["members"])}
                              for item in packet["distributions"]]}


def _metadata(packet, distribution, digest):
    values = [member["value"] for member in distribution["members"]]
    return {"key": digest + ":" + distribution["id"], "hash": digest,
            "filename": packet["filename"], "dataset": packet["dataset"],
            **{field: distribution[field] for field in
               ("id", "label", "metric", "unit", "kind", "conditions", "region", "population", "description")},
            "n": sum(value is not None for value in values),
            "missing": sum(value is None for value in values), "members_total": len(values)}


def compare(path, key, axis, allow_condition_mismatch=False, default_dir=None, directory=None):
    """Compare one exact candidate series to a compatible reference distribution."""
    from . import comparison, project
    if not isinstance(axis, list) or len(axis) not in {5, 6} or not all(isinstance(v, str) for v in axis):
        raise ValueError("Choose a project metric for the comparison.")
    if type(allow_condition_mismatch) is not bool:
        raise ValueError("Choose whether to include differing method conditions.")
    packet, distribution = _resolve(key, default_dir, directory)
    reference = _metadata(packet, distribution, packet["sha"])
    region = axis[5] if len(axis) == 6 else ""
    if (axis[0], axis[1], axis[2], region) != (reference["metric"], reference["unit"], reference["kind"], reference["region"]):
        raise ValueError("The reference metric, unit, value type and region must match the selected candidate series.")
    conditions_match = axis[3] == reference["conditions"]
    with project.connection(path) as db:
        db.execute("BEGIN")
        rows, summaries = project.measurements(db)
        candidates = [dict(row) for row in db.execute("SELECT id,label FROM candidate ORDER BY rowid")]
    values, source_rows = comparison.series_values(rows, summaries, axis)
    members = [dict(member) for member in distribution["members"]]
    numeric = [member["value"] for member in members if member["value"] is not None]
    import numpy as np
    counts, edges = np.histogram(np.asarray(numeric, dtype=float), bins="fd")
    sorted_numeric = np.sort(np.asarray(numeric, dtype=float))
    quantiles = np.percentile(sorted_numeric, [5, 25, 50, 75, 95]) if numeric else []
    reference_summary = ({
        "n": len(numeric), "minimum": float(sorted_numeric[0]), "q05": float(quantiles[0]),
        "q25": float(quantiles[1]), "median": float(quantiles[2]), "q75": float(quantiles[3]),
        "q95": float(quantiles[4]), "maximum": float(sorted_numeric[-1]),
    } if numeric else {"n": 0})
    bins = [{"left": float(left), "right": float(right), "count": int(count)}
            for left, right, count in zip(edges[:-1], edges[1:], counts, strict=True)]
    pairs = []
    for candidate in candidates:
        options = values.get(candidate["id"], [])
        selected = options[0] if len(options) == 1 else None
        value = selected["value"] if selected else None
        basis = selected["basis"] if selected else ("Multiple values" if options else "Missing")
        included = value is not None and (conditions_match or allow_condition_mismatch)
        reason = "" if included else ("Different method conditions" if value is not None and not conditions_match else basis)
        records = [row for row in source_rows if row["candidate"] == candidate["id"]]
        conditions = sorted({row.get("conditions", "") for row in records})
        # Opting in shows the reported value, not a rank under a different method.
        classification = classify_reference_value(sorted_numeric, value) if included and conditions_match else None
        pairs.append({**candidate, "value": value, "basis": basis, "included": included,
                      "reason": reason, "conditions": conditions,
                      "percentile": classification["percentile"] if classification else None,
                      "zone": classification["zone"] if classification else None,
                      "sources": [{"source": row.get("source", ""), "file": row.get("filename", ""),
                                   "row": row.get("row_no"), "sha256": row.get("hash", ""), "record": row.get("id", "")}
                                  for row in records]})
    return {"reference": reference, "reference_summary": reference_summary, "members": members, "bins": bins, "candidate_axis": axis,
            "conditions_match": conditions_match, "condition_mismatch_included": allow_condition_mismatch,
            "pairs": pairs, "n_candidates": sum(pair["included"] for pair in pairs),
            "n_excluded": sum(not pair["included"] for pair in pairs),
            "records": source_rows}


def workbook(result):
    book = Workbook(write_only=True)

    def append(sheet, values):
        row = []
        for value in values:
            cell = WriteOnlyCell(sheet, value=value)
            if isinstance(value, str):
                cell.data_type = "s"
            row.append(cell)
        sheet.append(row)

    ref = result["reference"]
    data = ref["dataset"]
    detail = book.create_sheet("Comparison")
    for row in (
        ("Reference distribution", ref["label"]), ("Metric", ref["metric"]), ("Unit", ref["unit"]),
        ("Value type", ref["kind"]), ("Region", ref["region"]), ("Method conditions", ref["conditions"]),
        ("Population", ref["population"]), ("Members", ref["members_total"]),
        ("Numeric members", ref["n"]), ("Missing members", ref["missing"]),
        ("Dataset version", data.get("version")), ("Citation", data.get("citation")),
        ("DOI", data.get("doi")), ("Source URL", data.get("source_url")),
        ("Source file", data.get("source_file")), ("Source file SHA-256", data.get("source_sha256")),
        ("Reference package SHA-256", ref["hash"]), ("License", data.get("license")),
        ("License URL", data.get("license_url")), ("Attribution", data.get("attribution")),
        ("Candidate conditions match", result["conditions_match"]),
        ("Different conditions included", result["condition_mismatch_included"]),
        ("Candidate values included", result["n_candidates"]), ("Candidates excluded", result["n_excluded"]),
        ("Histogram binning", "NumPy histogram with the Freedman–Diaconis bin-width rule; counts use numeric reference members only."),
    ):
        append(detail, row)
    refs = book.create_sheet("Reference members")
    append(refs, ("Source identifier", "Value", "Unit", "Metric", "Distribution", "Region", "Conditions", "Population", "Source DOI", "Reference package SHA-256"))
    for member in result["members"]:
        append(refs, (member["id"], member["value"], ref["unit"], ref["metric"], ref["label"], ref["region"],
                      ref["conditions"], ref["population"], data.get("doi"), ref["hash"]))
    candidates = book.create_sheet("Candidates")
    append(candidates, ("Candidate ID", "Candidate", "Value", "Unit", "Metric", "Value type", "Region", "Method conditions",
                        "Basis", "Included", "Exclusion reason", "Source", "Source file", "Source row", "Record ID", "Source SHA-256"))
    for pair in result["pairs"]:
        if not pair["sources"]:
            append(candidates, (pair["id"], pair["label"], pair["value"], ref["unit"], ref["metric"], ref["kind"], ref["region"],
                                "; ".join(pair["conditions"]), pair["basis"], pair["included"], pair["reason"], "", "", None, "", ""))
        else:
            for source in pair["sources"]:
                append(candidates, (pair["id"], pair["label"], pair["value"], ref["unit"], ref["metric"], ref["kind"], ref["region"],
                                    "; ".join(pair["conditions"]), pair["basis"], pair["included"], pair["reason"],
                                    source["source"], source["file"], source["row"], source["record"], source["sha256"]))
    output = io.BytesIO()
    book.save(output)
    return output.getvalue()
