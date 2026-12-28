// ID-01, PR-02, QA-01: read an existing local SnapGene record for GenBank preview.
// Preserve the supplied sequence, topology, feature intervals and qualifiers. Reject
// malformed records instead of guessing coordinates. No network or file writes.
const maxBytes = 24 * 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true });
type Packet = { type: number; data: Uint8Array };
type Interval = [number, number];
type Qualifier = { key: string; value: string; numeric?: boolean };
type Feature = { type: string; ranges: Interval[]; reverse: boolean; qualifiers: Qualifier[] };

function packets(bytes: Uint8Array): Packet[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const result: Packet[] = [];
  for (let offset = 0; offset < bytes.length;) {
    if (bytes.length - offset < 5) throw Error('Truncated SnapGene packet header.');
    const type = bytes[offset], size = view.getUint32(offset + 1, false);
    offset += 5;
    if (size > bytes.length - offset) throw Error('Truncated SnapGene packet.');
    result.push({ type, data: bytes.subarray(offset, offset + size) });
    offset += size;
  }
  const cookie = result[0];
  if (!cookie || cookie.type !== 9 || cookie.data.length !== 14 ||
      decoder.decode(cookie.data.subarray(0, 8)) !== 'SnapGene') throw Error('Not a SnapGene file.');
  return result;
}

function xml(data: Uint8Array, root: string): Document {
  const source = decoder.decode(data);
  // Reject DTDs and entities before parsing untrusted local XML.
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source)) throw Error('Unsupported SnapGene XML declaration.');
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.querySelector('parsererror') || doc.documentElement.tagName !== root)
    throw Error(`Invalid SnapGene ${root} packet.`);
  return doc;
}

const clean = (s: string) => s.replace(/<[^>]+>/g, '').replace(/[\r\n\t]+/g, ' ').trim();
const attr = (el: Element, key: string) => clean(el.getAttribute(key) ?? '');

// SnapGene ranges are one-based and inclusive. A descending range crosses the
// origin. Primer binding site coordinates in the file are shifted by one base.
function ranges(value: string, length: number, primer = false): Interval[] {
  const m = /^(\d+)-(\d+)$/.exec(value);
  if (!m) throw Error('Invalid SnapGene feature range.');
  let a = Number(m[1]), b = Number(m[2]);
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 1 || b < 1 || a > length || b > length)
    throw Error('SnapGene feature range is outside the sequence.');
  if (primer) { a = a % length + 1; b = b % length + 1; }
  return a <= b ? [[a, b]] : [[a, length], [1, b]];
}

function readFeatures(doc: Document, length: number): Feature[] {
  return Array.from(doc.querySelectorAll('Feature'), el => {
    const type = attr(el, 'type') || 'misc_feature';
    if (!/^[A-Za-z][A-Za-z0-9_'-]{0,14}$/.test(type)) throw Error('Unsupported SnapGene feature type.');
    const direction = attr(el, 'directionality');
    const parts: Interval[] = [];
    const names: string[] = [];
    let segment = 0;
    for (const s of el.querySelectorAll('Segment')) {
      if (attr(s, 'type') === 'gap') continue;
      parts.push(...ranges(attr(s, 'range'), length));
      segment++;
      if (attr(s, 'name')) names.push(`${segment}:${attr(s, 'name')}`);
    }
    if (!parts.length) throw Error('SnapGene feature has no location.');
    const qualifiers: Qualifier[] = [];
    if (names.length) qualifiers.push({ key: 'parts', value: names.join(';') });
    for (const q of el.querySelectorAll('Q')) {
      const key = attr(q, 'name');
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key)) throw Error('Invalid SnapGene qualifier name.');
      const values = Array.from(q.querySelectorAll('V'));
      if (!values.length) qualifiers.push({ key, value: '' });
      for (const v of values) {
        const keyName = ['text', 'predef', 'int'].find(k => v.hasAttribute(k));
        if (keyName) qualifiers.push({ key, value: attr(v, keyName), numeric: keyName === 'int' && /^-?\d+$/.test(attr(v, keyName)) });
      }
    }
    const name = attr(el, 'name');
    if (name && !qualifiers.some(q => q.key === 'label')) qualifiers.push({ key: 'label', value: name });
    else if (name && !qualifiers.some(q => q.key === 'label' && q.value === name)) qualifiers.push({ key: 'name', value: name });
    if (direction !== '1' && direction !== '2')
      qualifiers.push({ key: 'snapgene_direction', value: direction === '3' ? 'both' : 'unspecified' });
    return { type, ranges: parts, reverse: direction === '2', qualifiers };
  });
}

function readPrimers(doc: Document, length: number): Feature[] {
  const params = doc.querySelector('HybridizationParams');
  const minLen = Number(params?.getAttribute('minContinuousMatchLen') || 0);
  const minTemp = Number(params?.getAttribute('minMeltingTemperature') || 0);
  const result: Feature[] = [];
  for (const primer of doc.querySelectorAll('Primer')) {
    const seen = new Set<string>(), name = attr(primer, 'name');
    for (const site of primer.querySelectorAll('BindingSite')) {
      const reverse = attr(site, 'boundStrand') === '1';
      const intervals = ranges(attr(site, 'location'), length, true);
      const key = `${reverse}:${JSON.stringify(intervals)}`;
      if (attr(site, 'simplified') === '1' && seen.has(key)) continue;
      if (site.hasAttribute('annealedBases') && attr(site, 'annealedBases').length < minLen) continue;
      if (site.hasAttribute('meltingTemperature') && Number(attr(site, 'meltingTemperature')) < minTemp) continue;
      seen.add(key);
      result.push({ type: 'primer_bind', ranges: intervals, reverse,
        qualifiers: name ? [{ key: 'label', value: name }] : [] });
    }
  }
  return result;
}

function location(f: Feature): string {
  const parts = f.ranges.map(([a, b]) => `${a}..${b}`);
  const loc = parts.length === 1 ? parts[0] : `join(${parts.join(',')})`;
  return f.reverse ? `complement(${loc})` : loc;
}

/** Convert a local .dna file into a GenBank text preview without modifying it. */
export async function snapgeneToGenbank(file: File): Promise<string> {
  if (file.size > maxBytes) throw Error('SnapGene file exceeds 24 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > maxBytes) throw Error('SnapGene file exceeds 24 MiB.');
  const all = packets(bytes), dna = all.filter(p => p.type === 0);
  if (dna.length !== 1 || dna[0].data.length < 2) throw Error('Expected one SnapGene DNA packet.');
  const circular = !!(dna[0].data[0] & 1);
  const sequence = decoder.decode(dna[0].data.subarray(1)).toUpperCase();
  if (!/^[ACGTRYSWKMBDHVN]+$/.test(sequence)) throw Error('Invalid SnapGene DNA sequence.');
  let name = file.name.replace(/\.dna$/i, ''), description = '', date = '', division = 'UNK';
  const features: Feature[] = [];
  for (const p of all) {
    if (p.type === 6) {
      const doc = xml(p.data, 'Notes');
      const accession = clean(doc.querySelector('AccessionNumber')?.textContent ?? '');
      const comments = clean(doc.querySelector('Comments')?.textContent ?? '');
      const modified = clean(doc.querySelector('LastModified')?.textContent ?? '');
      const type = clean(doc.querySelector('Type')?.textContent ?? '');
      if (type) division = type === 'Synthetic' ? 'SYN' : 'UNC';
      const d = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(modified);
      const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
      if (d && +d[2] >= 1 && +d[2] <= 12 && +d[3] >= 1 && +d[3] <= 31)
        date = `${d[3]}-${months[+d[2] - 1]}-${d[1]}`;
      if (comments) { description = comments; if (!accession) name = comments.split(' ')[0]; }
      if (accession) name = accession;
    } else if (p.type === 10) features.push(...readFeatures(xml(p.data, 'Features'), sequence.length));
    else if (p.type === 5) features.push(...readPrimers(xml(p.data, 'Primers'), sequence.length));
  }
  const accession = name.replace(/[^A-Za-z0-9_.-]/g, '_') || 'SnapGene';
  const locus = accession.slice(0, 16);
  // Standard GenBank columns, with an empty date if the source supplied none.
  const header = `LOCUS       ${locus.padEnd(16)}${String(sequence.length).padStart(12)} bp ${'   DNA'.padEnd(10)} ${String(circular ? 'circular' : 'linear').padEnd(8)} ${division} ${date.padEnd(11)}`;
  const lines = [header, `DEFINITION  ${description || accession}`, `ACCESSION   ${accession}`, 'FEATURES             Location/Qualifiers'];
  for (const f of features) {
    lines.push(`     ${f.type.padEnd(16)}${location(f)}`);
    for (const q of f.qualifiers) {
      const value = q.value.replace(/"/g, '""');
      lines.push(`                     /${q.key}${q.numeric ? `=${value}` : `="${value}"`}`);
    }
  }
  lines.push('ORIGIN');
  for (let i = 0; i < sequence.length; i += 60) {
    const row = sequence.slice(i, i + 60).toLowerCase().match(/.{1,10}/g) ?? [];
    lines.push(`${String(i + 1).padStart(9)} ${row.join(' ')}`);
  }
  lines.push('//', '');
  return lines.join('\n');
}
