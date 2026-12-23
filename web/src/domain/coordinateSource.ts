import { boundStructure } from './candidateSelection';
import type { ProjectDataset, StructureBinding } from './webviewTypes';

type Source = { text:string; digest:Promise<string> };
const bundled = new Map<string,Promise<Source>>();
const embedded = new WeakMap<StructureBinding,Source>();

function source(bytes:ArrayBuffer, text:string): Source {
  // Keep viewing available on hosts without Web Crypto. Sharing requires a digest.
  const digest = globalThis.crypto?.subtle?.digest('SHA-256',bytes)
    .then(hash => Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join(''))
    .catch(()=> '') ?? Promise.resolve('');
  return {text,digest};
}

async function fetchBundled(path:string) {
  if (!/^\/structures\/(?:atlas\/)?[a-zA-Z0-9_-]+\.pdb$/.test(path)) throw Error('Local structure required');
  const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/,'');
  const response = await fetch(base+path,{mode:'same-origin',redirect:'error'});
  if (!response.ok) throw Error('Structure file unavailable');
  const bytes = await response.arrayBuffer();
  const text = new TextDecoder().decode(bytes);
  if (!/^(?:ATOM  |HETATM)/m.test(text)) throw Error('Invalid structure file');
  return source(bytes,text);
}

// The viewer and the view verifier must see the very same response, even during startup.
export async function coordinateSource(binding:StructureBinding): Promise<Source> {
  if (binding.embeddedPdb !== undefined) {
    let value = embedded.get(binding);
    if (!value || value.text !== binding.embeddedPdb) {
      value = source(new TextEncoder().encode(binding.embeddedPdb).buffer,binding.embeddedPdb);
      embedded.set(binding,value);
    }
    return value;
  }
  const key = binding.pdbUrl;
  let pending = bundled.get(key);
  if (!pending) {
    pending = fetchBundled(key).catch(error => { bundled.delete(key); throw error; });
    bundled.set(key,pending);
  }
  return pending;
}

export async function coordinateKey(project:ProjectDataset, id:string, movingId?:string) {
  const keys = await Promise.all([id,movingId].map(async componentId => {
    const component = project.components.find(c => c.id === componentId);
    const binding = component && boundStructure(project.structures,component);
    // Embedded coordinates are already covered by the serialized project.
    if (!binding || binding.embeddedPdb !== undefined) return '';
    const hash = await (await coordinateSource(binding)).digest;
    if (!hash) throw Error('Cannot verify structure');
    return hash;
  }));
  return keys.some(Boolean) ? keys.join('.') : undefined;
}
