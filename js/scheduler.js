// Central notification scheduler (DOM-free core). The ONLY module that decides when notifications fire.
// Every event: {key, category, fireAt, cls, payload}. cls: 'mandatory' (prayer, follow-up, alarms, timers) | 'reminder' (adhkar, quran, fasting) | 'content'.
import * as db from './database.js';
import * as settings from './settings.js';
import { emit } from './events.js';
import { dateKey as keyOf, addDays, timeAt, minutesOfDay, parseKey } from './tz.js';
import { getDay, FARD } from './prayer-times.js';
import { fastingInfo } from './fasting.js';
import { reminderTimes } from './adhkar.js';
import { parseHM, randInt } from './utils.js';
export const LATE_MS = 120000;        // later than this => "missed" (silent list), not a loud alert
export const MISSED_WINDOW = 3600000; // missed events older than this are dropped
let events = [], dynamic = [], state = { fired: {}, acks: {}, nextContentAt: 0, lastKind: 'islamic', missed: [] };
let leader = true, quranDone = false, focusActive = false, started = false, saveTimer = null;
export const getState = () => state;
export const setQuranDone = (v) => { quranDone = v; };
export const setFocusActive = (v) => { focusActive = v; };
export const isLeader = () => leader;
export const _setLeader = (v) => { leader = v; };
export const getEvents = () => [...events, ...dynamic];

export function inQuiet(ms, S = settings.get) {
  if (!S('notify.quietOn')) return false;
  const a = parseHM(S('notify.quietFrom')), b = parseHM(S('notify.quietTo')), m = minutesOfDay(ms);
  if (a == null || b == null || a === b) return false;
  return a < b ? m >= a && m < b : m >= a || m < b;
}
/** Pure: builds the day's scheduled events from inputs. Exported for testing. */
export function buildDayEvents({ key, day, alarms = [], S, fastFn = fastingInfo, tzTime = timeAt }) {
  const out = []; if (!day) return out;
  const push = (k, category, fireAt, cls, payload = {}) => out.push({ key: `${k}:${key}`, category, fireAt, cls, payload: { ...payload, dateKey: key } });
  if (S('prayer.reminders')) {
    const list = [...FARD, ...(S('prayer.sunriseReminder') ? ['sunrise'] : [])];
    for (const p of list) {
      if (p !== 'sunrise' && !S(`prayer.${p}.on`)) continue;
      const at = day.times[p] + (S(`prayer.${p}.offset`) || 0) * 60000;
      push(`prayer:${p}`, p === 'sunrise' ? 'sunrise' : 'prayer', at, p === 'sunrise' ? 'reminder' : 'mandatory', { prayer: p });
      if (p !== 'sunrise' && S('prayer.followUp')) push(`followup:${p}`, 'followup', at + S('prayer.followUpMin') * 60000, 'mandatory', { prayer: p, of: `prayer:${p}:${key}` });
    }
  }
  const ad = reminderTimes(day);
  if (S('adhkar.morning.on')) push('adhkar:morning', 'adhkar', ad.morning, 'reminder', { period: 'morning' });
  if (S('adhkar.evening.on')) push('adhkar:evening', 'adhkar', ad.evening, 'reminder', { period: 'evening' });
  if (S('quran.reminder.on')) push('quran', 'quran', tzTime(key, S('quran.reminder.time')), 'reminder');
  if (S('fasting.on')) {
    const tomorrow = fastFn(addDays(key, 1)), today = fastFn(key);
    if (S('fasting.eveBefore') && tomorrow.recommended) push('fasting:eve', 'fasting', tzTime(key, S('fasting.eveTime')), 'reminder', { reasons: tomorrow.reasons, when: 'tomorrow' });
    if (S('fasting.beforeFajr') && today.recommended) push('fasting:fajr', 'fasting', day.times.fajr - S('fasting.beforeFajrMin') * 60000, 'reminder', { reasons: today.reasons, when: 'today' });
  }
  const wd = new Date(Date.UTC(...Object.values(parseKey(key)).map((v, i) => (i === 1 ? v - 1 : v)))).getUTCDay();
  for (const a of alarms) {
    if (!a.enabled) continue;
    const rep = a.repeatDays || [];
    if ((rep.length && rep.includes(wd)) || (!rep.length && a.date === key)) push(`alarm:${a.id}`, 'alarm', tzTime(key, a.time), 'mandatory', { alarmId: a.id, name: a.name, sound: a.sound, snoozeMin: a.snoozeMin });
  }
  return out;
}
export async function rebuild(now = Date.now()) {
  const key = keyOf(now), alarms = await db.getAll('alarms'), S = settings.get;
  events = [];
  for (const k of [addDays(key, -1), key, addDays(key, 1)]) events.push(...buildDayEvents({ key: k, day: getDay(k), alarms, S }));
  events.sort((a, b) => a.fireAt - b.fireAt);
  emit('scheduler:rebuilt', events.length);
}
// ---- persistence ----
async function load() { const r = await db.get('schedulerState', 'state'); if (r) state = { fired: r.fired || {}, acks: r.acks || {}, nextContentAt: r.nextContentAt || 0, lastKind: r.lastKind || 'islamic', missed: r.missed || [] }; const d = await db.get('schedulerState', 'dynamic'); dynamic = d?.list || []; }
function persist() { clearTimeout(saveTimer); saveTimer = setTimeout(async () => { try { await db.put('schedulerState', { key: 'state', ...state }); await db.put('schedulerState', { key: 'dynamic', list: dynamic }); } catch (e) { console.warn(e); } }, 150); }
export async function flush() { clearTimeout(saveTimer); await db.put('schedulerState', { key: 'state', ...state }); await db.put('schedulerState', { key: 'dynamic', list: dynamic }); }
function prune(now) { const cut = now - 3 * 86400000; for (const k of Object.keys(state.fired)) if (state.fired[k] < cut) delete state.fired[k]; for (const k of Object.keys(state.acks)) if (state.acks[k] < cut) delete state.acks[k]; state.missed = state.missed.filter((m) => m.fireAt > cut); }
// ---- dynamic (timers, pomodoro, snooze) ----
export function addDynamic(ev) { dynamic = dynamic.filter((e) => e.key !== ev.key); delete state.fired[ev.key]; dynamic.push({ cls: 'mandatory', payload: {}, ...ev }); persist(); }
export function cancelDynamic(key) { dynamic = dynamic.filter((e) => e.key !== key); persist(); }
export function ack(key, now = Date.now()) { state.acks[key] = now; state.missed = state.missed.filter((m) => m.key !== key); persist(); emit('scheduler:acked', key); }
export const isAcked = (key) => !!state.acks[key];
export function clearMissed() { state.missed = []; persist(); }
function suppressed(ev, now) {
  if (ev.cls === 'content' || ev.cls === 'reminder') {
    if (ev.cls === 'content' && inQuiet(now)) return 'quiet';
    if (ev.cls === 'reminder' && settings.get('notify.quietReminders') && inQuiet(now)) return 'quiet';
    if (focusActive && settings.get('study.focusSuppressOptional')) return 'focus';
  }
  if (ev.category === 'prayer' && focusActive && settings.get('study.focusSuppressPrayer')) return 'focus-explicit'; // only when the user explicitly opted in
  return null;
}
/** Process due events. Returns list of {type:'fire'|'missed'|'skip', ev}. Exported for tests via explicit `now`. */
export function tick(now = Date.now(), { silent = false } = {}) {
  const res = [];
  if (!leader) return res;
  const due = [...events, ...dynamic].filter((e) => e.fireAt <= now && !state.fired[e.key]).sort((a, b) => a.fireAt - b.fireAt);
  const mand = due.filter((e) => e.cls === 'mandatory'), rest = due.filter((e) => e.cls !== 'mandatory'); // mandatory first: optional work can never delay it
  for (const ev of [...mand, ...rest]) {
    state.fired[ev.key] = now; // mark first => no duplicates even if delivery throws
    const late = now - ev.fireAt;
    if (ev.category === 'followup' && (isAcked(ev.payload.of) || state.fired[ev.payload.of] === undefined && false)) { res.push({ type: 'skip', ev, why: 'acked' }); continue; }
    if (ev.category === 'quran' && quranDone) { res.push({ type: 'skip', ev, why: 'done' }); continue; }
    if (late > MISSED_WINDOW) { res.push({ type: 'skip', ev, why: 'expired' }); continue; }
    if (late > LATE_MS) {
      if (ev.cls === 'mandatory' || ev.category === 'adhkar') { if (!state.missed.some((m) => m.key === ev.key)) state.missed.push({ key: ev.key, category: ev.category, fireAt: ev.fireAt, payload: ev.payload }); emit('scheduler:missed', ev); res.push({ type: 'missed', ev }); }
      else res.push({ type: 'skip', ev, why: 'late' });
      continue;
    }
    const why = suppressed(ev, now);
    if (why) { res.push({ type: 'skip', ev, why }); continue; }
    if (!silent) emit('notify:fire', ev);
    res.push({ type: 'fire', ev });
  }
  const c = contentTick(now); if (c) res.push(c);
  if (res.length) persist();
  return res;
}
// ---- random content stream (motivational / Islamic), 5-15 min random gaps, alternating ----
export function nextGap(rnd = Math.random) {
  let a = settings.get('notify.minMin'), b = settings.get('notify.maxMin'); if (a > b) [a, b] = [b, a];
  return Math.round((a + rnd() * (b - a)) * 60000);
}
function contentTick(now) {
  if (!state.nextContentAt) { state.nextContentAt = now + nextGap(); return null; }
  if (now < state.nextContentAt) return null;
  const late = now - state.nextContentAt;
  state.nextContentAt = now + nextGap();
  if (late > LATE_MS * 5) return null; // after sleep: do not burst, just reschedule
  const enabled = { motivational: settings.get('notify.motivational'), islamic: settings.get('notify.islamic') };
  const first = state.lastKind === 'islamic' ? 'motivational' : 'islamic', second = first === 'islamic' ? 'motivational' : 'islamic';
  const kind = enabled[first] ? first : enabled[second] ? second : null;
  if (!kind) return null;
  const ev = { key: `content:${now}`, category: kind, cls: 'content', fireAt: now, payload: {} };
  const why = suppressed(ev, now);
  if (why) return { type: 'skip', ev, why };
  state.lastKind = kind;
  emit('notify:fire', ev);
  return { type: 'fire', ev };
}
// ---- lifecycle ----
let lastKey = null;
export async function init() {
  if (started) return; started = true;
  await load(); prune(Date.now());
  try { // single "leader" tab fires events; other tabs stay passive (prevents duplicate alerts across tabs)
    if (navigator.locks) { leader = false; navigator.locks.request('studybud-scheduler', () => { leader = true; emit('scheduler:leader'); return new Promise(() => {}); }); }
  } catch { leader = true; }
  await rebuild(); lastKey = keyOf();
}
export async function onTick(now) {
  const k = keyOf(now);
  if (k !== lastKey) { lastKey = k; prune(now); await rebuild(now); }
  return tick(now);
}
/** Stable keys of settings that affect the schedule (used to know when to rebuild). */
export const SCHEDULE_KEYS = /^(prayer\.|adhkar\.|quran\.reminder|fasting\.|general\.timezone|location\.)/;
export function _reset() { events = []; dynamic = []; state = { fired: {}, acks: {}, nextContentAt: 0, lastKind: 'islamic', missed: [] }; leader = true; quranDone = false; focusActive = false; started = false; }
export function _inject(evs) { events = evs; }
