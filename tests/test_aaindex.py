import hashlib

import pytest

from antibody_insight import aaindex


PAIRS = "A/L R/K N/M D/F C/P Q/S E/T G/W H/Y I/V"


def record(accession, values):
    return (f"H {accession}\nD Synthetic scale for parser verification\nR PMID: 12345678\n"
            f"A Example, A.\nT Test scale\nJ Test journal\nI {PAIRS}\n"
            f"  {' '.join(values[:10])}\n  {' '.join(values[10:])}\n//\n")


def test_aaindex1_pair_order_maps_both_numeric_rows_to_their_residues():
    values = [str(value) for value in range(1, 21)]
    source = record("TEST000001", values).encode("ascii")

    parsed = aaindex.parse_source(source, "synthetic.aaindex")
    entry = parsed["entries"][0]

    assert parsed["source_sha256"] == hashlib.sha256(source).hexdigest()
    assert parsed["file_name"] == "synthetic.aaindex"
    assert entry["values"] == dict(zip("ARNDCQEGHILKMFPSTWYV", map(float, range(1, 21))))
    assert entry["reference_id"] == "PMID: 12345678"


def test_missing_values_are_preserved_and_invalid_records_are_reported():
    values = [str(value) for value in range(1, 21)]
    values[18] = "NA"
    invalid = record("TEST000002", values).replace("A/L R/K", "A/L A/K")
    source = (invalid + record("TEST000001", values)).encode("ascii")

    parsed = aaindex.parse_source(source)

    assert [entry["accession"] for entry in parsed["entries"]] == ["TEST000001"]
    assert parsed["entries"][0]["values"]["Y"] is None
    assert parsed["issues"][0]["reason"] == "I line must cover each standard amino acid exactly once"


def test_duplicate_accessions_are_not_silently_accepted():
    values = [str(value) for value in range(1, 21)]
    parsed = aaindex.parse_source((record("TEST000001", values) * 2).encode("ascii"))

    assert len(parsed["entries"]) == 1
    assert parsed["issues"][0]["reason"] == "duplicate accession"


@pytest.mark.parametrize("source", [b"", b"not an AAindex1 file\n", b"\xff"])
def test_empty_malformed_or_non_utf8_sources_are_rejected(source):
    with pytest.raises(ValueError):
        aaindex.parse_source(source)
