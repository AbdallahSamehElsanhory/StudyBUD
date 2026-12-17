// Settings: validated against a defaults schema, persisted in IndexedDB, theme+lang mirrored to localStorage.
import * as db from './database.js';
import { emit } from './events.js';
import { ls } from './storage.js';
import { setZone } from './tz.js';
const R = (min, max, d) => ({ type: 'number', min, max, def: d });
const B = (d) => ({ type: 'bool', def: d });
const E = (list, d) => ({ type: 'enum', list, def: d });
const S = (d, max = 80) => ({ type: 'string', max, def: d });
const HM = (d) => ({ type: 'hm', def: d });
export const SCHEMA = {
  'general.language': E(['ar', 'en'], 'ar'),
  'general.addressing': E(['male', 'female'], 'male'),
  'general.theme': E(['auto', 'light', 'dark'], 'auto'),
  'general.timeFormat': E(['12', '24'], '12'),
  'general.dateFormat': E(['long', 'short', 'iso'], 'long'),
  'general.timezone': S('Africa/Cairo', 60),
  'general.soundEnabled': B(true),
  'general.volume': R(0, 1, 0.7),
  'location.name': S('Alexandria, Egypt', 80),
  'location.lat': R(-90, 90, 31.2001),
  'location.lng': R(-180, 180, 29.9187),
  'clock.seconds': B(true),
  'clock.style': E(['light', 'bold'], 'light'),
  'clock.showWeather': B(true),
  'prayer.provider': E(['aladhan', 'local'], 'aladhan'),
  'prayer.method': R(0, 23, 5),            // 5 = Egyptian General Authority of Survey
  'prayer.school': E(['0', '1'], '0'),      // 0 = Shafi'i/standard, 1 = Hanafi
  'prayer.hijriAdjust': R(-3, 3, 0),
  'prayer.hijriRollover': E(['midnight', 'maghrib'], 'midnight'),
  'prayer.refreshHours': R(1, 168, 24),
  'prayer.reminders': B(true),
  'prayer.followUp': B(true),
  'prayer.followUpMin': R(1, 30, 5),
  'prayer.chimeLoop': B(false),
  'prayer.sunriseReminder': B(false),
  'prayer.fajr.on': B(true), 'prayer.dhuhr.on': B(true), 'prayer.asr.on': B(true), 'prayer.maghrib.on': B(true), 'prayer.isha.on': B(true),
  'prayer.fajr.offset': R(-60, 60, 0), 'prayer.sunrise.offset': R(-60, 60, 0), 'prayer.dhuhr.offset': R(-60, 60, 0),
  'prayer.asr.offset': R(-60, 60, 0), 'prayer.maghrib.offset': R(-60, 60, 0), 'prayer.isha.offset': R(-60, 60, 0),
  'prayer.fajr.manual': R(-30, 30, 0), 'prayer.sunrise.manual': R(-30, 30, 0), 'prayer.dhuhr.manual': R(-30, 30, 0),
  'prayer.asr.manual': R(-30, 30, 0), 'prayer.maghrib.manual': R(-30, 30, 0), 'prayer.isha.manual': R(-30, 30, 0),
  'adhkar.morning.on': B(true), 'adhkar.morning.afterFajrMin': R(0, 240, 30),
  'adhkar.evening.on': B(true), 'adhkar.evening.beforeMaghribMin': R(0, 240, 60),
  'quran.reminder.on': B(true), 'quran.reminder.time': HM('13:00'), 'quran.targetPages': R(1, 604, 5),
  'fasting.on': B(true), 'fasting.eveBefore': B(true), 'fasting.eveTime': HM('21:00'), 'fasting.beforeFajr': B(false), 'fasting.beforeFajrMin': R(10, 120, 45),
  'fasting.monday': B(true), 'fasting.thursday': B(true), 'fasting.whiteDays': B(true),
  'weather.on': B(true), 'weather.units': E(['c', 'f'], 'c'), 'weather.refreshMin': R(15, 360, 60),
  'notify.motivational': B(true), 'notify.islamic': B(true), 'notify.minMin': R(1, 60, 5), 'notify.maxMin': R(1, 120, 15),
  'notify.quietOn': B(false), 'notify.quietFrom': HM('23:00'), 'notify.quietTo': HM('06:00'),
  'notify.quietReminders': B(true), 'notify.durationSec': R(3, 30, 8), 'notify.os': B(true),
  'study.focusMin': R(1, 180, 25), 'study.breakMin': R(1, 60, 5), 'study.longBreakMin': R(1, 90, 15), 'study.sessionsBeforeLong': R(2, 8, 4),
  'study.autoStartNext': B(false), 'study.focusSuppressOptional': B(true), 'study.focusSuppressPrayer': B(false), 'study.dailyGoalMin': R(10, 960, 120),
  'hardware.note': S('', 200),
};
export function validate(key, val) {
  const s = SCHEMA[key]; if (!s) return { ok: false };
  switch (s.type) {
    case 'bool': return { ok: typeof val === 'boolean', value: val };
    case 'number': { const n = Number(val); return Number.isFinite(n) && n >= s.min && n <= s.max ? { ok: true, value: n } : { ok: false }; }
    case 'enum': return s.list.includes(String(val)) ? { ok: true, value: String(val) } : { ok: false };
    case 'string': { const v = String(val ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, s.max); return { ok: true, value: v }; }
    case 'hm': return /^([01]\d|2[0-3]):[0-5]\d$/.test(val) ? { ok: true, value: val } : { ok: false };
  }
  return { ok: false };
}
const cache = {};
export const defaults = () => Object.fromEntries(Object.entries(SCHEMA).map(([k, v]) => [k, v.def]));
export async function load() {
  Object.assign(cache, defaults());
  const rows = await db.getAll('settings');
  for (const r of rows) { const v = validate(r.key, r.value); if (v.ok) cache[r.key] = v.value; } // invalid stored values fall back to default
  setZone(cache['general.timezone']);
  mirror();
}
export const get = (k) => cache[k];
export async function set(key, val) {
  const v = validate(key, val);
  if (!v.ok) throw new Error(`Invalid value for ${key}`);
  cache[key] = v.value;
  await db.put('settings', { key, value: v.value });
  if (key === 'general.timezone') setZone(v.value);
  mirror();
  emit('settings:changed', { key, value: v.value });
}
export async function setMany(obj) { for (const [k, v] of Object.entries(obj)) await set(k, v); }
export async function resetAll() { await db.clearStore('settings'); await load(); emit('settings:changed', { key: '*' }); }
function mirror() { ls.set('theme', cache['general.theme']); ls.set('lang', cache['general.language']); ls.set('addr', cache['general.addressing']); }
export const all = () => ({ ...cache });
