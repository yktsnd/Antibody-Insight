"""Rebuild the November 2026 catalog. Use pinned public inputs, never ship sequence files."""
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.request
import openpyxl

ROOT = Path(__file__).resolve().parents[1]
FDA = 'https://www.accessdata.fda.gov/drugsatfda_docs/PurpleBook/2026/purplebook-search-November-data-download.csv'
OX = 'https://opig.stats.ox.ac.uk/webapps/sabdab-sabpred/static/downloads/TheraSAbDab_SeqStruc_OnlineDownload.csv'
sources = []


def read(index, url, digest):
    raw = Path(sys.argv[index]).read_bytes() if len(sys.argv) > index else urllib.request.urlopen(url, timeout=45).read()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError('New source version. Review fields and inclusion rules before updating the pin: ' + url)
    sources.append(dict(url=url, sha256=digest))
    if url.endswith('.xlsx'):
        return list(openpyxl.load_workbook(io.BytesIO(raw), read_only=True, data_only=True).active.values)
    return list(csv.reader(io.StringIO(raw.decode('utf-8-sig', errors='replace'))))


book = read(1, FDA, 'a6a227e82ec7af36f587adf2401507d40d1500ae8321358c39abd3c7cfaf6d80')
seq = read(2, OX, 'cc9402788297ed7b6ab3d676daa21953a6d28ebbd9cc78ec7248b19f74d49d6d')
start = max(i for i,row in enumerate(book) if row[:2] == ['N/R/U','Applicant'])
assert book[start][10:13] == ['Marketing Status','Licensure','Approval Date']
assert seq[0][10] == '100% SI Structure'
lookup = {row[0].strip().lower():row for row in seq[1:]}
assert len(lookup) == len(seq)-1
products, links, domains = {}, {}, {}
for row in book[start+1:]:
    if row[10:12] != ['Rx','Licensed']:
        continue
    applicant, bla, brand, proper, license_type = [v.strip() for v in row[1:6]]
    # Review against the pinned edition. Include combinations and conjugates as products.
    names = re.findall(r'\b[a-z]+(?:mab|tug|bart|mig|ment)\b',proper.lower())
    if not names:
        continue
    key = (bla,brand,proper)
    item = products.setdefault(key,dict(bla=bla,brand=brand,proper=proper,applicant=applicant,
                                       pathway=license_type[:6],names=names,dates=[],routes=[]))
    for field,v in [('dates',row[12]),('routes',row[8].strip())]:
        if v and v not in item[field]:
            item[field].append(v)
    for name in names:
        src = lookup.get(name)
        if not src:
            continue
        pdbs = sorted(set(re.findall(r'\b([0-9][a-zA-Z0-9]{3}):',src[10].upper())))
        links[name] = dict(pdbs=pdbs,format=src[1],target=src[15].strip())
        # Never assign a parent sequence to an ADC, combination, or biosimilar.
        if (license_type == '351(a)' and re.fullmatch(name+r'(?:-[a-z]{4})?',proper.lower())
                and src[1] == 'Whole mAb' and src[8:10] == ['na','na']
                and all(re.fullmatch('[ACDEFGHIKLMNPQRSTVWY]+',s) for s in src[6:8])):
            domains[name] = src[6:8]

# Keep the three registries separate: different regulatory events and counting units.
eu = read(3, 'https://www.ema.europa.eu/en/documents/report/medicines-output-medicines-report_en.xlsx',
          '652eba9c92ed1e7c52089e6b98295817e4c43926509348bf5f46e3a95a6c5662')
jp = read(4, 'https://www.mhlw.go.jp/topics/2026/04/xls/tp20261215-01_02.xlsx',
          'bac0ec7834df975e5e92487eb7c32d9d2e0092296672f9666a1c39eff2e2e1cd')
assert eu[8][2]=='EMA product number' and jp[0][1]=='薬価基準収載医薬品コード'
# Curated search aliases for the antibody component only, never a product equivalence.
aliases = dict(line.split() for line in (ROOT/'scripts/jan-aliases.txt').read_text(encoding='utf8').splitlines() if line)
europe, japan = [], []
for row in eu[9:]:
    if row[0]!='Human' or row[3]!='Authorised':
        continue
    active = row[7] or row[6] or ''
    names = re.findall(r'\b[a-z]+(?:mab|tug|bart|mig|ment)\b',str(row[6]).lower())
    if not names:
        names = re.findall(r'\b[a-z]+(?:mab|tug|bart|mig|ment)\b',active.lower())
    if names:
        assert row[38].startswith('https://www.ema.europa.eu/')
        europe.append(dict(brand=row[1],proper=active,code=row[2],names=names,org=row[25],detail=str(row[31]),url=row[38]))
for row in jp[1:]:
    if 'マブ' not in str(row[2]):
        continue
    names = [name for word,name in aliases.items() if re.search('(?:^|・)'+word, row[2])]
    japan.append(dict(brand=row[7],proper=row[2],code=row[1],names=names,org=row[8] or '',detail=row[3]+(' · '+str(row[13]) if row[13] else '')))
for item in europe+japan:
    for name in item['names']:
        if name in lookup and name not in links:
            src=lookup[name]
            pdbs=sorted(set(re.findall(r'\b([0-9][A-Z0-9]{3}):',src[10].upper())))
            links[name]=dict(pdbs=pdbs,format=src[1],target=src[15].strip())
assert len({r['code'] for r in japan})==len(japan)==301
assert len({r['code'] for r in europe})==len(europe)==235
print('EU:',len(europe),'JP:',len(japan))
run = subprocess.run(['node','node_modules/tsx/dist/cli.mjs','scripts/market.ts'], cwd=ROOT,
                     input=json.dumps(domains), encoding='utf8', capture_output=True)
if run.returncode:
    raise RuntimeError(run.stderr[:1500])
result = dict(month='2026-11', sources=sources,
              products=sorted(products.values(), key=lambda x:x['brand'].lower()),
              europe=sorted(europe,key=lambda x:x['brand'].lower()), japan=japan, links=links, metrics=json.loads(run.stdout))
print('Products:',len(products),'BLAs:',len({k[0] for k in products}),'INNs linked:',len(links),
      'PDB IDs:',len({i for x in links.values() for i in x['pdbs']}),'eligible:',len(domains))
print([(m['metric'],len(m['members'])) for m in result['metrics']])
assert result['metrics'] and len(products)>200
(ROOT/'public/atlas/us-products.json').write_text(json.dumps(result, ensure_ascii=False, indent=1)+'\n',encoding='utf8',newline='\n')
