// Hash router: '#/path/sub'. Views are async (root, params) => cleanup?
import { clear } from './utils.js';
const routes = [];
let cleanup = null, current = null, root = null, token = 0;
export function define(pattern, view, nav) { routes.push({ parts: pattern.split('/').filter(Boolean), view, nav }); }
export const navigate = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
export const getCurrent = () => current;
function match(segs) {
  for (const r of routes) {
    if (r.parts.length < segs.length && !r.parts.at(-1)?.endsWith('*')) continue;
    const params = {}; let ok = true;
    r.parts.forEach((p, i) => { if (p.startsWith(':')) params[p.slice(1)] = segs[i]; else if (p !== segs[i] && !(p.endsWith('*'))) ok = false; });
    if (ok) return { r, params };
  }
  return null;
}
export function setRoot(el) { root = el; }
export async function render() {
  const my = ++token, segs = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/').filter(Boolean);
  const m = match(segs) || match(['dashboard']);
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null; current = { segs, nav: m.r.nav };
  document.dispatchEvent(new CustomEvent('route', { detail: current }));
  const box = document.createElement('div'); box.className = 'view'; // views render off-DOM, then are attached only if still current
  let c = null;
  try { c = await m.r.view(box, m.params); } catch (e) { console.error('view error', e); }
  if (my !== token) { try { c?.(); } catch { /* ignore */ } return; }
  cleanup = c; clear(root); root.dataset.route = m.r.nav || ''; root.append(box);
  window.scrollTo?.({ top: 0 });
}
export function start(el) { root = el; window.addEventListener('hashchange', render); return render(); }
