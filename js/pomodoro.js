// Pomodoro / custom focus sessions. Timestamp-based state machine, persisted, records sessions for analytics.
import * as db from './database.js';
import * as settings from './settings.js';
import * as scheduler from './scheduler.js';
import * as sound from './sound.js';
import { emit, on } from './events.js';
import { h, clear, uid, fmtDuration, $, cleanText } from './utils.js';
import { icon } from './icons.js';
import { t } from './translations.js';
import { field, modal, segmented, toast } from './ui.js';
import { dateKey } from './tz.js';
import * as planner from './study-planner.js';
const IDLE = { phase: 'idle', running: false, endAt: null, remainingMs: 0, plannedMs: 0, startedAt: null, cycle: 0, subjectId: '', taskId: '' };
let st = { ...IDLE };
export const get = () => st;
const save = () => db.put('meta', { key: 'pomodoro', ...st }).then(() => emit('pomodoro:changed', st));
export async function load() { const r = await db.get('meta', 'pomodoro'); if (r) { const { key, ...rest } = r; st = { ...IDLE, ...rest }; if (st.running && st.endAt && st.endAt <= Date.now()) await finish(Date.now()); else if (st.running) rearm(); } }
export const isFocusRunning = () => st.running && st.phase === 'focus';
const durationOf = (ph) => (ph === 'focus' ? settings.get('study.focusMin') : ph === 'break' ? settings.get('study.breakMin') : settings.get('study.longBreakMin')) * 60000;
function rearm() { scheduler.addDynamic({ key: `pomo:${st.endAt}`, category: 'pomodoro', fireAt: st.endAt, cls: 'mandatory', payload: { endAt: st.endAt, text: t(st.phase === 'focus' ? 'pomo_focus_done' : 'pomo_break_done') } }); }
async function begin(phase) { st.phase = phase; st.plannedMs = durationOf(phase); st.remainingMs = st.plannedMs; st.running = true; st.startedAt = Date.now(); st.endAt = st.startedAt + st.plannedMs; rearm(); await save(); }
export async function setContext(subjectId, taskId) { st.subjectId = subjectId || ''; st.taskId = taskId || ''; await save(); }
export async function start() {
  sound.unlock();
  if (st.running) return;
  if (st.phase === 'idle') return begin('focus');
  if (st.remainingMs > 0 && st.startedAt && st.plannedMs !== st.remainingMs) { st.running = true; st.endAt = Date.now() + st.remainingMs; rearm(); return save(); } // resume paused
  return begin(st.phase);
}
export async function pause() { if (!st.running) return; scheduler.cancelDynamic(`pomo:${st.endAt}`); st.remainingMs = Math.max(0, st.endAt - Date.now()); st.running = false; st.endAt = null; await save(); }
async function record(focusMs, completed, endedAt = Date.now()) {
  if (focusMs < 30000) return;
  await db.put('sessions', { id: uid(), kind: 'focus', dateKey: dateKey(endedAt - focusMs), subjectId: st.subjectId || null, taskId: st.taskId || null, startedAt: endedAt - focusMs, endedAt, focusMs: Math.round(focusMs), completed });
  emit('sessions:changed');
}
export async function reset() { if (st.endAt) scheduler.cancelDynamic(`pomo:${st.endAt}`); if (st.phase === 'focus' && st.plannedMs) { const done = st.running ? Date.now() - st.startedAt : st.plannedMs - st.remainingMs; await record(done, false); } st = { ...IDLE, subjectId: st.subjectId, taskId: st.taskId }; await save(); }
export async function skip() { if (st.endAt) scheduler.cancelDynamic(`pomo:${st.endAt}`); if (st.phase === 'focus') await record(st.plannedMs - (st.running ? Math.max(0, st.endAt - Date.now()) : st.remainingMs), false); await advance(); }
async function advance() {
  const wasFocus = st.phase === 'focus';
  if (wasFocus) st.cycle++;
  const next = wasFocus ? (st.cycle % settings.get('study.sessionsBeforeLong') === 0 ? 'long' : 'break') : 'focus';
  if (settings.get('study.autoStartNext')) return begin(next);
  st.phase = next; st.running = false; st.endAt = null; st.plannedMs = durationOf(next); st.remainingMs = st.plannedMs; st.startedAt = null; await save();
}
let finishing = false;
async function finish(now) {
  if (finishing || !st.running) return; // both the scheduler event and the tick can report the end: only the first one counts
  finishing = true;
  try { const endAt = st.endAt, wasFocus = st.phase === 'focus', planned = st.plannedMs; st.running = false; st.endAt = null; scheduler.cancelDynamic(`pomo:${endAt}`); if (wasFocus) await record(planned, true, endAt || now); await advance(); }
  finally { finishing = false; }
}
on('notify:fire', (ev) => { if (ev.category === 'pomodoro' && st.running && st.endAt === ev.payload.endAt) finish(Date.now()); });
on('tick', (now) => { if (st.running && st.endAt && st.endAt <= now) finish(now); });
export const remainingMs = (now = Date.now()) => (st.running ? Math.max(0, st.endAt - now) : st.phase === 'idle' ? durationOf('focus') : st.remainingMs);
export async function logManual(minutes, subjectId) { minutes = Math.round(+minutes); if (!(minutes >= 1 && minutes <= 720)) throw new Error('Invalid'); const end = Date.now(); await db.put('sessions', { id: uid(), kind: 'manual', dateKey: dateKey(end), subjectId: subjectId || null, taskId: null, startedAt: end - minutes * 60000, endedAt: end, focusMs: minutes * 60000, completed: true }); emit('sessions:changed'); }
export async function todayStats() { const k = dateKey(); const s = (await db.getByIndex('sessions', 'dateKey', k)); return { focusMs: s.reduce((a, x) => a + x.focusMs, 0), count: s.filter((x) => x.kind === 'focus' && x.completed).length, sessions: s }; }
// ---- view (shared by Study > Pomodoro and Focus mode) ----
export function ring(progress, label, sub) {
  const R = 88, C = 2 * Math.PI * R, NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 200 200'); svg.setAttribute('class', 'ring');
  for (const [cls, off] of [['ring-bg', 0], ['ring-fg', C * (1 - progress)]]) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', 100); c.setAttribute('cy', 100); c.setAttribute('r', R); c.setAttribute('class', cls); c.setAttribute('stroke-dasharray', C); c.setAttribute('stroke-dashoffset', off); c.setAttribute('transform', 'rotate(-90 100 100)'); svg.append(c); }
  return h('div', { class: 'ring-wrap' }, svg, h('div', { class: 'ring-center' }, h('div', { class: 'big-num', 'data-pomo-time': '' }, label), h('div', { class: 'muted', 'data-pomo-phase': '' }, sub)));
}
export function controls(onChange) {
  return h('div', { class: 'row gap center wrap' },
    st.running ? h('button', { class: 'btn', onclick: () => pause() }, icon('pause', 18), t('pause')) : h('button', { class: 'btn primary', onclick: () => start() }, icon('play', 18), st.phase === 'idle' ? t('start_focus') : t('resume')),
    h('button', { class: 'btn', disabled: st.phase === 'idle', onclick: () => skip() }, t('skip')), h('button', { class: 'btn', disabled: st.phase === 'idle', onclick: () => reset() }, icon('reset', 18), t('reset')));
}
export const phaseLabel = () => t('phase_' + st.phase) ;
export function liveUpdater(root) {
  const upd = () => { const r = remainingMs(); const el = $('[data-pomo-time]', root); if (el) el.textContent = fmtDuration(r); const ph = $('[data-pomo-phase]', root); if (ph) ph.textContent = phaseLabel(); const fg = $('.ring-fg', root); if (fg && st.plannedMs) { const C = 2 * Math.PI * 88; fg.setAttribute('stroke-dashoffset', C * (st.phase === 'idle' ? 1 : r / st.plannedMs)); } };
  return on('tick', upd);
}
export async function renderPomodoro(root) {
  const subs = await planner.subjects(), tasks = (await planner.tasks()).filter((x) => x.status !== 'done');
  const body = h('div', { class: 'grid-2' }), stats = h('div', { class: 'card glass' }), hist = h('div', { class: 'card glass' });
  const draw = async () => {
    clear(body);
    const sub = h('select', { onchange: () => setContext(sub.value, tk.value) }, h('option', { value: '' }, t('no_subject')), subs.map((s) => h('option', { value: s.id, selected: s.id === st.subjectId }, s.name)));
    const tk = h('select', { onchange: () => setContext(sub.value, tk.value) }, h('option', { value: '' }, t('no_task')), tasks.map((x) => h('option', { value: x.id, selected: x.id === st.taskId }, x.title)));
    const num = (key, min, max) => h('input', { type: 'number', min, max, value: settings.get(key), onchange: async (e) => { try { await settings.set(key, +e.target.value); } catch { toast(t('invalid_value'), { kind: 'warn' }); e.target.value = settings.get(key); } emit('pomodoro:changed'); } });
    body.append(h('div', { class: 'card glass center-col' }, ring(st.phase === 'idle' ? 0 : remainingMs() / (st.plannedMs || 1), fmtDuration(remainingMs()), phaseLabel()), controls(), h('div', { class: 'muted' }, t('cycle', { n: (st.cycle % settings.get('study.sessionsBeforeLong')) + (st.phase === 'focus' ? 1 : 0), total: settings.get('study.sessionsBeforeLong') }))),
      h('div', { class: 'card glass form' }, h('h3', null, t('session_setup')), field(t('subject'), sub), field(t('task'), tk),
        h('div', { class: 'chips' }, [[25, 5], [50, 10]].map(([f, b]) => h('button', { class: 'chip' + (settings.get('study.focusMin') === f && settings.get('study.breakMin') === b ? ' on' : ''), disabled: st.running, onclick: async () => { await settings.setMany({ 'study.focusMin': f, 'study.breakMin': b }); draw(); } }, `${f}/${b}`))),
        h('div', { class: 'hms' }, field(t('focus_min'), num('study.focusMin', 1, 180)), field(t('break_min'), num('study.breakMin', 1, 60)), field(t('long_break_min'), num('study.longBreakMin', 1, 90))),
        h('label', { class: 'row between' }, h('span', null, t('auto_start_next')), h('input', { type: 'checkbox', role: 'switch', checked: settings.get('study.autoStartNext'), onchange: (e) => settings.set('study.autoStartNext', e.target.checked) })),
        h('button', { class: 'btn', onclick: manual }, icon('plus', 16), t('log_manual'))));
    const ts = await todayStats(); clear(stats); clear(hist);
    stats.append(h('h3', null, t('today')), h('div', { class: 'stat-row' }, h('div', null, h('div', { class: 'big-num sm' }, Math.round(ts.focusMs / 60000)), h('small', null, t('minutes_studied'))), h('div', null, h('div', { class: 'big-num sm' }, ts.count), h('small', null, t('focus_sessions')))));
    hist.append(h('h3', null, t('session_history')), ts.sessions.length ? ts.sessions.sort((a, b) => b.endedAt - a.endedAt).slice(0, 8).map((s) => h('div', { class: 'row between small' }, h('span', null, `${Math.round(s.focusMs / 60000)} ${t('min')} · ${s.kind === 'manual' ? t('manual') : s.completed ? t('completed') : t('partial')}`), h('span', { class: 'muted' }, subs.find((x) => x.id === s.subjectId)?.name || ''))) : h('p', { class: 'muted' }, t('no_sessions')));
  };
  function manual() { const m = h('input', { type: 'number', min: 1, max: 720, value: 30 }), s = h('select', null, h('option', { value: '' }, t('no_subject')), subs.map((x) => h('option', { value: x.id }, x.name))); modal(t('log_manual'), h('div', { class: 'form' }, field(t('minutes'), m), field(t('subject'), s)), [{ label: t('cancel') }, { label: t('save'), primary: true, onClick: async () => { try { await logManual(m.value, s.value); } catch { toast(t('invalid_duration'), { kind: 'warn' }); return false; } } }]); }
  await draw(); root.append(body, h('div', { class: 'grid-2' }, stats, hist));
  const o = [on('pomodoro:changed', draw), on('sessions:changed', draw), liveUpdater(root)];
  return () => o.forEach((f) => f());
}
