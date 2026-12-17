// Time-zone layer: all wall-clock logic goes through here. Epoch ms everywhere else.
// Uses Intl, so Egypt's DST (reinstated 2023) is handled by the tz database, not hard-coded offsets.
import { pad } from './utils.js';
let ZONE = 'Africa/Cairo';
const fmtCache = new Map();
export function setZone(z) { ZONE = z && z !== 'device' ? z : undefined; }
export function getZone() { return ZONE || Intl.DateTimeFormat().resolvedOptions().timeZone; }
export function isValidZone(z) { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } }
function dtf(zone) {
  const k = zone || 'device';
  if (!fmtCache.has(k)) fmtCache.set(k, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' }));
  return fmtCache.get(k);
}
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export function parts(ms, zone = ZONE) {
  const o = {};
  for (const p of dtf(zone).formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd: WD[o.weekday] };
}
export function dateKey(ms = Date.now(), zone = ZONE) { const p = parts(ms, zone); return `${p.y}-${pad(p.mo)}-${pad(p.d)}`; }
export function parseKey(k) { const [y, mo, d] = k.split('-').map(Number); return { y, mo, d }; }
/** Epoch ms for a wall-clock time in the zone (handles DST by iterating on the offset). */
export function zonedTime(y, mo, d, h = 0, mi = 0, s = 0, zone = ZONE) {
  let guess = Date.UTC(y, mo - 1, d, h, mi, s);
  for (let i = 0; i < 3; i++) {
    const p = parts(guess, zone);
    const asUTC = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
    const diff = Date.UTC(y, mo - 1, d, h, mi, s) - asUTC;
    if (!diff) break;
    guess += diff;
  }
  return guess;
}
export const startOfDay = (key, zone = ZONE) => { const { y, mo, d } = parseKey(key); return zonedTime(y, mo, d, 0, 0, 0, zone); };
export function addDays(key, n) { const { y, mo, d } = parseKey(key); const t = new Date(Date.UTC(y, mo - 1, d + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; }
export function weekdayOf(key) { const { y, mo, d } = parseKey(key); return new Date(Date.UTC(y, mo - 1, d)).getUTCDay(); }
export function daysInMonth(y, mo) { return new Date(Date.UTC(y, mo, 0)).getUTCDate(); }
export function minutesOfDay(ms, zone = ZONE) { const p = parts(ms, zone); return p.h * 60 + p.mi; }
export function timeAt(key, hm, zone = ZONE) { const { y, mo, d } = parseKey(key); const [hh, mm] = hm.split(':').map(Number); return zonedTime(y, mo, d, hh, mm, 0, zone); }
export function tzOffsetMin(ms, zone = ZONE) { const p = parts(ms, zone); return Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000) / 60000); }
