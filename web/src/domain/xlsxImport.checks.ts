import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { xlsxToCsv as nativeRead } from './xlsxImport';
const edge=(globalThis as typeof globalThis & {readInEdge?:typeof nativeRead}).readInEdge;
const xlsxToCsv=edge??nativeRead;


// Synthetic OOXML packages cover ZIP integrity and explicit worksheet values.
function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function archive(entries: [string, string][], compressed = true): File {
  const local: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of entries) {
    const filename = Buffer.from(name), data = Buffer.from(text);
    const packed = compressed ? deflateRawSync(data) : data;
    const l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50); l.writeUInt16LE(compressed ? 8 : 0, 8);
    l.writeUInt32LE(crc32(data), 14); l.writeUInt32LE(packed.length, 18);
    l.writeUInt32LE(data.length, 22); l.writeUInt16LE(filename.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(compressed ? 8 : 0, 10);
    c.writeUInt32LE(crc32(data), 16); c.writeUInt32LE(packed.length, 20);
    c.writeUInt32LE(data.length, 24); c.writeUInt16LE(filename.length, 28); c.writeUInt32LE(offset, 42);
    local.push(l, filename, packed); central.push(c, filename);
    offset += l.length + filename.length + packed.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return new File([Buffer.concat([...local, directory, end])], 'test.xlsx');
}
function packageParts(sheet: string, sheetList = '<sheet name="Data" sheetId="1" r:id="rId1"/>'): [string, string][] {
  return [
    ['_rels/.rels', '<Relationships><Relationship Id="r" Type="x/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<workbook xmlns:r="urn:relationships"><sheets>${sheetList}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Type="x/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="ss" Type="x/sharedStrings" Target="sharedStrings.xml"/></Relationships>'],
    ['xl/sharedStrings.xml', '<sst><si><t>candidate</t></si><si><r><t>A, </t></r><r><t>"B"</t></r></si></sst>'],
    ['xl/worksheets/sheet1.xml', `<worksheet><sheetData>${sheet}</sheetData></worksheet>`],
  ];
}
const rows = '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>value</t></is></c></row>' +
  '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>0</v></c></row>';

test('rejects invalid and duplicate ZIP entries before parsing XML', async () => {
  await assert.rejects(xlsxToCsv(new File(['not a workbook'], 'bad.xlsx')), /archive/);
  await assert.rejects(xlsxToCsv(archive([['same', 'a'], ['same', 'b']])), /duplicate/);
  await assert.rejects(xlsxToCsv(archive([['../escape', 'a']])), /Invalid/);
});

const browserXml = { skip: !edge && typeof DOMParser === 'undefined' ? 'Browser DOMParser required' : false };
test('reads shared and inline strings, quoted text and numeric zero', browserXml, async () => {
  for (const compressed of [true, false]) {
    assert.equal(await xlsxToCsv(archive(packageParts(rows), compressed)), '"candidate","value"\r\n"A, ""B""","0"');
  }
});
test('rejects formulas, errors, duplicate headers and ambiguous worksheets', browserXml, async () => {
  const formula = rows.replace('<v>0</v></c></row>', '<f>1+1</f><v>2</v></c></row>');
  await assert.rejects(xlsxToCsv(archive(packageParts(formula))), /formulas/);
  await assert.rejects(xlsxToCsv(archive(packageParts(rows.replace('<v>0</v></c></row>', '<v>0</v></c></row>').replace('r="B2"', 'r="B2" t="e"')))), /formulas/);
  await assert.rejects(xlsxToCsv(archive(packageParts(rows.replace('<t>value</t>', '<t>candidate</t>')))), /Duplicate/);
  await assert.rejects(xlsxToCsv(archive(packageParts(rows, '<sheet name="A" r:id="rId1"/><sheet name="B" r:id="rId2"/>'))), /single worksheet/);
});
