/* TAP 2.0 reference tables, surface.py
Copyright © 2019 University of Oxford

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
*/
// Relative side-chain contact accessibility, following TAP 2.0.1 surface.py.
// Copyright and license for the reference tables are reproduced above.
// Geometry uses Lee–Richards slicing (20 slices, 1.4 Å probe), as in FreeSASA.
// FreeSASA: https://github.com/mittinatten/freesasa (MIT).
// Only the first PDB model is used. Values are percentages, rounded to 0.1.

type Tables = {
  _BACKBONE_RADII: Record<string, number>;
  _SIDE_CHAIN_RADII: Record<string, Record<string, number>>;
  _ELEMENT_RADII: Record<string, number>;
  REFERENCE_SIDE_CHAIN_AREAS: Record<string, number>;
};
const tables: Tables = {
  "_BACKBONE_RADII": {
    "N": 1.65,
    "CA": 1.87,
    "C": 1.76,
    "O": 1.4,
    "OXT": 1.4,
    "CB": 1.87
  },
  "_SIDE_CHAIN_RADII": {
    "ARG": {
      "CG": 1.87,
      "CD": 1.87,
      "NE": 1.65,
      "CZ": 1.76,
      "NH1": 1.65,
      "NH2": 1.65
    },
    "ASN": {
      "CG": 1.76,
      "OD1": 1.4,
      "ND2": 1.65
    },
    "ASP": {
      "CG": 1.76,
      "OD1": 1.4,
      "OD2": 1.4
    },
    "CYS": {
      "SG": 1.85
    },
    "GLN": {
      "CG": 1.87,
      "CD": 1.76,
      "OE1": 1.4,
      "NE2": 1.65
    },
    "GLU": {
      "CG": 1.87,
      "CD": 1.76,
      "OE1": 1.4,
      "OE2": 1.4
    },
    "HIS": {
      "CG": 1.76,
      "ND1": 1.65,
      "CD2": 1.76,
      "CE1": 1.76,
      "NE2": 1.65
    },
    "ILE": {
      "CG1": 1.87,
      "CG2": 1.87,
      "CD1": 1.87
    },
    "LEU": {
      "CG": 1.87,
      "CD1": 1.87,
      "CD2": 1.87
    },
    "LYS": {
      "CG": 1.87,
      "CD": 1.87,
      "CE": 1.87,
      "NZ": 1.5
    },
    "MET": {
      "CG": 1.87,
      "SD": 1.85,
      "CE": 1.87
    },
    "PHE": {
      "CG": 1.76,
      "CD1": 1.76,
      "CD2": 1.76,
      "CE1": 1.76,
      "CE2": 1.76,
      "CZ": 1.76
    },
    "PRO": {
      "CG": 1.87,
      "CD": 1.87
    },
    "SER": {
      "OG": 1.4
    },
    "THR": {
      "OG1": 1.4,
      "CG2": 1.87
    },
    "TRP": {
      "CG": 1.76,
      "CD1": 1.76,
      "CD2": 1.76,
      "NE1": 1.65,
      "CE2": 1.76,
      "CE3": 1.76,
      "CZ2": 1.76,
      "CZ3": 1.76,
      "CH2": 1.76
    },
    "TYR": {
      "CG": 1.76,
      "CD1": 1.76,
      "CD2": 1.76,
      "CE1": 1.76,
      "CE2": 1.76,
      "CZ": 1.76,
      "OH": 1.4
    },
    "VAL": {
      "CG1": 1.87,
      "CG2": 1.87
    }
  },
  "_ELEMENT_RADII": {
    "C": 1.8,
    "N": 1.6,
    "O": 1.4,
    "S": 1.85
  },
  "REFERENCE_SIDE_CHAIN_AREAS": {
    "ALA": 23.16,
    "ARG": 62.66,
    "ASN": 30.932,
    "ASP": 29.399,
    "CYS": 31.95,
    "GLN": 41.672,
    "GLU": 38.61,
    "GLY": 10.84,
    "HIS": 45.612,
    "ILE": 45.711,
    "LEU": 46.608,
    "LYS": 51.529,
    "MET": 51.944,
    "PHE": 51.536,
    "PRO": 39.281,
    "SER": 23.62,
    "THR": 31.93,
    "TRP": 65.08,
    "TYR": 52.912,
    "VAL": 37.887
  }
};

type Atom = {
  x: number; y: number; z: number; radius: number;
  chain: string; residue: string; name: string; atom: string;
  alt: string; occupancy: number;
};
const probe = 1.4;
const tau = 2 * Math.PI;

function parseAtoms(pdb: string): Atom[] {
  // PDBParser uses float32 coordinates, selects the highest-occupancy
  // alternative atom, and retains hetero atoms as occluders.
  const selected = new Map<string, Atom>();
  let modelStarted = false;
  for (const line of pdb.split(/\r?\n/)) {
    const record = line.slice(0, 6).trim();
    if (record === 'MODEL') {
      if (modelStarted || selected.size) break;
      modelStarted = true;
      continue;
    }
    if (record === 'ENDMDL') break;
    if (record !== 'ATOM' && record !== 'HETATM') continue;
    const atom = line.slice(12, 16).trim();
    const name = line.slice(17, 20).trim();
    let element = line.slice(76, 78).trim().toUpperCase();
    if (!element) {
      const raw = line.slice(12, 16);
      // For protein atom names the element is the first letter.
      const letters = raw.replace(/[^A-Za-z]/g, '').toUpperCase();
      element = raw.startsWith(' ') ? letters.slice(0, 1)
        : (letters.startsWith('H') || letters.startsWith('D') ? letters.slice(0, 1)
          : (letters.slice(0, 2) in tables._ELEMENT_RADII ? letters.slice(0, 2) : letters.slice(0, 1)));
    }
    if (element === 'H' || element === 'D' || name === 'HOH') continue;
    const x = Number.parseFloat(line.slice(30, 38));
    const y = Number.parseFloat(line.slice(38, 46));
    const z = Number.parseFloat(line.slice(46, 54));
    const number = Number.parseInt(line.slice(22, 26), 10);
    if (!atom || !name || !Number.isFinite(x + y + z) || !Number.isFinite(number)) continue;
    const chain = line.slice(21, 22) || ' ';
    const residue = String(number) + line.slice(26, 27).trim();
    const alt = line.slice(16, 17).trim();
    const occupancy = Number.parseFloat(line.slice(54, 60));
    const radius = tables._SIDE_CHAIN_RADII[name]?.[atom]
      ?? (name in tables.REFERENCE_SIDE_CHAIN_AREAS ? tables._BACKBONE_RADII[atom] : undefined)
      ?? tables._ELEMENT_RADII[element] ?? 1.80;
    const key = [chain, residue, record, name, atom].join('|');
    const current = selected.get(key);
    const next: Atom = { x: Math.fround(x), y: Math.fround(y), z: Math.fround(z),
      radius, chain, residue, name, atom, alt, occupancy: Number.isFinite(occupancy) ? occupancy : -1 };
    if (!current || (alt && next.occupancy > current.occupancy)) selected.set(key, next);
  }
  return [...selected.values()];
}

// Sum the uncovered portions of a circle after subtracting overlapping arcs.
function exposedAngle(arcs: [number, number][]): number {
  if (!arcs.length) return tau;
  arcs.sort((a, b) => a[0] - b[0]);
  let open = arcs[0][0], end = arcs[0][1];
  for (let i = 1; i < arcs.length; i++) {
    if (arcs[i][0] > end) open += arcs[i][0] - end;
    end = Math.max(end, arcs[i][1]);
  }
  return open + tau - end;
}

export function contactArea(pdb: string, absoluteSasa=false): Map<string, number> {
  const atoms = parseAtoms(pdb);
  const cellSize = 7;
  const grid = new Map<string, number[]>();
  const cell = (x: number, y: number, z: number) =>
    [Math.floor(x / cellSize), Math.floor(y / cellSize), Math.floor(z / cellSize)];
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i], key = cell(a.x, a.y, a.z).join(',');
    const bucket = grid.get(key);
    if (bucket) bucket.push(i); else grid.set(key, [i]);
  }
  const areas = new Map<string, { name: string; area: number }>();
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i];
    if (!absoluteSasa && (a.atom === 'N' || a.atom === 'C' || a.atom === 'O')) continue;
    const [cx, cy, cz] = cell(a.x, a.y, a.z);
    const r = a.radius + probe;
    const neighbors: { dx: number; dy: number; z: number; r: number; d: number }[] = [];
    for (let ix = cx - 1; ix <= cx + 1; ix++)
      for (let iy = cy - 1; iy <= cy + 1; iy++)
        for (let iz = cz - 1; iz <= cz + 1; iz++)
          for (const j of grid.get([ix, iy, iz].join(',')) ?? []) {
            if (i === j) continue;
            const b = atoms[j], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
            const br = b.radius + probe;
            if (dx * dx + dy * dy + dz * dz < (r + br) ** 2)
              neighbors.push({ dx, dy, z: b.z, r: br, d: Math.hypot(dx, dy) });
          }
    let sasa = 0;
    if (!neighbors.length) sasa = 4 * Math.PI * r * r;
    else {
      const step = 2 * r / 20;
      let z = a.z - r - step / 2;
      for (let slice = 0; slice < 20; slice++) {
        z += step;
        const ri2 = r * r - (a.z - z) ** 2;
        if (ri2 <= 0) continue;
        const ri = Math.sqrt(ri2);
        const arcs: [number, number][] = [];
        let buried = false;
        for (const b of neighbors) {
          const rj2 = b.r * b.r - (b.z - z) ** 2;
          if (rj2 <= 0) continue;
          const rj = Math.sqrt(rj2), d = b.d;
          if (d >= ri + rj || d + rj < ri) continue;
          if (d + ri < rj || d === 0) { buried = true; break; }
          const cosine = (ri2 + d * d - rj2) / (2 * ri * d);
          const alpha = Math.acos(Math.max(-1, Math.min(1, cosine)));
          const beta = Math.atan2(b.dy, b.dx) + Math.PI;
          let lo = beta - alpha, hi = beta + alpha;
          if (lo < 0) lo += tau;
          if (hi > tau) hi -= tau;
          if (hi < lo) { arcs.push([0, hi], [lo, tau]); }
          else arcs.push([lo, hi]);
        }
        if (!buried) sasa += step * r * exposedAngle(arcs);
      }
    }
    const key = a.chain + ':' + a.residue;
    const contact = absoluteSasa ? sasa : sasa * (a.radius / r) ** 2;
    const old = areas.get(key);
    if (old) old.area += contact;
    else areas.set(key, { name: a.name, area: contact });
  }
  const result = new Map<string, number>();
  for (const [key, value] of areas) {
    if(absoluteSasa){result.set(key,value.area);continue}
    const ref = tables.REFERENCE_SIDE_CHAIN_AREAS[value.name];
    if (ref !== undefined) {
      const percent = 100 * value.area / ref;
      // Python round(value, 1) uses ties-to-even. Exact binary ties
      // at one decimal are multiples of 0.25 with an odd numerator.
      const quarter = percent * 4;
      const rounded = Number.isInteger(quarter) && quarter % 2 === 1
        ? (Math.floor(percent * 10) + Math.floor(percent * 10) % 2) / 10
        : Number(percent.toFixed(1));
      result.set(key, rounded);
    }
  }
  return result;
}