import type { ProjectDataset } from './webviewTypes';
import { demoStorageKey } from './demoMode';

const DATABASE_NAME = demoStorageKey('antibody-insight-local');
const DATABASE_VERSION = 1;
const STORE_NAME = 'workspace';
const PROJECT_KEY = 'current-project';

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
    transaction.objectStore(STORE_NAME).put(project, PROJECT_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Could not save the local project.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Local project save was aborted.'));
  });
}
