// Safe DOM builder (never uses innerHTML) + small helpers.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}
export function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}
/** Null-safe replacement for native el.append(...): skips null/undefined/false instead of rendering the text "null". */
export const add = (el, ...kids) => append(el, kids);
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export const pad = (n, l = 2) => String(Math.trunc(n)).padStart(l, '0');
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export function debounce(fn, ms = 300) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function fmtDuration(ms, { ms: showMs = false } = {}) {
  ms = Math.max(0, Math.round(ms));
  const s = Math.floor(ms / 1000), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  const base = hh > 0 ? `${pad(hh)}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
  return showMs ? `${base}.${pad(Math.floor((ms % 1000) / 10))}` : base;
}
export function fmtMinutes(min) { const hh = Math.floor(min / 60), mm = Math.round(min % 60); return hh ? `${hh}h ${mm}m` : `${mm}m`; }
export function parseHM(str) { const m = /^(\d{1,2}):(\d{2})$/.exec(str || ''); if (!m) return null; const hh = +m[1], mm = +m[2]; return hh < 24 && mm < 60 ? hh * 60 + mm : null; }
export function hmFromMin(min) { return `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`; }
export function toast(){ /* replaced at runtime by ui.js */ }
// Validation helpers: user input is never trusted.
export function cleanText(s, max = 120) { return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max); }
export function safeJSON(str, fallback = null) { try { return JSON.parse(str); } catch { return fallback; } }
export function sample(arr, rnd = Math.random) { return arr[Math.floor(rnd() * arr.length)]; }
export function randInt(a, b, rnd = Math.random) { return a + Math.floor(rnd() * (b - a + 1)); }
