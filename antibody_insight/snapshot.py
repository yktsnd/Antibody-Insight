"""Portable, deliberately limited workspace snapshots. No free-text fields are exported."""
import hashlib
import json
import re

from . import project


SCHEMA = "antibody-insight-snapshot/2"
PCA_SCHEMA = "antibody-insight-snapshot/3"
RANGE_SCHEMA = "antibody-insight-snapshot/4"
OVERLAY_SCHEMA = "antibody-insight-snapshot/5"


def schema_for(state):
    if state.get("overlay") is not None:
        return OVERLAY_SCHEMA
    if state.get("sequenceRange") is not None:
        return RANGE_SCHEMA
    return PCA_SCHEMA if state.get("featureSpace") is True else SCHEMA

ENUMS = {
    "numberingScheme": {"imgt", "kabat"},
    "style": {"Stick", "Cartoon", "Sphere", "Surface"},
    "structureColor": {"default", "sap", "hydropathy", "positionMetric"},
    "plotStyle": {"bar", "dist", "box", "profile"},
    "profileScope": {"tap", "all"},
    "measureView": {"SD", "SEM", "individual"},
}
ID = re.compile(r"[0-9a-f]{32}\Z")


def project_fingerprint(path):
    """Identify the registered data independently of filenames and workspace notes."""
    with project.connection(path) as db:
        rows = []
        for table, columns in (("candidate", "id,label"),
                               ("component", "id,candidate,label,kind,seq,features,topology,hash"),
                               ("observation", "id,candidate,metric,value,unit,kind,sample,conditions,source,event_time,hash,row_no"),
                               ("structure", "id,component,hash,chain,origin,mapping")):
            rows.append([table, [list(row) for row in db.execute(
                f"SELECT {columns} FROM {table} ORDER BY id")]])
    if not any(items for _, items in rows):
        raise ValueError("A snapshot requires a project with registered data.")
    return hashlib.sha256(json.dumps(rows, separators=(",", ":")).encode()).hexdigest()


def metric_keys(path):
    """Map opaque snapshot keys to the corresponding local series selectors."""
    keys = {"AA", "DNA"}
    for row in project.summary(path)["observations"]:
        parts = [row.get(key) for key in ("metric", "unit", "kind", "conditions", "source")]
        if row.get("region"):
            parts.append(row["region"])
        keys.add(json.dumps(parts, ensure_ascii=False, separators=(",", ":")))
    return {hashlib.sha256(key.encode("utf-8")).hexdigest(): key for key in keys}


def _pca_state(state, path, mapping, importing):
    """Resolve all PCA inputs locally before changing the receiving workspace."""
    from . import feature_space

    axes = state.get("featureSpaceAxes")
    status = state.get("featureSpaceStatus")
    count = state.get("featureSpaceClusterCount")
    if not (isinstance(axes, list) and 2 <= len(axes) <= len(mapping)
            and all(isinstance(key, str) and key in mapping for key in axes)
            and len(set(axes)) == len(axes)):
        raise ValueError("Choose distinct, available PCA features.")
    if not isinstance(status, str) or (status != "__any_measured__" and status not in mapping):
        raise ValueError("Unknown PCA measurement series.")
    if count is not None and (type(count) is not int or count < 2):
        raise ValueError("Invalid PCA group count.")

    def resolve(key, kinds):
        local = mapping[key] if importing else key
        parts = None if local in ("AA", "DNA") else json.loads(local)
        if not parts or parts[2] not in kinds:
            raise ValueError("Incorrect series type for PCA.")
        return parts

    features = [resolve(key, feature_space.COMPUTED_KINDS) for key in axes]
    measured = None if status == "__any_measured__" else resolve(status, feature_space.MEASURED_KINDS)
    result = feature_space.calculate(path, features, measured, count)
    if count is not None and not result["clustering"]:
        raise ValueError("The requested PCA groups are unavailable.")
    return {"featureSpace": True, "featureSpaceAxes": [mapping[key] for key in axes],
            "featureSpaceStatus": mapping[status] if measured else "__any_measured__",
            "featureSpaceClusterCount": count}


def allowed_state(state, path, importing=False, *, reference_keys=()):
    """Validate both directions. Unknown keys and nested values are never copied."""
    if not isinstance(state, dict):
        raise ValueError("Invalid snapshot view.")
    with project.connection(path) as db:
        components = {row[0] for row in db.execute("SELECT id FROM component")}
        structures = {row[0]: row[1] for row in db.execute("SELECT id,component FROM structure")}
    result = {}
    for key in ("component", "reference", "model"):
        if key not in state:
            continue
        value = state.get(key)
        if isinstance(value, str) and ID.fullmatch(value):
            if (key == "model" and value in structures and structures[value] == result.get("component")) or (
                    key != "model" and value in components):
                result[key] = value
        elif value in (None, ""):
            result[key] = "" if key != "component" else None
    if type(state.get("alignRecords")) is bool and result.get("reference"):
        result["alignRecords"] = state["alignRecords"]
    overlay = state.get("overlay")
    if overlay is not None:
        if not isinstance(overlay, dict) or not result.get("model"):
            raise ValueError("Missing fixed model for this overlay.")
        other, model = overlay.get("component"), overlay.get("model")
        layout, bounds = overlay.get("layout"), overlay.get("bounds")
        if not (isinstance(other, str) and ID.fullmatch(other) and other in components
                and isinstance(model, str) and ID.fullmatch(model) and model != result["model"]
                and structures.get(model) == other and layout in ("overlay", "parallel")):
            raise ValueError("Overlay does not match these structures.")
        if bounds is not None:
            with project.connection(path) as db:
                length = db.execute("SELECT length(seq) FROM component WHERE id=?", (result["component"],)).fetchone()[0]
            if not (isinstance(bounds, list) and len(bounds) == 2 and all(type(n) is int for n in bounds)
                    and 1 <= bounds[0] <= bounds[1] <= length):
                raise ValueError("Invalid overlay fit range.")
        result["overlay"] = dict(component=other, model=model, layout=layout, bounds=bounds)
    position = state.get("position")
    if type(position) is int and 1 <= position <= 10_000_000:
        result["position"] = position
    span = state.get("sequenceRange")
    if span is not None:
        component = result.get("component")
        if not component or not isinstance(span, dict) or span.get("component") != component:
            raise ValueError("Snapshot range does not match the selected component.")
        start, end = span.get("start"), span.get("end")
        with project.connection(path) as db:
            length = db.execute("SELECT length(seq) FROM component WHERE id=?", (component,)).fetchone()[0]
        if not (type(start) is int and type(end) is int and "position" in result
                and 1 <= start < end <= length and start <= position <= end):
            raise ValueError("Invalid snapshot sequence range.")
        result["sequenceRange"] = dict(component=component, start=start, end=end)
    for key, choices in ENUMS.items():
        value = state.get(key)
        if isinstance(value, str) and value in choices:
            result[key] = value
    keys = metric_keys(path)
    reverse = {value: digest for digest, value in keys.items()}
    mapping = keys if importing else reverse
    if state.get("featureSpace") is True:
        result.update(_pca_state(state, path, mapping, importing))
    for key in ("metric", "xMetric"):
        if key not in state:
            continue
        value = state[key]
        if value == "" and key == "xMetric":
            result[key] = ""
        elif isinstance(value, str) and value in mapping:
            result[key] = mapping[value]
        else:
            raise ValueError("Unknown snapshot axis. Check the project and share the view again.")
    if result.get("xMetric"):
        x = result["xMetric"] if importing else state["xMetric"]
        y = result.get("metric") if importing else state.get("metric")
        if not y or x == y or x in ("AA", "DNA") or y in ("AA", "DNA"):
            raise ValueError("Invalid snapshot axis pair. Choose two distinct measurement series.")
    # A locally assigned distribution name may contain private text. Only an
    # exact match against this machine's catalogue can recover the selector.
    catalogue = {hashlib.sha256(k.encode()).hexdigest(): k for k in reference_keys}
    for key in ("referenceDistribution", "profileReferenceKey"):
        if key not in state:
            continue
        value = state[key]
        if value == "":
            result[key] = ""
        elif isinstance(value, str) and importing and value in catalogue:
            result[key] = catalogue[value]
        elif isinstance(value, str) and not importing and value in catalogue.values():
            result[key] = hashlib.sha256(value.encode()).hexdigest()
        else:
            raise ValueError("The exact reference version is unavailable. Install it before sharing or restoring this view.")
    for key in ("includeConditionMismatch", "plotBars"):
        if type(state.get(key)) is bool:
            result[key] = state[key]
    selection = state.get("plotSelection")
    if selection is not None:
        if not isinstance(selection, dict):
            raise ValueError("Invalid snapshot plot selection.")
        ids = selection.get("candidateIds")
        metrics = selection.get("metricKeys")
        with project.connection(path) as db:
            known = {row[0] for row in db.execute("SELECT id FROM candidate")}
        if not (isinstance(ids, list) and ids and all(isinstance(i, str) and ID.fullmatch(i)
                and i in known for i in ids) and len(set(ids)) == len(ids)):
            raise ValueError("Invalid snapshot candidate selection.")
        if not (isinstance(metrics, list) and 1 <= len(metrics) <= 2 and
                all(isinstance(m, str) and m in mapping for m in metrics)):
            raise ValueError("Invalid snapshot metric selection.")
        result["plotSelection"] = {"candidateIds": ids, "metricKeys": [mapping[m] for m in metrics]}
    return result
