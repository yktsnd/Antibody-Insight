"""Compare normalized Fv exports with Oxford TAP 2.0.1, independently of the UI."""
import json
import sys
import tempfile
from pathlib import Path

from tap_developability.Hydrophobicity_and_Charge_Profiler.Hydrophobicity_and_Charge_Assigner import CreateAnnotation


def check(report):
    data = json.loads(report.read_text(encoding="utf-8"))
    pdb = data["pdb"]
    residues = {(row[21], row[22:27]) for row in pdb.splitlines() if row.startswith("ATOM  ")}
    length = sum(27 <= n <= 38 or 56 <= n <= 65 or 105 <= n <= 117
                 for _, key in residues for n in [int(key[:4])])
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        model = root / "model.pdb"
        model.write_text(pdb, encoding="ascii")
        stats = CreateAnnotation(0, 7.4, str(model), str(root / "metrics.pkl"),
                                 "IG", "imgt", tmp, verbose=False)[0]
    keys = ["Patch_Hydrophob_CDR", "Patch_Pos_Charge_CDR", "Patch_Neg_Charge_CDR", "SFvCSP"]
    expected = [length] + [round(float(stats[k]), 2 if k == "SFvCSP" else 4) for k in keys]
    actual = [row["value"] for row in data["metrics"]]
    print(report.name, expected, "OK" if actual == expected else actual)
    return actual == expected


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("Provide one or more coordinate TAP JSON exports.")
    sys.exit(not all([check(Path(path)) for path in sys.argv[1:]]))
