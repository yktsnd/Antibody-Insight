import hashlib

import pytest

from antibody_insight import imports, project


@pytest.fixture
def sequence_project(tmp_path):
    path=tmp_path/"PositionMetrics.ais"
    project.create_project(path)
    raw=b">Candidate A component Heavy chain\nACD\n"
    packet=dict(mode="sequence",records=[dict(candidate="Candidate A",component="Heavy chain",kind="AA",
        sequence="ACD",features=[],topology=None)],sha=hashlib.sha256(raw).hexdigest(),raw=raw,filename="heavy.faa")
    component=project.commit(path,packet)[0]
    return path,component


def metric_file(tmp_path, body):
    path=tmp_path/"external-track.csv"
    path.write_text("position,symbol,metric,value,unit,conditions,source\n"+body,encoding="utf-8")
    return path


def test_position_track_retains_missing_values_source_and_range(sequence_project,tmp_path):
    path,component=sequence_project
    source=metric_file(tmp_path,
        "1,A,SAP,0,score,pH 7.4; chain H,External SAP tool 1.2\n"
        "2,C,SAP,,score,pH 7.4; chain H,External SAP tool 1.2\n"
        "3,D,SAP,2.5,score,pH 7.4; chain H,External SAP tool 1.2\n")
    packet=imports.parse_file(source)
    assert packet["mode"]=="position_metrics"
    assert [row["value"] for row in packet["records"]]==[0.0,None,2.5]
    project.commit_position_metrics(path,packet,component)
    with project.connection(path) as db:
        overview=project.position_metrics(db,component,1,3)
        assert len(overview["tracks"])==1
        selected=project.position_metrics(db,component,2,3,overview["tracks"][0]["key"])
        source_bytes=db.execute("SELECT bytes FROM source WHERE hash=?",(packet["sha"],)).fetchone()[0]
    assert selected["selected"]["minimum"]==0
    assert selected["selected"]["maximum"]==2.5
    assert selected["selected"]["positions"]==3
    assert selected["selected"]["measured"]==2
    assert selected["values"]==[
        dict(position=2,symbol="C",value=None,row_no=3),
        dict(position=3,symbol="D",value=2.5,row_no=4),
    ]
    assert source_bytes==source.read_bytes()


def test_pasted_position_track_keeps_exact_source_and_row_numbers():
    content=("position\tsymbol\tmetric\tvalue\tunit\tconditions\tsource\n"
             "1\tA\tSAP\t0.25\tscore\tchain H; pH 7.4\tExternal tool 1.2\n"
             "2\tC\tSAP\t\tscore\tchain H; pH 7.4\tExternal tool 1.2\n")
    packet=imports.position_metrics_input(content)
    assert packet["filename"]=="Pasted position metrics.tsv"
    assert packet["raw"]==content.encode("utf-8")
    assert packet["sha"]==hashlib.sha256(packet["raw"]).hexdigest()
    assert [row["row_no"] for row in packet["records"]]==[2,3]
    assert packet["records"][1]["value"] is None


@pytest.mark.parametrize("body,error",[
    ("0,A,Metric,1,score,conditions,source\n","positive 1-based"),
    ("1,A,Metric,NaN,score,conditions,source\n","finite"),
    ("1,A,Metric,1,score,,source\n","conditions and source"),
    ("1,A,Metric,1,score,conditions,source\n1,A,Metric,2,score,conditions,source\n","Duplicate"),
])
def test_invalid_position_track_rows_are_rejected(tmp_path,body,error):
    with pytest.raises(ValueError,match=error):
        imports.parse_file(metric_file(tmp_path,body))


def test_position_track_sequence_mismatch_is_atomic(sequence_project,tmp_path):
    path,component=sequence_project
    source=metric_file(tmp_path,"2,A,Metric,1,score,conditions,source\n")
    packet=imports.parse_file(source)
    with pytest.raises(ValueError,match="sequence symbol"):
        project.commit_position_metrics(path,packet,component)
    with project.connection(path) as db:
        assert not project.has_table(db,"position_metric")
        assert db.execute("SELECT COUNT(*) FROM source").fetchone()[0]==1


def test_position_track_outside_component_is_rejected(sequence_project,tmp_path):
    path,component=sequence_project
    packet=imports.parse_file(metric_file(tmp_path,"4,A,Metric,1,score,conditions,source\n"))
    with pytest.raises(ValueError,match="position or sequence symbol"):
        project.commit_position_metrics(path,packet,component)
