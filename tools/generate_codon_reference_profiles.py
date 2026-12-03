"""Build the small offline codon-reference asset from downloaded source files."""
import argparse
import csv
import hashlib
import json
from collections import Counter
from itertools import product
from pathlib import Path


AMINO_ACIDS = {
    "Ala": "A", "Arg": "R", "Asn": "N", "Asp": "D", "Cys": "C",
    "Gln": "Q", "Glu": "E", "Gly": "G", "His": "H", "Ile": "I",
    "Leu": "L", "Lys": "K", "Met": "M", "Phe": "F", "Pro": "P",
    "Ser": "S", "Thr": "T", "Trp": "W", "Tyr": "Y", "Val": "V",
}
INOSINE_A34_ISOTYPES = {"Ala", "Arg", "Ile", "Leu", "Pro", "Ser", "Thr", "Val"}
CODONS = ["".join(bases) for bases in product("TCAG", repeat=3)]
EXPECTED_SHA256 = {
    "human_codon": "13dba2d1d0311970445f2fd56fba1f1c7e09ac101d28aaa55c1e1ef519965119",
    "mouse_codon": "efc9cdd13ba956419f08639b0d483548016ead746968d153a642cb0f567b9c1f",
    "human_trna": "a3f97a9867a8f993b7e0fd7ff85e6f5310635ec6200dd9c456e3c041eba48d43",
    "mouse_trna": "21e294a77cb85711c6fe9138e38c5af3e2a4ea240f61cc6cb97aa4b73ca09c2f",
}


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def codon_profile(path, host, taxid):
    actual_hash = digest(path)
    expected_key = "human_codon" if host == "human" else "mouse_codon"
    if actual_hash != EXPECTED_SHA256[expected_key]:
        raise ValueError(f"Unexpected CoCoPUTs source checksum for {host}: {actual_hash}")
    values = {}
    with Path(path).open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.reader(handle):
            if len(row) == 2 and row[0].strip('"') != "id":
                values[row[0].strip('"')] = row[1].strip('"')
    if values.get("taxid") != str(taxid) or values.get("collapse") != "1":
        raise ValueError(f"CoCoPUTs source does not match {host} taxid {taxid}.")
    counts = {codon: int(values[codon]) for codon in CODONS if codon in values}
    if set(counts) != set(CODONS):
        raise ValueError("CoCoPUTs reference must contain all 64 codon counts.")
    return {
        "source": "FDA HIVE CoCoPUTs",
        "object_id": 537,
        "release": "updated September 2021",
        "file_source": "Refseq_species.tsv",
        "organism_filter": "Organelle=genomic",
        "taxid": taxid,
        "population": "RefSeq genomic CDS",
        "cds_count": int(values["#CDS"]),
        "codon_count": int(values["#codon"]),
        "source_sha256": actual_hash,
        "source_url": "https://dnahive.fda.gov/dna.cgi?cmd=cuts_main",
        "codon_counts": counts,
    }


def trna_profile(path, host, assembly):
    actual_hash = digest(path)
    expected_key = "human_trna" if host == "human" else "mouse_trna"
    if actual_hash != EXPECTED_SHA256[expected_key]:
        raise ValueError(f"Unexpected GtRNAdb source checksum for {host}: {actual_hash}")
    source = json.loads(Path(path).read_text(encoding="utf-8"))
    records = source.get("data")
    if not isinstance(records, list):
        raise ValueError("GtRNAdb source JSON has no data records.")
    counts = Counter()
    included = excluded = 0
    for record in records:
        isotype = record.get("isotype")
        anticodon = record.get("anticodon", "").upper().replace("U", "T")
        if (isotype not in AMINO_ACIDS or record.get("model_agreement") != "consistent"
                or record.get("locus", "").startswith("chrM:") or len(anticodon) != 3
                or set(anticodon) - set("ACGT")):
            excluded += 1
            continue
        if anticodon[0] == "A" and isotype in INOSINE_A34_ISOTYPES:
            anticodon = "I" + anticodon[1:]
        counts[anticodon] += 1
        included += 1
    if sum(counts.values()) != included:
        raise ValueError("GtRNAdb tRNA copy counts did not reconcile.")
    return {
        "source": "GtRNAdb",
        "release": "Data Release 22 (September 2024)",
        "assembly": assembly,
        "records_in_source": len(records),
        "high_confidence_standard_amino_acid_genes": included,
        "excluded_records": excluded,
        "source_sha256": actual_hash,
        "source_url": ("https://gtrnadb.ucsc.edu/genomes/eukaryota/Hsapi38/hg38.json"
                       if host == "human" else
                       "https://gtrnadb.ucsc.edu/genomes/eukaryota/Mmusc39/mm39.json"),
        "anticodon_counts": dict(sorted(counts.items())),
        "inosine_model": "A34 is represented as I for Ala, Arg, Ile, Leu, Pro, Ser, Thr, and Val tRNAs.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("human-codon", "mouse-codon", "human-trna", "mouse-trna"):
        parser.add_argument(f"--{name}", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    profiles = {}
    for host, taxid, assembly in (("human", 9606, "GRCh38/hg38"),
                                  ("mouse", 10090, "GRCm39/mm39")):
        codon = codon_profile(getattr(args, f"{host}_codon"), host, taxid)
        trna = trna_profile(getattr(args, f"{host}_trna"), host, assembly)
        profile = {
            "host": "Homo sapiens" if host == "human" else "Mus musculus",
            "codon_reference": codon,
            "trna_reference": trna,
        }
        profile["profile_sha256"] = hashlib.sha256(
            json.dumps(profile, sort_keys=True, separators=(",", ":")).encode("utf-8")
        ).hexdigest()
        profiles[host] = profile
    result = {"format": "antibody-insight-codon-references/1", "profiles": profiles}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
