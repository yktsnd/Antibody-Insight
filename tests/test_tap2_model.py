"""TAP model protocol and optional upstream regression fixtures.

Set TAP2_FIXTURE_DIR to a local copy of the three pinned upstream PDBs.
Set TAP2_PYTHON if the optional runtime is separate from the test environment.
No download is performed by the tests. Expected scores are from upstream
tests/test_profilers.py at the commit recorded below.
"""

import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

from tools.tap2_model import calculate, validate_model


ROOT = Path(__file__).resolve().parents[1]
COMMIT = "ecd57bf7ab583dfe9fce1261da9cdb93ec522b55"
FIXTURES = {
    "Abagovomab": ("54dcfe0b226b95ed4e45d12a8694af7ca5cc3a4c4598af307f58520469f8244c", 46, 139.066, 0.0, 0.2534, 8.61),
    "Abrilumab": ("5c0c8803af508be14babc8ab71ad22f50308213f9cc1479f5b1ab45c15d09167", 45, 112.4051, 0.0, 0.7359, -6.0),
    "Cinrebafusp": ("49d69f90deb3a8d8a1ae9d9017cbb1593ccdb99de40d29f14cc9f3adc936963c", 47, 112.5333, 0.2487, 0.0687, 9.3),
}


def request_for(text):
    # Independently extract chain sequences using Biopython's PDB parser.
    from Bio.PDB import PDBParser
    from Bio.SeqUtils import seq1
    import io

    model = PDBParser(QUIET=True).get_structure("fixture", io.StringIO(text))[0]
    sequences = {chain.id: "".join(seq1(r.resname) for r in chain) for chain in model}
    return {"model_method": "ABodyBuilder2", "model_version": "not reported; TAP 2.0.1 fixture",
            "pdb_text": text, "heavy_sequence": sequences["H"], "light_sequence": sequences["L"]}


class ProtocolTests(unittest.TestCase):
    def test_declaration_and_input_errors(self):
        with self.assertRaisesRegex(ValueError, "explicitly declared"):
            calculate({"model_method": "Experimental"})
        with self.assertRaisesRegex(ValueError, "version"):
            calculate({"model_method": "ABodyBuilder2", "model_version": ""})
        with self.assertRaisesRegex(ValueError, "sequences"):
            validate_model("END", "", "")

    def test_cli_outputs_one_json_error(self):
        result = subprocess.run([sys.executable, "-B", str(ROOT / "tools/tap2_model.py")],
                                input=b'{"model_method":"Experimental"}', capture_output=True, check=False)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(json.loads(result.stdout)["status"], "error")
        self.assertEqual(result.stderr, b"")


@unittest.skipUnless(os.environ.get("TAP2_FIXTURE_DIR"), "Set TAP2_FIXTURE_DIR for upstream TAP regression")
class UpstreamRegressionTests(unittest.TestCase):
    def test_fixed_models(self):
        directory = Path(os.environ["TAP2_FIXTURE_DIR"])
        for name, (digest, length, psh, ppc, pnc, symmetry) in FIXTURES.items():
            with self.subTest(name=name):
                raw = (directory / (name + ".pdb")).read_bytes()
                self.assertEqual(hashlib.sha256(raw).hexdigest(), digest)
                request = request_for(raw.decode("ascii"))
                runtime = os.environ.get("TAP2_PYTHON", sys.executable)
                result = subprocess.run([runtime, "-I", "-B", str(ROOT / "tools/tap2_model.py")],
                                        input=json.dumps(request).encode(), capture_output=True, check=False,
                                        env={**os.environ, "OMP_NUM_THREADS": "1"})
                data = json.loads(result.stdout)
                self.assertEqual(result.returncode, 0, data)
                self.assertEqual(data["pdb_sha256"], digest)
                self.assertEqual(data["version"], "2.0.1")
                self.assertEqual(set(data["runtime_versions"]), {"biopython", "numpy", "scipy", "freesasa"})
                values = {m["metric"]: m["value"] for m in data["metrics"]}
                self.assertEqual(values["Total CDR Length"], length)
                for metric, expected, tolerance in (("CDR-vicinity PSH", psh, 1e-4),
                        ("CDR-vicinity PPC", ppc, 1e-4), ("CDR-vicinity PNC", pnc, 1e-4),
                        ("SFvCSP", symmetry, 1e-2)):
                    self.assertAlmostEqual(values[metric], expected, delta=tolerance)

    def test_reject_wrong_sequence_missing_atom_and_extra_model(self):
        raw = (Path(os.environ["TAP2_FIXTURE_DIR"]) / "Abagovomab.pdb").read_bytes().decode("ascii")
        request = request_for(raw)
        with self.assertRaisesRegex(ValueError, "do not match"):
            validate_model(raw, request["heavy_sequence"][::-1], request["light_sequence"])
        with self.assertRaisesRegex(ValueError, "complete standard heavy atoms"):
            validate_model("\n".join(raw.splitlines()[1:]), request["heavy_sequence"], request["light_sequence"])
        with self.assertRaisesRegex(ValueError, "one PDB model"):
            validate_model(raw + "\nMODEL        2\n", request["heavy_sequence"], request["light_sequence"])


if __name__ == "__main__":
    unittest.main()
