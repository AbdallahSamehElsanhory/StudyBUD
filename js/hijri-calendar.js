// Hijri date: Intl islamic-umalqura (offline, deterministic) + user adjustment (+/- days).
import * as settings from './settings.js';
import { addDays, parseKey } from './tz.js';
export const MONTHS_AR = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
export const MONTHS_EN = ['Muharram', 'Safar', "Rabi' al-awwal", "Rabi' al-thani", 'Jumada al-ula', 'Jumada al-akhirah', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qi'dah", 'Dhu al-Hijjah'];
let fmt;
function f() { return (fmt ||= new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })); }
/** Hijri date (daytime convention: the date that applies from midnight until Maghrib). */
export function hijriOf(dateKey, adjust = settings.get('prayer.hijriAdjust') || 0) {
  const key = adjust ? addDays(dateKey, adjust) : dateKey;
  const { y, mo, d } = parseKey(key);
  const o = {}; for (const p of f().formatToParts(new Date(Date.UTC(y, mo - 1, d, 12)))) o[p.type] = p.value;
  return { y: parseInt(o.year, 10), m: parseInt(o.month, 10), d: parseInt(o.day, 10) };
}
export const monthName = (m, lang) => (lang === 'ar' ? MONTHS_AR : MONTHS_EN)[m - 1];
export function formatHijri(hj, lang) { return `${hj.d} ${monthName(hj.m, lang)} ${hj.y}${lang === 'ar' ? ' هـ' : ' AH'}`; }
/** Display date: optionally rolls to the next Hijri day after Maghrib (setting). */
export function hijriNow(dateKey, now, maghribMs) {
  const roll = settings.get('prayer.hijriRollover') === 'maghrib' && maghribMs && now >= maghribMs;
  return hijriOf(roll ? addDays(dateKey, 1) : dateKey);
}
