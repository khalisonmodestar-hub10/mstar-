const DB_NAME = 'mstar_clips_db';
const DB_VERSION = 1;
const STORE_NAME = 'clips';

export interface StoredClipRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  title: string;
  author: string;
  createdAt: number;
}

function isIndexedDBAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openClipsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDBAvailable()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Failed to open clips IndexedDB'));
    };
  });
}

export async function saveClipBlob(record: StoredClipRecord): Promise<void> {
  const db = await openClipsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save clip blob'));
      tx.onabort = () => reject(tx.error ?? new Error('Save clip transaction aborted'));
    });
  } finally {
    db.close();
  }
}

export async function loadAllClipBlobs(): Promise<StoredClipRecord[]> {
  if (!isIndexedDBAvailable()) return [];
  const db = await openClipsDb();
  try {
    return await new Promise<StoredClipRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        const valid = rows.filter(
          (row): row is StoredClipRecord =>
            Boolean(row) &&
            typeof row === 'object' &&
            typeof row.id === 'string' &&
            row.blob instanceof Blob,
        );
        resolve(valid);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to load clip blobs'));
    });
  } finally {
    db.close();
  }
}

export async function deleteClipBlob(id: string): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await openClipsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete clip blob'));
      tx.onabort = () => reject(tx.error ?? new Error('Delete clip transaction aborted'));
    });
  } finally {
    db.close();
  }
}
