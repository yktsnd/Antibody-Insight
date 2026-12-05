from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from importlib.metadata import Distribution, distribution
from pathlib import Path, PurePosixPath

from packaging.markers import default_environment
from packaging.requirements import Requirement


ROOT = Path(__file__).resolve().parents[1]
REQUIREMENTS = ROOT / "requirements.txt"
DEFAULT_OUTPUT = ROOT / "third_party" / "runtime-licenses"
LICENSE_NAME = re.compile(
    r"^(?:license|licence|copying|notice|copyright|authors)(?:[._ -].*)?$",
    re.IGNORECASE,
)


def canonical(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def enabled(requirement: Requirement, environment: dict[str, str]) -> bool:
    return requirement.marker is None or requirement.marker.evaluate(environment)


def runtime_distributions() -> tuple[dict[str, Distribution], set[str]]:
    environment = default_environment()
    direct: set[str] = set()
    pending: list[str] = []
    for line in REQUIREMENTS.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        requirement = Requirement(line)
        if enabled(requirement, environment):
            key = canonical(requirement.name)
            direct.add(key)
            pending.append(requirement.name)

    found: dict[str, Distribution] = {}
    while pending:
        name = pending.pop()
        key = canonical(name)
        if key in found:
            continue
        try:
            package = distribution(name)
        except Exception as exc:
            raise RuntimeError(f"Required runtime distribution is missing: {name}") from exc
        found[key] = package
        for line in package.metadata.get_all("Requires-Dist", []):
            requirement = Requirement(line)
            if enabled(requirement, environment):
                pending.append(requirement.name)
    return found, direct


def license_files(package: Distribution) -> list[tuple[str, bytes]]:
    root = Path(package.locate_file("")).resolve()
    found: dict[str, bytes] = {}
    for item in package.files or ():
        relative = PurePosixPath(str(item).replace("\\", "/"))
        if relative.is_absolute() or ".." in relative.parts:
            continue
        in_license_dir = any(part.lower() == "licenses" for part in relative.parts)
        if not in_license_dir and not LICENSE_NAME.match(relative.name):
            continue
        source = Path(package.locate_file(item)).resolve()
        if not source.is_file() or not source.is_relative_to(root):
            continue
        found[relative.as_posix()] = source.read_bytes()
    return sorted(found.items(), key=lambda pair: pair[0].lower())


def inventory(output: Path) -> tuple[dict, dict[str, bytes]]:
    packages, direct = runtime_distributions()
    manifest_packages = []
    payload: dict[str, bytes] = {}
    for key, package in sorted(packages.items()):
        name = package.metadata.get("Name", key)
        version = package.version
        slug = re.sub(r"[^A-Za-z0-9._-]+", "_", f"{canonical(name)}-{version}")
        texts = []
        for relative, content in license_files(package):
            destination = PurePosixPath(slug, relative).as_posix()
            if destination in payload and payload[destination] != content:
                raise RuntimeError(f"Conflicting license text destination: {destination}")
            payload[destination] = content
            texts.append({
                "path": destination,
                "size_bytes": len(content),
                "sha256": hashlib.sha256(content).hexdigest(),
            })
        manifest_packages.append({
            "name": name,
            "version": version,
            "direct_requirement": key in direct,
            "license": package.metadata.get("License", ""),
            "license_expression": package.metadata.get("License-Expression", ""),
            "license_classifiers": sorted(
                value.split("::", 1)[1].strip()
                for value in package.metadata.get_all("Classifier", [])
                if value.startswith("License ::")
            ),
            "license_files": texts,
            "license_text_status": "included" if texts else "not supplied by installed distribution",
        })

    manifest = {
        "schema_version": 1,
        "source_requirements": "requirements.txt",
        "packages": manifest_packages,
    }
    return manifest, payload


def write_snapshot(output: Path, manifest: dict, payload: dict[str, bytes]) -> None:
    if output.exists() and any(output.iterdir()):
        raise RuntimeError(
            f"Refusing to overwrite non-empty output: {output}. "
            "Generate to a fresh directory and review before replacing the snapshot."
        )
    output.mkdir(parents=True, exist_ok=True)
    for relative, content in sorted(payload.items()):
        target = output.joinpath(*PurePosixPath(relative).parts)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
    (output / "runtime-licenses.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
        newline="\n",
    )


def check_snapshot(output: Path, manifest: dict, payload: dict[str, bytes]) -> None:
    manifest_path = output / "runtime-licenses.json"
    if not manifest_path.is_file():
        raise RuntimeError(f"Runtime license manifest is missing: {manifest_path}")
    actual = json.loads(manifest_path.read_text(encoding="utf-8"))
    if actual != manifest:
        raise RuntimeError(
            "Runtime dependency versions or license metadata differ from the checked-in snapshot. "
            "Review a newly generated snapshot before packaging."
        )
    expected_paths = set(payload) | {"runtime-licenses.json"}
    actual_paths = {
        path.relative_to(output).as_posix()
        for path in output.rglob("*")
        if path.is_file()
    }
    if actual_paths != expected_paths:
        missing = sorted(expected_paths - actual_paths)
        extra = sorted(actual_paths - expected_paths)
        raise RuntimeError(f"Runtime license file set differs; missing={missing}, extra={extra}")
    for relative, content in payload.items():
        target = output.joinpath(*PurePosixPath(relative).parts)
        if target.read_bytes() != content:
            raise RuntimeError(f"Runtime license text differs from pinned package: {relative}")


def check_supplemental_notices() -> None:
    manifest_path = ROOT / "third_party" / "runtime-license-supplements.json"
    if not manifest_path.is_file():
        return
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    third_party = (ROOT / "third_party").resolve()
    checked = 0
    for item in manifest.get("manual_notices", []):
        relative = PurePosixPath(item["path"])
        if relative.is_absolute() or ".." in relative.parts:
            raise RuntimeError(f"Unsafe supplemental notice path: {item['path']}")
        target = third_party.joinpath(*relative.parts).resolve()
        if not target.is_relative_to(third_party) or not target.is_file():
            raise RuntimeError(f"Supplemental license notice is missing: {item['path']}")
        actual = hashlib.sha256(target.read_bytes()).hexdigest()
        if actual != item["sha256"]:
            raise RuntimeError(f"Supplemental license notice hash changed: {item['path']}")
        checked += 1
    print(f"Verified supplemental license notices: {checked}.")

def main() -> int:
    parser = argparse.ArgumentParser(
        description="Snapshot or check exact license texts for the pinned runtime dependency closure."
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--write", action="store_true", help="create a new snapshot in an empty output directory")
    mode.add_argument("--check", action="store_true", help="verify the committed snapshot without writing")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    output = args.output if args.output.is_absolute() else ROOT / args.output
    output = output.resolve()
    if not output.is_relative_to(ROOT):
        parser.error("--output must stay inside the repository")

    try:
        manifest, payload = inventory(output)
        if args.write:
            write_snapshot(output, manifest, payload)
        else:
            check_snapshot(output, manifest, payload)
        check_supplemental_notices()
    except Exception as exc:
        print(f"Runtime license inventory failed: {exc}", file=sys.stderr)
        return 1

    count = len(manifest["packages"])
    missing = [p["name"] for p in manifest["packages"] if not p["license_files"]]
    total_bytes = sum(len(content) for content in payload.values())
    action = "Created" if args.write else "Verified"
    print(
        f"{action} runtime license snapshot: {count} distributions, "
        f"{len(payload)} files, {total_bytes} bytes."
    )
    if missing:
        print(
            "No license text was supplied by these installed distributions: "
            + ", ".join(missing),
            file=sys.stderr,
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())