// Multiple independent timers. Timestamp-based (endAt), so they stay correct across throttled tabs, reloads and sleep.
import * as db from './database.js';
import * as scheduler from './scheduler.js';
import * as sound from './sound.js';
import { emit, on } from './events.js';
import { h, clear, uid, fmtDuration, cleanText, $ } from './utils.js';
import { icon } from './icons.js';
import { t } from './translations.js';
import { field, toast } from './ui.js';
export const PRESETS = [60, 300, 600, 900, 1500, 2700, 3600]; // seconds
let timers = [];
export async function load() { timers = (await db.getAll('timers')).sort((a, b) => a.created - b.created); for (const tm of timers) if (tm.state === 'running' && tm.endAt <= Date.now()) { tm.state = 'done'; await db.put('timers', tm); } }
export const list = () => timers;
const save = (tm) => db.put('timers', tm).then(() => emit('timers:changed'));
export async function create({ label, ms }) {
  ms = Math.round(ms); if (!(ms >= 1000 && ms <= 99 * 3600e3)) throw new Error('Invalid duration');
  const tm = { id: uid(), label: cleanText(label, 40), durationMs: ms, remainingMs: ms, state: 'idle', endAt: null, created: Date.now() };
  timers.push(tm); await save(tm); return tm;
}
export async function start(id) {
  const tm = timers.find((x) => x.id === id); if (!tm || tm.state === 'running') return;
  if (tm.state === 'done') tm.remainingMs = tm.durationMs;
  tm.endAt = Date.now() + tm.remainingMs; tm.state = 'running';
  scheduler.addDynamic({ key: `timer:${tm.id}:${tm.endAt}`, category: 'timer', fireAt: tm.endAt, cls: 'mandatory', payload: { timerId: tm.id, label: tm.label } });
  await save(tm);
}
export async function pause(id) { const tm = timers.find((x) => x.id === id); if (!tm || tm.state !== 'running') return; scheduler.cancelDynamic(`timer:${tm.id}:${tm.endAt}`); tm.remainingMs = Math.max(0, tm.endAt - Date.now()); tm.endAt = null; tm.state = 'paused'; await save(tm); }
export async function reset(id) { const tm = timers.find((x) => x.id === id); if (!tm) return; if (tm.endAt) scheduler.cancelDynamic(`timer:${tm.id}:${tm.endAt}`); tm.remainingMs = tm.durationMs; tm.endAt = null; tm.state = 'idle'; await save(tm); }
export async function remove(id) { await reset(id); timers = timers.filter((x) => x.id !== id); await db.del('timers', id); emit('timers:changed'); }
export const remaining = (tm, now = Date.now()) => (tm.state === 'running' ? Math.max(0, tm.endAt - now) : tm.remainingMs);
on('notify:fire', (ev) => { if (ev.category !== 'timer') return; const tm = timers.find((x) => x.id === ev.payload.timerId); if (tm) { tm.state = 'done'; tm.remainingMs = 0; tm.endAt = null; save(tm); } });
// ---- view ----
export function renderTimers(root) {
  const hh = h('input', { type: 'number', min: 0, max: 99, value: 0, 'aria-label': t('hours') }), mm = h('input', { type: 'number', min: 0, max: 59, value: 5, 'aria-label': t('minutes') }), ss = h('input', { type: 'number', min: 0, max: 59, value: 0, 'aria-label': t('seconds') }), lab = h('input', { type: 'text', maxlength: 40, placeholder: t('timer_label') });
  const add = async (secs) => { try { await create({ label: lab.value, ms: secs * 1000 }); lab.value = ''; } catch { toast(t('invalid_duration'), { kind: 'warn' }); } };
  const form = h('div', { class: 'card glass' },
    h('h3', null, t('new_timer')),
    h('div', { class: 'chips' }, PRESETS.map((s) => h('button', { class: 'chip', onclick: () => add(s) }, s >= 3600 ? `${s / 3600} ${t('h')}` : `${s / 60} ${t('min')}`))),
    h('div', { class: 'hms' }, field(t('hours'), hh), field(t('minutes'), mm), field(t('seconds'), ss)),
    field(t('label'), lab),
    h('button', { class: 'btn primary', onclick: () => add((+hh.value || 0) * 3600 + (+mm.value || 0) * 60 + (+ss.value || 0)) }, icon('plus', 18), t('add_timer')));
  const listEl = h('div', { class: 'timer-list' });
  const draw = () => {
    clear(listEl);
    if (!timers.length) listEl.append(h('p', { class: 'muted' }, t('no_timers')));
    for (const tm of timers) {
      const disp = h('div', { class: 'big-num', 'data-timer': tm.id }, fmtDuration(remaining(tm)));
      listEl.append(h('div', { class: `card glass timer-card ${tm.state}` },
        h('div', { class: 'row between' }, h('strong', null, tm.label || fmtDuration(tm.durationMs)), h('span', { class: 'pill' }, t('timer_' + tm.state))), disp,
        h('div', { class: 'row gap' },
          tm.state === 'running' ? h('button', { class: 'btn', onclick: () => pause(tm.id) }, icon('pause', 18), t('pause')) : h('button', { class: 'btn primary', onclick: () => { sound.unlock(); start(tm.id); } }, icon('play', 18), tm.state === 'paused' ? t('resume') : t('start')),
          h('button', { class: 'btn', onclick: () => reset(tm.id) }, icon('reset', 18), t('reset')),
          h('button', { class: 'icon-btn', 'aria-label': t('delete'), onclick: () => remove(tm.id) }, icon('trash', 18)))));
    }
  };
  draw();
  const offs = [on('timers:changed', draw), on('tick', () => { for (const tm of timers) { if (tm.state !== 'running') continue; if (tm.endAt <= Date.now()) { tm.state = 'done'; tm.remainingMs = 0; save(tm); } const el = $(`[data-timer="${tm.id}"]`, listEl); if (el) el.textContent = fmtDuration(remaining(tm)); } })];
  root.append(h('div', { class: 'grid-2' }, form, listEl));
  return () => offs.forEach((f) => f());
}
