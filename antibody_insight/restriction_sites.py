"""Restriction-site locations backed by Biopython's enzyme definitions."""
from functools import lru_cache

IUPAC_DNA = frozenset("ACGTRYSWKMBDHVN")


@lru_cache(maxsize=1)
def _enzyme_classes():
    from Bio import Restriction

    classes = {}
    for name in Restriction.AllEnzymes.elements():
        enzyme = getattr(Restriction, name, None)
        if enzyme is not None and callable(getattr(getattr(enzyme, "compsite", None), "finditer", None)):
            classes[name.casefold()] = enzyme
    return classes


def find_restriction_sites(sequence, enzyme_name, topology="unknown"):
    """Find exact IUPAC-base matches for one enzyme in a linear or circular DNA record.

    Cut coordinates use Biopython's convention: the first base of the 3' fragment
    is reported, and ``cut_after`` is the preceding one-based base coordinate.
    """
    if not isinstance(sequence, str) or not sequence:
        raise ValueError("A non-empty DNA sequence is required.")
    sequence = sequence.upper()
    invalid = sorted(set(sequence) - IUPAC_DNA)
    if invalid:
        raise ValueError("The sequence contains unsupported DNA symbols: " + "".join(invalid))
    if not isinstance(enzyme_name, str) or not enzyme_name.strip():
        raise ValueError("Enter a restriction enzyme name.")
    if topology not in {"linear", "circular", "unknown"}:
        raise ValueError("Sequence topology must be linear, circular, or unknown.")

    enzyme = _enzyme_classes().get(enzyme_name.strip().casefold())
    if enzyme is None:
        raise ValueError("Unknown restriction enzyme: " + enzyme_name.strip())
    name = enzyme.__name__
    pattern = enzyme.compsite
    length = len(sequence)
    circular = topology == "circular"
    motif_length = int(getattr(enzyme, "size", 0) or 0)
    if motif_length < 1:
        raise ValueError(f"{name} has no usable recognition sequence.")

    scanned = sequence
    if circular:
        repeat_count = (motif_length - 1 + length - 1) // length
        scanned += (sequence * repeat_count)[:motif_length - 1]

    sites = []
    for match in pattern.finditer(scanned):
        start0 = match.start()
        if start0 >= length or (not circular and start0 + motif_length > length):
            continue
        group = next((key for key, value in match.groupdict().items() if value), "")
        reverse = group.endswith("_as")
        end0 = start0 + motif_length - 1
        wraps = end0 >= length
        start = start0 + 1
        end = end0 % length + 1 if circular else end0 + 1

        offsets = [getattr(enzyme, "fst5", None)]
        if callable(getattr(enzyme, "cut_twice", None)) and enzyme.cut_twice():
            offsets.append(getattr(enzyme, "scd5", None))
        reverse_offsets = [getattr(enzyme, "fst3", None)]
        if callable(getattr(enzyme, "cut_twice", None)) and enzyme.cut_twice():
            reverse_offsets.append(getattr(enzyme, "scd3", None))
        cut_offsets = reverse_offsets if reverse else offsets

        cuts = []
        for offset in cut_offsets:
            if offset is None:
                continue
            first_3prime_base = start - offset if reverse else start + offset
            if circular:
                first_3prime_base = (first_3prime_base - 1) % length + 1
            if 1 <= first_3prime_base <= length:
                cuts.append({
                    "first_3prime_base": first_3prime_base,
                    "cut_after": length if circular and first_3prime_base == 1 else first_3prime_base - 1,
                })

        recognition = (scanned[start0:start0 + motif_length]).upper()
        sites.append({
            "start": start,
            "end": end,
            "orientation": "reverse" if reverse else "forward",
            "wraps_origin": wraps,
            "recognition_sequence": recognition,
            "cuts": cuts,
        })

    sites.sort(key=lambda site: (site["start"], site["end"], site["orientation"]))
    ambiguous_count = sum(base not in "ACGT" for base in sequence)
    return {
        "enzyme": name,
        "sequence_length": length,
        "topology": topology,
        "boundary_search": circular,
        "ambiguous_symbols": ambiguous_count,
        "complete": ambiguous_count == 0,
        "sites": sites,
    }
