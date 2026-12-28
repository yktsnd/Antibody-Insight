"""Verify Web outputs independently from the three local source files using BioPython."""
import math
import json
import re
import sys
from pathlib import Path
from Bio.Data.CodonTable import standard_dna_table
from Bio.SeqUtils import molecular_weight

root=Path(sys.argv[1])
for record in json.loads((root/'plot-check.json').read_text()):
    seq=record['cds']
    t=standard_dna_table.forward_table
    cs=[seq[i:i+3] for i in range(0,len(seq),3)]
    if cs[-1] in standard_dna_table.stop_codons:
        cs.pop()
    for taxon,(name,score,profile) in zip([9606,10090,10029],record['v'],strict=True):
        text=(root/f'kazusa-{taxon}.html').read_text(encoding='latin1')
        freq={k.replace('U','T'):int(v) for k,v in re.findall(r'([AUCG]{3}) +[.0-9]+\( *(\d+)\)',text)}
        group={c:[freq[x] for x in t if t[x]==t[c]] for c in t}
        ratios=[freq[c]/max(group[c]) for c in cs if len(group[c])>1]
        expected=math.prod(ratios)**(1/len(ratios))
        assert abs(score-expected)<1e-10
        errors=[]
        for i,actual in enumerate(profile):
            if i<9 or i+8>=len(cs):
                assert actual is None
                continue
            region=cs[i-9:i+9]
            obs=sum(freq[c] for c in region)
            mean=sum(sum(group[c])/len(group[c]) for c in region)
            extreme=max if obs>=mean else min
            end=sum(extreme(group[c]) for c in region)
            if end==mean:
                assert actual is None
                continue
            errors.append(abs(100*(obs-mean)/abs(end-mean)-actual))
        assert max(errors)<1e-6
        print(record['id'],name,round(expected,9),len(errors),max(errors))
print('dsDNA ACGT',molecular_weight('ACGT',double_stranded=True))
