"""Inspect deposited coordinates and compare explicitly matched protein chains."""
import hashlib
import io
import json
import warnings

from Bio.Data.PDBData import protein_letters_3to1
import numpy as np
from Bio.PDB import MMCIFParser, NeighborSearch, PDBIO, PDBParser, Superimposer, is_aa
from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from Bio.PDB.PDBExceptions import PDBConstructionWarning

from .imports import LIMIT
from .project import connection, now, uid


def _unique_offset(fragment, sequence):
    """Return the unique 0-based start of an exact polymer segment, if one exists."""
    if not fragment:
        return None
    first = sequence.find(fragment)
    if first < 0 or sequence.find(fragment, first + 1) >= 0:
        return None
    return first


def _cif_mapping_data(text, sequence, model, data=None):
    """Join polymer positions to observed author keys. Unobserved positions stay empty."""
    if data is None:
        data = MMCIF2Dict(io.StringIO(text))
    def rows(category, fields):
        columns = [data.get(category + "." + field, []) for field in fields.split()]
        return zip(*columns) if len({len(col) for col in columns}) == 1 else ()

    polymers = {}
    invalid_entities = set()
    for entity, number, monomer in rows("_entity_poly_seq", "entity_id num mon_id"):
        positions = polymers.setdefault(entity, {})
        if not number.isdigit() or int(number) in positions or monomer not in protein_letters_3to1:
            invalid_entities.add(entity)
            continue
        positions[int(number)] = monomer
    offsets = {}
    for entity, positions in polymers.items():
        if entity in invalid_entities or set(positions) != set(range(1, len(positions) + 1)):
            continue
        polymer = "".join(protein_letters_3to1.get(positions[i], "?")
                          for i in range(1, len(positions) + 1))
        if "?" in polymer:
            continue
        offset = _unique_offset(polymer, sequence)
        if offset is not None:
            offsets[entity] = offset
    matches = set(offsets)
    if not matches:
        return {}, {}
    owners = {}
    for label, entity in rows("_struct_asym", "id entity_id"):
        if label in owners:
            return {}, {}
        owners[label] = entity
    fields = "group_PDB label_asym_id label_entity_id label_seq_id label_comp_id auth_asym_id auth_seq_id pdbx_PDB_ins_code"
    if any("_atom_site."+field not in data for field in fields.split()):
        return {}, {}
    observed, label_chains, invalid, auth_chains = {}, {}, set(), {}
    for group, label, entity, number, monomer, author, resi, insertion in rows("_atom_site", fields):
        if group != "ATOM" and number in (".","?"):
            continue
        auth_chains.setdefault(author,set()).add(label)
        if owners.get(label) not in matches:
            continue
        label_chains.setdefault(label,set()).add(author)
        declared = polymers[owners[label]]
        if (entity != owners[label] or group != "ATOM" or not number.isdigit() or declared.get(int(number)) != monomer
                or not resi.lstrip("-").isdigit()):
            invalid.add(label)
            continue
        key = (int(resi), "" if insertion in ("?",".") else insertion)
        positions = observed.setdefault(label,{})
        if positions.setdefault(int(number),key) != key:
            invalid.add(label)
    mappings, coverage = {}, {}
    for label, positions in observed.items():
        if label in invalid or len(label_chains[label]) != 1 or len(set(positions.values())) != len(positions):
            continue
        author = next(iter(label_chains[label]))
        if len(auth_chains[author]) != 1 or author not in model:
            continue
        chain = model[author]
        values = [None]*len(sequence)
        offset = offsets[owners[label]]
        polymer_length = len(polymers[owners[label]])
        for n,(number,insertion) in positions.items():
            residue = chain.child_dict.get((" ",number,insertion or " "))
            if residue is None or residue.is_disordered()==2 or residue.resname != polymers[owners[label]][n]:
                break
            if any(atom.occupancy is not None and atom.occupancy > 0 for atom in residue.get_unpacked_list()):
                values[offset+n-1] = [number,insertion]
        else:
            if any(values):
                mappings[author] = values
                coverage[author] = [offset+1, offset+polymer_length]
    return mappings, coverage


def cif_mappings(text, sequence, model):
    return _cif_mapping_data(text, sequence, model)[0]


def _pdb_mapping_data(text, sequence, model):
    declared = {}
    for line in text.splitlines():
        if line.startswith("SEQRES"):
            declared.setdefault(line[11:12],[]).extend(line[19:].split())
    mappings, coverage = {}, {}
    for chain in model:
        residues = [r for r in chain if r.id[0] == " " or is_aa(r)]
        letters = "".join(protein_letters_3to1.get(r.resname,"?") for r in residues)
        if not letters or "?" in letters or not all(r.id[0]==" " and r.is_disordered()!=2 for r in residues):
            continue
        if chain.id in declared:
            polymer = "".join(protein_letters_3to1.get(m,"?") for m in declared[chain.id])
            offset = _unique_offset(polymer, sequence)
            # Without label_seq_id, only a fully observed declared polymer is safely positional.
            if offset is None or letters != polymer:
                continue
            mapped_offset, covered_length = offset, len(polymer)
        else:
            # Undeclared PDB chains are accepted only when observed author positions form
            # one uninterrupted, insertion-free segment with a unique exact sequence match.
            if letters == sequence:
                mapped_offset = 0
            else:
                ids = [r.id for r in residues]
                if any(a[2] != " " or b[1] != a[1] + 1 for a, b in zip(ids, ids[1:])):
                    continue
                mapped_offset = _unique_offset(letters, sequence)
                if mapped_offset is None:
                    continue
            covered_length = len(letters)
        positions = [None]*len(sequence)
        for index, residue in enumerate(residues):
            if any(atom.occupancy is not None and atom.occupancy > 0 for atom in residue.get_unpacked_list()):
                positions[mapped_offset+index] = [residue.id[1],residue.id[2].strip()]
        if any(positions):
            mappings[chain.id] = positions
            coverage[chain.id] = [mapped_offset+1, mapped_offset+covered_length]
    return mappings, coverage


def pdb_mappings(text, sequence, model):
    return _pdb_mapping_data(text, sequence, model)[0]


def _disulfide_links(text, filename, mappings, data=None):
    """Read only explicit source records and attach exact mapped sequence positions."""
    rows = []
    if filename.lower().endswith((".cif", ".mmcif")):
        if data is None:
            data = MMCIF2Dict(io.StringIO(text))
        names = (
            "_struct_conn.conn_type_id", "_struct_conn.id",
            "_struct_conn.ptnr1_auth_asym_id", "_struct_conn.ptnr1_auth_seq_id",
            "_struct_conn.pdbx_ptnr1_PDB_ins_code", "_struct_conn.ptnr1_label_comp_id",
            "_struct_conn.ptnr2_auth_asym_id", "_struct_conn.ptnr2_auth_seq_id",
            "_struct_conn.pdbx_ptnr2_PDB_ins_code", "_struct_conn.ptnr2_label_comp_id",
        )
        columns = [data.get(name, []) for name in names]
        if not columns or not columns[0] or len({len(column) for column in columns}) != 1:
            return {chain: [] for chain in mappings}
        for kind, record, chain1, residue1, insertion1, comp1, chain2, residue2, insertion2, comp2 in zip(*columns):
            if "disulf" not in str(kind).casefold():
                continue
            rows.append((record, (chain1, residue1, insertion1, comp1),
                         (chain2, residue2, insertion2, comp2)))
    else:
        for line in text.splitlines():
            if not line.startswith("SSBOND") or len(line) < 36:
                continue
            record = line[7:10].strip() or "SSBOND"
            rows.append((record,
                         (line[15:16].strip(), line[17:21].strip(), line[21:22].strip(), line[11:14].strip()),
                         (line[29:30].strip(), line[31:35].strip(), line[35:36].strip(), line[25:28].strip())))

    def endpoint(raw, indexes):
        chain, residue, insertion, comp = raw
        residue = str(residue).strip()
        if str(comp).strip().upper() not in {"CYS", "CYX"} or not residue.lstrip("-").isdigit():
            return None
        insertion = "" if str(insertion).strip() in {"", ".", "?"} else str(insertion).strip()
        chain = "" if str(chain).strip() in {"", ".", "?"} else str(chain).strip()
        position = indexes.get(chain, {}).get((int(residue), insertion))
        return {"chain": chain, "author_residue": [int(residue), insertion],
                "residue_name": str(comp).strip().upper(), "sequence_position": position}

    indexes = {}
    for chain, positions in mappings.items():
        index = {}
        duplicates = set()
        for position, author in enumerate(positions, 1):
            if not author:
                continue
            key = (int(author[0]), str(author[1] or "").strip())
            if key in index:
                duplicates.add(key)
            else:
                index[key] = position
        indexes[chain] = {key: value for key, value in index.items() if key not in duplicates}

    result = {chain: [] for chain in mappings}
    seen = set()
    for record, raw1, raw2 in rows:
        left, right = endpoint(raw1, indexes), endpoint(raw2, indexes)
        if left is None or right is None:
            continue
        identity = (left["chain"], tuple(left["author_residue"]),
                    right["chain"], tuple(right["author_residue"]))
        reverse = (right["chain"], tuple(right["author_residue"]),
                   left["chain"], tuple(left["author_residue"]))
        if identity in seen or reverse in seen:
            continue
        seen.add(identity)
        connection = {"kind": "disulfide", "source_record": str(record),
                      "endpoints": [left, right]}
        for chain in mappings:
            if any(item["chain"] == chain and item["sequence_position"] is not None
                   for item in connection["endpoints"]):
                result[chain].append(connection)
    return result


def _glycan_links(text, filename, mappings, data=None):
    """Read explicit mmCIF protein-to-saccharide covalent links only."""
    result = {chain: [] for chain in mappings}
    if not filename.lower().endswith((".cif", ".mmcif")):
        return result
    if data is None:
        data = MMCIF2Dict(io.StringIO(text))
    component_ids = data.get("_chem_comp.id", [])
    component_types = data.get("_chem_comp.type", [])
    if len(component_ids) != len(component_types):
        return result
    sugars = {str(identifier).upper(): kind for identifier, kind in zip(component_ids, component_types, strict=True)
              if "saccharide" in str(kind).casefold()}
    if not sugars:
        return result
    names = (
        "conn_type_id", "id", "ptnr1_auth_asym_id", "ptnr1_auth_seq_id",
        "pdbx_ptnr1_PDB_ins_code", "ptnr1_label_comp_id",
        "ptnr2_auth_asym_id", "ptnr2_auth_seq_id", "pdbx_ptnr2_PDB_ins_code",
        "ptnr2_label_comp_id",
    )
    columns = [data.get("_struct_conn." + name, []) for name in names]
    if len({len(column) for column in columns}) != 1:
        return result
    indexes = {}
    for chain, positions in mappings.items():
        index, duplicates = {}, set()
        for position, author in enumerate(positions, 1):
            if not author:
                continue
            key = (int(author[0]), str(author[1] or "").strip())
            if key in index:
                duplicates.add(key)
            else:
                index[key] = position
        indexes[chain] = {key: value for key, value in index.items() if key not in duplicates}

    seen = set()
    for kind, record, chain1, number1, insertion1, comp1, chain2, number2, insertion2, comp2 in zip(*columns):
        if str(kind).casefold() not in {"covale", "glycosyl", "glycosid"}:
            continue
        comp1, comp2 = str(comp1).strip().upper(), str(comp2).strip().upper()
        left_is_sugar, right_is_sugar = comp1 in sugars, comp2 in sugars
        if left_is_sugar == right_is_sugar:
            continue
        protein = (chain2, number2, insertion2, comp2) if left_is_sugar else (
            chain1, number1, insertion1, comp1)
        carbohydrate = (chain1, number1, insertion1, comp1) if left_is_sugar else (
            chain2, number2, insertion2, comp2)

        def endpoint(raw, chemical_type="", map_sequence=True):
            chain, residue, insertion, name = raw
            chain, residue = str(chain).strip(), str(residue).strip()
            if not chain or chain in {".", "?"} or not residue.lstrip("-").isdigit():
                return None
            insertion = "" if str(insertion).strip() in {"", ".", "?"} else str(insertion).strip()
            return {"chain": chain, "author_residue": [int(residue), insertion],
                    "residue_name": str(name).strip().upper(),
                    "sequence_position": indexes.get(chain, {}).get((int(residue), insertion))
                    if map_sequence else None,
                    "chemical_type": chemical_type}

        site, sugar = endpoint(protein), endpoint(carbohydrate, sugars[carbohydrate[3]], False)
        if site is None or sugar is None or site["sequence_position"] is None:
            continue
        identity = (site["chain"], tuple(site["author_residue"]),
                    sugar["chain"], tuple(sugar["author_residue"]), sugar["residue_name"])
        reverse = (sugar["chain"], tuple(sugar["author_residue"]),
                   site["chain"], tuple(site["author_residue"]), sugar["residue_name"])
        if identity in seen or reverse in seen:
            continue
        seen.add(identity)
        connection = {"kind": "glycan", "source_record": str(record),
                      "chemical_type": sugar["chemical_type"], "endpoints": [site, sugar]}
        result[site["chain"]].append(connection)
    return result


def _coordinate_model(raw, filename):
    if len(raw) > LIMIT:
        raise ValueError("Coordinate file exceeds 24 MiB.")
    is_cif = filename.lower().endswith((".cif",".mmcif"))
    text = raw.decode("utf-8-sig")
    parser = MMCIFParser() if is_cif else PDBParser(PERMISSIVE=False)
    with warnings.catch_warnings():
        warnings.filterwarnings("error", category=PDBConstructionWarning, message=".*(redefined|duplicate|discontinuous).*")
        if is_cif:
            # Depositions commonly append waters after all polymer chains.
            warnings.filterwarnings("ignore", category=PDBConstructionWarning, message="WARNING: Chain .* is discontinuous at line")
        model_set = parser.get_structure("input", io.StringIO(text))
    models = list(model_set)
    if len(models) != 1:
        raise ValueError("Choose a single-model coordinate file.")
    model = models[0]
    cif_data = MMCIF2Dict(io.StringIO(text)) if is_cif else None
    return text, model, cif_data


def parse_coordinates(raw, filename, component):
    text, model, cif_data = _coordinate_model(raw, filename)
    is_cif = filename.lower().endswith((".cif",".mmcif"))
    mappings = {}
    coverage = {}
    if component["kind"] == "AA":
        mappings, coverage = (_cif_mapping_data(text,component["seq"],model,cif_data)
                              if is_cif else _pdb_mapping_data(text,component["seq"],model))
    output = io.StringIO()
    writer = PDBIO()
    writer.set_structure(model)
    writer.save(output)
    return dict(raw=raw, sha=hashlib.sha256(raw).hexdigest(), filename=filename, display=output.getvalue(),
                component=component["id"], mappings=mappings, coverage=coverage,
                disulfides=_disulfide_links(text, filename, mappings, cif_data),
                glycans=_glycan_links(text, filename, mappings, cif_data), chains=[c.id for c in model])


def interface_contacts(raw, filename, target_sequence, target_chain, partner_chain, target_mapping):
    """Return observed protein residue pairs with heavy-atom distance at most 5 Å."""
    if not isinstance(target_chain, str) or not target_chain.strip() or target_chain == partner_chain:
        raise ValueError("Choose a different protein partner chain.")
    if not isinstance(partner_chain, str) or not partner_chain.strip():
        raise ValueError("Choose a protein context chain.")
    if not isinstance(target_mapping, list) or not target_mapping:
        raise ValueError("The selected structure has no exact sequence mapping.")
    text, model, cif_data = _coordinate_model(raw, filename)
    if target_chain not in model or partner_chain not in model:
        raise ValueError("The selected protein chain is unavailable in the saved coordinates.")
    is_cif = filename.lower().endswith((".cif", ".mmcif"))
    exact_mapping = (_cif_mapping_data(text, target_sequence, model, cif_data)[0].get(target_chain)
                     if is_cif else _pdb_mapping_data(text, target_sequence, model)[0].get(target_chain))
    if exact_mapping != target_mapping:
        raise ValueError("The saved residue mapping differs from the coordinate source.")

    position_by_author = {}
    ambiguous = set()
    for position, key in enumerate(target_mapping, 1):
        if key is None:
            continue
        if (not isinstance(key, list) or len(key) != 2 or type(key[0]) is not int or
                not isinstance(key[1], str)):
            raise ValueError("The saved residue mapping is invalid.")
        author = (key[0], key[1].strip())
        if author in position_by_author:
            ambiguous.add(author)
        else:
            position_by_author[author] = position
    for author in ambiguous:
        position_by_author.pop(author, None)

    def observed_atoms(chain_id):
        residues = {}
        for residue in model[chain_id]:
            if not is_aa(residue, standard=False):
                continue
            atoms = []
            for atom in residue.get_atoms():
                occupancy = atom.occupancy
                if occupancy is None or occupancy <= 0 or not np.isfinite(atom.coord).all():
                    continue
                element = str(atom.element or "").strip().upper()
                atom_name = atom.get_name().strip().lstrip("0123456789").upper()
                if element in {"H", "D"} or (not element and atom_name.startswith(("H", "D"))):
                    continue
                atoms.append(atom)
            if atoms:
                residues[residue] = atoms
        return residues

    target_residues = observed_atoms(target_chain)
    partner_residues = observed_atoms(partner_chain)
    if not target_residues or not partner_residues:
        raise ValueError("Both selected chains need observed protein heavy-atom coordinates.")
    atoms = [atom for groups in (target_residues.values(), partner_residues.values()) for group in groups
             for atom in group]
    candidates = NeighborSearch(atoms).search_all(5.000001, level="R")
    pairs = []
    for left, right in candidates:
        left_chain, right_chain = left.get_parent().id, right.get_parent().id
        if left_chain == target_chain and right_chain == partner_chain:
            target_residue, partner_residue = left, right
        elif right_chain == target_chain and left_chain == partner_chain:
            target_residue, partner_residue = right, left
        else:
            continue
        target_author = (int(target_residue.id[1]), str(target_residue.id[2]).strip())
        target_position = position_by_author.get(target_author)
        if target_position is None:
            continue
        target_coordinates = np.asarray([atom.coord for atom in target_residues[target_residue]], dtype=float)
        partner_coordinates = np.asarray([atom.coord for atom in partner_residues[partner_residue]], dtype=float)
        difference = target_coordinates[:, None, :] - partner_coordinates[None, :, :]
        minimum_sq = float(np.einsum("ijk,ijk->ij", difference, difference).min())
        if minimum_sq > 25.0 + 1e-10:
            continue
        partner_author = (int(partner_residue.id[1]), str(partner_residue.id[2]).strip())
        pairs.append({
            "target": {"chain": target_chain, "sequence_position": target_position,
                       "author_residue": list(target_author), "residue_name": target_residue.resname.upper()},
            "partner": {"chain": partner_chain, "sequence_position": None,
                        "author_residue": list(partner_author), "residue_name": partner_residue.resname.upper()},
            "minimum_distance_angstrom": float(np.sqrt(minimum_sq)),
        })
    pairs.sort(key=lambda pair: (pair["target"]["sequence_position"],
                                pair["partner"]["author_residue"][0],
                                pair["partner"]["author_residue"][1]))
    return {"target_chain": target_chain, "partner_chain": partner_chain,
            "cutoff_angstrom": 5.0, "pairs": pairs}


def preview(path, component):
    if path.stat().st_size > LIMIT:
        raise ValueError("Coordinate file exceeds 24 MiB.")
    return parse_coordinates(path.read_bytes(),path.name,component)


def save(path, packet, chain, origin):
    if chain is not None and chain not in packet["mappings"]:
        raise ValueError("The selected chain lacks an exact sequence match.")
    if origin not in {"Unknown", "Experimental", "Predicted", "Reference"}:
        raise ValueError("Specify the coordinate origin.")
    with connection(path) as db:
        db.execute("INSERT OR IGNORE INTO source VALUES(?,?)",(packet["sha"],packet["raw"]))
        db.execute("INSERT INTO structure VALUES(?,?,?,?,?,?,?,?,?)",
                   (uid(),packet["component"],packet["filename"],packet["sha"],now(),chain or "",origin,
                    packet["display"],json.dumps({"positions":packet["mappings"].get(chain,[]),
                        "coverage":packet.get("coverage",{}).get(chain),
                        "disulfides":packet.get("disulfides",{}).get(chain,[]),
                        "glycans":packet.get("glycans",{}).get(chain,[]),"version":5})))


def alpha_carbons(data):
    model = PDBParser(PERMISSIVE=False).get_structure("coordinates",io.StringIO(data["display_pdb"]))[0]
    chain = model[data["chain"]]
    atoms = {}
    for index,key in enumerate(data["mapping"],1):
        if key is None:
            continue
        residue = chain.child_dict.get((" ",key[0],key[1] or " "))
        atom = residue["CA"] if residue is not None and "CA" in residue else None
        if atom is not None and not atom.is_disordered() and atom.occupancy and atom.occupancy>0:
            if np.isfinite(atom.coord).all():
                atoms[index] = atom
    return atoms


def superpose(fixed,moving,columns):
    """Return a proper rigid transform for the observed, unambiguous Cα pairs."""
    if not fixed["mapping"] or not moving["mapping"]:
        raise ValueError("Both structures need a mapped protein chain.")
    fixed_atoms,moving_atoms = alpha_carbons(fixed),alpha_carbons(moving)
    pairs = [[a,b] for a,b in columns if a in fixed_atoms and b in moving_atoms]
    if len(pairs)<3:
        raise ValueError("Superposition needs at least three shared, unambiguous Cα atoms.")
    atom_sets = ([fixed_atoms[a] for a,_ in pairs],[moving_atoms[b] for _,b in pairs])
    for atoms in atom_sets:
        positions = np.array([a.coord for a in atoms],dtype=float)
        if np.linalg.matrix_rank(positions-positions.mean(axis=0),tol=1e-6)<2:
            raise ValueError("The matched Cα atoms lie on a line.")
    fit = Superimposer()
    fit.set_atoms(*atom_sets)
    rotation,translation = fit.rotran
    return dict(rotation=rotation.tolist(),translation=translation.tolist(),rmsd=float(fit.rms),
                pairs=pairs,correspondence=columns)
