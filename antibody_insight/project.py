"""SQLite project operations. Each modifying action is one local transaction."""
import hashlib
import json
import sqlite3
import math
import statistics
from collections import defaultdict
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4

SCHEMA = """
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE source(hash TEXT PRIMARY KEY, bytes BLOB NOT NULL);
CREATE TABLE candidate(id TEXT PRIMARY KEY, label TEXT UNIQUE NOT NULL);
CREATE TABLE component(id TEXT PRIMARY KEY, candidate TEXT NOT NULL REFERENCES candidate,
 label TEXT NOT NULL, kind TEXT NOT NULL, seq TEXT NOT NULL, features TEXT NOT NULL,
 topology TEXT, hash TEXT NOT NULL REFERENCES source, filename TEXT NOT NULL, imported TEXT NOT NULL,
 UNIQUE(candidate,label));
CREATE TABLE observation(id TEXT PRIMARY KEY, candidate TEXT NOT NULL REFERENCES candidate,
 metric TEXT NOT NULL, value REAL, unit TEXT NOT NULL, kind TEXT NOT NULL, sample TEXT NOT NULL,
 conditions TEXT NOT NULL, source TEXT NOT NULL, event_time TEXT NOT NULL,
 hash TEXT NOT NULL REFERENCES source, filename TEXT NOT NULL, imported TEXT NOT NULL, row_no INTEGER NOT NULL,
 UNIQUE(hash,row_no));
CREATE TABLE structure(id TEXT PRIMARY KEY, component TEXT NOT NULL REFERENCES component,
 filename TEXT NOT NULL, hash TEXT NOT NULL REFERENCES source, imported TEXT NOT NULL,
 chain TEXT NOT NULL, origin TEXT NOT NULL, display_pdb TEXT NOT NULL, mapping TEXT NOT NULL);
CREATE INDEX by_component ON structure(component);
INSERT INTO meta VALUES('format','antibody-insight-project/1');
"""

CANDIDATE_METADATA_FIELDS = (
    "molecule_format", "payload", "linker", "conjugation_sites", "dar_distribution",
    "source", "conditions", "notes",
)
CANDIDATE_METADATA_SCHEMA = """CREATE TABLE IF NOT EXISTS candidate_metadata(
 candidate TEXT PRIMARY KEY REFERENCES candidate(id) ON DELETE CASCADE,
 molecule_format TEXT NOT NULL DEFAULT '', payload TEXT NOT NULL DEFAULT '',
 linker TEXT NOT NULL DEFAULT '', conjugation_sites TEXT NOT NULL DEFAULT '',
 dar_distribution TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '',
 conditions TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL)"""


def uid():
    return uuid4().hex


def now():
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def connection(path, create=False):
    mode = "rwc" if create else "rw"
    db = sqlite3.connect(Path(path).resolve().as_uri() + "?mode=" + mode, uri=True)
    try:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        with db:
            yield db
    finally:
        db.close()


def create_project(path):
    path = Path(path)
    with path.open("xb"):
        pass
    try:
        with connection(path, create=True) as db:
            db.executescript("BEGIN;\n" + SCHEMA)
    except BaseException:
        path.unlink(missing_ok=True)
        raise


MEASUREMENT_SCHEMA = """CREATE TABLE IF NOT EXISTS measurement_detail(
 observation TEXT PRIMARY KEY REFERENCES observation(id), replicate_set TEXT NOT NULL,
 statistic TEXT NOT NULL, error_type TEXT NOT NULL, error REAL, n INTEGER)"""
REPRESENTATIVE_SCHEMA = """CREATE TABLE IF NOT EXISTS representative(
 candidate TEXT PRIMARY KEY REFERENCES candidate(id), structure_id TEXT NOT NULL REFERENCES structure(id))"""
STRUCTURE_METRIC_SCHEMA = """CREATE TABLE IF NOT EXISTS structure_metric(
 id TEXT PRIMARY KEY, structure_id TEXT NOT NULL REFERENCES structure(id), metric TEXT NOT NULL,
 value REAL NOT NULL, unit TEXT NOT NULL, region TEXT NOT NULL, conditions TEXT NOT NULL,
 source TEXT NOT NULL, hash TEXT NOT NULL REFERENCES source(hash), filename TEXT NOT NULL,
 imported TEXT NOT NULL, row_no INTEGER NOT NULL, UNIQUE(structure_id,metric,unit,region,conditions,source))"""
POSITION_METRIC_SCHEMA = """CREATE TABLE IF NOT EXISTS position_metric(
 id TEXT PRIMARY KEY, component TEXT NOT NULL REFERENCES component, position INTEGER NOT NULL CHECK(position>0),
 symbol TEXT NOT NULL, metric TEXT NOT NULL, value REAL, unit TEXT NOT NULL, conditions TEXT NOT NULL,
 source TEXT NOT NULL, hash TEXT NOT NULL REFERENCES source(hash), filename TEXT NOT NULL,
 imported TEXT NOT NULL, row_no INTEGER NOT NULL,
 UNIQUE(component,position,metric,unit,conditions,source))"""
STRUCTURE_POSITION_METRIC_SCHEMA = """CREATE TABLE IF NOT EXISTS structure_position_metric(
 id TEXT PRIMARY KEY, structure_id TEXT NOT NULL REFERENCES structure(id), component TEXT NOT NULL REFERENCES component,
 chain TEXT NOT NULL, residue_number INTEGER NOT NULL, insertion_code TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>0),
 symbol TEXT NOT NULL, metric TEXT NOT NULL, value REAL, unit TEXT NOT NULL, conditions TEXT NOT NULL,
 source TEXT NOT NULL, hash TEXT NOT NULL REFERENCES source(hash), filename TEXT NOT NULL,
 imported TEXT NOT NULL, row_no INTEGER NOT NULL,
 UNIQUE(structure_id,position,metric,unit,conditions,source))"""
SEQUENCE_ANALYSIS_SCHEMA = """CREATE TABLE IF NOT EXISTS sequence_analysis(
 id TEXT PRIMARY KEY, component TEXT NOT NULL REFERENCES component, feature_index INTEGER NOT NULL CHECK(feature_index>=0),
 host TEXT NOT NULL CHECK(host IN ('human','mouse')), input_sha256 TEXT NOT NULL, reference_sha256 TEXT NOT NULL,
 method_version TEXT NOT NULL, software_version TEXT NOT NULL, payload TEXT NOT NULL, imported TEXT NOT NULL,
 UNIQUE(component,feature_index,host,input_sha256,reference_sha256,method_version,software_version))"""
SEQUENCE_REGION_ANALYSIS_SCHEMA = """CREATE TABLE IF NOT EXISTS sequence_region_analysis(
 id TEXT PRIMARY KEY, component TEXT NOT NULL REFERENCES component,
 source_kind TEXT NOT NULL CHECK(source_kind IN ('protein','cds')), feature_index INTEGER NOT NULL,
 input_sha256 TEXT NOT NULL, scheme TEXT NOT NULL CHECK(scheme IN ('imgt','kabat')),
 chain_type TEXT NOT NULL CHECK(chain_type IN ('heavy','light')),
 region TEXT NOT NULL CHECK(region IN ('CDR1','CDR2','CDR3')), metric TEXT NOT NULL,
 method_version TEXT NOT NULL, software_version TEXT NOT NULL, payload TEXT NOT NULL, imported TEXT NOT NULL,
 UNIQUE(component,source_kind,feature_index,input_sha256,scheme,chain_type,region,metric,method_version,software_version))"""
RNA_ANALYSIS_SCHEMA = """CREATE TABLE IF NOT EXISTS rna_analysis(
 id TEXT PRIMARY KEY, component TEXT NOT NULL REFERENCES component, feature_index INTEGER NOT NULL CHECK(feature_index>=0),
 region_key TEXT NOT NULL, input_sha256 TEXT NOT NULL, rna_sequence_sha256 TEXT NOT NULL,
 parameters_sha256 TEXT NOT NULL, method_version TEXT NOT NULL, software_version TEXT NOT NULL,
 payload TEXT NOT NULL, imported TEXT NOT NULL,
 UNIQUE(component,feature_index,region_key,input_sha256,rna_sequence_sha256,parameters_sha256,method_version,software_version))"""
RNA_POSITION_SCHEMA = """CREATE TABLE IF NOT EXISTS rna_position_metric(
 analysis_id TEXT NOT NULL REFERENCES rna_analysis(id) ON DELETE CASCADE,
 component TEXT NOT NULL REFERENCES component, position INTEGER NOT NULL CHECK(position>0),
 symbol TEXT NOT NULL, rna_base TEXT NOT NULL, transcript_position INTEGER NOT NULL CHECK(transcript_position>0),
 value REAL NOT NULL CHECK(value>=0 AND value<=1),
 PRIMARY KEY(analysis_id,transcript_position))"""
SAP_ANALYSIS_SCHEMA = """CREATE TABLE IF NOT EXISTS sap_analysis(
 id TEXT PRIMARY KEY, structure_id TEXT NOT NULL REFERENCES structure(id) ON DELETE CASCADE,
 component TEXT NOT NULL REFERENCES component, structure_hash TEXT NOT NULL,
 sequence_hash TEXT NOT NULL, method_version TEXT NOT NULL, parameters_hash TEXT NOT NULL,
 payload TEXT NOT NULL, imported TEXT NOT NULL,
 UNIQUE(structure_id,structure_hash,sequence_hash,method_version,parameters_hash))"""
SAP_RESIDUE_SCHEMA = """CREATE TABLE IF NOT EXISTS sap_residue_metric(
 analysis_id TEXT NOT NULL REFERENCES sap_analysis(id) ON DELETE CASCADE,
 position INTEGER NOT NULL CHECK(position>0), symbol TEXT NOT NULL,
 value REAL, PRIMARY KEY(analysis_id,position))"""


def has_table(db,name):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",(name,)).fetchone() is not None


def saved_view(db):
    return json.loads(db.execute("SELECT coalesce((SELECT value FROM meta WHERE key='view'),'{}')").fetchone()[0])


def bookmark_names(path):
    with connection(path) as db:
        if not has_table(db,"bookmark"):
            return []
        return [r[0] for r in db.execute("SELECT name FROM bookmark ORDER BY rowid")]


def add_bookmark(path,name,state):
    if not isinstance(name,str) or not (name:=name.strip()) or len(name)>100:
        raise ValueError("Enter a bookmark name of 1 to 100 characters.")
    if not isinstance(state,dict):
        raise ValueError("The observation is unavailable.")
    snapshot={k:v for k,v in state.items() if k!="note"}
    with connection(path) as db:
        db.execute("CREATE TABLE IF NOT EXISTS bookmark(name TEXT PRIMARY KEY, state TEXT NOT NULL)")
        try:
            db.execute("INSERT INTO bookmark VALUES(?,?)",(name,json.dumps(snapshot,allow_nan=False)))
        except sqlite3.IntegrityError as exc:
            raise ValueError("A bookmark with this name already exists.") from exc


def restore_bookmark(path,name):
    with connection(path) as db:
        db.execute("BEGIN IMMEDIATE")
        row=db.execute("SELECT state FROM bookmark WHERE name=?",(name,)).fetchone() if has_table(db,"bookmark") else None
        if row is None:
            raise ValueError("The bookmark is unavailable.")
        state=json.loads(row[0])
        state["note"]=saved_view(db).get("note","")
        db.execute("INSERT OR REPLACE INTO meta VALUES('view',?)",(json.dumps(state,allow_nan=False),))


def representatives(db):
    if not has_table(db,"representative"):
        return {}
    return dict(db.execute("""SELECT r.candidate,r.structure_id FROM representative r
        JOIN structure s ON s.id=r.structure_id JOIN component c ON c.id=s.component AND c.candidate=r.candidate""").fetchall())


def set_representative(path,component,structure):
    with connection(path) as db:
        row=db.execute("""SELECT c.candidate FROM component c JOIN structure s ON s.component=c.id
                          WHERE c.id=? AND s.id=?""",(component,structure)).fetchone()
        if row is None:
            raise ValueError("Select a coordinate file belonging to the active component.")
        db.execute(REPRESENTATIVE_SCHEMA)
        db.execute("INSERT OR REPLACE INTO representative VALUES(?,?)",(row[0],structure))


def commit_structure_metrics(path,packet,structure):
    with connection(path) as db:
        db.execute("BEGIN")
        if not db.execute("SELECT 1 FROM structure WHERE id=?",(structure,)).fetchone():
            raise ValueError("The selected structure is unavailable.")
        db.execute(STRUCTURE_METRIC_SCHEMA)
        db.execute("INSERT OR IGNORE INTO source VALUES(?,?)",(packet["sha"],packet["raw"]))
        stamp=now()
        for i,r in enumerate(packet["records"],1):
            db.execute("INSERT INTO structure_metric VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                       (uid(),structure,*[r[k] for k in ("metric","value","unit","region","conditions","source")],
                        packet["sha"],packet["filename"],stamp,i))


def structure_metrics(db,where,value=None):
    if not has_table(db,"structure_metric"):
        return []
    rows=db.execute("""SELECT m.*,s.chain,s.origin AS coordinate_origin,s.hash AS coordinate_hash,
        s.filename AS coordinate_file,c.candidate,c.label AS coordinate_component
        FROM structure_metric m JOIN structure s ON s.id=m.structure_id JOIN component c ON c.id=s.component """
        +where,() if value is None else (value,))
    return [dict(row) for row in rows]


def position_track_key(metric,unit,conditions,source,structure_id=None):
    identity=[metric,unit,conditions,source]
    if structure_id is not None:
        identity.append(structure_id)
    identity=json.dumps(identity,ensure_ascii=False,separators=(",",":"))
    return hashlib.sha256(identity.encode("utf-8")).hexdigest()


def get_sap_analysis(db,structure_id,structure_hash,sequence_hash,method_version,parameters_hash):
    if not has_table(db,"sap_analysis") or not has_table(db,"sap_residue_metric"):
        return None
    row=db.execute("""SELECT id,payload FROM sap_analysis
        WHERE structure_id=? AND structure_hash=? AND sequence_hash=? AND method_version=? AND parameters_hash=?""",
        (structure_id,structure_hash,sequence_hash,method_version,parameters_hash)).fetchone()
    if row is None:
        return None
    result=json.loads(row["payload"])
    result["analysis_id"]=row["id"]
    result["residues"]=[dict(item) for item in db.execute(
        "SELECT position,symbol,value FROM sap_residue_metric WHERE analysis_id=? ORDER BY position",(row["id"],))]
    result["reused"]=True
    return result


def commit_sap_analysis(path,structure_id,component,structure_hash,sequence_hash,method_version,
                        parameters_hash,filename,result):
    with connection(path) as db:
        db.execute("BEGIN")
        target=db.execute("""SELECT s.hash,c.seq FROM structure s JOIN component c ON c.id=s.component
            WHERE s.id=? AND s.component=?""",(structure_id,component)).fetchone()
        if target is None or target["hash"]!=structure_hash:
            raise ValueError("The selected structure changed during SAP calculation.")
        if hashlib.sha256(target["seq"].encode("ascii")).hexdigest()!=sequence_hash:
            raise ValueError("The registered sequence changed during SAP calculation.")
        db.execute(SAP_ANALYSIS_SCHEMA)
        db.execute(SAP_RESIDUE_SCHEMA)
        cached=get_sap_analysis(db,structure_id,structure_hash,sequence_hash,method_version,parameters_hash)
        if cached is not None:
            return cached
        analysis_id=uid()
        payload={key:value for key,value in result.items() if key!="residues"}
        stamp=now()
        db.execute("INSERT INTO sap_analysis VALUES(?,?,?,?,?,?,?,?,?)",
            (analysis_id,structure_id,component,structure_hash,sequence_hash,method_version,parameters_hash,
             json.dumps(payload,allow_nan=False,ensure_ascii=True,separators=(",",":")),stamp))
        db.executemany("INSERT INTO sap_residue_metric VALUES(?,?,?,?)",
            ((analysis_id,row["position"],row["symbol"],row["value"]) for row in result["residues"]))
        db.execute(STRUCTURE_METRIC_SCHEMA)
        db.execute("INSERT OR IGNORE INTO structure_metric VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            (uid(),structure_id,result["metric"],result["value"],result["unit"],result["region"],
             result["conditions"],result["source"],structure_hash,filename,stamp,1))
        return dict(result,analysis_id=analysis_id,reused=False)


def commit_position_metrics(path,packet,component):
    with connection(path) as db:
        db.execute("BEGIN")
        target=db.execute("SELECT seq FROM component WHERE id=?",(component,)).fetchone()
        if target is None:
            raise ValueError("Select a registered sequence before importing position metrics.")
        for row in packet["records"]:
            if row["position"]>len(target["seq"]) or target["seq"][row["position"]-1]!=row["symbol"]:
                raise ValueError(f"Row {row['row_no']}: position or sequence symbol does not match the selected component.")
        db.execute(POSITION_METRIC_SCHEMA)
        db.execute("INSERT OR IGNORE INTO source VALUES(?,?)",(packet["sha"],packet["raw"]))
        stamp=now()
        for row in packet["records"]:
            db.execute("INSERT INTO position_metric VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (uid(),component,row["position"],row["symbol"],row["metric"],row["value"],row["unit"],
                 row["conditions"],row["source"],packet["sha"],packet["filename"],stamp,row["row_no"]))


def commit_structure_position_metrics(path,packet,component,structure_id):
    with connection(path) as db:
        db.execute("BEGIN")
        target=db.execute("""SELECT s.hash,s.chain,s.mapping,c.seq,s.component
            FROM structure s JOIN component c ON c.id=s.component WHERE s.id=?""",(structure_id,)).fetchone()
        if target is None or target["component"]!=component or packet.get("structure")!=structure_id:
            raise ValueError("The selected structure no longer belongs to the active sequence.")
        if target["hash"]!=packet.get("coordinate_hash") or target["chain"]!=packet.get("chain"):
            raise ValueError("The selected structure changed during position-track review.")
        mapping=json.loads(target["mapping"])
        positions=mapping.get("positions",[]) if isinstance(mapping,dict) else mapping
        mapping_hash=hashlib.sha256(json.dumps(positions,separators=(",",":"),ensure_ascii=True).encode("ascii")).hexdigest()
        if mapping_hash!=packet.get("mapping_sha256"):
            raise ValueError("The registered residue mapping changed during position-track review.")
        sequence=target["seq"]
        for row in packet["records"]:
            position=row.get("position")
            if (row["chain"]!=target["chain"] or type(position) is not int or not 1<=position<=len(sequence)
                    or sequence[position-1]!=row["symbol"]):
                raise ValueError(f"Row {row['row_no']}: structure residue no longer matches the registered sequence.")
            if positions[position-1]!=[row["residue_number"],row["insertion_code"]]:
                raise ValueError(f"Row {row['row_no']}: author residue mapping changed during position-track review.")
        db.execute(STRUCTURE_POSITION_METRIC_SCHEMA)
        db.execute("INSERT OR IGNORE INTO source VALUES(?,?)",(packet["sha"],packet["raw"]))
        stamp=now()
        for row in packet["records"]:
            db.execute("INSERT INTO structure_position_metric VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (uid(),structure_id,component,row["chain"],row["residue_number"],row["insertion_code"],row["position"],
                 row["symbol"],row["metric"],row["value"],row["unit"],row["conditions"],row["source"],
                 packet["sha"],packet["filename"],stamp,row["row_no"]))


def position_metrics(db,component,first,last,selected="",structure_id=None):
    groups=[]
    if has_table(db,"position_metric"):
        groups=db.execute("""SELECT metric,unit,conditions,source,MIN(value) AS minimum,MAX(value) AS maximum,
            COUNT(*) AS positions,COUNT(value) AS measured FROM position_metric
            WHERE component=? GROUP BY metric,unit,conditions,source ORDER BY MIN(rowid)""",(component,)).fetchall()
    tracks=[]
    for row in groups:
        track=dict(row)
        track["key"]=position_track_key(track["metric"],track["unit"],track["conditions"],track["source"])
        tracks.append(track)
    if structure_id and has_table(db,"structure_position_metric"):
        target=db.execute("SELECT filename,chain FROM structure WHERE id=? AND component=?",(structure_id,component)).fetchone()
        if target is not None:
            rows=db.execute("""SELECT m.metric,m.unit,m.conditions,m.source,MIN(m.value) AS minimum,
                MAX(m.value) AS maximum,COUNT(*) AS positions,COUNT(m.value) AS measured
                FROM structure_position_metric m WHERE m.component=? AND m.structure_id=?
                GROUP BY m.metric,m.unit,m.conditions,m.source ORDER BY MIN(m.rowid)""",(component,structure_id))
            for row in rows:
                track=dict(row,structure_id=structure_id,structure_file=target["filename"],chain=target["chain"],
                           kind="External structure")
                track["key"]=position_track_key(track["metric"],track["unit"],track["conditions"],
                                                track["source"],structure_id)
                tracks.append(track)
    analyses=[]
    if has_table(db,"rna_analysis") and has_table(db,"rna_position_metric"):
        analyses=db.execute("""SELECT a.id,a.payload,MIN(m.value) AS minimum,MAX(m.value) AS maximum,
            COUNT(m.position) AS positions,COUNT(m.value) AS measured
            FROM rna_analysis a LEFT JOIN rna_position_metric m ON m.analysis_id=a.id
            WHERE a.component=? GROUP BY a.id ORDER BY a.imported,a.feature_index""",(component,)).fetchall()
    rna_tracks={}
    for row in analyses:
        payload=json.loads(row["payload"])
        key="rna:"+row["id"]
        track={"key":key,"metric":"Local unpaired probability (RNAplfold u=1)",
               "unit":"probability","conditions":payload["conditions"],"source":payload["source"],
               "minimum":row["minimum"],"maximum":row["maximum"],
               "positions":row["positions"],"measured":row["measured"],"region":payload["region"],
               "feature":payload["feature"],"kind":"RNA computed"}
        tracks.append(track)
        rna_tracks[key]=(track,row["id"])
    active=next((track for track in tracks if track["key"]==selected),None)
    if active is None:
        return dict(tracks=tracks,values=[],selected=None)
    if active["key"] in rna_tracks:
        track,analysis_id=rna_tracks[active["key"]]
        if not has_table(db,"rna_position_metric"):
            return dict(tracks=tracks,values=[],selected=track)
        values=[dict(row) for row in db.execute("""SELECT position,symbol,value,transcript_position,rna_base
            FROM rna_position_metric WHERE analysis_id=? AND position BETWEEN ? AND ?
            ORDER BY transcript_position""",(analysis_id,first,last))]
        return dict(tracks=tracks,values=values,selected=track)
    if active.get("structure_id"):
        values=[dict(row) for row in db.execute("""SELECT position,symbol,value,row_no,chain,residue_number,insertion_code
            FROM structure_position_metric WHERE structure_id=? AND component=? AND metric=? AND unit=?
            AND conditions=? AND source=? AND position BETWEEN ? AND ? ORDER BY position""",
            (active["structure_id"],component,active["metric"],active["unit"],active["conditions"],
             active["source"],first,last))]
        return dict(tracks=tracks,values=values,selected=active)
    values=[dict(row) for row in db.execute("""SELECT position,symbol,value,row_no FROM position_metric
        WHERE component=? AND metric=? AND unit=? AND conditions=? AND source=? AND position BETWEEN ? AND ?
        ORDER BY position""",(component,active["metric"],active["unit"],active["conditions"],active["source"],first,last))]
    return dict(tracks=tracks,values=values,selected=active)


def measurements(db):
    fields = "o.id,o.candidate,o.metric,o.value,o.unit,o.kind,o.sample,o.conditions,o.source,o.event_time,o.filename,o.row_no,o.hash,o.imported"
    has_details = has_table(db,"measurement_detail")
    if has_details:
        query = f"""SELECT {fields},coalesce(d.statistic,'Individual') AS statistic,
                    coalesce(d.replicate_set,'') AS replicate_set,d.error_type,d.error,d.n
                    FROM observation o LEFT JOIN measurement_detail d ON o.id=d.observation ORDER BY o.rowid"""
    else:
        query = f"""SELECT {fields},'Individual' AS statistic,'' AS replicate_set,
                    NULL AS error_type,NULL AS error,NULL AS n FROM observation o ORDER BY o.rowid"""
    rows = [dict(row) for row in db.execute(query)]
    summaries = []
    groups = defaultdict(list)
    attributes = ("candidate","metric","unit","kind","conditions","source","replicate_set")
    for row in rows:
        context = {field:row[field] for field in attributes}
        if row["statistic"] in {"Mean", "Reported"}:
            summaries.append(dict(context, origin="Reported",statistic=row["statistic"],value=row["value"],n=row["n"],
                                  sd=row["error"] if row["error_type"]=="SD" else None,
                                  sem=row["error"] if row["error_type"]=="SEM" else None,
                                  readings=[row["id"]]))
        elif row["replicate_set"]:
            groups[tuple(context.values())].append(row)
    for identity, members in groups.items():
        values = [r["value"] for r in members if r["value"] is not None]
        n = len(values)
        sd = sem = None
        if n>1:
            try:
                sd = statistics.stdev(values)
                sem = sd/math.sqrt(n)
            except OverflowError:
                scale = max(map(abs,values))
                sem = (statistics.stdev(v/scale for v in values)/math.sqrt(n))*scale
        summaries.append(dict(zip(attributes,identity),origin="Calculated",statistic="Mean",
                              value=statistics.mean(values) if n else None, n=n, sd=sd,
                              sem=sem,
                              readings=[r["id"] for r in members]))
    if has_table(db,"representative"):
        rows.extend(dict(r,kind="Structure computed",statistic="Individual",
                         sample=r["coordinate_file"]+" · chain "+r["chain"],event_time="",
                         replicate_set="",error_type=None,error=None,n=None)
                    for r in structure_metrics(db,"JOIN representative p ON p.structure_id=s.id AND p.candidate=c.candidate ORDER BY m.rowid"))
    if has_table(db,"sequence_analysis"):
        analyses = db.execute("""SELECT a.*,c.candidate,c.label AS component_label,c.filename,c.hash
            FROM sequence_analysis a JOIN component c ON c.id=a.component ORDER BY c.rowid,a.feature_index,a.host""")
        for row in analyses:
            payload = json.loads(row["payload"])
            for metric, value in (("CAI",payload.get("cai")),("tAI",payload.get("tai"))):
                if value is None:
                    continue
                rows.append(dict(id=row["id"]+":"+metric,candidate=row["candidate"],metric=metric,
                    value=value,unit="index",kind="Sequence computed",
                    sample=row["component_label"]+" · "+payload["feature"],conditions=payload["conditions"],
                    source=payload["source"],event_time="",filename=row["filename"],row_no=row["feature_index"]+1,
                    hash=row["hash"],imported=row["imported"],statistic="Individual",replicate_set="",
                    error_type=None,error=None,n=None,component=row["component"],
                    feature_index=row["feature_index"],region="Whole CDS"))
    if has_table(db,"sequence_region_analysis"):
        analyses=db.execute("""SELECT a.*,c.candidate,c.label AS component_label,c.filename,c.hash,c.imported AS source_imported
            FROM sequence_region_analysis a JOIN component c ON c.id=a.component
            ORDER BY c.rowid,CASE a.source_kind WHEN 'protein' THEN 0 ELSE 1 END,a.feature_index,a.imported""")
        unique_domains={}
        for row in analyses:
            payload=json.loads(row["payload"])
            source_label=payload.get("input_label",row["component_label"])
            for domain in payload.get("domains",[]):
                sample=(f"{source_label} · {row['scheme'].upper()} domain {domain['domain_index']+1} · "
                        f"Chain {domain['chain']}")
                item=dict(id=row["id"]+f":domain-{domain['domain_index']}",candidate=row["candidate"],
                    metric=row["metric"],value=domain.get("value"),unit=payload["unit"],kind="Sequence computed",
                    sample=sample,conditions=payload["conditions"],source=payload["source"],event_time="",
                    filename=row["filename"],row_no=None,hash=row["hash"],imported=row["source_imported"],
                    statistic="Individual",replicate_set="",error_type=None,error=None,n=None,
                    component=row["component"],feature_index=row["feature_index"] if row["source_kind"]=="cds" else None,
                    region=payload["series_region"],domain_sequence_sha256=domain["domain_sequence_sha256"],
                    sequence_positions=domain.get("cdr_positions",[]))
                identity=(item["candidate"],item["metric"],item["unit"],item["kind"],item["conditions"],
                          item["source"],item["region"],item["domain_sequence_sha256"])
                if identity not in unique_domains:
                    item["source_samples"]=[sample]
                    item["source_lineage"]=[dict(filename=row["filename"],sha256=row["hash"],component=row["component"])]
                    unique_domains[identity]=item
                else:
                    existing=unique_domains[identity]
                    if sample not in existing["source_samples"]:
                        existing["source_samples"].append(sample)
                    lineage=dict(filename=row["filename"],sha256=row["hash"],component=row["component"])
                    if lineage not in existing["source_lineage"]:
                        existing["source_lineage"].append(lineage)
        for item in unique_domains.values():
            item["sample"]="; ".join(item.pop("source_samples"))
            item["filename"]="; ".join(dict.fromkeys(source["filename"] for source in item["source_lineage"]))
            item["hash"]="; ".join(dict.fromkeys(source["sha256"] for source in item["source_lineage"]))
            rows.append(item)
    if has_table(db,"rna_analysis"):
        analyses=db.execute("""SELECT a.*,c.candidate,c.label AS component_label,c.filename,c.hash
            FROM rna_analysis a JOIN component c ON c.id=a.component ORDER BY c.rowid,a.imported,a.feature_index""")
        for row in analyses:
            payload=json.loads(row["payload"])
            rows.append(dict(id=row["id"]+":MFE",candidate=row["candidate"],metric="RNA MFE",
                value=payload["mfe_kcal_mol"],unit="kcal/mol",kind="Sequence computed",
                sample=row["component_label"]+" · "+payload["feature"]+" · "+payload["region"],
                conditions=payload["conditions"],source=payload["source"],event_time="",
                filename=row["filename"],row_no=row["feature_index"]+1,hash=row["hash"],imported=row["imported"],
                statistic="Individual",replicate_set="",error_type=None,error=None,n=None,
                component=row["component"],feature_index=row["feature_index"],region=payload["region"]))
    return rows,summaries


def codon_analyses(db,component):
    if not has_table(db,"sequence_analysis"):
        return []
    result=[]
    for row in db.execute("SELECT * FROM sequence_analysis WHERE component=? ORDER BY imported,feature_index,host",(component,)):
        item=json.loads(row["payload"])
        item.update(id=row["id"],created=row["imported"])
        result.append(item)
    return result


def find_codon_analysis(db,identity):
    if not has_table(db,"sequence_analysis"):
        return None
    key=(identity["component"],identity["feature_index"],identity["host"],identity["input_sha256"],
         identity["reference_sha256"],identity["method_version"],identity["software_version"])
    row=db.execute("""SELECT id,payload,imported FROM sequence_analysis WHERE component=? AND feature_index=?
        AND host=? AND input_sha256=? AND reference_sha256=? AND method_version=? AND software_version=?""",key).fetchone()
    if row is None:
        return None
    result=json.loads(row["payload"])
    result.update(id=row["id"],created=row["imported"],reused=True)
    return result


def commit_codon_analysis(path,component,payload):
    if not isinstance(payload,dict) or payload.get("component")!=component:
        raise ValueError("The codon analysis target does not match the selected sequence.")
    host=payload.get("host")
    feature=payload.get("feature_index")
    input_hash=payload.get("input",{}).get("sequence_sha256")
    reference_hash=payload.get("reference",{}).get("profile_sha256")
    method_version=payload.get("method_version")
    software_version=payload.get("software_version")
    if (host not in {"human","mouse"} or type(feature) is not int or feature<0
            or not all(isinstance(value,str) and value for value in
                       (input_hash,reference_hash,method_version,software_version))):
        raise ValueError("The codon analysis is missing reproducibility metadata.")
    values=(payload.get("cai"),payload.get("tai"))
    if any(value is not None and (type(value) not in (int,float) or not math.isfinite(value) or not 0<=value<=1)
           for value in values):
        raise ValueError("Codon index values must be finite numbers between zero and one.")
    with connection(path) as db:
        db.execute("BEGIN")
        target=db.execute("SELECT seq FROM component WHERE id=?",(component,)).fetchone()
        if target is None:
            raise ValueError("The selected sequence is unavailable.")
        actual_hash=hashlib.sha256(target["seq"].encode("ascii")).hexdigest()
        if actual_hash!=input_hash:
            raise ValueError("The registered sequence changed; calculate the codon indices again.")
        db.execute(SEQUENCE_ANALYSIS_SCHEMA)
        identity=(component,feature,host,input_hash,reference_hash,method_version,software_version)
        inserted=db.execute("""INSERT OR IGNORE INTO sequence_analysis
            (id,component,feature_index,host,input_sha256,reference_sha256,method_version,software_version,payload,imported)
            VALUES(?,?,?,?,?,?,?,?,?,?)""",(uid(),*identity,json.dumps(payload,ensure_ascii=False,allow_nan=False),now()))
        row=db.execute("""SELECT payload,imported FROM sequence_analysis WHERE component=? AND feature_index=?
            AND host=? AND input_sha256=? AND reference_sha256=? AND method_version=? AND software_version=?""",identity).fetchone()
        if row is None:
            raise ValueError("The codon analysis could not be saved.")
        result=json.loads(row["payload"])
        result.update(created=row["imported"],reused=inserted.rowcount==0)
        result["id"]=db.execute("""SELECT id FROM sequence_analysis WHERE component=? AND feature_index=?
            AND host=? AND input_sha256=? AND reference_sha256=? AND method_version=? AND software_version=?""",identity).fetchone()[0]
        return result


def find_sequence_region_analysis(path, identity):
    fields=("component","source_kind","feature_index","input_sha256","scheme","chain_type","region",
            "metric","method_version","software_version")
    if not isinstance(identity,dict) or any(key not in identity for key in fields):
        raise ValueError("The CDR feature identity is incomplete.")
    with connection(path) as db:
        if not has_table(db,"sequence_region_analysis"):
            return None
        where=" AND ".join(f"{key}=?" for key in fields)
        row=db.execute(f"SELECT id,payload,imported FROM sequence_region_analysis WHERE {where}",
                       tuple(identity[key] for key in fields)).fetchone()
    if row is None:
        return None
    result=json.loads(row["payload"])
    result.update(id=row["id"],created=row["imported"],reused=True)
    return result


def commit_sequence_region_analysis(path, identity, payload):
    fields=("component","source_kind","feature_index","input_sha256","scheme","chain_type","region",
            "metric","method_version","software_version")
    if not isinstance(identity,dict) or any(key not in identity for key in fields):
        raise ValueError("The CDR feature identity is incomplete.")
    payload_fields=("input_sha256","scheme","chain_type","region","metric","method_version","software_version")
    if not isinstance(payload,dict) or any(payload.get(key)!=identity[key] for key in payload_fields):
        raise ValueError("The CDR feature result does not match its calculation identity.")
    if not isinstance(payload.get("domains"),list) or not all(isinstance(row,dict) for row in payload["domains"]):
        raise ValueError("The CDR feature result is invalid.")
    detail=component_detail(path,identity["component"])
    source_kind,feature_index=identity["source_kind"],identity["feature_index"]
    if source_kind=="protein" and detail["kind"]=="AA" and feature_index==-1:
        sequence=detail["seq"]
    elif (source_kind=="cds" and detail["kind"]=="DNA" and type(feature_index) is int
          and 0<=feature_index<len(detail["features"])):
        feature=detail["features"][feature_index]
        sequence=feature.get("translation") if feature.get("type")=="CDS" and feature.get("coding") else None
        if not isinstance(sequence,str):
            raise ValueError("The selected DNA feature has no verified CDS translation.")
    else:
        raise ValueError("The selected protein or CDS source is unavailable.")
    from .cdr_features import normalize_protein_sequence, sequence_digest
    if sequence_digest(normalize_protein_sequence(sequence))!=identity["input_sha256"]:
        raise ValueError("The numbered source changed; calculate the CDR feature again.")
    for domain in payload["domains"]:
        value=domain.get("value")
        if (type(domain.get("domain_index")) is not int or domain["domain_index"]<0
                or domain.get("chain") not in {"H","K","L"}
                or not isinstance(domain.get("domain_sequence_sha256"),str)
                or (value is not None and (type(value) not in (int,float) or not math.isfinite(value)))):
            raise ValueError("The numbered CDR feature values are invalid.")
    identity_values=tuple(identity[key] for key in fields)
    with connection(path) as db:
        db.execute(SEQUENCE_REGION_ANALYSIS_SCHEMA)
        inserted=db.execute("""INSERT OR IGNORE INTO sequence_region_analysis
            (id,component,source_kind,feature_index,input_sha256,scheme,chain_type,region,metric,method_version,
             software_version,payload,imported) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (uid(),*identity_values,json.dumps(payload,ensure_ascii=False,allow_nan=False),now()))
        where=" AND ".join(f"{key}=?" for key in fields)
        row=db.execute(f"SELECT id,payload,imported FROM sequence_region_analysis WHERE {where}",identity_values).fetchone()
    if row is None:
        raise ValueError("The CDR feature result could not be saved.")
    result=json.loads(row["payload"])
    result.update(id=row["id"],created=row["imported"],reused=inserted.rowcount==0)
    return result


def rna_analysis(db,component,analysis_id):
    if not has_table(db,"rna_analysis"):
        return None
    row=db.execute("SELECT id,payload,imported FROM rna_analysis WHERE component=? AND id=?",(component,analysis_id)).fetchone()
    if row is None:
        return None
    result=json.loads(row["payload"])
    result.update(id=row["id"],created=row["imported"],reused=True,position_track_key="rna:"+row["id"])
    return result


def find_rna_analysis(db,identity):
    if not has_table(db,"rna_analysis"):
        return None
    key=tuple(identity[name] for name in (
        "component","feature_index","region_key","input_sha256","rna_sequence_sha256",
        "parameters_sha256","method_version","software_version"))
    row=db.execute("""SELECT id,payload,imported FROM rna_analysis WHERE component=? AND feature_index=?
        AND region_key=? AND input_sha256=? AND rna_sequence_sha256=? AND parameters_sha256=?
        AND method_version=? AND software_version=?""",key).fetchone()
    if row is None:
        return None
    result=json.loads(row["payload"])
    result.update(id=row["id"],created=row["imported"],reused=True,position_track_key="rna:"+row["id"])
    return result


def commit_rna_analysis(path,component,payload):
    required=("feature_index","region_key","input_sha256","rna_sequence_sha256","parameters_sha256",
              "method_version","software_version")
    identity={key:payload.get(key) for key in ("component",*required)} if isinstance(payload,dict) else {}
    if (identity.get("component")!=component or type(identity.get("feature_index")) is not int
            or identity["feature_index"]<0 or any(
                not isinstance(identity.get(key),str) or not identity.get(key)
                for key in required if key!="feature_index")):
        raise ValueError("The RNA analysis is missing its exact sequence and condition identity.")
    sequence=payload.get("rna_sequence")
    structure=payload.get("structure")
    positions=payload.get("position_values")
    mfe=payload.get("mfe_kcal_mol")
    if (payload.get("strand") not in (-1,1)
            or not isinstance(sequence,str) or not sequence or set(sequence)-set("ACGU")
            or hashlib.sha256(sequence.encode("ascii")).hexdigest()!=identity["rna_sequence_sha256"]
            or not isinstance(structure,str) or len(structure)!=len(sequence)
            or set(structure)-set("().") or type(mfe) not in (int,float) or not math.isfinite(mfe)
            or not isinstance(positions,list) or len(positions)!=len(sequence)):
        raise ValueError("The RNA folding result does not match its sequence or coordinate map.")
    for index,item in enumerate(positions,1):
        value=item.get("value") if isinstance(item,dict) else None
        if (type(item.get("position")) is not int or item["position"]<1
                or type(item.get("transcript_position")) is not int or item["transcript_position"]!=index
                or item.get("rna_base")!=sequence[index-1]
                or not isinstance(item.get("symbol"),str) or len(item["symbol"])!=1 or item["symbol"] not in "ACGT"
                or type(value) not in (int,float)
                or not math.isfinite(value) or not 0<=value<=1):
            raise ValueError("The RNA local-probability track has invalid positions or values.")
    with connection(path) as db:
        db.execute("BEGIN")
        target=db.execute("SELECT seq,hash FROM component WHERE id=? AND kind='DNA'",(component,)).fetchone()
        if target is None:
            raise ValueError("The selected DNA component is unavailable.")
        actual_hash=hashlib.sha256(target["seq"].encode("ascii")).hexdigest()
        if actual_hash!=identity["input_sha256"]:
            raise ValueError("The registered DNA changed; calculate the RNA metrics again.")
        if payload.get("source_sha256")!=target["hash"]:
            raise ValueError("The RNA analysis source file does not match the selected DNA component.")
        db.execute(RNA_ANALYSIS_SCHEMA)
        db.execute(RNA_POSITION_SCHEMA)
        key=tuple(identity[name] for name in (
            "component","feature_index","region_key","input_sha256","rna_sequence_sha256",
            "parameters_sha256","method_version","software_version"))
        stored_payload={key:value for key,value in payload.items() if key!="position_values"}
        inserted=db.execute("""INSERT OR IGNORE INTO rna_analysis
            (id,component,feature_index,region_key,input_sha256,rna_sequence_sha256,parameters_sha256,
             method_version,software_version,payload,imported) VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
            (uid(),*key,json.dumps(stored_payload,ensure_ascii=False,allow_nan=False),now()))
        row=db.execute("""SELECT id,payload,imported FROM rna_analysis WHERE component=? AND feature_index=?
            AND region_key=? AND input_sha256=? AND rna_sequence_sha256=? AND parameters_sha256=?
            AND method_version=? AND software_version=?""",key).fetchone()
        if row is None:
            raise ValueError("The RNA folding result could not be saved.")
        if inserted.rowcount:
            analysis_id=db.execute("""SELECT id FROM rna_analysis WHERE component=? AND feature_index=?
                AND region_key=? AND input_sha256=? AND rna_sequence_sha256=? AND parameters_sha256=?
                AND method_version=? AND software_version=?""",key).fetchone()[0]
            for item in positions:
                if (item["position"]>len(target["seq"])
                        or target["seq"][item["position"]-1].upper()!=item["symbol"]):
                    raise ValueError("The RNA position track does not match the registered DNA bases.")
                expected_base=item["symbol"].replace("T","U") if payload.get("strand")==1 else {
                    "A":"U","C":"G","G":"C","T":"A"}[item["symbol"]]
                if item["rna_base"]!=expected_base:
                    raise ValueError("The RNA position track does not match the CDS transcription strand.")
                db.execute("INSERT INTO rna_position_metric VALUES(?,?,?,?,?,?,?)",
                    (analysis_id,component,item["position"],item["symbol"],item["rna_base"],
                     item["transcript_position"],item["value"]))
        result=json.loads(row["payload"])
        result.update(id=row["id"],created=row["imported"],reused=inserted.rowcount==0,
                      position_track_key="rna:"+row["id"])
        return result


def summary(path):
    with connection(path) as db:
        db.execute("BEGIN")
        if db.execute("SELECT value FROM meta WHERE key='format'").fetchone()[0] != "antibody-insight-project/1":
            raise ValueError("Unknown project format.")
        db.execute(CANDIDATE_METADATA_SCHEMA)
        candidates = [dict(r) for r in db.execute("SELECT id,label FROM candidate ORDER BY rowid")]
        molecular_details = {
            row["candidate"]: {field: row[field] for field in CANDIDATE_METADATA_FIELDS}
            for row in db.execute("SELECT * FROM candidate_metadata")
        }
        for candidate in candidates:
            candidate["molecular_details"] = molecular_details.get(
                candidate["id"], dict.fromkeys(CANDIDATE_METADATA_FIELDS, ""))
        observations, summaries = measurements(db)
        linked_rows = db.execute("SELECT value FROM meta WHERE key='library_imports'").fetchone()
        library_imports = json.loads(linked_rows[0]) if linked_rows else []
        design_rows = db.execute("SELECT value FROM meta WHERE key='design_history'").fetchone()
        design_history = [{key: value for key, value in record.items() if key != "base_sequence"}
                          for record in (json.loads(design_rows[0]) if design_rows else [])]
        derivation_rows = db.execute("SELECT value FROM meta WHERE key='sequence_derivations'").fetchone()
        sequence_derivations = json.loads(derivation_rows[0]) if derivation_rows else []
        return dict(title=Path(path).stem,
                    candidates=candidates,
                    components=[dict(r) for r in db.execute("SELECT id,candidate,label,kind,length(seq) AS size FROM component ORDER BY rowid")],
                    observations=observations,summaries=summaries,representatives=representatives(db),
                    state=saved_view(db),library_imports=library_imports,design_history=design_history,
                    sequence_derivations=sequence_derivations)


def save_candidate_metadata(path, candidate, metadata):
    """Store reported candidate-level descriptions without interpreting their scientific meaning."""
    if not isinstance(candidate, str) or not candidate:
        raise ValueError("Choose a candidate before saving molecular details.")
    if not isinstance(metadata, dict) or set(metadata) - set(CANDIDATE_METADATA_FIELDS):
        raise ValueError("Invalid candidate molecular details.")
    values = {}
    for field in CANDIDATE_METADATA_FIELDS:
        value = metadata.get(field, "")
        if not isinstance(value, str):
            raise ValueError("Molecular detail fields must be text.")
        if len(value) > 20000:
            raise ValueError("Each molecular detail field must be 20,000 characters or fewer.")
        values[field] = value
    with connection(path) as db:
        db.execute(CANDIDATE_METADATA_SCHEMA)
        exists = db.execute("SELECT 1 FROM candidate WHERE id=?", (candidate,)).fetchone()
        if exists is None:
            raise ValueError("The selected candidate is unavailable.")
        columns = ",".join(("candidate", *CANDIDATE_METADATA_FIELDS, "updated"))
        placeholders = ",".join("?" for _ in range(len(CANDIDATE_METADATA_FIELDS) + 2))
        assignments = ",".join(f"{field}=excluded.{field}" for field in CANDIDATE_METADATA_FIELDS)
        db.execute(
            f"INSERT INTO candidate_metadata({columns}) VALUES({placeholders}) "
            f"ON CONFLICT(candidate) DO UPDATE SET {assignments},updated=excluded.updated",
            (candidate, *(values[field] for field in CANDIDATE_METADATA_FIELDS), now()),
        )
    return values


def results_csv(path):
    """Return all recorded observations and their reported/calculated summaries as CSV text."""
    import csv
    import io

    columns = (
        "Record type", "Candidate", "Candidate ID", "Component", "Component ID", "Metric", "Value",
        "Unit", "Data kind", "Summary origin", "Statistic", "Sample", "Replicate set", "Conditions",
        "Source", "Error type", "Error", "SD", "SEM", "n", "Event time", "Source file",
        "Source row", "Source file SHA-256", "Imported at", "Feature index", "Region", "Position",
        "Transcript position", "Reading IDs",
    )
    with connection(path) as db:
        db.execute("BEGIN")
        if db.execute("SELECT value FROM meta WHERE key='format'").fetchone()[0] != "antibody-insight-project/1":
            raise ValueError("Unknown project format.")
        observations, summaries = measurements(db)
        candidates = {row["id"]: row["label"] for row in db.execute("SELECT id,label FROM candidate")}
        components = {row["id"]: row["label"] for row in db.execute("SELECT id,label FROM component")}

    output = io.StringIO(newline="")
    writer = csv.DictWriter(output, fieldnames=columns, extrasaction="ignore", lineterminator="\r\n")
    writer.writeheader()

    def export_row(record, record_type):
        candidate_id = record.get("candidate", "")
        component_id = record.get("component", "")
        return {
            "Record type": record_type,
            "Candidate": candidates.get(candidate_id, ""),
            "Candidate ID": candidate_id,
            "Component": components.get(component_id, record.get("component_label", "")),
            "Component ID": component_id,
            "Metric": record.get("metric", ""),
            "Value": record.get("value"),
            "Unit": record.get("unit", ""),
            "Data kind": record.get("kind", ""),
            "Summary origin": record.get("origin", ""),
            "Statistic": record.get("statistic", ""),
            "Sample": record.get("sample", ""),
            "Replicate set": record.get("replicate_set", ""),
            "Conditions": record.get("conditions", ""),
            "Source": record.get("source", ""),
            "Error type": record.get("error_type", ""),
            "Error": record.get("error"),
            "SD": record.get("sd"),
            "SEM": record.get("sem"),
            "n": record.get("n"),
            "Event time": record.get("event_time", ""),
            "Source file": record.get("filename", ""),
            "Source row": record.get("row_no"),
            "Source file SHA-256": record.get("hash", ""),
            "Imported at": record.get("imported", ""),
            "Feature index": record.get("feature_index"),
            "Region": record.get("region", ""),
            "Position": record.get("position"),
            "Transcript position": record.get("transcript_position"),
            "Reading IDs": ";".join(record.get("readings", [])),
        }

    for row in observations:
        writer.writerow(export_row(row, "Observation"))
    for row in summaries:
        writer.writerow(export_row(row, "Summary"))
    return output.getvalue()


def commit(path, packet, bindings=None, design_record=None, *, library_record=None, design_records=None,
           sequence_derivation=None):
    if packet["mode"] not in {"sequence","observation"}:
        raise ValueError("Choose the record target before saving.")
    if design_record is not None and design_records is not None:
        raise ValueError("Choose one Design history format for this save.")
    if design_records is not None and library_record is not None:
        raise ValueError("A batch Design save cannot also register one Library import.")
    if sequence_derivation is not None and (
            packet["mode"] != "sequence" or len(packet.get("records", [])) != 1 or
            design_record is not None or design_records is not None or library_record is not None):
        raise ValueError("A sequence derivation must save exactly one sequence component.")
    stamp = now()
    created_components = []
    with connection(path) as db:
        db.execute("INSERT OR IGNORE INTO source VALUES(?,?)", (packet["sha"],packet["raw"]))
        for i, item in enumerate(packet["records"]):
            identity = bindings[i] if bindings is not None else item
            key = identity["candidate"].strip()
            if not key:
                raise ValueError("Candidate key is required.")
            entry = db.execute("SELECT id FROM candidate WHERE label=?", (key,)).fetchone()
            if entry:
                candidate = entry[0]
            elif packet["mode"] == "sequence":
                candidate = uid()
                db.execute("INSERT INTO candidate VALUES(?,?)", (candidate,key))
            else:
                raise ValueError(f"Unknown candidate key: {key}")
            if packet["mode"] == "sequence":
                component = identity["component"].strip()
                if not component:
                    raise ValueError("Component label is required.")
                component_id = uid()
                db.execute("INSERT INTO component VALUES(?,?,?,?,?,?,?,?,?,?)",
                           (component_id,candidate,component,item["kind"],item["sequence"],json.dumps(item["features"]),
                            item["topology"],packet["sha"],packet["filename"],stamp))
                created_components.append(component_id)
            else:
                fields = [item[k] for k in ("metric","value","unit","kind","sample","conditions","source","event_time")]
                observation_id = uid()
                db.execute("INSERT INTO observation VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                           (observation_id,candidate,*fields,packet["sha"],packet["filename"],stamp,
                            item.get("row_no", i+1)))
                if "statistic" in item:
                    if i == 0:
                        db.execute(MEASUREMENT_SCHEMA)
                    db.execute("INSERT INTO measurement_detail VALUES(?,?,?,?,?,?)",
                               (observation_id,item["replicate_set"],item["statistic"],item["error_type"],item["error"],item["n"]))
        if design_record is not None:
            if packet["mode"] != "sequence" or len(created_components) != 1:
                raise ValueError("A saved Design must create exactly one sequence component.")
            row = db.execute("SELECT value FROM meta WHERE key='design_history'").fetchone()
            history = json.loads(row[0]) if row else []
            history.append(dict(design_record, component=created_components[0]))
            db.execute("INSERT OR REPLACE INTO meta VALUES('design_history',?)",
                       (json.dumps(history, ensure_ascii=False, allow_nan=False),))
        if design_records is not None:
            if (packet["mode"] != "sequence" or not isinstance(design_records, list) or
                    len(created_components) != len(design_records) or
                    any(not isinstance(record, dict) for record in design_records)):
                raise ValueError("Each saved Design variant must have one sequence component and one history record.")
            row = db.execute("SELECT value FROM meta WHERE key='design_history'").fetchone()
            history = json.loads(row[0]) if row else []
            history.extend(dict(record, component=component_id)
                           for component_id, record in zip(created_components, design_records))
            db.execute("INSERT OR REPLACE INTO meta VALUES('design_history',?)",
                       (json.dumps(history, ensure_ascii=False, allow_nan=False),))
        if library_record is not None:
            if len(created_components) != 1:
                raise ValueError("Library reuse must create exactly one sequence component.")
            row = db.execute("SELECT value FROM meta WHERE key='library_imports'").fetchone()
            links = json.loads(row[0]) if row else []
            links.append(dict(library_record, component=created_components[0], imported=stamp))
            db.execute("INSERT OR REPLACE INTO meta VALUES('library_imports',?)",
                       (json.dumps(links, ensure_ascii=False, allow_nan=False),))
        if sequence_derivation is not None:
            if len(created_components) != 1 or not isinstance(sequence_derivation, dict):
                raise ValueError("A sequence derivation needs one saved component and source record.")
            row = db.execute("SELECT value FROM meta WHERE key='sequence_derivations'").fetchone()
            history = json.loads(row[0]) if row else []
            history.append(dict(sequence_derivation, component=created_components[0], created=stamp))
            db.execute("INSERT OR REPLACE INTO meta VALUES('sequence_derivations',?)",
                       (json.dumps(history, ensure_ascii=False, allow_nan=False),))
    return created_components


def component_detail(path, key):
    with connection(path) as db:
        row = db.execute("SELECT * FROM component WHERE id=?", (key,)).fetchone()
        if row is None:
            raise ValueError("Component is unavailable.")
        detail = dict(row)
        detail["features"] = json.loads(detail["features"])
        if db.execute("SELECT 1 FROM meta WHERE key='atlas_observed_sha256' AND value=?",
                      (detail["hash"],)).fetchone():
            detail["observed_ca_only"] = True
        derivations = db.execute("SELECT value FROM meta WHERE key='sequence_derivations'").fetchone()
        detail["derivation"] = next((record for record in json.loads(derivations[0])
                                     if record.get("component") == key), None) if derivations else None
        snapgene = Path(detail["filename"]).suffix.lower()==".dna"
        legacy_direction = snapgene and any(f["type"]!="primer_bind" and "snapgene_direction" not in f for f in detail["features"])
        if legacy_direction or any(f["type"] == "CDS" and ("coding" not in f or "mature_fragments" not in f) for f in detail["features"]):
            from .imports import annotated
            filename = Path(detail["filename"])
            raw = db.execute("SELECT bytes FROM source WHERE hash=?", (detail["hash"],)).fetchone()
            if raw and filename.suffix.lower() in {".dna", ".gb", ".gbk", ".genbank"}:
                def signature(features):
                    return [(f["type"], f["label"], f["location"]) for f in features]
                matches = [r["features"] for r in annotated(raw[0], filename.suffix.lower(), filename.stem)
                           if r["sequence"] == detail["seq"] and (snapgene or signature(r["features"]) == signature(detail["features"]))]
                if matches and all(result == matches[0] for result in matches):
                    detail["features"] = matches[0]
        detail["structures"] = [dict(r) for r in db.execute(
            "SELECT id,filename,chain,origin FROM structure WHERE component=? ORDER BY rowid", (key,))]
        return detail


def fasta(path, keys):
    if not keys:
        raise ValueError("Select a component to export.")
    lines = []
    with connection(path) as db:
        for key in dict.fromkeys(keys):
            r = db.execute("""SELECT c.*, a.label AS owner FROM component c
                              JOIN candidate a ON a.id=c.candidate WHERE c.id=?""", (key,)).fetchone()
            if r is None:
                raise ValueError("Selected component is unavailable.")
            lines.append(f">{r['id']} candidate={quote(r['owner'],safe='')} component={quote(r['label'],safe='')} type={r['kind']}")
            lines.extend(r["seq"][i:i+80] for i in range(0,len(r["seq"]),80))
    return "\n".join(lines)+"\n"


def mature_fasta(path, key, feature_index, region_index):
    detail = component_detail(path,key)
    if type(feature_index) is not int or not 0 <= feature_index < len(detail["features"]):
        raise ValueError("Select a CDS annotation.")
    cds = detail["features"][feature_index]
    if type(region_index) is not int or not cds.get("coding"):
        raise ValueError("A source-annotated mature peptide is required.")
    region = next((r for r in cds.get("mature_regions",[]) if r["feature_index"]==region_index),None)
    if not region:
        raise ValueError("No exact mature-peptide correspondence for this CDS.")
    start,end = region["start"],region["end"]
    sequence = cds["translation"][start-1:end]
    feature = detail["features"][region_index]
    with connection(path) as db:
        owner = db.execute("SELECT label FROM candidate WHERE id=?", (detail["candidate"],)).fetchone()[0]
    header = (f">{key}.cds{feature_index+1}.mat{region_index+1} type=AA feature=mat_peptide "
              f"candidate={quote(owner,safe='')} component={quote(detail['label'],safe='')} "
              f"label={quote(feature['label'],safe='')} translation_positions={start}-{end} source_sha256={detail['hash']}")
    return header+"\n"+"\n".join(sequence[i:i+80] for i in range(0,len(sequence),80))+"\n"
