/**
 * Device-local copy of the last complete Pipedrive dataset, per user and connection.
 * Lets dashboards open instantly while a fresh live read runs. Never stored in the database.
 */
const DB = "dash-avora", STORE = "datasets", MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
type Entry<T> = { key: string; userId: string; savedAt: number; data: T };

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}
function run<R>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R> | void): Promise<R | undefined> {
  return open().then((db) => new Promise<R | undefined>((resolve) => {
    if (!db) return resolve(undefined);
    try {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { resolve(req ? req.result : undefined); db.close(); };
      tx.onerror = tx.onabort = () => { resolve(undefined); db.close(); };
    } catch { resolve(undefined); db.close(); }
  }));
}
const keyOf = (userId: string, connectionId: string) => `${userId}:${connectionId}`;

export async function loadDataset<T>(userId: string, connectionId: string, now = Date.now()): Promise<T | undefined> {
  const entry = await run<Entry<T> | undefined>("readonly", (s) => s.get(keyOf(userId, connectionId)));
  if (!entry || entry.userId !== userId || now - entry.savedAt > MAX_AGE_MS) return undefined;
  return entry.data;
}
export function saveDataset<T>(userId: string, connectionId: string, data: T) {
  return run("readwrite", (s) => { s.put({ key: keyOf(userId, connectionId), userId, savedAt: Date.now(), data } satisfies Entry<T>); });
}
/** Removes every copy not owned by the current identity (all copies on sign-out). */
export function purgeOtherAccounts(currentUserId: string | null) {
  return run("readwrite", (s) => {
    const req = s.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      if ((cursor.value as Entry<unknown>).userId !== currentUserId) cursor.delete();
      cursor.continue();
    };
  });
}
