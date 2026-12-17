// Recommended-fasting calculator and log. Rules: Monday, Thursday, White Days (13-15 of each Hijri month).
import * as db from './database.js';
import * as settings from './settings.js';
import { hijriOf } from './hijri-calendar.js';
import { addDays, weekdayOf, parseKey } from './tz.js';
import { pad } from './utils.js';
/** Days on which fasting is not permitted: Eid al-Fitr (1 Shawwal), Eid al-Adha (10 Dhu al-Hijjah) and the Days of Tashreeq (11-13). */
export const isForbidden = (h) => (h.m === 10 && h.d === 1) || (h.m === 12 && h.d >= 10 && h.d <= 13);
export function fastingInfo(dateKey, cfg = null) {
  const c = cfg || { monday: settings.get('fasting.monday'), thursday: settings.get('fasting.thursday'), white: settings.get('fasting.whiteDays') };
  const hj = hijriOf(dateKey), wd = weekdayOf(dateKey), reasons = [];
  const ramadan = hj.m === 9, forbidden = isForbidden(hj);
  if (!ramadan && !forbidden) {
    if (wd === 1 && c.monday) reasons.push('monday');
    if (wd === 4 && c.thursday) reasons.push('thursday');
    if (hj.d >= 13 && hj.d <= 15 && c.white) reasons.push('white' + hj.d);
  }
  return { dateKey, hijri: hj, weekday: wd, reasons, recommended: reasons.length > 0, ramadan, forbidden };
}
export function upcoming(fromKey, n = 14, cfg = null) {
  const out = [];
  for (let i = 0; i < 400 && out.length < n; i++) { const info = fastingInfo(addDays(fromKey, i), cfg); if (info.recommended) out.push(info); }
  return out;
}
export const nextRecommended = (fromKey, cfg) => upcoming(fromKey, 1, cfg)[0] || null;
export const getLog = (key) => db.get('fastingLog', key);
export async function setStatus(key, status) { if (!status) return db.del('fastingLog', key); return db.put('fastingLog', { dateKey: key, status, ts: Date.now() }); }
export async function monthHistory(y, mo) {
  const rows = (await db.getAll('fastingLog')).filter((r) => r.dateKey.startsWith(`${y}-${pad(mo)}`));
  return { done: rows.filter((r) => r.status === 'done').length, missed: rows.filter((r) => r.status === 'missed').length, rows };
}
export async function totals() { const rows = await db.getAll('fastingLog'); return { done: rows.filter((r) => r.status === 'done').length }; }
