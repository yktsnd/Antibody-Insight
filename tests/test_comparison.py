import math
from pathlib import Path

import pytest

from antibody_insight import codon_metrics, comparison, imports, project
from antibody_insight.comparison import pearson, series_values


@pytest.mark.parametrize(("x","y","expected"),[
    ([0,1,2],[1,3,2],0.5),
    ([1e300,2e300,3e300],[0,-1,-2],-1),
    ([1,2],[2,4],None),
    ([3,3],[2,5],None),
    ([1],[9],None),
    ([],[],None),
])
def test_correlation_of_included_candidates(x,y,expected):
    value=pearson([dict(x=a,y=b) for a,b in zip(x,y)])
    if expected is None:
        assert value is None
    else:
        assert math.isclose(value,expected,abs_tol=1e-12)


def test_explicit_replicates_contribute_one_mean_and_unknown_remains_missing():
    context=dict(metric="Signal",unit="AU",kind="Measured",conditions="buffer",source="Worksheet",candidate="A")
    raw=[dict(context,value=v,statistic="Individual",replicate_set="group") for v in (0,2,4,None)]
    summary=[dict(context,value=2,origin="Calculated")]
    axis=["Signal","AU","Measured","buffer","Worksheet"]
    result,source=series_values(raw,summary,axis)
    assert result["A"]==[{"value":2,"basis":"Calculated mean","component":None,"feature_index":None}]
    assert [r["value"] for r in source]==[0,2,4,None]
    raw.append(dict(context,value=3,statistic="Individual",replicate_set=""))
    result,_=series_values(raw,summary,axis)
    assert len(result["A"])==2
    with pytest.raises(ValueError):
        series_values(raw,summary,["Signal","mg","Measured","buffer","Worksheet"])


def test_reported_statistic_is_not_labeled_as_a_mean():
    context=dict(metric="External score",unit="reported score",kind="Reference computed",
                 conditions="source condition",source="DOI",candidate="A")
    raw=[dict(context,value=2.5,statistic="Reported",replicate_set="")]
    summary=[dict(context,value=2.5,origin="Reported",statistic="Reported")]
    axis=["External score","reported score","Reference computed","source condition","DOI"]

    values,_records=series_values(raw,summary,axis)

    assert values["A"][0]["basis"]=="Reported value"
    assert values["A"][0]["value"]==2.5


def test_comparison_can_use_an_explicit_candidate_range(tmp_path):
    db=tmp_path/"Range.ais"
    project.create_project(db)
    sequences=tmp_path/"Sequences.csv"
    sequences.write_text("candidate,component,kind,sequence\n"+
        "A,Chain,AA,MA\nB,Chain,AA,MA\nC,Chain,AA,MA\n",encoding="utf-8")
    project.commit(db,imports.parse_file(sequences))
    readings=tmp_path/"Readings.csv"
    readings.write_text(
        "candidate,metric,value,unit,kind,sample,conditions,source,event_time\n"
        "A,X input,1,AU,Computed,,buffer X,Sheet X,\n"
        "B,X input,2,AU,Computed,,buffer X,Sheet X,\n"
        "C,X input,3,AU,Computed,,buffer X,Sheet X,\n"
        "C,X input,5,AU,Computed,,buffer X,Sheet X,\n"
        "A,Y output,2,mg,Measured,Sample A,buffer Y,Sheet Y,\n"
        "B,Y output,4,mg,Measured,Sample B,buffer Y,Sheet Y,\n"
        "C,Y output,6,mg,Measured,Sample C,buffer Y,Sheet Y,\n",encoding="utf-8")
    project.commit(db,imports.parse_file(readings))
    candidates={row["label"]:row["id"] for row in project.summary(db)["candidates"]}
    x=["X input","AU","Computed","buffer X","Sheet X"]
    y=["Y output","mg","Measured","buffer Y","Sheet Y"]

    result=comparison.compare(db,x,y,[candidates["B"],candidates["A"]])

    assert [row["label"] for row in result["pairs"]]==["B","A"]
    assert result["n"]==2 and result["r"] is None
    assert {row["candidate"] for row in result["records"]["x"]}=={candidates["A"],candidates["B"]}
    all_rows=comparison.compare(db,x,y,[candidates["A"],candidates["B"],candidates["C"]])
    ambiguous=all_rows["pairs"][-1]
    assert all_rows["n"]==2 and ambiguous["x_basis"]=="Multiple values"
    assert ambiguous["y"]==6 and not ambiguous["included"]
    with pytest.raises(ValueError,match="unique candidates"):
        comparison.compare(db,x,y,[candidates["A"],candidates["A"]])
    with pytest.raises(ValueError,match="no longer in this Project"):
        comparison.compare(db,x,y,["unknown"])


def test_computed_codon_axis_keeps_exact_dna_and_cds_target_in_comparison(tmp_path):
    db=tmp_path/"Codon comparison.ais"
    source=Path(__file__).resolve().parent/"fixtures"/"cds_plus.gb"
    project.create_project(db)
    project.commit(db,imports.parse_file(source))
    overview=project.summary(db)
    candidate=overview["candidates"][0]
    component=overview["components"][0]
    detail=project.component_detail(db,component["id"])
    feature_index=next(i for i,feature in enumerate(detail["features"]) if feature["type"]=="CDS")
    analysis=codon_metrics.calculate(detail,feature_index,"human")
    project.commit_codon_analysis(db,component["id"],analysis)
    readings=tmp_path/"Titer.csv"
    readings.write_text(
        "candidate,metric,value,unit,kind,sample,conditions,source,event_time\n"
        f"{candidate['label']},Titer,12.5,mg/L,Measured,Sample 1,,Public record,\n",encoding="utf-8")
    project.commit(db,imports.parse_file(readings))
    with project.connection(db) as connection:
        rows,_summaries=project.measurements(connection)
    codon=next(row for row in rows if row["metric"]=="CAI")
    titer=next(row for row in rows if row["metric"]=="Titer")
    x=[codon[key] for key in ("metric","unit","kind","conditions","source","region")]
    y=[titer[key] for key in ("metric","unit","kind","conditions","source")]

    result=comparison.compare(db,x,y)
    pair=result["pairs"][0]
    assert result["n"]==1 and result["r"] is None
    assert pair["x"]==analysis["cai"] and pair["y"]==12.5
    assert pair["x_component"]==pair["component"]==component["id"]
    assert pair["x_feature_index"]==pair["feature_index"]==feature_index
    assert pair["y_component"] is None and pair["y_feature_index"] is None

    ambiguous_analysis=dict(analysis,feature_index=feature_index+1)
    project.commit_codon_analysis(db,component["id"],ambiguous_analysis)
    ambiguous=comparison.compare(db,x,y)["pairs"][0]
    assert ambiguous["x"] is None and ambiguous["x_basis"]=="Multiple values"
    assert not ambiguous["included"] and ambiguous["component"] is None
    assert ambiguous["feature_index"] is None
