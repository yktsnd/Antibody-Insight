import type { ProjectDataset } from './webviewTypes';
import { demoStorageKey, isProjectSlot, projectSlot, PUBLIC_DEMO } from './demoMode';

const DATABASE_NAME = demoStorageKey('antibody-insight-local');
const DATABASE_VERSION = 1;
const STORE_NAME = 'workspace';
const PROJECT_KEY = projectSlot ?? 'current-project';

export interface ProjectCopy {key:string; title:string}

export async function listCopies(): Promise<ProjectCopy[]> {
  if (PUBLIC_DEMO) return [];
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const tx = db.transaction(STORE_NAME);
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAllKeys();
    let rows:ProjectCopy[] = [];
    request.onsuccess = () => {
      rows = request.result.filter(isProjectSlot).sort((a,b) =>
        Number(b.split('-')[2]) - Number(a.split('-')[2])).map(key => ({key,title:key.split('-')[1]}));
      for (const row of rows) {
        const title = store.get('title:'+row.key);
        title.onsuccess = () => { if (typeof title.result === 'string' && title.result) row.title = title.result; };
      }
    };
    tx.oncomplete = () => resolve(rows);
    tx.onabort = () => reject(tx.error);
    request.onerror = () => reject(request.error);
  });
}

export function createCopy(pdbId: string, project: ProjectDataset) {
  return addProject('atlas-'+pdbId,project);
}

// Storage slots identify local copies. Imported dataset IDs must survive a round trip.
export async function addProject(prefix:string, project:ProjectDataset, selection?:string): Promise<string> {
  if (PUBLIC_DEMO) throw Error('Read-only demo');
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => n.toString(16).padStart(2,'0')).join('');
  const key = prefix + '-' + Date.now() + '-' + nonce;
  if (!isProjectSlot(key)) throw Error('Invalid copy identifier');
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.oncomplete = () => resolve(key);
    tx.onabort = () => reject(tx.error);
    const store = tx.objectStore(STORE_NAME);
    store.add(prefix.startsWith('atlas-') ? {...project,id:key} : project,key);
    store.add(project.title,'title:'+key);
    if (selection) store.add(selection,'entry:'+key);
  });
}

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
  }
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open local project storage.'));
    request.onblocked = () => reject(new Error('Local project storage is blocked by another browser tab.'));
  });
  databasePromise = opening;
  void opening.catch(() => {
    databasePromise = null;
  });
  return opening;
}

// A received selection is a fallback only on first open. Subsequent saved views take precedence.
export async function entrySelection() {
  if (!projectSlot || !isProjectSlot(projectSlot)) return;
  const db = await openDatabase();
  return new Promise<string | undefined>((resolve,reject) => {
    const request = db.transaction(STORE_NAME).objectStore(STORE_NAME).get('entry:'+projectSlot);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadLocalProject(): Promise<unknown | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(PROJECT_KEY);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error ?? new Error('Could not read the local project.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Local project read was aborted.'));
  });
}

export async function saveLocalProject(project: ProjectDataset): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put(project,PROJECT_KEY);
    if (isProjectSlot(PROJECT_KEY)) store.put(project.title,'title:'+PROJECT_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Could not save the local project.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Local project save was aborted.'));
  });
}
