"""PCA over explicitly selected, saved computed candidate features."""
import heapq
import math

import numpy as np

from . import comparison, project


COMPUTED_KINDS = frozenset({"Computed", "Reference computed", "Sequence computed", "Structure computed"})
MEASURED_KINDS = frozenset({"Measured", "Reference measured"})


def _axis(axis, label):
    if (not isinstance(axis, list) or len(axis) not in (5, 6)
            or any(not isinstance(value, str) for value in axis)
            or any(not axis[index] for index in (0, 1, 2, 4))):
        raise ValueError(f"Choose an available {label} series.")
    return axis


def _series_metadata(axis):
    return dict(metric=axis[0], unit=axis[1], kind=axis[2], conditions=axis[3], source=axis[4],
                region=axis[5] if len(axis) == 6 else "")


def _measurement_status(candidates, observations, summaries, axis):
    if axis is None:
        rows = [row for row in observations if row.get("kind") in MEASURED_KINDS]
        values = {}
        for row in rows:
            if isinstance(row.get("value"), (int, float)) and math.isfinite(row["value"]):
                values.setdefault(row["candidate"], []).append(
                    dict(value=row["value"], basis=row["kind"]))
        present = {row["candidate"] for row in rows}
    else:
        axis = _axis(axis, "measured")
        if axis[2] not in MEASURED_KINDS:
            raise ValueError("Choose a measured series to mark candidate measurement status.")
        values, rows = comparison.series_values(observations, summaries, axis)
        present = {row["candidate"] for row in rows}

    result = {}
    for candidate in candidates:
        entries = values.get(candidate["id"], [])
        if entries:
            state = "measured"
            value = entries[0]["value"] if len(entries) == 1 else None
            basis = entries[0]["basis"] if len(entries) == 1 else "Multiple values"
        elif candidate["id"] in present:
            state, value, basis = "value_missing", None, "Recorded without a numeric value"
        else:
            state, value, basis = "unmeasured", None, "No measured value recorded"
        result[candidate["id"]] = dict(state=state, value=value, basis=basis)
    return result


def _ward_cluster_labels(matrix, cluster_count):
    """Return deterministic Ward groups from sample-SD-standardized observations."""
    count = int(matrix.shape[0])
    if type(cluster_count) is not int or not 2 <= cluster_count < count:
        raise ValueError(f"Choose between 2 and {max(1, count - 1)} exploratory groups for {count} complete candidates.")

    clusters = {
        index: dict(members=[index], count=1, center=matrix[index].copy())
        for index in range(count)
    }

    def merge_cost(left, right):
        a, b = clusters[left], clusters[right]
        delta = a["center"] - b["center"]
        return (a["count"] * b["count"] / (a["count"] + b["count"])) * float(np.dot(delta, delta))

    queue = []
    for left in range(count):
        for right in range(left + 1, count):
            heapq.heappush(queue, (merge_cost(left, right), left, right))

    next_id = count
    while len(clusters) > cluster_count:
        while queue:
            cost, left, right = heapq.heappop(queue)
            if left in clusters and right in clusters:
                break
        else:
            raise ValueError("Ward clustering could not form the requested groups.")

        a, b = clusters.pop(left), clusters.pop(right)
        merged_count = a["count"] + b["count"]
        center = (a["center"] * a["count"] + b["center"] * b["count"]) / merged_count
        clusters[next_id] = dict(members=a["members"] + b["members"], count=merged_count, center=center)
        for other in clusters:
            if other != next_id:
                first, second = sorted((other, next_id))
                heapq.heappush(queue, (merge_cost(first, second), first, second))
        next_id += 1

    labels = [None] * count
    ordered = sorted(clusters.values(), key=lambda cluster: min(cluster["members"]))
    for label, cluster in enumerate(ordered, start=1):
        for member in cluster["members"]:
            labels[member] = label
    return labels


def calculate(path, feature_axes, measured_axis=None, cluster_count=None):
    """Calculate a transparent 2D PCA; measured series only annotates the points."""
    if not isinstance(feature_axes, list) or len(feature_axes) < 2:
        raise ValueError("Select at least two calculated features for PCA.")
    axes = [_axis(axis, "calculated feature") for axis in feature_axes]
    if len({tuple(axis) for axis in axes}) != len(axes):
        raise ValueError("Select each calculated feature series only once.")
    if any(axis[2] not in COMPUTED_KINDS for axis in axes):
        raise ValueError("PCA coordinates can use calculated features only, not experimental measurements.")

    with project.connection(path) as db:
        db.execute("BEGIN")
        observations, summaries = project.measurements(db)
        candidates = [dict(row) for row in db.execute("SELECT id,label FROM candidate ORDER BY rowid")]

    if not candidates:
        raise ValueError("The Project has no candidates to compare.")
    measured_status = _measurement_status(candidates, observations, summaries, measured_axis)

    feature_values = []
    feature_entries = []
    feature_samples = []
    feature_targets = []
    feature_records = []
    for axis in axes:
        values, rows = comparison.series_values(observations, summaries, axis)
        if not rows:
            raise ValueError("A selected calculated feature series is no longer available.")
        by_candidate = {}
        for candidate in candidates:
            entries = values.get(candidate["id"], [])
            if len(entries) == 1:
                value = entries[0]["value"]
                if isinstance(value, (int, float)) and math.isfinite(value):
                    by_candidate[candidate["id"]] = float(value)
        feature_values.append(by_candidate)
        feature_entries.append({candidate["id"]: values.get(candidate["id"], []) for candidate in candidates})
        def target(candidate_id):
            entries=values.get(candidate_id,[])
            if len(entries)!=1:
                return None
            source=entries[0]
            result=dict(component=source.get("component"),feature_index=source.get("feature_index"))
            positions=source.get("sequence_positions")
            if (isinstance(positions,list) and positions
                    and all(type(position) is int and position>0 for position in positions)
                    and positions==sorted(set(positions))):
                result["position"]=positions[(len(positions)-1)//2]
                if positions==list(range(positions[0],positions[-1]+1)):
                    result.update(start=positions[0],end=positions[-1])
            return result
        feature_targets.append({candidate["id"]:target(candidate["id"]) for candidate in candidates})
        feature_samples.append({
            candidate["id"]: [str(row.get("sample", "") or "").strip()
                              for row in rows if row["candidate"] == candidate["id"]]
            for candidate in candidates
        })
        feature_records.append(_series_metadata(axis))

    complete = []
    excluded_candidates = []
    for candidate in candidates:
        missing, ambiguous = [], []
        values = []
        for feature, by_candidate in enumerate(feature_values):
            selected_values = feature_entries[feature][candidate["id"]]
            if len(selected_values) > 1:
                ambiguous.append(feature_records[feature]["metric"])
            elif candidate["id"] not in by_candidate:
                missing.append(feature_records[feature]["metric"])
            else:
                values.append(by_candidate[candidate["id"]])
        if missing or ambiguous:
            reasons = []
            if missing:
                reasons.append("Missing calculated value: " + ", ".join(missing))
            if ambiguous:
                reasons.append("Multiple calculated values: " + ", ".join(ambiguous))
            excluded_candidates.append(dict(candidate=candidate["id"], label=candidate["label"],
                                             reason="; ".join(reasons),
                                             measurement=measured_status[candidate["id"]]["state"]))
        else:
            complete.append((candidate, values))

    if len(complete) < 3:
        raise ValueError("PCA needs at least three candidates with one value for every selected feature.")

    matrix = np.asarray([values for _candidate, values in complete], dtype=np.float64)
    standardized = np.empty_like(matrix)
    active_features, active_columns, excluded_features = [], [], []
    for column, metadata in enumerate(feature_records):
        scale = float(np.max(np.abs(matrix[:, column])))
        scaled = matrix[:, column] / scale if scale else matrix[:, column].copy()
        mean = float(np.mean(scaled))
        deviation = float(np.std(scaled, ddof=1))
        if deviation == 0.0:
            excluded_features.append(dict(**metadata, reason="Zero variance among included candidates"))
            continue
        standardized[:, len(active_features)] = (scaled - mean) / deviation
        active_features.append(metadata)
        active_columns.append(column)

    if len(active_features) < 2:
        raise ValueError("PCA needs at least two selected features with non-zero variance.")
    standardized = standardized[:, :len(active_features)]
    cluster_labels, clustering_error = None, None
    if cluster_count is not None:
        try:
            cluster_labels = _ward_cluster_labels(standardized, cluster_count)
        except ValueError as exc:
            clustering_error = str(exc)
    left, singular, right = np.linalg.svd(standardized, full_matrices=False)
    if len(singular) < 2 or singular[1] <= singular[0] * 1e-12:
        raise ValueError("The selected features do not define two varying principal components.")
    variance = singular * singular
    ratios = variance / variance.sum()
    loadings = right[:2, :].T
    scores = left[:, :2] * singular[:2]

    score_rows = []
    for (candidate, _values), score in zip(complete, scores, strict=True):
        status = measured_status[candidate["id"]]
        score_rows.append(dict(candidate=candidate["id"], label=candidate["label"],
                               pc1=float(score[0]), pc2=float(score[1]),
                               cluster=cluster_labels[len(score_rows)] if cluster_labels is not None else None,
                               feature_values=[float(_values[column]) for column in active_columns],
                               feature_samples=[
                                   feature_samples[column][candidate["id"]][0]
                                   if feature_samples[column][candidate["id"]] else ""
                                   for column in active_columns
                               ],
                               feature_targets=[feature_targets[column][candidate["id"]]
                                                for column in active_columns],
                               measurement=status["state"], measured_value=status["value"],
                               measurement_basis=status["basis"]))
    clustering=(dict(method="Ward minimum-variance hierarchical clustering", distance="Euclidean",
                     preprocessing="Same sample-SD z-score as PCA", group_count=cluster_count,
                     tie_breaker="Stable linkage creation order; leaves follow Project candidate order",
                     interpretation="Exploratory only")
                if cluster_labels is not None else None)
    return dict(method="PCA", scaling="Mean-centered; each feature divided by its sample standard deviation (z-score).",
                missing="Listwise complete for selected calculated features; no imputation.",
                component_sign="Principal-component signs are arbitrary.",
                candidate_count=len(candidates), included_count=len(score_rows),
                features=active_features, excluded_features=excluded_features,
                explained_variance=[float(ratios[0]), float(ratios[1])],
                total_explained_variance=float(ratios[:2].sum()),
                loadings=[dict(**feature, pc1=float(loadings[i, 0]), pc2=float(loadings[i, 1]))
                          for i, feature in enumerate(active_features)],
                scores=score_rows, excluded_candidates=excluded_candidates, clustering=clustering,
                clustering_error=clustering_error,
                measurement_series=_series_metadata(measured_axis) if measured_axis else None,
                measurement_statuses={candidate["id"]: measured_status[candidate["id"]]
                                      for candidate in candidates})
