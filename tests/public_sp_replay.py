"""Replay a published signal-peptide comparison through the Windows desktop UI."""
import argparse
import json
import tempfile
from pathlib import Path

from playwright.sync_api import expect

from desktop_replay import ROOT, run
from antibody_insight import imports, project


DOI = "10.3389/fimmu.2020.604318"
PERTUZUMAB = "Relative production · Pertuzumab Vκ1|VH3 model (IgE SP = 100%)"
TRASTUZUMAB = "Relative production · Trastuzumab Vκ1|VH3 model (IgE SP = 100%)"
P18R = "Pertuzumab · P18R SP"
P18S = "Pertuzumab · P18S SP"
VK1 = "Pertuzumab · Vκ1 SP"


def verify(output, executable=None):
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-public-sp-") as tmp:
        database = Path(tmp) / "Public signal peptide comparison.ais"
        project.create_project(database)
        sequence_path = ROOT / "examples/public-sp-variants.csv"
        measurement_path = ROOT / "examples/public-sp-production.tsv"
        sequence_packet = imports.parse_file(sequence_path)
        measurement_packet = imports.parse_file(measurement_path)
        sequences = {row["candidate"]: row["sequence"] for row in sequence_packet["records"]}
        vk1_sequence = sequences[VK1]
        assert vk1_sequence == "MDMRVPAQLLGLLLLWLPGARC" and len(vk1_sequence) == 22
        assert sequences["Pertuzumab · IgE SP"] == "MDWTWILFLVAAATRVHS"
        assert sequences["Trastuzumab · IgE SP"] == sequences["Pertuzumab · IgE SP"]
        assert sequences[P18R] == vk1_sequence[:17] + "R" + vk1_sequence[18:]
        assert sequences[P18S] == vk1_sequence[:17] + "S" + vk1_sequence[18:]
        assert len(sequences[P18R]) == len(sequences[P18S]) == len(vk1_sequence)
        assert sequences["Trastuzumab · Vκ1 SP"] == vk1_sequence
        assert sequences["Trastuzumab · P18R SP"] == sequences[P18R]
        assert sequences["Trastuzumab · P18S SP"] == sequences[P18S]
        assert sum(a != b for a, b in zip(sequences[P18R], vk1_sequence)) == 1
        assert sum(a != b for a, b in zip(sequences[P18S], vk1_sequence)) == 1
        project.commit(database, sequence_packet)
        project.commit(database, measurement_packet)

        def select_metric(page, name):
            value = page.locator("#metric option").evaluate_all(
                "(options, prefix) => options.find(option => option.textContent.startsWith(prefix))?.value", name
            )
            assert value, f"No metric option starts with {name!r}"
            page.locator("#metric").select_option(value)

        first_view = {}

        def exercise(page, _pid):
            expect(page.locator("#metric option")).to_have_count(4)
            select_metric(page, PERTUZUMAB)
            expect(page.locator("#plotInfo")).to_contain_text("4 summary values")
            expect(page.locator("#plot .point")).to_have_count(4)
            values = page.locator("#plot").evaluate("el => el.data[0].y.map(Number)")
            assert sorted(values) == [55, 56, 100, 112], values
            names = page.locator("#plot").evaluate("el => el.data[0].customdata.map(row => row[2])")
            assert set(names) == {
                "Pertuzumab · IgE SP",
                VK1,
                P18R,
                P18S,
            }, names
            page.screenshot(path=str(output.with_name("pertuzumab-sp-plot.png")))

            page.locator("#measurementDetails").click()
            expect(page.locator("#recordRows")).to_contain_text("Reported value")
            expect(page.locator("#recordRows")).not_to_contain_text("Mean")
            page.screenshot(path=str(output.with_name("reported-value-records.png")))
            page.locator("#recordsDialog .close").click()

            group = page.locator("#tree .candidate").filter(has_text=P18R).first
            group.get_by_role("button", name="Inspect candidate " + P18R, exact=True).click()
            expect(page.locator("#identity")).to_contain_text("P18R SP")
            page.locator("#reference").select_option(label=VK1 + " / SP · Vκ1 family representative (IMGT)")
            expect(page.locator("#sequenceBody .base.diff")).to_have_count(2)
            page.locator("#sequenceBody .sequence-line").nth(0).locator(".base.diff").click()
            expect(page.locator("#pos")).to_have_value("18")
            page.screenshot(path=str(output.with_name("p18r-sequence-difference.png")))

            select_metric(page, PERTUZUMAB)
            expect(page.locator("#plot .point")).to_have_count(4)
            marker_index = names.index(P18S)
            marker = page.locator("#plot .point").nth(marker_index)
            bounds = marker.bounding_box()
            assert bounds
            page.mouse.click(bounds["x"] + bounds["width"] / 2, bounds["y"] + bounds["height"] / 2)
            expect(page.locator("#identity")).to_contain_text("P18S SP")
            page.locator("#pos").fill("18")
            page.locator("#pos").press("Enter")
            expect(page.locator("#pos")).to_have_value("18")

            select_metric(page, TRASTUZUMAB)
            expect(page.locator("#plot .point")).to_have_count(4)
            trastuzumab_values = page.locator("#plot").evaluate("el => el.data[0].y.map(Number)")
            assert sorted(trastuzumab_values) == [70, 100, 170, 240], trastuzumab_values
            page.locator("#import").click()
            page.locator("#manualEntry summary").click()
            option = page.locator('#measurementFields [name="statistic"] option[value="Reported"]')
            expect(option).to_have_text("Reported value (statistic not stated)")
            page.locator("#importDialog .close").click()
            first_view.update(page.evaluate("({component:view.component,position:view.position,metric:view.metric})"))

        result = run(database, output.parent, False, executable, exercise)
        with project.connection(database) as connection:
            persisted_view = project.saved_view(connection)
        assert persisted_view["component"] == first_view["component"]
        assert persisted_view["position"] == first_view["position"] == 18
        assert persisted_view["metric"] == first_view["metric"]

        def reopen_exercise(page, _pid):
            expect(page.locator("#identity")).to_contain_text("P18S SP")
            expect(page.locator("#pos")).to_have_value("18")
            assert page.locator("#metric option:checked").inner_text().startswith(TRASTUZUMAB)
            expect(page.locator("#plotInfo")).to_contain_text("4 summary values")
            expect(page.locator("#plot .point")).to_have_count(4)
            values = page.locator("#plot").evaluate("el => el.data[0].y.map(Number)")
            assert sorted(values) == [70, 100, 170, 240], values
            page.screenshot(path=str(output.with_name("public-sp-reopened.png")))

        reopened = run(database, output.parent, False, executable, reopen_exercise)
        assert reopened["pass"] and not reopened["errors"], reopened
        snapshot = project.summary(database)
        expected = {
            ("Pertuzumab", "Relative production · Pertuzumab Vκ1|VH3 model (IgE SP = 100%)"): [55, 56, 100, 112],
            ("Trastuzumab", "Relative production · Trastuzumab Vκ1|VH3 model (IgE SP = 100%)"): [70, 100, 170, 240],
        }
        for (target, metric), values in expected.items():
            selected = [row for row in snapshot["summaries"] if row["metric"] == metric]
            assert sorted(row["value"] for row in selected) == values
            assert all(row["statistic"] == "Reported" and row["n"] is None and
                       row["sd"] is None and row["sem"] is None for row in selected)
        assert len(snapshot["candidates"]) == 8
        assert len(snapshot["components"]) == 8
        assert len(snapshot["observations"]) == 8
        assert all(row["kind"] == "Reference measured" and row["unit"] == "%" and
                   not row["sample"] and DOI in row["source"] and "IgE-SP reference = 100%" in row["conditions"]
                   for row in snapshot["observations"])
        result.update(
            source_doi=DOI,
            sequence_sha256=sequence_packet["sha"],
            measurement_sha256=measurement_packet["sha"],
            candidates=len(snapshot["candidates"]),
            signal_peptide_sequences=len(snapshot["components"]),
            published_values=len(snapshot["observations"]),
            persisted_statistics={"replicate_count": None, "sd": None, "sem": None},
            pertuzumab_values=expected[("Pertuzumab", PERTUZUMAB)],
            trastuzumab_values=expected[("Trastuzumab", TRASTUZUMAB)],
            cleavage_positions="not reported in source",
            plot_to_candidate_and_sequence=True,
            p18r_vs_p18s_residue="18",
            published_sp_sequences_verified=True,
            project_reopened=True,
            restored_view={"component": first_view["component"], "position": 18, "metric": "Trastuzumab Vκ1|VH3"},
        )
        output.write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.executable)
