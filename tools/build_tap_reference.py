"""Convert the cited TAP2 CST source table into a local reference package.

The workbook is downloaded by the operator from the source article. No network
request is made by this script or by Antibody Insight.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path

from openpyxl import load_workbook


SOURCE_SHA256 = "8f6d0250e348e976fceaf04f5337f75094fa5fb7f80d74e5de121b3efb209c35"
SHEET = "Fig1+Fig3+Fig4+Table1_CSTs_ABB2"
DOI = "10.1038/s42003-023-05744-8"
FIELDS = (
    ("Total CDR Length", "Total CDR Length", "aa", "Computed", "",
     "TAP 2; IMGT-defined CDRs; complete Fv sequence",
     "Sum of the six IMGT CDR loop lengths."),
    ("PSH", "CDR-vicinity PSH", "score", "Structure computed", "CDR vicinity",
     "TAP 2; ABodyBuilder2 Fv model; CDR-vicinity surface hydrophobicity",
     "Patches of surface hydrophobicity, using the TAP protocol."),
    ("PPC", "CDR-vicinity PPC", "score", "Structure computed", "CDR vicinity",
     "TAP 2; ABodyBuilder2 Fv model; CDR-vicinity positive-charge patches",
     "Patches of positive charge, using the TAP protocol."),
    ("PNC", "CDR-vicinity PNC", "score", "Structure computed", "CDR vicinity",
     "TAP 2; ABodyBuilder2 Fv model; CDR-vicinity negative-charge patches",
     "Patches of negative charge, using the TAP protocol."),
    ("SFvCSP", "SFvCSP", "score", "Structure computed", "Fv surface",
     "TAP 2; ABodyBuilder2 Fv model; structural Fv charge symmetry",
     "Structural Fv charge symmetry parameter."),
)


def convert(source: Path, destination: Path) -> None:
    raw = source.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != SOURCE_SHA256:
        raise ValueError("The workbook checksum differs from the cited source file.")
    book = load_workbook(source, read_only=True, data_only=True, keep_links=False)
    try:
        if SHEET not in book.sheetnames:
            raise ValueError(f"Missing source worksheet: {SHEET}")
        sheet = book[SHEET]
        sheet.reset_dimensions()
        rows = iter(sheet.values)
        header = next(rows, None)
        if not header or header[0] != "CST":
            raise ValueError("Unexpected TAP2 CST source table.")
        columns = {name: index for index, name in enumerate(header)}
        if any(source_name not in columns for source_name, *_ in FIELDS):
            raise ValueError("The TAP2 source table is missing a required metric.")
        records = []
        identities = set()
        for ordinal, row in enumerate(rows, 2):
            name = row[columns["CST"]]
            if not isinstance(name, str) or not name.strip() or name.strip() in identities:
                raise ValueError(f"Invalid or duplicate CST identifier at row {ordinal}.")
            identities.add(name.strip())
            records.append((name.strip(), row))
        if len(records) != 664:
            raise ValueError(f"Expected 664 CSTs; found {len(records)}.")

        dataset = {
            "title": "TAP2 clinical-stage therapeutic Fv reference data",
            "version": "TAP 2 updated protocol; ABodyBuilder2",
            "citation": "Raybould MIJ, Turnbull OM, Suter A, Guloglu B, Deane CM. Contextualising the developability risk of antibodies with lambda light chains using enhanced therapeutic antibody profiling. Communications Biology 7, 62 (2024).",
            "doi": DOI,
            "source_url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC10774428/",
            "source_file": "42003_2023_5744_MOESM4_ESM.xlsx",
            "source_sha256": digest,
            "license": "CC BY 4.0",
            "license_url": "https://creativecommons.org/licenses/by/4.0/",
            "population": "664 non-redundant human-use clinical-stage therapeutic Fv domains with complete variable regions that reached at least Phase II; curated from Thera-SAbDab on 2023-01-25. The paper reports 576 kappa and 88 lambda Fvs; this file preserves the pooled cohort.",
            "snapshot": "2023-01-25",
            "attribution": "Adapted from Raybould et al. (2024), Communications Biology 7, 62, https://doi.org/10.1038/s42003-023-05744-8, licensed under CC BY 4.0. Values were transcribed from Supplementary Data 1, worksheet " + SHEET + ".",
        }
        distributions = []
        for source_name, metric, unit, kind, region, conditions, description in FIELDS:
            members = []
            for name, row in records:
                value = row[columns[source_name]]
                if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                    raise ValueError(f"Missing or invalid {source_name} value for {name}.")
                members.append({"id": name, "value": value})
            distributions.append({
                "id": source_name.lower().replace(" ", "-"),
                "label": "Clinical-stage Fvs · " + metric,
                "metric": metric,
                "unit": unit,
                "kind": kind,
                "region": region,
                "conditions": conditions,
                "population": dataset["population"],
                "description": description,
                "members": members,
            })
        payload = {"schema": "antibody-insight-reference/1", "dataset": dataset,
                   "distributions": distributions}
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(json.dumps(payload, ensure_ascii=False, allow_nan=False,
                                          separators=(",", ":")) + "\n", encoding="utf-8")
    finally:
        book.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path, help="The unmodified cited Supplementary Data 1 workbook")
    parser.add_argument("output", type=Path, help="Destination .aipref.json file")
    args = parser.parse_args()
    convert(args.workbook, args.output)
