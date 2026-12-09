from pathlib import Path

import pytest

from antibody_insight import structures


ROOT = Path(__file__).resolve().parents[1]


def interface_fixture(distance=5.0, occupancy=1.0, atom_name="C", element="C"):
    text = (ROOT / "examples" / "synthetic-peptide.pdb").read_text(encoding="ascii")
    text = "\n".join(line for line in text.splitlines() if not line.startswith("END")) + "\n"
    x, y = 2.1, 1.32
    text += (f"ATOM     20 {atom_name:>4s} ALA B   1    {x:8.3f}{y:8.3f}{distance:8.3f}"
             f"{occupancy:6.2f}{0.0:6.2f}          {element:>2s}\nEND   \n")
    return text.encode("ascii")


def analyze(raw):
    filename = "synthetic-interface.pdb"
    packet = structures.parse_coordinates(raw, filename, {"id": "target", "kind": "AA", "seq": "MA"})
    mapping = packet["mappings"]["A"]
    return structures.interface_contacts(raw, filename, "MA", "A", "B", mapping)


def test_interface_contacts_include_exact_five_angstrom_heavy_atom_pair_and_map_target():
    result = analyze(interface_fixture())

    assert result["cutoff_angstrom"] == 5.0
    assert result["target_chain"] == "A"
    assert result["partner_chain"] == "B"
    assert result["pairs"] == [{
        "target": {"chain": "A", "sequence_position": 1,
                   "author_residue": [10, ""], "residue_name": "MET"},
        "partner": {"chain": "B", "sequence_position": None,
                    "author_residue": [1, ""], "residue_name": "ALA"},
        "minimum_distance_angstrom": 5.0,
    }]


def test_interface_contacts_exclude_distances_above_cutoff_and_zero_occupancy():
    outside = analyze(interface_fixture(distance=5.001))

    assert outside["pairs"] == []
    with pytest.raises(ValueError, match="observed protein heavy-atom coordinates"):
        analyze(interface_fixture(occupancy=0.0))


def test_interface_contacts_exclude_hydrogen_only_proximity():
    with pytest.raises(ValueError, match="observed protein heavy-atom coordinates"):
        analyze(interface_fixture(atom_name="H", element="H"))


@pytest.mark.parametrize("target,partner", [("A", "A"), ("A", "missing")])
def test_interface_contacts_reject_same_or_missing_partner_chain(target, partner):
    raw = interface_fixture()
    packet = structures.parse_coordinates(raw, "synthetic-interface.pdb",
                                          {"id": "target", "kind": "AA", "seq": "MA"})
    with pytest.raises(ValueError, match="different protein partner chain|unavailable"):
        structures.interface_contacts(raw, "synthetic-interface.pdb", "MA", target, partner,
                                       packet["mappings"]["A"])


def test_interface_contacts_reject_nonprotein_partner():
    raw = (ROOT / "examples" / "synthetic-peptide.pdb").read_bytes()
    packet = structures.parse_coordinates(raw, "synthetic-peptide.pdb",
                                          {"id": "target", "kind": "AA", "seq": "MA"})
    with pytest.raises(ValueError, match="unavailable|protein heavy-atom coordinates"):
        structures.interface_contacts(raw, "synthetic-peptide.pdb", "MA", "A", "Z",
                                       packet["mappings"]["A"])


def test_interface_contacts_reject_mapping_that_differs_from_exact_coordinate_source():
    raw = interface_fixture()
    packet = structures.parse_coordinates(raw, "synthetic-interface.pdb",
                                          {"id": "target", "kind": "AA", "seq": "MA"})
    incorrect = [[10, "A"], [10, ""]]
    with pytest.raises(ValueError, match="differs from the coordinate source"):
        structures.interface_contacts(raw, "synthetic-interface.pdb", "MA", "A", "B", incorrect)
