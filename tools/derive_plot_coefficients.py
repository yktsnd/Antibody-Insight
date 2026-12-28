"""Recreate plot coefficients from local Kazusa showcodon HTML files.
Usage: python tools/derive_plot_coefficients.py build
Save the pages as kazusa-<taxonomy ID>.html. No sequences are sent.
"""
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'web/src/domain'
table = dict(re.findall(r"([ACGT]{3}): '([A-Z*])'", (root/'sequenceTools.ts').read_text(encoding='utf8')))
assert len(table)==64
result = {}
for species, taxon, total in [('Human',9606,40662582), ('Mouse',10090,24533776), ('Chinese hamster',10029,153527)]:
    page = (Path(sys.argv[1])/f'kazusa-{taxon}.html').read_bytes().decode('latin1')
    counts = {c.replace('U','T'): int(n) for c,n in re.findall(r'([AUCG]{3})\s+[.\d]+\(\s*(\d+)\)',page)}
    assert sum(counts.values())==total and counts.keys()==table.keys()
    coeff = {}
    for codon, aa in sorted(table.items()):
        if aa in '*MW':
            continue
        group = [v for k,v in counts.items() if table[k]==aa]
        mean = sum(group)/len(group)
        coeff[codon] = [round(x,12) for x in (counts[codon]/max(group),
            (counts[codon]-mean)/total,(max(group)-mean)/total,(mean-min(group))/total)]
    result[species]=coeff
(root/'plotWeights.json').write_text(json.dumps(result,separators=(',',':'))+'\n',encoding='ascii')
