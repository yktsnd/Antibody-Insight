"""Sequence-derived measurements, scoped to the original registered coordinates."""
from collections import Counter
from functools import lru_cache
from math import isfinite

from Bio import __version__ as biopython_version
from Bio.Data.PDBData import protein_letters_3to1
from Bio.SeqUtils import molecular_weight
from Bio.SeqUtils.IsoelectricPoint import IsoelectricPoint
from Bio.SeqUtils.MeltingTemp import DNA_NN4, Tm_NN
from Bio.SeqUtils.ProtParam import ProteinAnalysis
from Bio.SeqUtils.ProtParamData import kd


GC_WINDOW=21
PROTEIN_ALPHABET=frozenset(kd)
AVOGADRO_CONSTANT=6.02214076e23


@lru_cache(maxsize=12)
def sequence_summary(sequence,kind,circular=False,ph=7.0):
    ph=_validated_ph(ph)
    counts=Counter(sequence)
    result=dict(length=len(sequence),counts=dict(sorted(counts.items())))
    if kind=="DNA":
        known=sum(counts[b] for b in "ACGT")
        result.update(known=known,gc=counts["G"]+counts["C"],circular=circular,
                      mass=molecular_weight(sequence,"DNA",circular=circular) if known==len(sequence) else None,
                      ds_mass=molecular_weight(sequence,"DNA",double_stranded=True,circular=circular)
                      if known==len(sequence) else None)
    else:
        known=sum(counts[a] for a in PROTEIN_ALPHABET)
        result.update(known=known,mass=None,pi=None,charge7=None,charge_at_pH=None,charge_pH=ph,
                      extinction=None,mean_hydropathy=None)
        if known==len(sequence):
            model=ProteinAnalysis(sequence)
            ionization=IsoelectricPoint(sequence,model.count_amino_acids())
            pi=ionization.pi(min_=0,max_=14) if ionization.charge_at_pH(0)>=0>=ionization.charge_at_pH(14) else None
            result.update(mass=model.molecular_weight(),pi=pi,charge7=ionization.charge_at_pH(7),
                          charge_at_pH=ionization.charge_at_pH(ph),
                          extinction=model.molar_extinction_coefficient()[0],mean_hydropathy=model.gravy())
    return result


def _validated_ph(ph):
    if isinstance(ph,bool) or not isinstance(ph,(int,float)):
        raise ValueError("pH must be a finite number from 0 to 14.")
    try:
        ph=float(ph)
    except OverflowError as error:
        raise ValueError("pH must be a finite number from 0 to 14.") from error
    if not isfinite(ph) or not 0<=ph<=14:
        raise ValueError("pH must be a finite number from 0 to 14.")
    return ph


def dna_sample_amount(mass_ng,volume_ul,molecular_weight_da):
    """Estimate dsDNA concentration and molecule counts from sample mass and volume."""
    values=(mass_ng,volume_ul,molecular_weight_da)
    if any(isinstance(value,bool) or not isinstance(value,(int,float)) for value in values):
        raise ValueError("Mass, volume, and molecular weight must be positive finite numbers.")
    try:
        mass_ng,volume_ul,molecular_weight_da=map(float,values)
    except OverflowError as error:
        raise ValueError("Mass, volume, and molecular weight must be positive finite numbers.") from error
    if any(not isfinite(value) or value<=0 for value in (mass_ng,volume_ul,molecular_weight_da)):
        raise ValueError("Mass, volume, and molecular weight must be positive finite numbers.")
    concentration=mass_ng/volume_ul
    copies=mass_ng*1e-9/molecular_weight_da*AVOGADRO_CONSTANT
    copies_per_ul=copies/volume_ul
    if any(not isfinite(value) for value in (concentration,copies,copies_per_ul)):
        raise ValueError("These inputs produce a result outside the supported numeric range.")
    return dict(mass_ng=mass_ng,volume_ul=volume_ul,concentration_ng_ul=concentration,copies=copies,
                copies_per_ul=copies_per_ul,method="Avogadro constant · dsDNA average molecular mass")


def estimate_primer_tm(sequence,sodium_mM=50.0,primer_nM=250.0):
    """Estimate an annealed DNA oligo Tm with Biopython's nearest-neighbor model."""
    if not isinstance(sequence,str):
        raise ValueError("Select an unambiguous DNA range of 2–200 nt.")
    sequence=sequence.upper()
    if not 2<=len(sequence)<=200 or any(base not in "ACGT" for base in sequence):
        raise ValueError("Select an unambiguous DNA range of 2–200 nt.")
    values=(sodium_mM,primer_nM)
    if any(isinstance(value,bool) or not isinstance(value,(int,float)) for value in values):
        raise ValueError("Sodium and primer concentrations must be positive finite numbers.")
    try:
        sodium_mM,primer_nM=map(float,values)
    except OverflowError as error:
        raise ValueError("Sodium and primer concentrations must be positive finite numbers.") from error
    if (not isfinite(sodium_mM) or not isfinite(primer_nM) or
            not 0<sodium_mM<=1000 or not 0<primer_nM<=1_000_000):
        raise ValueError("Sodium and primer concentrations are outside supported ranges.")
    try:
        temperature=float(Tm_NN(sequence,nn_table=DNA_NN4,dnac1=primer_nM,dnac2=0,
                                Na=sodium_mM,saltcorr=5))
    except (OverflowError,ValueError,ZeroDivisionError) as error:
        raise ValueError("The selected sequence and conditions do not yield a finite Tm.") from error
    if not isfinite(temperature):
        raise ValueError("The selected sequence and conditions do not yield a finite Tm.")
    return dict(tm_c=temperature,length=len(sequence),sodium_mM=sodium_mM,primer_nM=primer_nM,
                method="DNA_NN4 · SantaLucia & Hicks 2004 · salt correction 5")


def dna_window(sequence,position,circular):
    size=len(sequence)
    width=min(size,GC_WINDOW)
    if circular:
        origin=position-1-width//2
        inspected="".join(sequence[(origin+i)%size] for i in range(width))
    else:
        center=position-1
        radius=GC_WINDOW//2
        inspected=sequence[max(0,center-radius):center+radius+1]
    known=sum(base in "ACGT" for base in inspected)
    gc=sum(base in "GC" for base in inspected)
    return dict(known=known,count=len(inspected),gc=gc,value=(100*gc/known if known else None))


def inspect(detail,start,end,position,ph=7.0):
    sequence,kind=detail["seq"],detail["kind"]
    if (any(type(n) is not int for n in (start,end,position)) or not 1<=start<=end<=len(sequence)
            or not 1<=position<=len(sequence)):
        raise ValueError("Choose coordinates inside the registered sequence.")
    circular=kind=="DNA" and detail["topology"]=="circular"
    whole=start==1 and end==len(sequence)
    summary=sequence_summary(sequence[start-1:end],kind,circular and whole,ph)
    track=[]
    for p in range(max(1,position-12),min(len(sequence),position+12)+1):
        value=dna_window(sequence,p,circular) if kind=="DNA" else dict(value=kd.get(sequence[p-1]))
        track.append(dict(value,position=p,letter=sequence[p-1]))
    return dict(summary=summary,start=start,end=end,kind=kind,track=track,
                method="Biopython "+biopython_version,track_circular=circular)


def residue_hydropathy():
    return {three:kd[one] for three,one in protein_letters_3to1.items() if one in kd}
