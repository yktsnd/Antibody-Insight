import pytest

from antibody_insight.alignment import align_stack


def track(candidate, sequence):
    return {"id": candidate, "candidate": candidate, "candidate_label": candidate,
            "label": "Heavy chain", "kind": "AA", "sequence": sequence}


def test_stacked_alignment_keeps_insertions_deletions_and_candidate_positions():
    result = align_stack(track("base", "ACDEFG"), [
        track("insert", "ACDMEFG"),
        track("deletion", "ACDFG"),
    ])

    assert result["independent_pairwise"] is True
    assert len(result["tracks"]) == 3
    assert result["columns"] == [
        {"base_position": 1, "insertion_after": None},
        {"base_position": 2, "insertion_after": None},
        {"base_position": 3, "insertion_after": None},
        {"base_position": None, "insertion_after": 3},
        {"base_position": 4, "insertion_after": None},
        {"base_position": 5, "insertion_after": None},
        {"base_position": 6, "insertion_after": None},
    ]
    assert result["tracks"][0]["letters"] == list("ACD–EFG")
    assert result["tracks"][1]["letters"] == list("ACDMEFG")
    assert result["tracks"][2]["letters"] == list("ACD––FG")
    assert result["tracks"][2]["positions"] == [1, 2, 3, None, None, 4, 5]


def test_stacked_alignment_rejects_unlike_molecule_types_and_oversized_groups():
    with pytest.raises(ValueError, match="same molecule type"):
        align_stack(track("base", "ACDEFG"), [
            {"kind": "DNA", "sequence": "ACGT", "candidate": "DNA"},
        ])
    with pytest.raises(ValueError, match="between 1 and 1"):
        align_stack(track("base", "ACDEFG"), [track("one", "ACDEFG"), track("two", "ACDEFG")], limit=1)
