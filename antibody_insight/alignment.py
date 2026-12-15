"""Pairwise record correspondence. All positions exposed to the UI are 1-based."""
from Bio import __version__ as biopython_version
from Bio.Align import PairwiseAligner

from .imports import sequence


def align_pair(query, reference, kind):
    query = sequence(query,kind)
    reference = sequence(reference,kind)
    if max(len(query),len(reference)) > 20000:
        raise ValueError("Whole-record alignment supports up to 20,000 letters per record.")
    if query == reference:
        columns = [[n,n] for n in range(1,len(query)+1)]
        unique, score = True, 2*len(query)
    else:
        if len(query)*len(reference) > 4_000_000:
            raise ValueError("These records exceed the whole-record alignment budget of four million position pairs.")
        aligner = PairwiseAligner(mode="global",match_score=2,mismatch_score=-1,open_gap_score=-5,extend_gap_score=-1)
        paths = aligner.align(query,reference)
        best = next(paths)
        score = best.score
        unique = next(paths,None) is None
        columns = [[int(a)+1 if a>=0 else None,int(b)+1 if b>=0 else None] for a,b in best.indices.T]
    pairs = [(a,b) for a,b in columns if a is not None and b is not None]
    matches = sum(query[a-1] == reference[b-1] for a,b in pairs)
    return dict(columns=columns,matches=matches,paired=len(pairs),unique=unique,score=score,
                method=f"Biopython {biopython_version} · global · match +2 · mismatch −1 · gap open −5 · extend −1")


def align_stack(base, records, limit=24):
    """Pairwise-align comparable records to one selected base and stack the tracks."""
    if not isinstance(records, list) or not records or len(records) > limit:
        raise ValueError(f"Choose between 1 and {limit} comparable sequences.")
    base_sequence = sequence(base["sequence"], base["kind"])
    insertions, mapped, results = [], [], []
    for record in records:
        if record.get("kind") != base["kind"]:
            raise ValueError("Stacked records must use the same molecule type.")
        query = sequence(record["sequence"], record["kind"])
        result = align_pair(query, base_sequence, base["kind"])
        per_anchor = {}
        per_base = {}
        last_base = 0
        for query_position, base_position in result["columns"]:
            if base_position is None:
                if query_position is not None:
                    per_anchor.setdefault(last_base, []).append(
                        (query_position, query[query_position - 1]))
            else:
                last_base = base_position
                per_base[base_position] = (
                    query_position, query[query_position - 1] if query_position is not None else None)
        insertions.append(per_anchor)
        mapped.append(per_base)
        results.append(result)

    insertion_widths = [max((len(row.get(anchor, ())) for row in insertions), default=0)
                        for anchor in range(len(base_sequence) + 1)]
    columns, letters, positions = [], [[] for _ in range(len(records) + 1)], [[] for _ in range(len(records) + 1)]
    for anchor, width in enumerate(insertion_widths):
        for offset in range(width):
            columns.append(dict(base_position=None, insertion_after=anchor))
            letters[0].append("–")
            positions[0].append(None)
            for index, insertion in enumerate(insertions, 1):
                item = insertion.get(anchor, ())
                position, letter = item[offset] if offset < len(item) else (None, None)
                letters[index].append(letter or "–")
                positions[index].append(position)
        if anchor < len(base_sequence):
            base_position = anchor + 1
            columns.append(dict(base_position=base_position, insertion_after=None))
            letters[0].append(base_sequence[anchor])
            positions[0].append(base_position)
            for index, mapping in enumerate(mapped, 1):
                position, letter = mapping.get(base_position, (None, None))
                letters[index].append(letter or "–")
                positions[index].append(position)

    tracks = [dict(base, sequence=base_sequence, positions=positions[0], letters=letters[0], unique=True)]
    for record, result, row_letters, row_positions in zip(records, results, letters[1:], positions[1:], strict=True):
        tracks.append(dict(record, positions=row_positions, letters=row_letters, unique=result["unique"],
                           matches=result["matches"], paired=result["paired"], score=result["score"],
                           method=result["method"]))
    return dict(columns=columns, tracks=tracks, method=results[0]["method"],
                all_unique=all(result["unique"] for result in results),
                independent_pairwise=True)
