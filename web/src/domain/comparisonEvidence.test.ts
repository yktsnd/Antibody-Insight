import test from 'node:test';
import assert from 'node:assert/strict';
import { findInterfaceContacts, parsePdbText, superposePdbStructures } from './structuralAlignment';
import { contactEvidence, fitRowKey, wholeSequenceEvidence } from './comparisonEvidence';

function atom(serial: number, name: string, res: string, chain: string, number: number,
  xyz: [number, number, number], insertion = '', element = 'C') {
  const coord = xyz.map(v => v.toFixed(3).padStart(8)).join('');
  return 'ATOM  ' + String(serial).padStart(5) + ' ' + name.padStart(4) + ' ' + res + ' ' +
    chain + String(number).padStart(4) + (insertion || ' ') + '   ' + coord +
    '  1.00 20.00          ' + element.padStart(2);
}

test('whole sequence comparison preserves lengths, ambiguity and prefix differences', () => {
  assert.deepEqual(wholeSequenceEvidence('acdx', 'ACDX'), {
    equal: true, leftLength: 4, rightLength: 4, firstDifference: null, ambiguousCharacters: true,
  });
  assert.equal(wholeSequenceEvidence('ACD', 'ACDE').firstDifference, 4);
  assert.equal(wholeSequenceEvidence('ACD', 'AED').firstDifference, 2);
});

test('fit evidence uses the actual pairs, author insertion codes and range', () => {
  const fixed = [
    atom(1,'CA','ALA','A',10,[0,0,0]), atom(2,'CA','CYS','A',11,[1,0,0],'A'),
    atom(3,'CA','ASP','A',12,[0,1,0]), atom(4,'CA','GLU','A',13,[0,0,1]),
  ].join('\n');
  const moving = [
    atom(5,'CA','ALA','B',80,[4,0,0]), atom(6,'CA','CYS','B',81,[5,0,0]),
    atom(7,'CA','ASP','B',82,[4,1,0]), atom(8,'CA','GLU','B',83,[4,0,1]),
    atom(9,'CA','PHE','B',84,[5,1,0]),
  ].join('\n');
  const fit = superposePdbStructures(fixed,'A',moving,'B',{
    first:11,last:13,observedPairs:new Map([[1,1],[2,2],[3,3],[4,4]]),
  });
  assert.equal(fit.pairedCount, 3);
  assert.equal(fit.rmsd, 0);
  assert.equal(fit.correspondence.filter(r => r.status === 'included').length, 3);
  assert.equal(fit.correspondence[0].status, 'outside range');
  assert.equal(fit.correspondence[1].fixed?.resiKey, '11A');
  assert.equal(fit.correspondence[1].moving?.resiKey, '81');
  assert.equal(fitRowKey(fit.correspondence[1]), 'A:11A|B:81');
  assert.equal(fit.correspondence.at(-1)?.status, 'no aligned partner');
  assert.equal(fit.correspondence.at(-1)?.moving?.resiKey, '84');
  const incomplete = superposePdbStructures(fixed,'A',moving,'B',{observedPairs:new Map([[1,99]])});
  assert.equal(incomplete.rmsd, null);
  assert.equal(incomplete.correspondence[0].status, 'invalid aligned partner');
});

test('contact evidence identifies nearest observed heavy atom pair', () => {
  const pdb = [
    atom(1,'CA','ALA','A',1,[0,0,0]), atom(2,'CB','ALA','A',1,[0,1,0]),
    atom(3,'CA','GLY','B',7,[3,4,0],'B'), atom(4,'O','GLY','B',7,[0,4,0],'B','O'),
    atom(5,'H','GLY','B',7,[0,1,0],'B','H'),
  ].join('\n');
  const parsed = parsePdbText(pdb);
  const contacts = findInterfaceContacts(parsed,'A','B',{
    seqPosToResiKey:new Map([[1,'1']]),resiKeyToSeqPos:new Map([['1',1]]),unobservedSeqPositions:[],
  });
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].minDistanceA, 3);
  assert.equal(contacts[0].sourceAtom.name, 'CB');
  assert.equal(contacts[0].partnerAtom.name, 'O');
  assert.equal(contacts[0].partnerResiKey, '7B');
  assert.match(contactEvidence(contacts[0]), /A:1 ALA CB ↔ B:7B GLY O · 3.00 Å/);
});
