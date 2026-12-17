// IndexedDB wrapper with versioned migrations, snapshots, export/import and in-memory fallback.
export const DB_NAME = 'studybud';
export const SCHEMA_VERSION = 1;
// store name -> {keyPath, autoIncrement, indexes:[[name,keyPath,opts]]}
export const STORES = {
  meta: { keyPath: 'key' },
  settings: { keyPath: 'key' },
  alarms: { keyPath: 'id', indexes: [['enabled', 'enabled']] },
  timers: { keyPath: 'id' },
  stopwatch: { keyPath: 'id' },
  subjects: { keyPath: 'id', indexes: [['archived', 'archived']] },
  topics: { keyPath: 'id', indexes: [['subjectId', 'subjectId']] },
  tasks: { keyPath: 'id', indexes: [['subjectId', 'subjectId'], ['deadline', 'deadline'], ['status', 'status']] },
  schedule: { keyPath: 'id', indexes: [['weekday', 'weekday']] },
  sessions: { keyPath: 'id', indexes: [['dateKey', 'dateKey'], ['subjectId', 'subjectId']] },
  routines: { keyPath: 'id' },
  routineLog: { keyPath: 'id', indexes: [['dateKey', 'dateKey']] },
  prayerCache: { keyPath: 'cacheKey' },
  weatherCache: { keyPath: 'cacheKey' },
  quranLog: { keyPath: 'dateKey' },
  fastingLog: { keyPath: 'dateKey' },
  adhkarLog: { keyPath: 'id' },
  notifLog: { keyPath: 'id', autoIncrement: true, indexes: [['ts', 'ts'], ['category', 'category']] },
  schedulerState: { keyPath: 'key' },
  backups: { keyPath: 'id' },
};
// migrations[n] upgrades from version n to n+1; each must be idempotent and non-destructive.
export const migrations = [
  (db) => { // v0 -> v1: create all stores
    for (const [name, def] of Object.entries(STORES)) {
      if (db.objectStoreNames.contains(name)) continue;
      const os = db.createObjectStore(name, { keyPath: def.keyPath, autoIncrement: !!def.autoIncrement });
      for (const [iname, kp, opts] of def.indexes || []) os.createIndex(iname, kp, opts || {});
    }
  },
];
let db = null, memory = null, usingMemory = false;
export const isPersistent = () => !usingMemory;
export async function openDB(factory = globalThis.indexedDB) {
  if (db || memory) return;
  if (!factory) return useMemory();
  try {
    db = await new Promise((resolve, reject) => {
      const req = factory.open(DB_NAME, SCHEMA_VERSION);
      req.onupgradeneeded = (ev) => {
        const d = req.result, tx = req.transaction;
        try {
          for (let v = ev.oldVersion; v < SCHEMA_VERSION; v++) migrations[v](d, tx);
        } catch (e) { tx.abort(); reject(e); }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
    });
    db.onversionchange = () => { db.close(); db = null; };
  } catch (e) {
    console.warn('IndexedDB unavailable, using memory only', e);
    useMemory();
  }
}
function useMemory() { usingMemory = true; memory = {}; for (const s of Object.keys(STORES)) memory[s] = new Map(); }
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
function keyOf(store, v) { const kp = STORES[store].keyPath; return v[kp]; }
export async function get(store, key) {
  if (memory) return structuredClone(memory[store].get(key));
  return req(db.transaction(store).objectStore(store).get(key));
}
export async function put(store, value) {
  if (memory) {
    if (STORES[store].autoIncrement && value[STORES[store].keyPath] == null) value[STORES[store].keyPath] = (memory[store].size ? Math.max(...memory[store].keys()) : 0) + 1;
    memory[store].set(keyOf(store, value), structuredClone(value)); return value;
  }
  const tx = db.transaction(store, 'readwrite');
  const k = await req(tx.objectStore(store).put(value));
  await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
  if (STORES[store].autoIncrement && value[STORES[store].keyPath] == null) value[STORES[store].keyPath] = k;
  return value;
}
export async function putMany(store, values) {
  if (memory) { for (const v of values) await put(store, v); return; }
  const tx = db.transaction(store, 'readwrite'); const os = tx.objectStore(store);
  for (const v of values) os.put(v);
  await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
}
export async function del(store, key) {
  if (memory) { memory[store].delete(key); return; }
  const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).delete(key);
  await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
}
export async function getAll(store) {
  if (memory) return structuredClone([...memory[store].values()]);
  return req(db.transaction(store).objectStore(store).getAll());
}
export async function getByIndex(store, index, value) {
  if (memory) return (await getAll(store)).filter((r) => r[STORES[store].indexes.find((i) => i[0] === index)[1]] === value);
  return req(db.transaction(store).objectStore(store).index(index).getAll(value));
}
export async function clearStore(store) {
  if (memory) { memory[store].clear(); return; }
  const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).clear();
  await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
}
export async function count(store) { return memory ? memory[store].size : req(db.transaction(store).objectStore(store).count()); }
/** Delete oldest records of an auto-increment/indexed store beyond a cap. */
export async function trim(store, max) {
  const all = await getAll(store);
  if (all.length <= max) return;
  const kp = STORES[store].keyPath;
  all.sort((a, b) => (a[kp] > b[kp] ? 1 : -1));
  for (const r of all.slice(0, all.length - max)) await del(store, r[kp]);
}
// ---- Export / import / backups ----
const EXPORT_SKIP = new Set(['backups', 'prayerCache', 'weatherCache']);
export async function exportAll() {
  const stores = {};
  for (const s of Object.keys(STORES)) if (!EXPORT_SKIP.has(s)) stores[s] = await getAll(s);
  return { app: 'studybud', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), stores };
}
/** Validate an export blob. Returns {ok, errors, counts}. Does not write. */
export function validateExport(data) {
  const errors = [], counts = {};
  if (!data || typeof data !== 'object') return { ok: false, errors: ['Not a JSON object'], counts };
  if (data.app !== 'studybud') errors.push('Not a STUDYBUD export');
  if (!Number.isInteger(data.schemaVersion)) errors.push('Missing schemaVersion');
  else if (data.schemaVersion > SCHEMA_VERSION) errors.push(`Export is from a newer version (${data.schemaVersion})`);
  if (!data.stores || typeof data.stores !== 'object') errors.push('Missing stores');
  else for (const [s, rows] of Object.entries(data.stores)) {
    if (!STORES[s]) { errors.push(`Unknown store "${s}"`); continue; }
    if (!Array.isArray(rows)) { errors.push(`Store "${s}" is not a list`); continue; }
    const kp = STORES[s].keyPath; let bad = 0;
    for (const r of rows) if (!r || typeof r !== 'object' || (r[kp] == null && !STORES[s].autoIncrement)) bad++;
    if (bad) errors.push(`Store "${s}": ${bad} invalid record(s)`);
    counts[s] = rows.length;
  }
  return { ok: errors.length === 0, errors, counts };
}
export async function snapshot(reason = 'manual') {
  const data = await exportAll();
  await put('backups', { id: `bk-${Date.now()}`, ts: Date.now(), reason, data });
  const all = (await getAll('backups')).sort((a, b) => a.ts - b.ts);
  while (all.length > 3) await del('backups', all.shift().id);
}
export async function importAll(data, mode = 'merge') {
  const v = validateExport(data);
  if (!v.ok) throw new Error(v.errors.join('; '));
  await snapshot('before-import');
  for (const [s, rows] of Object.entries(data.stores)) {
    if (mode === 'replace') await clearStore(s);
    await putMany(s, rows);
  }
  return v.counts;
}
export async function restoreBackup(id) {
  const b = await get('backups', id);
  if (!b) throw new Error('Backup not found');
  await importAll(b.data, 'replace');
}
export async function wipe() { await snapshot('before-wipe'); for (const s of Object.keys(STORES)) if (s !== 'backups') await clearStore(s); }
