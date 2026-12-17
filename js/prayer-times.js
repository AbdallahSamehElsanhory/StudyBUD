// Prayer-times service. Providers are interchangeable adapters: {id, fetchMonth(opts) -> [{date, times:{fajr:'HH:MM',...}, hijri?}]}.
import * as db from './database.js';
import * as settings from './settings.js';
import { emit } from './events.js';
import { dateKey as keyOf, timeAt, addDays, startOfDay, parseKey, getZone, daysInMonth } from './tz.js';
import { calcDay } from './local-calc.js';
import { pad } from './utils.js';
import { fetchJSON } from './net.js';
export const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const FARD = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const METHODS = { 5: 'Egyptian General Authority of Survey', 3: 'Muslim World League', 2: 'ISNA (North America)', 1: 'University of Islamic Sciences, Karachi', 4: 'Umm al-Qura, Makkah', 9: 'Kuwait', 10: 'Qatar', 11: 'Singapore', 13: 'Diyanet, Turkey', 12: 'UOIF, France', 8: 'Gulf Region', 7: 'Tehran' };
const providers = new Map();
export function registerProvider(p) { providers.set(p.id, p); }
const hm = (s) => { const m = /(\d{1,2}):(\d{2})/.exec(String(s)); return m ? `${pad(+m[1])}:${m[2]}` : null; };
registerProvider({
  id: 'aladhan',
  async fetchMonth({ lat, lng, method, school, zone, year, month, adjust }) {
    const u = `https://api.aladhan.com/v1/calendar/${year}/${month}?latitude=${lat}&longitude=${lng}&method=${method}&school=${school}&timezonestring=${encodeURIComponent(zone)}&adjustment=${adjust}`;
    const j = await fetchJSON(u);
    if (!j || j.code !== 200 || !Array.isArray(j.data)) throw new Error('Bad response');
    return j.data.map((d) => {
      const g = /(\d{2})-(\d{2})-(\d{4})/.exec(d.date?.gregorian?.date || '');
      if (!g) throw new Error('Bad date');
      const T = d.timings || {};
      return { date: `${g[3]}-${g[2]}-${g[1]}`, times: { fajr: hm(T.Fajr), sunrise: hm(T.Sunrise), dhuhr: hm(T.Dhuhr), asr: hm(T.Asr), maghrib: hm(T.Maghrib), isha: hm(T.Isha) },
        hijri: d.date.hijri ? { d: +d.date.hijri.day, m: d.date.hijri.month?.number, y: +d.date.hijri.year } : null };
    });
  },
});
registerProvider({
  id: 'local',
  async fetchMonth({ lat, lng, method, school, zone, year, month }) {
    const out = [];
    for (let d = 1; d <= daysInMonth(year, month); d++) {
      const key = `${year}-${pad(month)}-${pad(d)}`, t = calcDay(key, { lat, lng, method, school: +school, zone }), times = {};
      for (const k of PRAYERS) { const p = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t[k]); times[k] = p; }
      out.push({ date: key, times, hijri: null });
    }
    return out;
  },
});
function validMonth(rows) {
  return rows.length >= 28 && rows.every((r) => {
    const v = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((k) => r.times[k]);
    if (v.some((x) => !x)) return false;
    return v.every((x, i) => i === 0 || x > v[i - 1]);
  });
}
const opts = (year, month) => ({ lat: settings.get('location.lat'), lng: settings.get('location.lng'), method: settings.get('prayer.method'), school: settings.get('prayer.school'), zone: getZone(), adjust: settings.get('prayer.hijriAdjust'), year, month });
const cacheKey = (pid, o) => [pid, o.lat.toFixed(3), o.lng.toFixed(3), o.method, o.school, o.zone, o.adjust, `${o.year}-${pad(o.month)}`].join('|');
let state = { source: null, approx: false, error: null, fetchedAt: 0 };
export const status = () => ({ ...state });
const monthRows = new Map(); // 'YYYY-MM' -> rows (in memory for the current settings)
export function invalidate() { monthRows.clear(); }
/** Ensure a month is loaded: fresh cache -> network -> stale cache -> local calculation. */
export async function ensureMonth(year, month, { force = false } = {}) {
  const mk = `${year}-${pad(month)}`;
  if (!force && monthRows.has(mk)) return monthRows.get(mk);
  const o = opts(year, month), pid = settings.get('prayer.provider'), ck = cacheKey(pid, o);
  const cached = await db.get('prayerCache', ck);
  const maxAge = settings.get('prayer.refreshHours') * 3600e3;
  const fresh = cached && Date.now() - cached.fetchedAt < (cached.approx ? 3600e3 : maxAge);
  if (cached && fresh && !force) { monthRows.set(mk, cached.rows); state = { source: cached.provider, approx: !!cached.approx, error: null, fetchedAt: cached.fetchedAt }; return cached.rows; }
  let rows = null, usedProvider = pid, err = null;
  try {
    rows = await providers.get(pid).fetchMonth(o);
    if (!validMonth(rows)) throw new Error('Invalid data from provider');
  } catch (e) { err = e; rows = null; }
  if (rows) {
    await db.put('prayerCache', { cacheKey: ck, provider: pid, rows, fetchedAt: Date.now(), approx: pid === 'local' });
    state = { source: pid, approx: pid === 'local', error: null, fetchedAt: Date.now() };
  } else if (cached) { rows = cached.rows; state = { source: cached.provider, approx: !!cached.approx, error: String(err?.message || err), fetchedAt: cached.fetchedAt, stale: true }; }
  else {
    rows = await providers.get('local').fetchMonth(o); usedProvider = 'local';
    await db.put('prayerCache', { cacheKey: ck, provider: 'local', rows, fetchedAt: Date.now(), approx: true });
    state = { source: 'local', approx: true, error: String(err?.message || err), fetchedAt: Date.now() };
  }
  monthRows.set(mk, rows);
  emit('prayer:updated', state);
  return rows;
}
/** Day times as epoch ms with manual corrections applied (synchronous: month must be loaded). */
export function getDay(key) {
  const { y, mo } = parseKey(key), rows = monthRows.get(`${y}-${pad(mo)}`);
  const row = rows?.find((r) => r.date === key);
  if (!row) return null;
  const times = {};
  for (const k of PRAYERS) times[k] = timeAt(key, row.times[k]) + (settings.get(`prayer.${k}.manual`) || 0) * 60000;
  return { key, times, providerHijri: row.hijri };
}
export async function loadAround(key = keyOf()) {
  const { y, mo, d } = parseKey(key);
  await ensureMonth(y, mo);
  if (d >= daysInMonth(y, mo) - 2) { const n = mo === 12 ? [y + 1, 1] : [y, mo + 1]; await ensureMonth(n[0], n[1]).catch(() => {}); }
  if (d <= 1) { const p = mo === 1 ? [y - 1, 12] : [y, mo - 1]; await ensureMonth(p[0], p[1]).catch(() => {}); }
}
/** Sequence of obligatory prayer instants across yesterday..tomorrow, for status calculations. */
function seq(key) {
  const list = [];
  for (const k of [addDays(key, -1), key, addDays(key, 1)]) { const d = getDay(k); if (!d) continue; for (const p of PRAYERS) list.push({ name: p, at: d.times[p], key: k }); }
  return list.sort((a, b) => a.at - b.at);
}
/** Pure status computation (exported for tests): current/next prayer, countdown and progress. */
export function computeStatus(list, now) {
  const fard = list.filter((x) => x.name !== 'sunrise');
  const next = fard.find((x) => x.at > now) || null;
  const prev = [...fard].reverse().find((x) => x.at <= now) || null;
  const sunriseAfter = list.find((x) => x.name === 'sunrise' && x.at > now);
  let current = null, endsAt = null;
  if (prev) {
    const sr = list.find((x) => x.name === 'sunrise' && x.at > prev.at);
    endsAt = prev.name === 'fajr' ? (sr ? sr.at : null) : next ? next.at : null;
    if (prev.name === 'fajr' && endsAt && now >= endsAt) { current = null; } else current = prev.name;
  }
  const progress = prev && next ? Math.min(1, Math.max(0, (now - prev.at) / (next.at - prev.at))) : 0;
  return { current, currentSince: prev?.at ?? null, endsAt, next: next?.name ?? null, nextAt: next?.at ?? null, prevAt: prev?.at ?? null, remaining: next ? next.at - now : null, progress, sunriseAt: sunriseAfter?.at ?? null, inDuhaGap: !!prev && prev.name === 'fajr' && endsAt && now >= endsAt };
}
export function getStatus(now = Date.now()) { return computeStatus(seq(keyOf(now)), now); }
/** Re-fetch on schedule. */
let timer = null;
export function startAutoRefresh() {
  clearInterval(timer);
  timer = setInterval(() => loadAround(keyOf()).catch(() => {}), 30 * 60 * 1000);
}
