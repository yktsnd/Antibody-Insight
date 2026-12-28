"""Package the shared browser workspace and loopback launcher."""
from pathlib import Path
import argparse
import zipfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    site = args.site.resolve()
    if site not in {root / "build/tap-web", root / "web/dist"}:
        parser.error("Supply build/tap-web or web/dist")
    if not (site / "index.html").is_file() or b'src="/assets/' not in (site / "index.html").read_bytes() or not any(
        b"Calculate TAP-2 from this model" in path.read_bytes() for path in (site / "assets").glob("index-*.js")
    ):
        parser.error("Build Local Web with the model controls first.")
    items = {name: root / name for name in (
        "LICENSE", "THIRD_PARTY.md", "Start-TAP2.cmd", "docs/tap2-local.md",
        "tools/tap2_web.py", "web/THIRD_PARTY.md",
    )}
    items["web/Immunum-LICENSE.txt"] = root / "web/src/vendor/immunum/LICENSE"
    for path in site.rglob("*"):
        if path.is_symlink() or not path.resolve().is_relative_to(site):
            parser.error("Unexpected link in site")
        if path.is_file():
            items["web/dist/" + path.relative_to(site).as_posix()] = path
    with zipfile.ZipFile(args.destination, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, path in sorted(items.items()):
            archive.write(path, "AntibodyInsight-TAP2/" + name)
    with zipfile.ZipFile(args.destination) as archive:
        if archive.testzip() is not None or any(
            archive.read("AntibodyInsight-TAP2/" + name) != path.read_bytes()
            for name, path in items.items()
        ):
            raise ValueError("Archive verification failed.")
    print(f"Verified {len(items)} files in {args.destination}")


if __name__ == "__main__":
    main()
