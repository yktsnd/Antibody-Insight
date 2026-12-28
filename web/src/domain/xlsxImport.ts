// Local, read-only XLSX import. Limits match the desktop workbook importer.
// UI-01 / ID-01 / DA-01 / PR-02: one explicit table becomes UTF-8 CSV for the
// existing import review. Reject ambiguous sheets, formulas, errors and dates.
const LIMIT = 24 * 1024 * 1024;
const MAX_ROWS = 20_000, MAX_COLUMNS = 64, MAX_PARTS = 1000;
const utf8 = new TextDecoder('utf-8', { fatal: true });
type Part = { method: number; flags: number; size: number; compressed: number; crc: number; offset: number };

function fail(message: string): never { throw new Error(message); }

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipParts(bytes: Uint8Array): Map<string, Part> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (i: number) => view.getUint16(i, true);
  const u32 = (i: number) => view.getUint32(i, true);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (u32(i) === 0x06054b50 && i + 22 + u16(i + 20) === bytes.length) { end = i; break; }
  }
  if (end < 0 || u16(end + 4) || u16(end + 6) || u16(end + 8) !== u16(end + 10))
    return fail('Invalid or unsupported XLSX archive.');
  const count = u16(end + 10), start = u32(end + 16), length = u32(end + 12);
  if (!count || count > MAX_PARTS || start + length !== end) return fail('Invalid or oversized workbook archive.');
  const parts = new Map<string, Part>();
  let p = start, total = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > end || u32(p) !== 0x02014b50) return fail('Invalid workbook directory.');
    const flags = u16(p + 8), method = u16(p + 10), crc = u32(p + 16), compressed = u32(p + 20);
    const size = u32(p + 24), nameLength = u16(p + 28), extra = u16(p + 30), comment = u16(p + 32);
    const offset = u32(p + 42);
    if (p + 46 + nameLength + extra + comment > end || u16(p + 34) || (flags & 1) ||
        (method !== 0 && method !== 8) || offset >= start) return fail('Unsupported workbook archive entry.');
    const name = utf8.decode(bytes.subarray(p + 46, p + 46 + nameLength));
    if (!name || name.startsWith('/') || name.includes('\\') || name.split('/').some(x => x === '..' || x === '.') || parts.has(name))
      return fail('Invalid or duplicate workbook part.');
    total += size;
    if (total > LIMIT) return fail('Expanded workbook exceeds 24 MiB.');
    parts.set(name, { flags, method, crc, compressed, size, offset });
    p += 46 + nameLength + extra + comment;
  }
  if (p !== end) return fail('Invalid workbook directory length.');
  return parts;
}

async function readPart(bytes: Uint8Array, parts: Map<string, Part>, name: string): Promise<string> {
  const part = parts.get(name);
  if (!part) return fail('Missing workbook part: ' + name);
  const { offset, method, compressed, size, crc } = part;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (offset + 30 > bytes.length || view.getUint32(offset, true) !== 0x04034b50 ||
      view.getUint16(offset + 8, true) !== method || view.getUint16(offset + 6, true) !== part.flags)
    return fail('Invalid workbook part header.');
  const nameLength = view.getUint16(offset + 26, true), extra = view.getUint16(offset + 28, true);
  const start = offset + 30 + nameLength + extra;
  if (start + compressed > bytes.length || utf8.decode(bytes.subarray(offset + 30, offset + 30 + nameLength)) !== name)
    return fail('Invalid workbook part name or size.');
  const input = bytes.slice(start, start + compressed);
  let output: Uint8Array;
  if (method === 0) output = input;
  else {
    if (typeof DecompressionStream === 'undefined') return fail('This browser cannot decompress XLSX files.');
    const reader = new Blob([input.buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        received += value.length;
        if (received > size) { await reader.cancel(); return fail('Workbook part exceeds its declared size.'); }
        chunks.push(value);
      }
    } catch { return fail('Invalid compressed workbook part.'); }
    output = new Uint8Array(received);
    let pos = 0;
    for (const chunk of chunks) { output.set(chunk, pos); pos += chunk.length; }
  }
  if (output.length !== size || crc32(output) !== crc) return fail('Workbook part failed integrity validation.');
  return utf8.decode(output);
}

function xml(text: string): Document {
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(text)) return fail('XML declarations with entities are unsupported.');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length || doc.documentElement.localName === 'parsererror')
    return fail('Invalid workbook XML.');
  return doc;
}
function descendants(node: Document | Element, name: string): Element[] {
  return Array.from(node.getElementsByTagNameNS('*', name));
}
function children(node: Element, name: string): Element[] {
  return Array.from(node.children).filter(e => e.localName === name);
}
function relationshipPath(base: string, target: string): string {
  if (!target || /[\\%?#:]/.test(target) || target.startsWith('//')) return fail('Invalid workbook relationship.');
  const segments = target.startsWith('/') ? [] : base.split('/').slice(0, -1);
  for (const s of target.split('/')) {
    if (!s || s === '.') continue;
    if (s === '..') { if (!segments.length) return fail('Invalid workbook relationship.'); segments.pop(); }
    else segments.push(s);
  }
  return segments.join('/');
}
function relsPath(part: string): string {
  const parts = part.split('/');
  const name = parts.pop()!;
  return [...parts, '_rels', name + '.rels'].join('/');
}
function relation(doc: Document, predicate: (e: Element) => boolean): Element | undefined {
  const matches = descendants(doc, 'Relationship').filter(predicate);
  if (matches.length > 1) return fail('Ambiguous workbook relationship.');
  const rel = matches[0];
  if (rel && rel.getAttribute('TargetMode') && rel.getAttribute('TargetMode') !== 'Internal')
    return fail('External workbook relationships are unsupported.');
  return rel;
}
function richText(node: Element): string {
  return descendants(node, 't').filter(t => t.parentElement?.localName !== 'rPh').map(t => t.textContent ?? '').join('');
}
function dateStyles(doc: Document): Set<number> {
  const custom = new Map(descendants(doc, 'numFmt').map(e => [Number(e.getAttribute('numFmtId')), e.getAttribute('formatCode') ?? '']));
  const cellXfs = descendants(doc, 'cellXfs')[0];
  const result = new Set<number>();
  if (!cellXfs) return result;
  children(cellXfs, 'xf').forEach((xf, index) => {
    const id = Number(xf.getAttribute('numFmtId'));
    const format = custom.get(id) ?? '';
    const clean = format.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '');
    if ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) ||
        (id >= 50 && id <= 58) || /\[[hms]+\]/i.test(format) || /[ymdhs]/i.test(clean)) result.add(index);
  });
  return result;
}

function csv(value: string): string { return '"' + value.replace(/"/g, '""') + '"'; }

export async function xlsxToCsv(file: File): Promise<string> {
  if (file.size > LIMIT) return fail('Workbook exceeds 24 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const parts = zipParts(bytes);
  const readXml = async (name: string) => xml(await readPart(bytes, parts, name));
  const root = await readXml('_rels/.rels');
  const office = relation(root, e => !!e.getAttribute('Type')?.endsWith('/officeDocument'));
  if (!office) return fail('Workbook relationship is missing.');
  const bookPath = relationshipPath('', office.getAttribute('Target') ?? '');
  const book = await readXml(bookPath), rels = await readXml(relsPath(bookPath));
  const sheets = descendants(book, 'sheet');
  if (sheets.length !== 1) return fail('Use a single worksheet matching the template.');
  const sheetId = Array.from(sheets[0].attributes).find(a => a.localName === 'id' && a.prefix)?.value;
  if (!sheetId) return fail('Worksheet relationship is missing.');
  const sheetRel = relation(rels, e => e.getAttribute('Id') === sheetId);
  if (!sheetRel?.getAttribute('Type')?.endsWith('/worksheet')) return fail('Invalid worksheet relationship.');
  const related = (e?: Element) => relationshipPath(bookPath, e?.getAttribute('Target') ?? '');
  const stringsRel = relation(rels, e => !!e.getAttribute('Type')?.endsWith('/sharedStrings'));
  const strings = stringsRel ? descendants(await readXml(related(stringsRel)), 'si').map(richText) : [];
  const stylesRel = relation(rels, e => !!e.getAttribute('Type')?.endsWith('/styles'));
  const dates = stylesRel ? dateStyles(await readXml(related(stylesRel))) : new Set<number>();
  const sheet = await readXml(related(sheetRel));
  if (descendants(sheet, 'mergeCell').length) return fail('Merged cells are unsupported. Use an explicit table.');
  const table: string[][] = [];
  let lastRow = 0, width = 0;
  for (const row of descendants(sheet, 'row')) {
    const number = Number(row.getAttribute('r'));
    if (!Number.isInteger(number) || number <= lastRow || number > MAX_ROWS) return fail('Invalid or oversized worksheet rows.');
    lastRow = number;
    const values: string[] = [];
    let lastColumn = 0;
    for (const cell of children(row, 'c')) {
      const ref = /^([A-Z]+)([1-9]\d*)$/.exec(cell.getAttribute('r') ?? '');
      if (!ref || Number(ref[2]) !== number) return fail('Invalid cell coordinates.');
      let column = 0;
      for (const ch of ref[1]) column = column * 26 + ch.charCodeAt(0) - 64;
      if (column <= lastColumn || column > MAX_COLUMNS) return fail('Invalid or oversized worksheet columns.');
      lastColumn = column;
      const type = cell.getAttribute('t') ?? 'n';
      if (children(cell, 'f').length || type === 'e') return fail(`Row ${number}: replace formulas and spreadsheet errors with explicit values.`);
      const raw = children(cell, 'v')[0]?.textContent ?? '';
      let value = '';
      if (type === 's') {
        if (!/^\d+$/.test(raw) || Number(raw) >= strings.length) return fail('Invalid shared string.');
        value = strings[Number(raw)];
      } else if (type === 'inlineStr') value = children(cell, 'is').map(richText).join('');
      else if (type === 'b') {
        if (raw !== '0' && raw !== '1') return fail('Invalid boolean cell.');
        value = raw === '1' ? 'True' : 'False';
      } else if (type === 'n') {
        if (raw && dates.has(Number(cell.getAttribute('s') ?? 0))) return fail(`Row ${number}: use explicit text for dates and times.`);
        if (raw && (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw) || !Number.isFinite(Number(raw))))
          return fail('Invalid numeric cell.');
        value = raw;
      } else if (type === 'str') value = raw;
      else return fail(`Row ${number}: unsupported cell type.`);
      value = value.trim();
      if (/^[\s\u0000-\u001f]*[=+@-]/.test(value) && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value))
        return fail(`Row ${number}: formula-like text is unsupported.`);
      values[column - 1] = value;
      if (value) width = Math.max(width, column);
    }
    table[number - 1] = values;
  }
  const header = table[0];
  if (!header || !width || Array.from({ length: width }, (_, i) => header[i]?.trim() ?? '').some(v => !v))
    return fail('Use a nonempty header in row 1 for every column.');
  const names = Array.from({ length: width }, (_, i) => header[i].toLowerCase());
  if (new Set(names).size !== names.length) return fail('Duplicate column headers are ambiguous.');
  return Array.from({ length: table.length }, (_, r) =>
    Array.from({ length: width }, (_, c) => csv(table[r]?.[c] ?? '')).join(',')).join('\r\n');
}
