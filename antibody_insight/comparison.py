"""Candidate-level comparisons of two explicitly selected observation series."""
import io
import math
import statistics
from collections import defaultdict

from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell

from . import project

FIELDS=("metric","unit","kind","conditions","source")


def series_values(records,summaries,axis):
    if not isinstance(axis,list) or len(axis) not in {len(FIELDS),len(FIELDS)+1} or not all(isinstance(v,str) for v in axis):
        raise ValueError("Choose a project metric for each axis.")
    def matches(row):
        fields=[row[k] for k in FIELDS]
        if row.get("region"):
            fields.append(row["region"])
        return fields==axis
    rows=[r for r in records if matches(r)]
    if not rows:
        raise ValueError("The selected measurement series is unavailable.")
    by_candidate=defaultdict(list)
    for summary in summaries:
        if matches(summary) and summary["value"] is not None:
            basis="Reported value" if summary.get("statistic")=="Reported" else summary["origin"]+" mean"
            error_type=("SD" if summary.get("sd") is not None else
                        "SEM" if summary.get("sem") is not None else None)
            error=summary.get("sd") if error_type=="SD" else summary.get("sem")
            by_candidate[summary["candidate"]].append({"value":summary["value"],"basis":basis,
                "error_type":error_type,"error":error,"n":summary.get("n"),
                "component":summary.get("component"),"feature_index":summary.get("feature_index"),
                "sequence_positions":summary.get("sequence_positions")})
    for row in rows:
        if row["statistic"]=="Individual" and not row["replicate_set"] and row["value"] is not None:
            by_candidate[row["candidate"]].append({"value":row["value"],"basis":"Single record",
                "error_type":None,"error":None,"n":None,
                "component":row.get("component"),"feature_index":row.get("feature_index"),
                "sequence_positions":row.get("sequence_positions")})
    return by_candidate,rows


def pearson(points):
    # With two pairs, Pearson r is necessarily +1 or -1 and gives a false
    # impression of evidence. Keep the coefficient hidden until n >= 3.
    if len(points)<3:
        return None
    axes=[]
    for field in ("x","y"):
        values=[p[field] for p in points]
        if min(values)==max(values):
            return None
        # Scaling by a power of two preserves significant bits at large magnitudes.
        exponent=math.frexp(max(map(abs,values)))[1]
        axes.append([math.ldexp(v,-exponent) for v in values])
    try:
        return statistics.correlation(*axes)
    except statistics.StatisticsError:
        return None


def compare(path,x_axis,y_axis,candidate_ids=None):
    if x_axis==y_axis:
        raise ValueError("Choose two different metric series.")
    if candidate_ids is not None and (
            not isinstance(candidate_ids,list) or not candidate_ids
            or any(not isinstance(value,str) or not value for value in candidate_ids)
            or len(set(candidate_ids))!=len(candidate_ids)):
        raise ValueError("Choose one or more unique candidates for this comparison.")
    with project.connection(path) as db:
        db.execute("BEGIN")
        rows,summaries=project.measurements(db)
        all_candidates=list(db.execute("SELECT id,label FROM candidate ORDER BY rowid"))
    if candidate_ids is None:
        candidates=all_candidates
    else:
        by_id={row["id"]:row for row in all_candidates}
        if any(candidate not in by_id for candidate in candidate_ids):
            raise ValueError("The selected candidates are no longer in this Project.")
        candidates=[by_id[candidate] for candidate in candidate_ids]
    x,x_rows=series_values(rows,summaries,x_axis)
    y,y_rows=series_values(rows,summaries,y_axis)
    if candidate_ids is not None:
        selected=set(candidate_ids)
        x_rows=[row for row in x_rows if row["candidate"] in selected]
        y_rows=[row for row in y_rows if row["candidate"] in selected]
    pairs=[]
    for candidate,label in candidates:
        pair=dict(candidate=candidate,label=label)
        for axis,values in (("x",x[candidate]),("y",y[candidate])):
            selected=values[0] if len(values)==1 else None
            pair[axis]=selected["value"] if selected else None
            pair[axis+"_basis"]=selected["basis"] if selected else ("Multiple values" if values else "Missing")
            pair[axis+"_error_type"]=selected["error_type"] if selected else None
            pair[axis+"_error"]=selected["error"] if selected else None
            pair[axis+"_n"]=selected["n"] if selected else None
            pair[axis+"_component"]=selected["component"] if selected else None
            pair[axis+"_feature_index"]=selected["feature_index"] if selected else None
        pair["included"]=pair["x"] is not None and pair["y"] is not None
        linked=[(pair[axis+"_component"],pair[axis+"_feature_index"])
                for axis in ("x","y") if pair[axis+"_component"]]
        components={component for component,_feature in linked}
        if len(components)==1:
            pair["component"]=next(iter(components))
            features={feature for component,feature in linked if component==pair["component"] and feature is not None}
            pair["feature_index"]=next(iter(features)) if len(features)==1 else None
        else:
            pair["component"]=None
            pair["feature_index"]=None
        pairs.append(pair)
    points=[p for p in pairs if p["included"]]
    return dict(x_axis=x_axis,y_axis=y_axis,pairs=pairs,n=len(points),r=pearson(points),
                records={"x":x_rows,"y":y_rows})


def workbook(result):
    record_count=sum(map(len,result["records"].values()))
    if max(record_count,len(result["pairs"]))>=1048576:
        raise ValueError("The comparison exceeds Excel's row limit.")
    for rows in (result["pairs"],*result["records"].values()):
        if any(isinstance(v,str) and len(v)>32767 for row in rows for v in row.values()):
            raise ValueError("A text field exceeds Excel's cell limit.")
    book=Workbook(write_only=True)
    def append(sheet,values):
        # User-provided text remains literal even when a spreadsheet reads formulas.
        row=[]
        for value in values:
            cell=WriteOnlyCell(sheet,value=value)
            if isinstance(value,str):
                cell.data_type="s"
            row.append(cell)
        sheet.append(row)
    method=book.create_sheet("Comparison")
    append(method,["Axis",*FIELDS,"Region"])
    for axis in ("x","y"):
        append(method,[axis.upper(),*result[axis+"_axis"]])
    append(method,["Unit of comparison","Candidate"])
    append(method,["Included candidates",result["n"]])
    append(method,["Pearson r",result["r"]])
    append(method,["Pearson r rule","Not reported for fewer than three paired candidates; descriptive only, no significance test."])
    append(method,["Pairing rule","One numeric mean or single ungrouped record per candidate and axis. Missing or ambiguous values are excluded."])
    pairs=book.create_sheet("Candidates")
    append(pairs,["Candidate ID","Candidate","X","X basis","X error type","X error","X n",
                  "Y","Y basis","Y error type","Y error","Y n","Included",
                  "X sequence component","X CDS feature index","Y sequence component","Y CDS feature index",
                  "Plot target component","Plot target CDS feature index"])
    for p in result["pairs"]:
        append(pairs,[p[k] for k in ("candidate","label","x","x_basis","x_error_type","x_error","x_n",
            "y","y_basis","y_error_type","y_error","y_n","included",
            "x_component","x_feature_index","y_component","y_feature_index","component","feature_index")])
    records=book.create_sheet("Source records")
    keys=("id","candidate",*FIELDS,"value","statistic","sample","replicate_set","error_type","error","n",
          "event_time","filename","row_no","region","structure_id","coordinate_component","chain","coordinate_origin",
          "component","feature_index",
          "coordinate_hash","hash","imported")
    append(records,["Axis","Record ID","Candidate ID","Metric","Unit","Kind","Conditions","Source","Value",
                    "Statistic","Sample","Replicate set","Error type","Error","n","Event time","File","Record ordinal",
                    "Region","Structure ID","Coordinate component","Author chain","Coordinate origin","Sequence component",
                    "CDS feature index","Coordinate SHA-256","SHA-256","Imported at"])
    for axis,rows in result["records"].items():
        for row in rows:
            append(records,[axis.upper(),*[row.get(k) for k in keys]])
    output=io.BytesIO()
    book.save(output)
    return output.getvalue()
