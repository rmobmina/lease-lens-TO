// The shortlist of saved buildings, stored as RSNs in this browser; every change fires 'shortlistchange'.

export const KEY = 'lease-lens-shortlist';
export const MAX = 4;

let mem = null;   // the list when storage is unavailable

// The saved buildings' RSNs, from storage or the in-memory fallback.
export function load(store = globalThis.localStorage) {
  if (mem) return [...mem];
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? [...new Set(raw.filter((x) => typeof x === 'string' && x))].slice(0, MAX) : [];
  } catch { return []; }
}

// Save the list and tell the page it changed.
function save(list, store = globalThis.localStorage) {
  try { store.setItem(KEY, JSON.stringify(list)); mem = null; } catch { mem = [...list]; }
  globalThis.document?.dispatchEvent(new CustomEvent('shortlistchange', { detail: { list: [...list] } }));
}

// True when a building is saved.
export const has = (rsn, store) => load(store).includes(rsn);
// True when the list holds the maximum number of buildings.
export const isFull = (store) => load(store).length >= MAX;

// Adds or removes one building. Returns 'added', 'removed' or 'full' (nothing changed).
export function toggle(rsn, store) {
  const list = load(store);
  if (list.includes(rsn)) { save(list.filter((x) => x !== rsn), store); return 'removed'; }
  if (list.length >= MAX) return 'full';
  save([...list, rsn], store);
  return 'added';
}

// Remove one building from the list.
export function remove(rsn, store) { save(load(store).filter((x) => x !== rsn), store); }
// Remove every building from the list.
export function clear(store) { save([], store); }
