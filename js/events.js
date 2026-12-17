// Tiny pub/sub bus: modules never call each other directly.
const map = new Map();
export function on(evt, fn) { (map.get(evt) || map.set(evt, new Set()).get(evt)).add(fn); return () => off(evt, fn); }
export function off(evt, fn) { map.get(evt)?.delete(fn); }
export function emit(evt, data) {
  for (const fn of [...(map.get(evt) || [])]) {
    try { fn(data); } catch (e) { console.error('[events]', evt, e); }
  }
}
