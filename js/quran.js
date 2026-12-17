// Daily Quran reading tracker + the personal 1 PM reminder text.
import * as db from './database.js';
import * as settings from './settings.js';
import { dateKey, addDays } from './tz.js';
import { emit } from './events.js';
// Personal motivational reminder: NOT a hadith and never attributed to anyone (see content rules).
export const PERSONAL_REMINDER = { ar: 'متنساش ورد القرآن ❤️\nوما زاحم القرآن شيئًا إلا باركه.', en: "Don't forget your Quran portion ❤️\nNothing competes with the Quran except that it brings blessing." };
export async function getDay(key = dateKey()) {
  return (await db.get('quranLog', key)) || { dateKey: key, pages: 0, target: settings.get('quran.targetPages'), completed: false };
}
async function save(rec) { await db.put('quranLog', rec); emit('quran:changed', rec); return rec; }
export async function setPages(n, key = dateKey()) { const r = await getDay(key); r.pages = Math.max(0, Math.min(604, Math.round(n))); r.target = r.target || settings.get('quran.targetPages'); if (r.pages >= r.target) r.completed = true; return save(r); }
export async function addPages(n, key = dateKey()) { const r = await getDay(key); return setPages(r.pages + n, key); }
export async function setCompleted(v, key = dateKey()) { const r = await getDay(key); r.completed = !!v; r.target = r.target || settings.get('quran.targetPages'); return save(r); }
export async function setTarget(n) { await settings.set('quran.targetPages', n); const r = await getDay(); r.target = n; if (r.pages >= n) r.completed = true; return save(r); }
export async function streak(today = dateKey()) {
  const rows = new Map((await db.getAll('quranLog')).map((r) => [r.dateKey, r]));
  let k = rows.get(today)?.completed ? today : addDays(today, -1), n = 0;
  while (rows.get(k)?.completed) { n++; k = addDays(k, -1); }
  return n;
}
export async function lastDays(n = 7, today = dateKey()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) { const k = addDays(today, -i); out.push(await getDay(k)); }
  return out;
}
export const isDoneToday = async () => (await getDay()).completed;
