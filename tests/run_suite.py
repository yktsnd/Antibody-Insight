"""Run the regression suite without persistent Python or pytest caches."""
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
sys.path.insert(0, str(ROOT))

os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
sys.dont_write_bytecode = True

import pytest


def main():
    with tempfile.TemporaryDirectory(prefix="antibody-insight-pytest-") as temporary:
        basetemp = Path(temporary) / "basetemp"
        arguments = ["-q", "-p", "no:cacheprovider", f"--basetemp={basetemp}"]
        arguments.extend(sys.argv[1:] or ["tests"])
        return pytest.main(arguments)


if __name__ == "__main__":
    raise SystemExit(main())
