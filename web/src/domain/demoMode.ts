// Vite replaces this flag at build time. Normal builds retain their existing keys.
export const PUBLIC_DEMO = import.meta.env?.VITE_PUBLIC_DEMO === 'true';

export function demoStorageKey(key: string): string {
  return PUBLIC_DEMO ? `public-demo:${key}` : key;
}
