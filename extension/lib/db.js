// Pembungkus IndexedDB. Semua data tinggal di browser ini.
const STORES = { media: 'pk', users: 'username', snapshots: 'at', drafts: 'id', pins: 'pk' };
let opening;
function open() {
  return (opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('kakas', 1);
    r.onupgradeneeded = () => { for (const [n, k] of Object.entries(STORES)) { const s = r.result.createObjectStore(n, { keyPath: k }); if (n === 'media') s.createIndex('user', 'user'); } };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
}
const wait = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const store = async (n, mode = 'readonly') => (await open()).transaction(n, mode).objectStore(n);
export const all = async (n) => wait((await store(n)).getAll());
export const get = async (n, k) => wait((await store(n)).get(k));
export const put = async (n, v) => wait((await store(n, 'readwrite')).put(v));
export const del = async (n, k) => wait((await store(n, 'readwrite')).delete(k));
export const mediaOf = async (user) => wait((await store('media')).index('user').getAll(user));
export async function merge(n, rows) {
  const s = await store(n, 'readwrite');
  await Promise.all(rows.map(async (row) => {
    const old = (await wait(s.get(row[STORES[n]]))) || {};
    // Nilai kosong tidak menimpa nilai yang sudah diketahui.
    const fresh = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined));
    return wait(s.put({ ...old, ...fresh, seenAt: Date.now() }));
  }));
}
export async function clearAll() { for (const n of Object.keys(STORES)) await wait((await store(n, 'readwrite')).clear()); }
