// Vite replaces this flag at build time. Normal builds retain their existing keys.
export const PUBLIC_DEMO = import.meta.env?.VITE_PUBLIC_DEMO === 'true';

const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const projectSlot = !PUBLIC_DEMO && query.has('workspace') && !query.has('example')
  ? query.get('copy') : null;

export function isProjectSlot(key: unknown): key is string {
  return typeof key === 'string' && /^(?:atlas-[A-Z0-9]{4}|local-(?:file|new))-[0-9]{13}-[a-f0-9]{16}$/.test(key);
}

export function workspaceKey(key: string): string {
  return projectSlot && isProjectSlot(projectSlot) ? key + ':' + projectSlot : demoStorageKey(key);
}

export function demoStorageKey(key: string): string {
  return PUBLIC_DEMO ? `public-demo:${key}` : key;
}
