// Stopwatch with laps, persisted (timestamp-based, survives reloads).
import * as db from './database.js';
import { h, clear, fmtDuration } from './utils.js';
import { icon } from './icons.js';
import { t } from './translations.js';
let sw = { id: 'main', state: 'idle', startedAt: 0, elapsedMs: 0, laps: [] };
export async function load() { const r = await db.get('stopwatch', 'main'); if (r) sw = r; }
const save = () => db.put('stopwatch', sw);
export const elapsed = (now = Date.now()) => (sw.state === 'running' ? sw.elapsedMs + (now - sw.startedAt) : sw.elapsedMs);
export const get = () => sw;
export async function start() { if (sw.state === 'running') return; sw.startedAt = Date.now(); sw.state = 'running'; await save(); }
export async function pause() { if (sw.state !== 'running') return; sw.elapsedMs = elapsed(); sw.state = 'paused'; await save(); }
export async function reset() { sw = { id: 'main', state: 'idle', startedAt: 0, elapsedMs: 0, laps: [] }; await save(); }
export async function lap() { if (sw.state !== 'running') return; const total = elapsed(), prev = sw.laps.length ? sw.laps[sw.laps.length - 1].totalMs : 0; sw.laps.push({ n: sw.laps.length + 1, splitMs: total - prev, totalMs: total }); await save(); }
export function renderStopwatch(root) {
  const disp = h('div', { class: 'big-num xl', 'aria-live': 'off' }, fmtDuration(elapsed(), { ms: true })), laps = h('ol', { class: 'laps' }), controls = h('div', { class: 'row gap center' });
  let raf = 0, alive = true;
  const frame = () => { if (!alive) return; disp.textContent = fmtDuration(elapsed(), { ms: true }); raf = requestAnimationFrame(frame); };
  const draw = () => {
    clear(controls); clear(laps);
    controls.append(sw.state === 'running' ? h('button', { class: 'btn', onclick: async () => { await pause(); draw(); } }, icon('pause', 18), t('pause')) : h('button', { class: 'btn primary', onclick: async () => { await start(); draw(); } }, icon('play', 18), sw.state === 'paused' ? t('resume') : t('start')),
      h('button', { class: 'btn', disabled: sw.state !== 'running', onclick: async () => { await lap(); draw(); } }, icon('flag', 18), t('lap')),
      h('button', { class: 'btn', disabled: sw.state === 'idle', onclick: async () => { await reset(); draw(); } }, icon('reset', 18), t('reset')));
    const splits = sw.laps.map((l) => l.splitMs), best = Math.min(...splits), worst = Math.max(...splits);
    for (const l of [...sw.laps].reverse()) laps.append(h('li', { class: sw.laps.length > 1 && l.splitMs === best ? 'best' : sw.laps.length > 1 && l.splitMs === worst ? 'worst' : '' }, h('span', null, `${t('lap')} ${l.n}`), h('span', { class: 'mono' }, fmtDuration(l.splitMs, { ms: true })), h('span', { class: 'mono muted' }, fmtDuration(l.totalMs, { ms: true }))));
    if (!sw.laps.length) laps.append(h('li', { class: 'muted' }, t('no_laps')));
  };
  draw(); frame();
  root.append(h('div', { class: 'card glass center-col' }, disp, controls), h('div', { class: 'card glass' }, h('h3', null, t('laps')), laps));
  return () => { alive = false; cancelAnimationFrame(raf); };
}
