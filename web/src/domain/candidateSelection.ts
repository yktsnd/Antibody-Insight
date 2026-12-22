import { comparisonRole } from './atlasCatalog';
import { alignSequences, mappedPosition } from './alignment';
import { areComponentsComparable } from './sequenceTools';
import type { NumberingScheme, SequenceComponent, StructureBinding } from './webviewTypes';

// Candidate-level events do not specify a component. Never break a tie by
// order, sequence similarity, label prefixes or a generic molecule type.
export function resolveCandidateComponent(
  components: SequenceComponent[], current: SequenceComponent, candidateId: string
): SequenceComponent | undefined {
  if (candidateId === current.candidateId) return current;
  const sameKind = components.filter(c => c.kind === current.kind);
  const targets = sameKind.filter(c => c.candidateId === candidateId);
  const labels = targets.filter(c => current.label.trim() && c.label === current.label);
  if (labels.length) {
    if (labels.length !== 1) return;
    const next = labels[0];
    if (comparisonRole(current) && comparisonRole(next) && !areComponentsComparable(current, next)) return;
    if (current.kind === 'DNA') {
      const source = components.find(c => c.id === current.linkedProteinComponentId)?.chainRole;
      const target = components.find(c => c.id === next.linkedProteinComponentId)?.chainRole;
      if (source && target && source !== target) return;
    }
    return next;
  }

  // A role alone cannot disambiguate multiple arms or unrelated plasmids.
  const key = comparisonRole(current);
  if (current.kind !== 'AA' || (key !== 'H' && key !== 'L')) return;
  const role = sameKind.filter(c => comparisonRole(c) === key);
  const matches = role.filter(c => c.candidateId === candidateId);
  if (matches.length === 1 && role.filter(c => c.candidateId === current.candidateId).length === 1) {
    return matches[0];
  }
}

// Keep an explicit compatible comparison. If the previous reference no
// longer applies, look up its counterpart rather than picking any sibling.
export function referenceForComponent(
  components: SequenceComponent[], current: SequenceComponent, next: SequenceComponent, reference?: SequenceComponent
): SequenceComponent | undefined {
  // A matching partner should track a child switch (Reporter → plasmid),
  // not follow it just because both records happen to be DNA.
  const switchPairedChild = reference && current.id !== next.id && current.candidateId === next.candidateId
    && resolveCandidateComponent(components, current, reference.candidateId)?.id === reference.id;
  if (reference && !switchPairedChild && areComponentsComparable(next, reference)) return reference;
  const partner = next.candidateId !== current.candidateId ? current.candidateId : reference?.candidateId;
  if (!partner || partner === next.candidateId) return;
  const counterpart = resolveCandidateComponent(components, next, partner);
  return counterpart && areComponentsComparable(next, counterpart) ? counterpart : undefined;
}

export function boundStructure(bindings: StructureBinding[], component: SequenceComponent) {
  return component.kind === 'AA'
    ? bindings.find(b => b.candidateId === component.candidateId && b.componentId === component.id)
    : undefined;
}

export function candidatePosition(
  current: SequenceComponent, next: SequenceComponent, position: number, scheme: NumberingScheme
): number | null {
  if (!areComponentsComparable(current, next)) return null;
  return mappedPosition(alignSequences(current, [next], scheme), 1, position);
}

// Never let FASTA order choose between arms, candidates or untyped records.
export function importReference(active: SequenceComponent, components: SequenceComponent[]) {
  const key = comparisonRole(active);
  if (key !== 'H' && key !== 'L') return;
  const matches = components.filter(c => areComponentsComparable(active, c));
  if (matches.length === 1 && matches[0].candidateId !== active.candidateId) return matches[0];
}
