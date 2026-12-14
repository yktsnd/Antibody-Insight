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
}

export interface SequenceToPdbMapping {
  seqPosToResiKey: Map<number, string>;
  resiKeyToSeqPos: Map<string, number>;
  unobservedSeqPositions: number[];
}

export interface SuperpositionResult {
  transformedPdb: string;
  rmsd: number;
  pairedCount: number;
  rotation: number[][];
  translation: [number, number, number];
}

export interface InterfaceContact {
  seqPos: number;
  resiKey: string;
  aa1: string;
  partnerChain: string;
  partnerResiKey: string;
  partnerAa1: string;
  minDistanceA: number;
}

const AA3_TO_1: Record<string, string> = {
  ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C',
  GLN: 'Q', GLU: 'E', GLY: 'G', HIS: 'H', ILE: 'I',
  LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F', PRO: 'P',
  SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V',
  MSE: 'M',
};

export function parsePdbText(pdbText: string): ParsedPdbStructure {
  const atoms: PdbAtom[] = [];
  const residuesByChain: Record<string, PdbChainResidue[]> = {};
  const seenResidues = new Set<string>();

  for (const line of pdbText.split(/\r?\n/)) {
    const rec = line.slice(0, 6);
    if (rec !== 'ATOM  ' && rec !== 'HETATM') continue;
    const isHet = rec === 'HETATM';
    const altLoc = line[16] ?? ' ';
    if (altLoc !== ' ' && altLoc !== 'A') continue;

    const serial = Number(line.slice(6, 11).trim()) || atoms.length + 1;
    const name = line.slice(12, 16).trim();
    const resn = line.slice(17, 20).trim();
    const chain = line[21] || 'A';
    const resi = Number(line.slice(22, 26).trim()) || 0;
    const icode = (line[26] ?? ' ').trim();
    const resiKey = `${resi}${icode}`;
    const x = Number(line.slice(30, 38).trim());
    const y = Number(line.slice(38, 46).trim());
    const z = Number(line.slice(46, 54).trim());
    const b = Number(line.slice(60, 66).trim()) || 0;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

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
    };
    atoms.push(atom);

    if (!isHet && name === 'CA') {
      const key = `${chain}:${resiKey}`;
      if (!seenResidues.has(key)) {
        seenResidues.add(key);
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
  };
}

/**
 * Needleman-Wunsch alignment between 1-based sequence string and PDB chain residues.
 * Accurately maps seqPos <-> PDB resiKey even when N-terminus or purification tags are unobserved.
 */
export function mapSequenceToPdb(
  sequence: string,
  chainResidues: PdbChainResidue[]
): SequenceToPdbMapping {
  const seq = sequence.toUpperCase();
  const n = seq.length;
  const m = chainResidues.length;
  const seqPosToResiKey = new Map<number, string>();
  const resiKeyToSeqPos = new Map<string, number>();
  const unobservedSeqPositions: number[] = [];

  if (n === 0 || m === 0) {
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
  fitRange?: { first?: number; last?: number }
): SuperpositionResult {
  const fixedParsed = parsePdbText(fixedPdbText);
  const movingParsed = parsePdbText(movingPdbText);
  const fixedRes = fixedParsed.residuesByChain[fixedChain] ?? [];
  const movingRes = movingParsed.residuesByChain[movingChain] ?? [];

  const movingByKey = new Map(movingRes.map((r) => [r.resiKey, r]));
  const pairs: Array<{ f: [number, number, number]; m: [number, number, number] }> = [];

  for (const fr of fixedRes) {
    if (fitRange?.first && fr.resi < fitRange.first) continue;
    if (fitRange?.last && fr.resi > fitRange.last) continue;
    const mr = movingByKey.get(fr.resiKey);
    if (!mr) continue;
    pairs.push({
      f: [fr.ca.x, fr.ca.y, fr.ca.z],
      m: [mr.ca.x, mr.ca.y, mr.ca.z],
    });
  }

  if (pairs.length < 3) {
    return {
      transformedPdb: movingPdbText,
      rmsd: 0,
      pairedCount: pairs.length,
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
    pairedCount: n,
    rotation: R,
    translation: [cf[0] - cm[0], cf[1] - cm[1], cf[2] - cm[2]],
  };
}

/**
 * Computes static per-residue SAP proxy from 3D coordinates (5 Å Cβ/Cα hydrophobic neighborhood).
 */
export function computeStaticSap(
  parsed: ParsedPdbStructure,
  chain: string,
  contextChain?: string
): { scoresByResiKey: Record<string, number>; totalPositiveSap: number } {
  const targetRes = parsed.residuesByChain[chain] ?? [];
  const contextRes = contextChain ? parsed.residuesByChain[contextChain] ?? [] : [];
  const allNeighbors = [...targetRes, ...contextRes];
  const scoresByResiKey: Record<string, number> = {};
  let totalPositiveSap = 0;

  for (const r of targetRes) {
    let sap = 0;
    for (const nb of allNeighbors) {
      const d = Math.hypot(
        r.ca.x - nb.ca.x,
        r.ca.y - nb.ca.y,
        r.ca.z - nb.ca.z
      );
      if (d <= 6.5) {
        const kd = KD_HYDROPATHY[nb.aa1] ?? 0;
        sap += kd * 0.14;
      }
    }
    const rounded = Math.round(sap * 100) / 100;
    scoresByResiKey[r.resiKey] = rounded;
    if (rounded > 0) totalPositiveSap += rounded;
  }

  return {
    scoresByResiKey,
    totalPositiveSap: Math.round(totalPositiveSap * 100) / 100,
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
  const atomsA = parsed.atoms.filter((a) => !a.isHet && a.chain === chain);
  const atomsB = parsed.atoms.filter((a) => !a.isHet && a.chain === partnerChain);
  if (atomsA.length === 0 || atomsB.length === 0) return [];

  const byResi = new Map<string, InterfaceContact>();
  for (const a of atomsA) {
    const seqPos = mapping.resiKeyToSeqPos.get(a.resiKey);
    if (!seqPos) continue;
    for (const b of atomsB) {
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d <= cutoffA) {
        const prev = byResi.get(a.resiKey);
        if (!prev || d < prev.minDistanceA) {
          byResi.set(a.resiKey, {
            seqPos,
            resiKey: a.resiKey,
            aa1: a.aa1,
            partnerChain,
            partnerResiKey: b.resiKey,
            partnerAa1: b.aa1,
            minDistanceA: Math.round(d * 100) / 100,
          });
        }
      }
    }
  }

  return Array.from(byResi.values()).sort((a, b) => a.seqPos - b.seqPos);
}
