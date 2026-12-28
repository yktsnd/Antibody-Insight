import { KD_HYDROPATHY } from './sequenceTools';

export interface PdbAtom {
  serial: number;
  name: string;
  altLoc: string;
  resn: string;
  aa1: string;
  chain: string;
  resi: number;
  icode: string;
  resiKey: string; // e.g. "27" or "52A"
  x: number;
  y: number;
  z: number;
  b: number;
  isHet: boolean;
  element: string;
  occupancy: number;
}

export interface PdbChainResidue {
  chain: string;
  resi: number;
  icode: string;
  resiKey: string;
  resn: string;
  aa1: string;
  ca: PdbAtom;
  bfactor: number;
}

export interface ParsedPdbStructure {
  atoms: PdbAtom[];
  chains: string[];
  residuesByChain: Record<string, PdbChainResidue[]>;
  modelCount: number;
}

export interface SequenceToPdbMapping {
  seqPosToResiKey: Map<number, string>;
  resiKeyToSeqPos: Map<string, number>;
  unobservedSeqPositions: number[];
}

export interface SuperpositionResult {
  transformedPdb: string;
  rmsd: number | null;
  pairedCount: number;
  alternatePairCount: number;
  correspondence: FitCorrespondence[];
  rotation: number[][];
  translation: [number, number, number];
}

export interface FitCorrespondence {
  fixed?: PdbChainResidue;
  moving?: PdbChainResidue;
  status: 'included' | 'outside range' | 'no aligned partner' | 'invalid aligned partner';
}

export interface InterfaceContact {
  seqPos: number;
  resiKey: string;
  aa1: string;
  partnerChain: string;
  partnerResiKey: string;
  partnerAa1: string;
  minDistanceA: number;
  sourceAtom: PdbAtom;
  partnerAtom: PdbAtom;
}

export const AA3_TO_1: Record<string, string> = {
  ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C',
  GLN: 'Q', GLU: 'E', GLY: 'G', HIS: 'H', ILE: 'I',
  LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F', PRO: 'P',
  SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V',
  MSE: 'M',
};

export function parsePdbText(pdbText: string): ParsedPdbStructure {
  const candidates: PdbAtom[] = [];
  const atoms: PdbAtom[] = [];
  const residuesByChain: Record<string, PdbChainResidue[]> = {};
  const modelCount = (pdbText.match(/^MODEL\s+/gm) ?? []).length || 1;
  let currentModel = 0;

  for (const line of pdbText.split(/\r?\n/)) {
    if (line.startsWith('MODEL ')) {
      currentModel++;
      if (currentModel > 1) break;
      continue;
    }
    if (line.startsWith('ENDMDL')) {
      if (currentModel === 1) break;
      continue;
    }
    const rec = line.slice(0, 6);
    if (rec !== 'ATOM  ' && rec !== 'HETATM') continue;
    const isHet = rec === 'HETATM';
    const altLoc = (line[16] ?? ' ').trim();

    const serial = Number(line.slice(6, 11).trim()) || candidates.length + 1;
    const name = line.slice(12, 16).trim();
    const resn = line.slice(17, 20).trim();
    const chain = line[21] ?? ' ';
    const resi = Number(line.slice(22, 26).trim()) || 0;
    const icode = (line[26] ?? ' ').trim();
    const resiKey = `${resi}${icode}`;
    const xRaw = line.slice(30, 38).trim();
    const yRaw = line.slice(38, 46).trim();
    const zRaw = line.slice(46, 54).trim();
    if (!xRaw || !yRaw || !zRaw) continue;
    const x = Number(xRaw);
    const y = Number(yRaw);
    const z = Number(zRaw);
    const b = Number(line.slice(60, 66).trim()) || 0;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    const element = line.slice(76, 78).trim().toUpperCase() ||
      name.replace(/^\d+/, '').slice(0, 1).toUpperCase();
    const occupancyRaw = line.slice(54, 60).trim();
    const occupancy = occupancyRaw ? Number(occupancyRaw) : 1;
    if (!Number.isFinite(occupancy) || occupancy <= 0) continue;

    const aa1 = AA3_TO_1[resn] ?? 'X';
    const atom: PdbAtom = {
      serial,
      name,
      altLoc,
      resn,
      aa1,
      chain,
      resi,
      icode,
      resiKey,
      x,
      y,
      z,
      b,
      isHet,
      element,
      occupancy,
    };
    candidates.push(atom);
  }

  // Select one coherent alternate conformer per residue, matching the usual
  // highest-occupancy rule. Blank atoms are shared and take precedence over
  // duplicate atoms in the selected conformer; B-only residues remain usable.
  const alternateOccupancies = new Map<string, Map<string, Map<string, number>>>();
  for (const atom of candidates) {
    if (!atom.altLoc) continue;
    const residueKey = `${atom.chain}:${atom.resiKey}`;
    const byLocation = alternateOccupancies.get(residueKey) ?? new Map<string, Map<string, number>>();
    const byAtom = byLocation.get(atom.altLoc) ?? new Map<string, number>();
    byAtom.set(atom.name, Math.max(byAtom.get(atom.name) ?? 0, atom.occupancy));
    byLocation.set(atom.altLoc, byAtom);
    alternateOccupancies.set(residueKey, byLocation);
  }
  const selectedLocation = new Map<string, string>();
  for (const [residueKey, byLocation] of alternateOccupancies) {
    const ranked = Array.from(byLocation, ([location, atomOccupancies]) => ({
      location,
      meanOccupancy: Array.from(atomOccupancies.values()).reduce((sum, value) => sum + value, 0) /
        atomOccupancies.size,
    })).sort((a, b) => b.meanOccupancy - a.meanOccupancy ||
      (a.location === 'A' ? -1 : b.location === 'A' ? 1 : a.location.localeCompare(b.location)));
    if (ranked[0]) selectedLocation.set(residueKey, ranked[0].location);
  }
  const selectedAtoms = new Map<string, PdbAtom>();
  for (const atom of candidates) {
    const residueKey = `${atom.chain}:${atom.resiKey}`;
    if (atom.altLoc && atom.altLoc !== selectedLocation.get(residueKey)) continue;
    const atomKey = `${residueKey}:${atom.name}`;
    const previous = selectedAtoms.get(atomKey);
    if (!previous || (!atom.altLoc && previous.altLoc) ||
      (atom.altLoc === previous.altLoc && atom.occupancy > previous.occupancy)) {
      selectedAtoms.set(atomKey, atom);
    }
  }
  atoms.push(...selectedAtoms.values());

  const seenResidues = new Set<string>();
  for (const atom of atoms) {
    const { name, chain, resi, icode, resiKey, resn, aa1, b } = atom;
    if (aa1 !== 'X' && name === 'CA') {
      const residueKey = `${chain}:${resiKey}`;
      if (!seenResidues.has(residueKey)) {
        seenResidues.add(residueKey);
        if (!residuesByChain[chain]) residuesByChain[chain] = [];
        residuesByChain[chain].push({
          chain,
          resi,
          icode,
          resiKey,
          resn,
          aa1,
          ca: atom,
          bfactor: b,
        });
      }
    }
  }

  return {
    atoms,
    chains: Object.keys(residuesByChain),
    residuesByChain,
    modelCount,
  };
}

/**
 * Needleman-Wunsch alignment between 1-based sequence string and PDB chain residues.
 * Accurately maps seqPos <-> PDB resiKey even when N-terminus or purification tags are unobserved.
 */
export function mapSequenceToPdb(
  sequence: string,
  chainResidues: PdbChainResidue[],
  verifiedOnly = false
): SequenceToPdbMapping {
  const seq = sequence.toUpperCase();
  const n = seq.length;
  const m = chainResidues.length;
  const seqPosToResiKey = new Map<number, string>();
  const resiKeyToSeqPos = new Map<string, number>();
  const unobservedSeqPositions: number[] = [];

  if(verifiedOnly&&seq===chainResidues.map(r=>r.aa1).join('')&&new Set(chainResidues.map(r=>r.resiKey)).size===m){
    chainResidues.forEach((r,i)=>{seqPosToResiKey.set(i+1,r.resiKey);resiKeyToSeqPos.set(r.resiKey,i+1)});
    return {seqPosToResiKey,resiKeyToSeqPos,unobservedSeqPositions};
  }
  if (n === 0 || m === 0 || (verifiedOnly&&n*m>4_000_000)) {
    for (let i = 1; i <= n; i++) unobservedSeqPositions.push(i);
    return { seqPosToResiKey, resiKeyToSeqPos, unobservedSeqPositions };
  }

  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  const trace = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  const GAP = -2;

  for (let i = 1; i <= n; i++) {
    dp[i][0] = i * GAP;
    trace[i][0] = 1;
  }
  for (let j = 1; j <= m; j++) {
    dp[0][j] = j * GAP;
    trace[0][j] = 2;
  }

  for (let i = 1; i <= n; i++) {
    const a = seq[i - 1];
    for (let j = 1; j <= m; j++) {
      const b = chainResidues[j - 1].aa1;
      const diag = dp[i - 1][j - 1] + (a === b ? 4 : -1);
      const up = dp[i - 1][j] + GAP;
      const left = dp[i][j - 1] + GAP;
      if (diag >= up && diag >= left) {
        dp[i][j] = diag;
        trace[i][j] = 0;
      } else if (up >= left) {
        dp[i][j] = up;
        trace[i][j] = 1;
      } else {
        dp[i][j] = left;
        trace[i][j] = 2;
      }
    }
  }

  if(verifiedOnly){
    // Visit every optimal traceback in reverse topological order. A position
    // is usable only if all paths consume it with the same exact match.
    const choices=new Int32Array(n+1);
    const keys=new Set<string>(),duplicates=new Set<string>();
    for(const {resiKey} of chainResidues){
      if(keys.has(resiKey))duplicates.add(resiKey);
      keys.add(resiKey);
    }
    trace[n][m]=3;
    for(let i=n;i>0;i--){
      for(let j=m;j>=0;j--){
        if(trace[i][j]!==3)continue;
        const best=dp[i][j];
        if(dp[i-1][j]+GAP===best){trace[i-1][j]=3;choices[i]=-1}
        if(j&&dp[i][j-1]+GAP===best)trace[i][j-1]=3;
        if(!j)continue;
        const same=seq[i-1]===chainResidues[j-1].aa1;
        if(dp[i-1][j-1]+(same?4:-1)===best){
          trace[i-1][j-1]=3;
          choices[i]=same&&(!choices[i]||choices[i]===j)?j:-1;
        }
      }
    }
    for(let i=1;i<=n;i++){
      const key=chainResidues[choices[i]-1]?.resiKey;
      if(!key||duplicates.has(key)){unobservedSeqPositions.push(i);continue}
      seqPosToResiKey.set(i,key);resiKeyToSeqPos.set(key,i);
    }
    return {seqPosToResiKey,resiKeyToSeqPos,unobservedSeqPositions};
  }

  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const t = trace[i][j];
    if (i > 0 && j > 0 && t === 0) {
      const res = chainResidues[j - 1];
      seqPosToResiKey.set(i, res.resiKey);
      resiKeyToSeqPos.set(res.resiKey, i);
      i--;
      j--;
    } else if (i > 0 && (j === 0 || t === 1)) {
      i--;
    } else {
      j--;
    }
  }

  for (let p = 1; p <= n; p++) {
    if (!seqPosToResiKey.has(p)) unobservedSeqPositions.push(p);
  }

  return { seqPosToResiKey, resiKeyToSeqPos, unobservedSeqPositions };
}

/**
 * 3D Kabsch rigid-body superposition using Horn's 4x4 quaternion eigensolver (Jacobi rotations).
 * Aligns moving coordinates onto fixed coordinates and returns RMSD + transformed PDB string.
 */
export function superposePdbStructures(
  fixedPdbText: string,
  fixedChain: string,
  movingPdbText: string,
  movingChain: string,
  fitRange?: { first?: number; last?: number; observedPairs?: ReadonlyMap<number,number> }
): SuperpositionResult {
  const fixedParsed = parsePdbText(fixedPdbText);
  const movingParsed = parsePdbText(movingPdbText);
  const fixedRes = fixedParsed.residuesByChain[fixedChain] ?? [];
  const movingRes = movingParsed.residuesByChain[movingChain] ?? [];

  const movingByKey = new Map(movingRes.map((r) => [r.resiKey, r]));
  const pairs: Array<{ f: [number, number, number]; m: [number, number, number] }> = [];
  const correspondence: FitCorrespondence[] = [];
  const usedMoving = new Set<string>();
  const aligned = fitRange?.observedPairs ? null : mapSequenceToPdb(
    fixedRes.map((residue) => residue.aa1).join(''), movingRes
  );
  let alternatePairCount = 0;
  for (let index = 0; index < fixedRes.length; index++) {
    const fr = fixedRes[index];
    const movingKey = aligned?.seqPosToResiKey.get(index + 1);
    const observed = fitRange?.observedPairs?.get(index + 1);
    const mr = observed !== undefined ? movingRes[observed - 1] : movingKey ? movingByKey.get(movingKey) : undefined;
    if (mr) usedMoving.add(mr.resiKey);
    const outside = (fitRange?.first !== undefined && fr.resi < fitRange.first) ||
      (fitRange?.last !== undefined && fr.resi > fitRange.last);
    const status = outside ? 'outside range' : !mr
      ? observed !== undefined ? 'invalid aligned partner' : 'no aligned partner' : 'included';
    correspondence.push({ fixed: fr, moving: mr, status });
    if (status !== 'included' || !mr) continue;
    if (fr.ca.altLoc || mr.ca.altLoc) alternatePairCount++;
    pairs.push({
      f: [fr.ca.x, fr.ca.y, fr.ca.z],
      m: [mr.ca.x, mr.ca.y, mr.ca.z],
    });
  }
  for (const mr of movingRes) {
    if (!usedMoving.has(mr.resiKey)) correspondence.push({ moving: mr, status: 'no aligned partner' });
  }

  if (pairs.length < 3) {
    return {
      transformedPdb: movingPdbText,
      rmsd: null,
      pairedCount: pairs.length, alternatePairCount, correspondence,
      rotation: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      translation: [0, 0, 0],
    };
  }

  const n = pairs.length;
  const cf: [number, number, number] = [0, 0, 0];
  const cm: [number, number, number] = [0, 0, 0];
  for (const p of pairs) {
    cf[0] += p.f[0]; cf[1] += p.f[1]; cf[2] += p.f[2];
    cm[0] += p.m[0]; cm[1] += p.m[1]; cm[2] += p.m[2];
  }
  cf[0] /= n; cf[1] /= n; cf[2] /= n;
  cm[0] /= n; cm[1] /= n; cm[2] /= n;

  // Cross-covariance S = sum (m - cm) (f - cf)^T
  let Sxx = 0, Sxy = 0, Sxz = 0;
  let Syx = 0, Syy = 0, Syz = 0;
  let Szx = 0, Szy = 0, Szz = 0;
  for (const p of pairs) {
    const mx = p.m[0] - cm[0], my = p.m[1] - cm[1], mz = p.m[2] - cm[2];
    const fx = p.f[0] - cf[0], fy = p.f[1] - cf[1], fz = p.f[2] - cf[2];
    Sxx += mx * fx; Sxy += mx * fy; Sxz += mx * fz;
    Syx += my * fx; Syy += my * fy; Syz += my * fz;
    Szx += mz * fx; Szy += mz * fy; Szz += mz * fz;
  }

  // Horn's 4x4 symmetric N-matrix
  const N = [
    [Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx],
    [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz],
    [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy],
    [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz],
  ];

  // 4x4 Jacobi eigensolver
  const V = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
  for (let iter = 0; iter < 40; iter++) {
    let p = 0, q = 1, maxOff = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = r + 1; c < 4; c++) {
        if (Math.abs(N[r][c]) > maxOff) {
          maxOff = Math.abs(N[r][c]);
          p = r;
          q = c;
        }
      }
    }
    if (maxOff < 1e-10) break;
    const theta = 0.5 * Math.atan2(2 * N[p][q], N[q][q] - N[p][p]);
    const c = Math.cos(theta);
    const s = Math.sin(theta);

    const app = N[p][p], aqq = N[q][q], apq = N[p][q];
    N[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
    N[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
    N[p][q] = N[q][p] = 0;

    for (let k = 0; k < 4; k++) {
      if (k !== p && k !== q) {
        const akp = N[k][p], akq = N[k][q];
        N[k][p] = N[p][k] = c * akp - s * akq;
        N[k][q] = N[q][k] = s * akp + c * akq;
      }
      const vkp = V[k][p], vkq = V[k][q];
      V[k][p] = c * vkp - s * vkq;
      V[k][q] = s * vkp + c * vkq;
    }
  }

  let bestIdx = 0;
  for (let k = 1; k < 4; k++) {
    if (N[k][k] > N[bestIdx][bestIdx]) bestIdx = k;
  }
  const q0 = V[0][bestIdx], qx = V[1][bestIdx], qy = V[2][bestIdx], qz = V[3][bestIdx];
  const R = [
    [q0 * q0 + qx * qx - qy * qy - qz * qz, 2 * (qx * qy - q0 * qz), 2 * (qx * qz + q0 * qy)],
    [2 * (qy * qx + q0 * qz), q0 * q0 - qx * qx + qy * qy - qz * qz, 2 * (qy * qz - q0 * qx)],
    [2 * (qz * qx - q0 * qy), 2 * (qz * qy + q0 * qx), q0 * q0 - qx * qx - qy * qy + qz * qz],
  ];

  // Compute RMSD over paired Ca
  let sumSq = 0;
  for (const p of pairs) {
    const mx = p.m[0] - cm[0], my = p.m[1] - cm[1], mz = p.m[2] - cm[2];
    const rx = R[0][0] * mx + R[0][1] * my + R[0][2] * mz + cf[0];
    const ry = R[1][0] * mx + R[1][1] * my + R[1][2] * mz + cf[1];
    const rz = R[2][0] * mx + R[2][1] * my + R[2][2] * mz + cf[2];
    const dx = rx - p.f[0], dy = ry - p.f[1], dz = rz - p.f[2];
    sumSq += dx * dx + dy * dy + dz * dz;
  }
  const rmsd = Math.round(Math.sqrt(sumSq / n) * 1000) / 1000;

  // Rewrite ATOM / HETATM coordinates in PDB text
  const transformedLines = movingPdbText.split(/\r?\n/).map((line) => {
    const rec = line.slice(0, 6);
    if (rec !== 'ATOM  ' && rec !== 'HETATM') return line;
    const x = Number(line.slice(30, 38).trim());
    const y = Number(line.slice(38, 46).trim());
    const z = Number(line.slice(46, 54).trim());
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return line;
    const mx = x - cm[0], my = y - cm[1], mz = z - cm[2];
    const nx = R[0][0] * mx + R[0][1] * my + R[0][2] * mz + cf[0];
    const ny = R[1][0] * mx + R[1][1] * my + R[1][2] * mz + cf[1];
    const nz = R[2][0] * mx + R[2][1] * my + R[2][2] * mz + cf[2];
    const fmt = (v: number) => v.toFixed(3).padStart(8, ' ');
    return `${line.slice(0, 30)}${fmt(nx)}${fmt(ny)}${fmt(nz)}${line.slice(54)}`;
  });

  return {
    transformedPdb: transformedLines.join('\n'),
    rmsd,
    pairedCount: n, alternatePairCount, correspondence,
    rotation: R,
    translation: [cf[0] - cm[0], cf[1] - cm[1], cf[2] - cm[2]],
  };
}

const SAP_HYDROPHOBICITY: Record<string, number> = {
  A: 0.115, R: -0.501, N: -0.265, D: -0.473, C: 0.179,
  Q: -0.250, E: -0.458, G: 0, H: -0.336, I: 0.442,
  L: 0.442, K: -0.218, M: 0.237, F: 0.499, P: 0.210,
  S: -0.142, T: -0.051, W: 0.377, Y: 0.379, V: 0.324,
};

const SAP_FULL_SIDECHAIN_SASA: Record<string, number> = {
  A: 56.355983, R: 128.296655, N: 97.019255, D: 99.936696,
  C: 85.988925, Q: 116.766964, E: 130.583980, G: 0,
  H: 134.628764, I: 121.643384, L: 123.027125, K: 149.943701,
  M: 138.115540, F: 152.337268, P: 97.239230, S: 44.958364,
  T: 67.468870, W: 179.579556, Y: 149.759863, V: 94.723338,
};

const SAP_SIDECHAIN_ATOMS: Record<string, string[]> = {
  A: ['CB'], R: ['CB', 'CG', 'CD', 'NE', 'CZ', 'NH1', 'NH2'],
  N: ['CB', 'CG', 'OD1', 'ND2'], D: ['CB', 'CG', 'OD1', 'OD2'],
  C: ['CB', 'SG'], Q: ['CB', 'CG', 'CD', 'OE1', 'NE2'],
  E: ['CB', 'CG', 'CD', 'OE1', 'OE2'], G: [],
  H: ['CB', 'CG', 'ND1', 'CD2', 'CE1', 'NE2'],
  I: ['CB', 'CG1', 'CG2', 'CD1'], L: ['CB', 'CG', 'CD1', 'CD2'],
  K: ['CB', 'CG', 'CD', 'CE', 'NZ'], M: ['CB', 'CG', 'SD', 'CE'],
  F: ['CB', 'CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ'],
  P: ['CB', 'CG', 'CD'], S: ['CB', 'OG'],
  T: ['CB', 'OG1', 'CG2'], V: ['CB', 'CG1', 'CG2'],
  W: ['CB', 'CG', 'CD1', 'CD2', 'NE1', 'CE2', 'CE3', 'CZ2', 'CZ3', 'CH2'],
  Y: ['CB', 'CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ', 'OH'],
};

const SAP_ATOMIC_RADII: Record<string, number> = {
  H: 1.2, HE: 1.4, C: 1.7, N: 1.55, O: 1.52, F: 1.47,
  NA: 2.27, MG: 1.73, P: 1.8, S: 1.8, CL: 1.75, K: 2.75,
  CA: 2.31, NI: 1.63, CU: 1.4, ZN: 1.39,
};

function cellLabel(x: number, y: number, z: number): string {
  return [x, y, z].join(',');
}

function gridCells(cell: [number, number, number]): string[] {
  const keys: string[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        keys.push(cellLabel(cell[0] + dx, cell[1] + dy, cell[2] + dz));
      }
    }
  }
  return keys;
}

function cellFor(atom: PdbAtom, width: number): [number, number, number] {
  return [Math.floor(atom.x / width), Math.floor(atom.y / width), Math.floor(atom.z / width)];
}

function isHeavyAtom(atom: PdbAtom): boolean {
  return atom.element !== 'H' && atom.element !== 'D';
}

/** Computes static SAP with the same SASA, side-chain normalization and context as Python. */
export function computeStaticSap(
  parsed: ParsedPdbStructure,
  chain: string,
  sequence: string,
  mapping: SequenceToPdbMapping,
  contextChain?: string
): {
  scoresByResiKey: Record<string, number>;
  totalPositiveSap: number;
  scoredPositions: number;
  unscoredPositions: number[];
} {
  if (!sequence || !/^[ACDEFGHIKLMNPQRSTVWY]+$/.test(sequence)) {
    throw new Error('SAP requires an unambiguous standard amino-acid sequence.');
  }
  if (parsed.modelCount !== 1) {
    throw new Error('SAP supports one coordinate model; this file contains multiple models.');
  }
  if (!chain || !(chain in parsed.residuesByChain)) {
    throw new Error('Select an available polymer chain before calculating SAP.');
  }
  if (contextChain === chain) throw new Error('The context chain must differ from the mapped chain.');
  if (contextChain && !(contextChain in parsed.residuesByChain)) {
    throw new Error('The selected context chain is not available.');
  }

  const targetResidues = parsed.residuesByChain[chain] ?? [];
  const targetByKey = new Map(targetResidues.map((residue) => [residue.resiKey, residue]));
  const mapped: Array<{ position: number; residue: PdbChainResidue }> = [];
  for (let position = 1; position <= sequence.length; position++) {
    const resiKey = mapping.seqPosToResiKey.get(position);
    if (!resiKey) continue;
    const residue = targetByKey.get(resiKey);
    if (!residue) continue;
    if (residue.aa1 !== sequence[position - 1]) {
      throw new Error('Sequence does not match the selected structure chain.');
    }
    mapped.push({ position, residue });
  }
  if (mapped.length === 0) throw new Error('No residues map to the selected structure chain.');

  const mappedKeys = new Set(mapped.map((item) => item.residue.resiKey));
  const contextResidues = contextChain ? parsed.residuesByChain[contextChain] ?? [] : [];
  const allowedAtoms = parsed.atoms.filter((atom) =>
    isHeavyAtom(atom) && atom.aa1 !== 'X' && !atom.isHet &&
    ((atom.chain === chain && mappedKeys.has(atom.resiKey)) ||
      (contextChain !== undefined && atom.chain === contextChain))
  );
  if (allowedAtoms.length === 0) throw new Error('No standard heavy atoms are available for SAP.');

  const atomIndex = new Map<PdbAtom, number>();
  allowedAtoms.forEach((atom, index) => atomIndex.set(atom, index));
  const atomByResidue = new Map<string, PdbAtom[]>();
  for (const atom of allowedAtoms) {
    const key = [atom.chain, atom.resiKey].join(':');
    const list = atomByResidue.get(key) ?? [];
    list.push(atom);
    atomByResidue.set(key, list);
  }

  const sidechainSources: Array<{ symbol: string; atoms: PdbAtom[]; referenceArea: number }> = [];
  const allProteinResidues = [...mapped.map((item) => item.residue), ...contextResidues];
  const seenSourceResidues = new Set<string>();
  for (const residue of allProteinResidues) {
    const identity = [residue.chain, residue.resiKey].join(':');
    if (seenSourceResidues.has(identity)) continue;
    seenSourceResidues.add(identity);
    const symbol = residue.aa1;
    const expected = SAP_SIDECHAIN_ATOMS[symbol];
    const atoms = (atomByResidue.get(identity) ?? []).filter((atom) => expected?.includes(atom.name));
    const observed = new Set(atoms.map((atom) => atom.name));
    if (expected && expected.every((name) => observed.has(name)) &&
      atoms.length > 0 && (SAP_FULL_SIDECHAIN_SASA[symbol] ?? 0) > 0) {
      sidechainSources.push({ symbol, atoms, referenceArea: SAP_FULL_SIDECHAIN_SASA[symbol] });
    }
  }

  const probe = 1.4;
  const pointCount = 960;
  const phi = Math.PI * (3 - Math.sqrt(5));
  const dz = 2 / pointCount;
  const sphere: Array<[number, number, number]> = [];
  let longitude = 0;
  let z = 1 - dz / 2;
  for (let i = 0; i < pointCount; i++) {
    const radial = Math.sqrt(1 - z * z);
    sphere.push([Math.cos(longitude) * radial, Math.sin(longitude) * radial, z]);
    z -= dz;
    longitude += phi;
  }

  const radii = allowedAtoms.map((atom) => (SAP_ATOMIC_RADII[atom.element] ?? 2) + probe);
  const cellWidth = 10;
  const allAtomCells = new Map<string, number[]>();
  for (let i = 0; i < allowedAtoms.length; i++) {
    const c = cellFor(allowedAtoms[i], cellWidth);
    const key = cellLabel(c[0], c[1], c[2]);
    const list = allAtomCells.get(key) ?? [];
    list.push(i);
    allAtomCells.set(key, list);
  }
  const atomAreas = new Map<PdbAtom, number>();
  const sasasAtoms = new Set(sidechainSources.flatMap((source) => source.atoms));
  for (const atom of sasasAtoms) {
    const i = atomIndex.get(atom);
    if (i === undefined) continue;
    const neighbors = new Set<number>();
    for (const key of gridCells(cellFor(atom, cellWidth))) {
      for (const index of allAtomCells.get(key) ?? []) neighbors.add(index);
    }
    let exposed = 0;
    for (const point of sphere) {
      const px = atom.x + radii[i] * point[0];
      const py = atom.y + radii[i] * point[1];
      const pz = atom.z + radii[i] * point[2];
      let buried = false;
      for (const j of neighbors) {
        if (i === j) continue;
        const other = allowedAtoms[j];
        const dx = px - other.x;
        const dy = py - other.y;
        const dzp = pz - other.z;
        if (dx * dx + dy * dy + dzp * dzp < radii[j] * radii[j]) {
          buried = true;
          break;
        }
      }
      if (!buried) exposed++;
    }
    atomAreas.set(atom, exposed * radii[i] * radii[i] * (4 * Math.PI / pointCount));
  }

  const sourceGrid = new Map<string, Set<number>>();
  for (let i = 0; i < sidechainSources.length; i++) {
    for (const atom of sidechainSources[i].atoms) {
      const c = cellFor(atom, 5);
      const key = cellLabel(c[0], c[1], c[2]);
      const set = sourceGrid.get(key) ?? new Set<number>();
      set.add(i);
      sourceGrid.set(key, set);
    }
  }

  const scoresByResiKey: Record<string, number> = {};
  let totalPositiveSap = 0;
  const unscoredPositions: number[] = [];
  let scoredPositions = 0;
  for (const { position, residue } of mapped) {
    const key = [chain, residue.resiKey].join(':');
    const atoms = atomByResidue.get(key) ?? [];
    const expected = SAP_SIDECHAIN_ATOMS[residue.aa1] ?? [];
    const observed = new Set(atoms.map((atom) => atom.name));
    if (expected.some((name) => !observed.has(name)) || atoms.length === 0) {
      unscoredPositions.push(position);
      continue;
    }
    let residueSum = 0;
    for (const atom of atoms) {
      const nearbySources = new Set<number>();
      for (const key of gridCells(cellFor(atom, 5))) {
        for (const sourceIndex of sourceGrid.get(key) ?? []) nearbySources.add(sourceIndex);
      }
      let atomScore = 0;
      for (const sourceIndex of [...nearbySources].sort((a, b) => a - b)) {
        const source = sidechainSources[sourceIndex];
        let area = 0;
        for (const neighbor of source.atoms) {
          const dx = atom.x - neighbor.x;
          const dy = atom.y - neighbor.y;
          const dzp = atom.z - neighbor.z;
          if (dx * dx + dy * dy + dzp * dzp <= 25) {
            area += atomAreas.get(neighbor) ?? 0;
          }
        }
        if (area > 0) atomScore += (area / source.referenceArea) * SAP_HYDROPHOBICITY[source.symbol];
      }
      residueSum += atomScore;
      totalPositiveSap += Math.max(0, atomScore);
    }
    scoresByResiKey[residue.resiKey] = residueSum / atoms.length;
    scoredPositions++;
  }

  return {
    scoresByResiKey,
    totalPositiveSap,
    scoredPositions,
    unscoredPositions,
  };
}

/**
 * Finds explicit heavy-atom interface contacts (<= cutoffA) between selected chain and partner chain.
 */
export function findInterfaceContacts(
  parsed: ParsedPdbStructure,
  chain: string,
  partnerChain: string,
  mapping: SequenceToPdbMapping,
  cutoffA = 4.5
): InterfaceContact[] {
  const atomsA = parsed.atoms.filter((a) => isHeavyAtom(a) && a.aa1 !== 'X' && a.chain === chain);
  const atomsB = parsed.atoms.filter((a) => isHeavyAtom(a) && a.aa1 !== 'X' && a.chain === partnerChain);
  if (atomsA.length === 0 || atomsB.length === 0) return [];

  const partnerGrid = new Map<string, PdbAtom[]>();
  for (const atom of atomsB) {
    const c = cellFor(atom, cutoffA);
    const key = cellLabel(c[0], c[1], c[2]);
    const list = partnerGrid.get(key) ?? [];
    list.push(atom);
    partnerGrid.set(key, list);
  }

  const byResi = new Map<string, InterfaceContact>();
  const distances = new Map<string, number>();
  for (const a of atomsA) {
    const seqPos = mapping.resiKeyToSeqPos.get(a.resiKey);
    if (!seqPos) continue;
    const nearby = gridCells(cellFor(a, cutoffA)).flatMap((key) => partnerGrid.get(key) ?? []);
    for (const b of nearby) {
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d <= cutoffA) {
        const prev = byResi.get(a.resiKey);
        if (!prev || d < (distances.get(a.resiKey) ?? Infinity)) {
          distances.set(a.resiKey, d);
          byResi.set(a.resiKey, {
            seqPos,
            resiKey: a.resiKey,
            aa1: a.aa1,
            partnerChain,
            partnerResiKey: b.resiKey,
            partnerAa1: b.aa1,
            minDistanceA: Math.round(d * 100) / 100,
            sourceAtom: a, partnerAtom: b,
          });
        }
      }
    }
  }

  return Array.from(byResi.values()).sort((a, b) => a.seqPos - b.seqPos);
}
