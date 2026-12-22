"""Build independent projects from the local structure gallery."""
import csv
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from Bio.Data.PDBData import protein_letters_3to1

from . import imports, project, structures

ROOT = Path(__file__).resolve().parent.parent / "web/public/structures/atlas"
ARMS = {"B":"Heavy", "A":"Light", "D":"Heavy", "C":"Light"}
FAB = {"B":"Heavy", "A":"Light"}
EXAMPLES = {
    "1IGT": ("Whole antibody", "Mab231 · IgG2a", ARMS),
    "1IGY": ("Whole antibody", "Mab61.1.3 · IgG1", ARMS),
    "1HZH": ("Whole antibody", "Human IgG · b12", {"H":"Heavy","L":"Light","K":"Heavy","M":"Light"}),
    "1HIL": ("Fab fragment", "17/9 · Fab", FAB),
    "1DBJ": ("Fab fragment", "DB3 · Fab′", {"H":"Heavy","L":"Light"}),
    "1N8Z": ("Antibody & target", "Trastuzumab · HER2", {**FAB,"C":"HER2"}),
    "5JXE": ("Antibody & target", "Pembrolizumab · PD-1", {"G":"Heavy","F":"Light","A":"PD-1"}),
    "5B8C": ("Antibody & target", "Pembrolizumab · PD-1", {"B":"VH","A":"VL","C":"PD-1"}),
    "3WD5": ("Antibody & target", "Adalimumab · TNF-α", {"H":"Heavy","L":"Light","A":"TNF-α"}),
    "6BGT": ("Antibody & target", "Trastuzumab variant · HER2", {**FAB,"C":"HER2"}),
}


def create(path, code):
    """Only publish a complete, validated copy. Never replace an existing file."""
    path = Path(path)
    if path.suffix.lower() != ".ais" or path.exists():
        raise ValueError("Choose a new .ais file. Existing projects cannot be replaced.")
    _, title, chains = EXAMPLES[code]
    source = ROOT / (code + ".pdb")
    raw = source.read_bytes()
    # Like the Web atlas, index only residues with an observed alpha carbon.
    # Keep the complete input as the source, including partially observed residues.
    lines = raw.splitlines(keepends=True)
    observed = {line[21:27] for line in lines if line.startswith(b"ATOM") and line[12:16].strip() == b"CA"}
    display = b"".join(line for line in lines if line.startswith(b"ATOM") and line[21:27] in observed)
    _, model, _ = structures._coordinate_model(display, source.name)
    if {chain.id for chain in model} != set(chains):
        raise ValueError("Unexpected chains in the bundled example.")
    with TemporaryDirectory(dir=path.parent, prefix=".atlas-") as folder:
        staged = Path(folder) / "project.ais"
        project.create_project(staged)
        table = Path(folder) / (code + "-observed.csv")
        with table.open("w", encoding="utf-8", newline="") as out:
            writer = csv.writer(out)
            writer.writerow(["candidate", "component", "kind", "sequence"])
            for chain, label in chains.items():
                seq = "".join(protein_letters_3to1[r.resname] for r in model[chain] if r.id[0] == " ")
                writer.writerow([code + " · " + title, label + " · " + chain, "AA", seq])
        project.commit(staged, imports.parse_file(table))
        components = project.summary(staged)["components"]
        for item in components:
            chain = item["label"].split(" · ")[-1]
            packet = structures.parse_coordinates(display, source.name, project.component_detail(staged, item["id"]))
            packet.update(raw=raw, sha=hashlib.sha256(raw).hexdigest())
            structures.save(staged, packet, chain, "Experimental")
        view = dict(component=components[0]["id"], position=1, style="Cartoon",
                    note=f"PDB {code} · Residues with observed Cα only. Gaps are not filled.\nhttps://www.rcsb.org/structure/{code}")
        with project.connection(staged) as db:
            db.execute("INSERT INTO meta VALUES('view',?)", (json.dumps(view),))
            # Keep the coordinate-only origin independent of the editable project note.
            db.execute("INSERT INTO meta VALUES('atlas_observed_sha256',?)",
                       (hashlib.sha256(table.read_bytes()).hexdigest(),))
        project.summary(staged)
        if os.name == "nt":
            os.rename(staged, path)  # Windows refuses to overwrite an existing destination.
        else:
            os.link(staged, path)
