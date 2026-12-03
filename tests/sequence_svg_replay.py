"""Replay sequence-view SVG export in the real Windows WebView2 GUI."""
import argparse
import base64
import hashlib
import json
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

from playwright.sync_api import expect

from desktop_replay import run
from file_replay import choose_file
from antibody_insight import imports, project


def verify(output, executable=None):
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-sequence-svg-") as temp:
        root = Path(temp)
        database = root / "Sequence comparison.ais"
        project.create_project(database)
        sequences = root / "sequence-candidates.csv"
        sequences.write_text(
            "candidate,component,kind,sequence\n"
            "Reference candidate,Heavy chain,AA,ACDEFGHIKLMNPQRSTVWY\n"
            "Variant candidate,Heavy chain,AA,ACDDFGHIKLMNPQSTVWY\n"
            "Repeat A,Long repeat,AA,AAAA\n"
            "Repeat B,Short repeat,AA,AAA\n"
            "Long DNA candidate,Plasmid,DNA," + "ATGC" * 30 + "\n",
            encoding="ascii",
        )
        project.commit(database, imports.parse_file(sequences))
        parts = {component["label"]: component["id"] for component in project.summary(database)["components"]}
        destination = root / "sequence-comparison.svg"

        def exercise(page, pid):
            page_errors = []
            page.on("pageerror", lambda error: page_errors.append(str(error)))
            page.locator("#tree .part").first.click()
            expect(page.locator("#identity")).to_have_text("Reference candidate / Heavy chain", timeout=20000)
            page.locator("#tree .part").nth(1).click()
            expect(page.locator("#identity")).to_have_text("Variant candidate / Heavy chain")
            page.locator("#reference").select_option(label="Reference candidate / Heavy chain")
            expect(page.get_by_role("button", name="Align sequences")).to_be_enabled()
            page.get_by_role("button", name="Align sequences").click()
            expect(page.locator("#sequenceBody .sequence-line")).to_have_count(2)
            expect(page.locator("#exportSequence")).to_be_enabled()
            query_cells = page.locator("#sequenceBody .sequence-line").nth(0).locator(".base")
            query_cells.nth(3).click()
            expect(query_cells.nth(3)).to_have_attribute("aria-pressed", "true")
            page.screenshot(path=str(output.with_suffix(".png")))
            page.locator("#exportSequence").click()
            choose_file(pid, destination)
            wait_for_file(page, destination, root, page_errors)

            xml = ET.parse(destination)
            root_svg = xml.getroot()
            assert root_svg.tag == "{http://www.w3.org/2000/svg}svg"
            texts = "\n".join(text for text in root_svg.itertext())
            assert "Variant candidate / Heavy chain" in texts
            assert "Reference candidate / Heavy chain" in texts
            assert "component key" in texts and "SHA-256" in texts
            assert "Multiple optimal alignments" not in texts
            assert "Alignment ·" in texts and "letter identity" in texts
            fills = [item.attrib.get("fill") for item in root_svg.iter() if item.tag.endswith("}rect")]
            assert "#076b62" in fills, fills
            assert "#ffdfb5" in fills, fills
            alignment_state = page.evaluate("""() => ({unique:alignment.unique, method:alignment.method,
              matches:alignment.matches, paired:alignment.paired, columns:alignment.columns,
              querySequence:detail.seq, referenceSequence:reference.seq, selectedPosition:view.position})""")
            assert alignment_state["unique"] is True, alignment_state
            assert alignment_state["selectedPosition"] == 4, alignment_state
            letters_by_y = {}
            for item in root_svg.iter():
                if item.tag.endswith("}text") and item.attrib.get("font-size") == "15":
                    letters_by_y.setdefault(float(item.attrib["y"]), []).append(
                        (float(item.attrib["x"]), item.text or ""))
            letter_rows = ["".join(text for _x, text in sorted(row))
                           for _y, row in sorted(letters_by_y.items())]
            expected_query = "".join("–" if query is None else alignment_state["querySequence"][query-1]
                                     for query, _reference in alignment_state["columns"])
            expected_reference = "".join("–" if reference is None else alignment_state["referenceSequence"][reference-1]
                                         for _query, reference in alignment_state["columns"])
            assert letter_rows == [expected_query, expected_reference], (letter_rows, expected_query, expected_reference)
            output.with_name("sequence-comparison.svg").write_bytes(destination.read_bytes())
            render_svg(page, destination, output.with_name("sequence-svg-rendered.png"))

            page.get_by_role("button", name="Raw positions", exact=True).click()
            raw_state = page.evaluate("""() => ({query:detail.seq, reference:reference.seq})""")
            raw_destination = root / "raw-position-comparison.svg"
            page.locator("#exportSequence").click()
            choose_file(pid, raw_destination)
            wait_for_file(page, raw_destination, root, page_errors)
            output.with_name("unaligned-position-comparison.svg").write_bytes(raw_destination.read_bytes())
            raw_svg = ET.parse(raw_destination).getroot()
            raw_text = "\n".join(item.text or "" for item in raw_svg.iter()
                                   if item.tag.endswith("}text"))
            raw_letters = {}
            for item in raw_svg.iter():
                if item.tag.endswith("}text") and item.attrib.get("font-size") == "15":
                    raw_letters.setdefault(float(item.attrib["y"]), []).append(
                        (float(item.attrib["x"]), item.text or ""))
            raw_rows = ["".join(text for _x, text in sorted(row)) for _y, row in sorted(raw_letters.items())]
            expected_raw_reference = raw_state["reference"][:len(raw_state["query"])]
            assert raw_rows == [raw_state["query"], expected_raw_reference], {
                "actual": raw_rows, "expected": [raw_state["query"], expected_raw_reference]
            }
            assert "Unaligned record-position comparison" in raw_text
            assert "differences compare equal record positions without alignment" in raw_text
            render_svg(page, raw_destination, output.with_name("raw-position-rendered.png"))

            page.get_by_role("button", name="Long repeat", exact=False).click()
            page.locator("#reference").select_option(value=parts["Short repeat"])
            page.get_by_role("button", name="Align sequences", exact=True).click()
            expect(page.locator("#sequenceBody")).to_contain_text("Multiple optimal alignments")
            assert page.get_by_role("button", name="Inspect aligned reference").count() == 0
            ambiguous_state = page.evaluate("""() => ({unique:alignment.unique, method:alignment.method,
              columns:alignment.columns, querySequence:detail.seq, referenceSequence:reference.seq})""")
            assert ambiguous_state["unique"] is False, ambiguous_state
            ambiguous_destination = root / "ambiguous-sequence.svg"
            page.locator("#exportSequence").click()
            choose_file(pid, ambiguous_destination)
            wait_for_file(page, ambiguous_destination, root, page_errors)
            output.with_name("ambiguous-sequence.svg").write_bytes(ambiguous_destination.read_bytes())
            ambiguous_svg = ET.parse(ambiguous_destination).getroot()
            ambiguous_text = "\n".join(item.text or "" for item in ambiguous_svg.iter()
                                        if item.tag.endswith("}text"))
            assert "Multiple optimal alignments" in ambiguous_text
            ambiguous_letters = {}
            for item in ambiguous_svg.iter():
                if item.tag.endswith("}text") and item.attrib.get("font-size") == "15":
                    ambiguous_letters.setdefault(float(item.attrib["y"]), []).append(
                        (float(item.attrib["x"]), item.text or ""))
            ambiguous_rows = ["".join(text for _x, text in sorted(row))
                              for _y, row in sorted(ambiguous_letters.items())]
            ambiguous_query = "".join("–" if query is None else ambiguous_state["querySequence"][query-1]
                                      for query, _reference in ambiguous_state["columns"])
            ambiguous_reference = "".join("–" if reference is None else ambiguous_state["referenceSequence"][reference-1]
                                          for _query, reference in ambiguous_state["columns"])
            assert ambiguous_rows == [ambiguous_query, ambiguous_reference]
            render_svg(page, ambiguous_destination, output.with_name("ambiguous-sequence-rendered.png"))

            page.locator("#reference").select_option(label="None")
            page.get_by_role("button", name="Plasmid", exact=False).click()
            expect(page.locator("#identity")).to_contain_text("Long DNA candidate / Plasmid")
            page.locator("#sequenceZoom").evaluate("""element => {
              element.value='0'; element.dispatchEvent(new Event('input',{bubbles:true}));
            }""")
            expect(page.locator("#exportSequence")).to_be_disabled()
            page.locator("#sequenceZoom").evaluate("""element => {
              element.value='700'; element.dispatchEvent(new Event('input',{bubbles:true}));
            }""")
            expect(page.locator("#exportSequence")).to_be_enabled()
            dna_destination = root / "visible-dna.svg"
            page.locator("#exportSequence").click()
            choose_file(pid, dna_destination)
            wait_for_file(page, dna_destination, root, page_errors)
            output.with_name("visible-dna.svg").write_bytes(dna_destination.read_bytes())
            dna_svg = ET.parse(dna_destination).getroot()
            dna_text = "\n".join(item.text or "" for item in dna_svg.iter()
                                    if item.tag.endswith("}text"))
            assert "Long DNA candidate / Plasmid" in dna_text
            assert "DNA · 120 nt" in dna_text and "Record positions" in dna_text
            assert "difference/gap" not in dna_text
            render_svg(page, dna_destination, output.with_name("visible-dna-rendered.png"))
            details = {
                "pass": True,
                "dataset": "synthetic AA alignments and visible DNA range",
                "alignment_unique": alignment_state["unique"],
                "alignment_method": alignment_state["method"],
                "matches": alignment_state["matches"],
                "paired_columns": alignment_state["paired"],
                "columns": len(alignment_state["columns"]),
                "selected_query_position": alignment_state["selectedPosition"],
                "svg_bytes": destination.stat().st_size,
                "svg_sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
                "svg_contains_candidate_ids_and_sources": True,
                "svg_contains_selected_and_difference_colors": True,
                "unaligned_position_comparison_explicit": "Unaligned record-position comparison" in raw_text,
                "ambiguous_alignment_warning_preserved": "Multiple optimal alignments" in ambiguous_text,
                "ambiguous_alignment_transfer_disabled": True,
                "ambiguous_svg_matches_displayed_columns": ambiguous_rows == [ambiguous_query, ambiguous_reference],
                "dna_full_range_export_disabled_above_96": True,
                "dna_zoomed_range_svg": "DNA · 120 nt" in dna_text,
            }
            output.write_text(json.dumps(details, indent=2), encoding="utf-8")

        result = run(database, output.parent, False, executable, exercise)
        details = json.loads(output.read_text(encoding="utf-8"))
        details.update(webview=result["webview"], page_errors=result["errors"])
        output.write_text(json.dumps(details, indent=2), encoding="utf-8")
        return result


def render_svg(page, source, screenshot):
    svg_uri = "data:image/svg+xml;base64," + base64.b64encode(source.read_bytes()).decode("ascii")
    svg_page = page.context.new_page()
    svg_page.set_content(f'<html><body style="margin:0;background:#eef4f1"><img style="max-width:100%;height:auto" src="{svg_uri}"></body></html>')
    expect(svg_page.locator("img")).to_have_js_property("complete", True)
    assert svg_page.locator("img").evaluate("image => image.naturalWidth") == 1080
    svg_page.screenshot(path=str(screenshot), full_page=True)
    svg_page.close()


def wait_for_file(page, path, folder, page_errors):
    for _ in range(50):
        if path.is_file() and path.stat().st_size > 0:
            return
        page.wait_for_timeout(100)
    raise AssertionError({"path": path.name, "status": page.locator("#status").inner_text(),
                          "page_errors": page_errors, "files": [item.name for item in folder.iterdir()]})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.executable)
