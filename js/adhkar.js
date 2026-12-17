// Adhkar: scheduled reminder times (follow the real prayer schedule) + per-item tap counters.
import * as db from './database.js';
import * as settings from './settings.js';
import { dateKey } from './tz.js';
export function reminderTimes(day) {
  if (!day) return null;
  return {
    morning: day.times.fajr + settings.get('adhkar.morning.afterFajrMin') * 60000,
    evening: day.times.maghrib - settings.get('adhkar.evening.beforeMaghribMin') * 60000,
  };
}
export async function getCount(id, key = dateKey()) { return (await db.get('adhkarLog', `${key}:${id}`))?.count || 0; }
export async function bump(id, key = dateKey()) { const c = (await getCount(id, key)) + 1; await db.put('adhkarLog', { id: `${key}:${id}`, dateKey: key, count: c }); return c; }
export async function resetCount(id, key = dateKey()) { await db.del('adhkarLog', `${key}:${id}`); }
