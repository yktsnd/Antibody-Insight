import type { FitCorrespondence, InterfaceContact, PdbAtom, PdbChainResidue } from './structuralAlignment';

/** Character equality describes the supplied records only. */
export function wholeSequenceEvidence(left: string, right: string) {
  const a = left.toUpperCase(), b = right.toUpperCase();
  const common = Math.min(a.length, b.length);
  let first = 0;
  while (first < common && a[first] === b[first]) first++;
  return {
    equal: a === b,
    leftLength: a.length,
    rightLength: b.length,
    firstDifference: a === b ? null : first + 1,
    ambiguousCharacters: /[^ACDEFGHIKLMNPQRSTVWY]/.test(a + b),
  };
}

export function atomEvidence(atom: PdbAtom) {
  return `${atom.chain.trim() || '(blank)'}:${atom.resiKey} ${atom.resn} ${atom.name}${atom.altLoc ? ' · alt ' + atom.altLoc : ''}`;
}

export function residueEvidence(residue?: PdbChainResidue) {
  return residue ? `${residue.chain.trim() || '(blank)'}:${residue.resiKey} ${residue.resn}` : '—';
}

export function contactEvidence(contact: InterfaceContact) {
  return `${atomEvidence(contact.sourceAtom)} ↔ ${atomEvidence(contact.partnerAtom)} · ${contact.minDistanceA.toFixed(2)} Å`;
}

export function fitRowKey(row: FitCorrespondence) {
  return `${row.fixed?.chain ?? ''}:${row.fixed?.resiKey ?? ''}|${row.moving?.chain ?? ''}:${row.moving?.resiKey ?? ''}`;
}
