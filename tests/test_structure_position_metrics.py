import hashlib
import json

import pytest

from antibody_insight import imports, project


def setup_project(tmp_path):
    path=tmp_path/"StructurePositions.ais"
    project.create_project(path)
    sequence=b">Candidate component Heavy chain\nACD\n"
    component=project.commit(path,dict(mode="sequence",records=[dict(candidate="Candidate",component="Heavy chain",
        kind="AA",sequence="ACD",features=[],topology=None)],sha=hashlib.sha256(sequence).hexdigest(),
        raw=sequence,filename="heavy.faa"))[0]
    structures=[]
    for chain,filename,keys in [
        ("H","model-one.pdb",[[52,""],[52,"A"],[53,""]]),
        ("D","model-two.pdb",[[10,""],[11,""],[12,""]]),
    ]:
        source=filename.encode("ascii")
        source_hash=hashlib.sha256(source).hexdigest()
        structure=project.uid()
        with project.connection(path) as db:
            db.execute("INSERT OR IGNORE INTO source VALUES(?,?)",(source_hash,source))
            db.execute("INSERT INTO structure VALUES(?,?,?,?,?,?,?,?,?)",(structure,component,filename,
                source_hash,project.now(),chain,"Predicted","",json.dumps({"positions":keys,"coverage":[1,3],"version":3})))
        structures.append((structure,source_hash,chain,keys))
    return path,component,structures


def packet_for(structure,source_hash,chain,keys):
    content=("chain\tresidue_number\tinsertion_code\tsymbol\tmetric\tvalue\tunit\tconditions\tsource\n"
        "H\t52\tA\tC\tconfidence fixture\t0.91\tfixture score\tmodel seed 4\tsynthetic test data\n"
        "H\t53\t.\tD\tconfidence fixture\t\tfixture score\tmodel seed 4\tsynthetic test data\n")
    packet=imports.structure_position_metrics_input(content)
    packet.update(structure=structure,coordinate_hash=source_hash,chain=chain,
        mapping_sha256=hashlib.sha256(json.dumps(keys,separators=(",",":"),ensure_ascii=True).encode("ascii")).hexdigest())
    packet["component"]="component-placeholder"
    positions={(key[0],key[1]):index for index,key in enumerate(keys,1) if key}
    for row in packet["records"]:
        row["position"]=positions[(row["residue_number"],row["insertion_code"])]
    return packet


def test_structure_position_rows_parse_author_number_insertion_and_missing_value():
    content=("chain\tresidue_number\tinsertion_code\tsymbol\tmetric\tvalue\tunit\tconditions\tsource\n"
        "H\t52\tA\tC\tconfidence\t0.91\tscore\tmodel 4\ttool 1\n"
        "H\t53\t.\tD\tconfidence\t\tscore\tmodel 4\ttool 1\n")
    packet=imports.structure_position_metrics_input(content)
    assert packet["mode"]=="structure_position_metrics"
    assert packet["records"][0]["insertion_code"]=="A"
    assert packet["records"][1]["insertion_code"]==""
    assert packet["records"][1]["value"] is None
    assert packet["records"][1]["row_no"]==3
    assert packet["raw"]==content.encode("utf-8")


def test_structure_position_csv_file_uses_the_structure_track_mode(tmp_path):
    path=tmp_path/"structure-track.csv"
    path.write_text("chain,residue_number,insertion_code,symbol,metric,value,unit,conditions,source\n"
        "H,52,A,C,confidence,0.91,score,model 4,tool 1\n",encoding="utf-8")
    packet=imports.parse_file(path)
    assert packet["mode"]=="structure_position_metrics"
    assert packet["records"][0]["residue_number"]==52
    assert packet["records"][0]["insertion_code"]=="A"


@pytest.mark.parametrize("body,error",[
    ("H\t52\tA\tC\tMetric\tNaN\tscore\tmodel\ttest\n","finite"),
    ("H\t52\tAB\tC\tMetric\t1\tscore\tmodel\ttest\n","one ASCII"),
    ("H\t52\tA\tC\tMetric\t1\tscore\t\ttest\n","conditions and source"),
    ("H\t52\tA\tC\tMetric\t1\tscore\tmodel\ttest\nH\t052\tA\tC\tMetric\t2\tscore\tmodel\ttest\n","Duplicate"),
])
def test_invalid_structure_position_rows_are_rejected(body,error):
    content="chain\tresidue_number\tinsertion_code\tsymbol\tmetric\tvalue\tunit\tconditions\tsource\n"+body
    with pytest.raises(ValueError,match=error):
        imports.structure_position_metrics_input(content)


def test_saved_structure_track_is_bound_to_one_structure_and_author_mapping(tmp_path):
    path,component,structures=setup_project(tmp_path)
    structure,coordinate_hash,chain,keys=structures[0]
    packet=packet_for(structure,coordinate_hash,chain,keys)
    packet["component"]=component
    project.commit_structure_position_metrics(path,packet,component,structure)
    with project.connection(path) as db:
        active=project.position_metrics(db,component,1,3,"",structure)
        other=project.position_metrics(db,component,1,3,"",structures[1][0])
        selected=project.position_metrics(db,component,1,3,active["tracks"][0]["key"],structure)
        saved_source=db.execute("SELECT bytes FROM source WHERE hash=?",(packet["sha"],)).fetchone()[0]
    assert active["tracks"][0]["kind"]=="External structure"
    assert active["tracks"][0]["structure_id"]==structure
    assert active["tracks"][0]["chain"]=="H"
    assert other["tracks"]==[]
    assert [row["position"] for row in selected["values"]]==[2,3]
    assert selected["values"][0]["insertion_code"]=="A"
    assert selected["values"][0]["residue_number"]==52
    assert [row["value"] for row in selected["values"]]==[0.91,None]
    assert saved_source==packet["raw"]


def test_commit_rejects_track_retargeted_to_another_structure(tmp_path):
    path,component,structures=setup_project(tmp_path)
    structure,coordinate_hash,chain,keys=structures[0]
    packet=packet_for(structure,coordinate_hash,chain,keys)
    packet["component"]=component
    with pytest.raises(ValueError,match="no longer belongs"):
        project.commit_structure_position_metrics(path,packet,component,structures[1][0])
    with project.connection(path) as db:
        assert not project.has_table(db,"structure_position_metric")
