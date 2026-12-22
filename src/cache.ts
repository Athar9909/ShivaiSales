// Saved copies of what each page last loaded, so pages open instantly and refresh in the background.
// Kept in memory and in this browser's IndexedDB, separately for each user and workspace ("scope").
// Cleared on logout and when the session ends.
const DB_NAME = 'shivai-sales-cache', STORE = 'entries', VERSION = 1;
/** Saved data older than this is not shown; the page loads fresh instead. */
const MAX_AGE_MS = 7 * 24 * 3600_000;

type Entry = { key: string; scope: string; path: string; value: unknown; at: number };
const memory = new Map<string, unknown>();
let scope = '';
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const request = indexedDB.open(DB_NAME, VERSION);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(STORE, { keyPath: 'key' });
        store.createIndex('scope', 'scope');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then(db => new Promise<T | undefined>(resolve => {
    if (!db) return resolve(undefined);
    try {
      const tx = db.transaction(STORE, mode), request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = tx.onabort = () => resolve(undefined);
    } catch { resolve(undefined); }
  }));
}

/** Switches to another user or workspace: what belongs to the previous one is no longer shown. */
export function setCacheScope(next: string) {
  if (next === scope) return;
  scope = next;
  memory.clear();
}
export const cacheScope = () => scope;

/** Loads this scope's saved pages into memory, so the first render can use them. */
export async function hydrate(target: string) {
  const rows = await run<Entry[]>('readonly', store => store.index('scope').getAll(target));
  if (target !== scope || !rows) return;
  const fresh = Date.now() - MAX_AGE_MS;
  for (const row of rows) if (row.at >= fresh && !memory.has(row.path)) memory.set(row.path, row.value);
}

export function cached<T>(path: string): T | null {
  return (memory.get(path) as T) ?? null;
}

/** Remembers the latest data for a page (in memory now, in the browser in the background). */
export function remember(path: string, value: unknown) {
  memory.set(path, value);
  if (!scope) return;
  const entry: Entry = { key: `${scope}|${path}`, scope, path, value, at: Date.now() };
  void run('readwrite', store => store.put(entry));
}

/** The workspace the app opened with last time on this device, for an instant start. */
const bootKey = (who: string) => `boot|${who}`;
export async function savedWorkspace<T>(who: string): Promise<{ scope: string; data: T } | null> {
  const row = await run<Entry>('readonly', store => store.get(bootKey(who)));
  if (!row || Date.now() - row.at > MAX_AGE_MS) return null;
  return withoutPhotoLinks(row.value as { scope: string; data: T });
}
/** Product photo links are signed and stop working after about an hour, so a saved copy never keeps them: the
 * pictures come back with the fresh data. `image_stale` tells the page a photo is on its way, not missing. */
function withoutPhotoLinks<T>(saved: { scope: string; data: T }): { scope: string; data: T } {
  const data: any = saved?.data;
  if (!data || !Array.isArray(data.products)) return saved;
  return { ...saved, data: { ...data, products: data.products.map((p: any) => (p && p.image_url ? { ...p, image_url: null, image_stale: true } : p)) } };
}
export function saveWorkspace(who: string, data: { scope: string; data: unknown }) {
  void run('readwrite', store => store.put({ key: bootKey(who), scope: 'boot', path: bootKey(who), value: data, at: Date.now() } as Entry));
}

/** Forgets everything saved on this device (logout, expired session). */
export async function clearCache() {
  memory.clear();
  scope = '';
  await run('readwrite', store => store.clear());
}
