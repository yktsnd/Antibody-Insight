import io,struct,sys
from pathlib import Path
from openpyxl import load_workbook
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from antibody_insight.imports import template_workbook

out=Path(sys.argv[1])
for filename,kind,values in [('sequence','sequence',['Sheet check','Source record','DNA','ACGT']),
                              ('measurement','measurement',['Sheet check','Example value',0,'au','EXP'])]:
    book=load_workbook(io.BytesIO(template_workbook(kind)))
    for col,v in enumerate(values,1):
        book.active.cell(2,col,v)
    book.save(out/(filename+'.xlsx'))
book.active.cell(2,3).value='=1+1'
book.save(out/'formula.xlsx')
book.create_sheet()
book.save(out/'multi.xlsx')
def packet(kind,body):
    return struct.pack('>BI',kind,len(body))+body
header=packet(9,b'SnapGene'+struct.pack('>HHH',1,1,1))+packet(0,bytes([1])+b'ACGTRYSWKMBDHVN')
feature=b'<Features><Feature name="Example" type="misc_feature" directionality="2"><Segment range="13-3"/><Segment range="6-8"/><Q name="note"><V text="A &amp; B"/></Q></Feature></Features>'
(out/'fixture.dna').write_bytes(header+packet(10,feature))
(out/'bad.dna').write_bytes(header+packet(10,feature.replace(b'6-8',b'6-19')))

if len(sys.argv)>2:
    from Bio.PDB import MMCIFIO,PDBParser
    model=PDBParser(QUIET=True).get_structure('fixture',sys.argv[2])
    writer=MMCIFIO()
    writer.set_structure(model)
    writer.save(str(out/'external.cif'))
