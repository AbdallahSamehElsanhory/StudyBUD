// Weather service (Open-Meteo, no key). Cached; the app works if it fails.
import * as db from './database.js';
import * as settings from './settings.js';
import { fetchJSON } from './net.js';
import { emit } from './events.js';
import { getZone } from './tz.js';
let current = null;
export const get = () => current;
const key = () => [settings.get('location.lat').toFixed(2), settings.get('location.lng').toFixed(2), settings.get('weather.units')].join('|');
export function parse(j) {
  const c = j?.current; if (!c || typeof c.temperature_2m !== 'number') throw new Error('Bad weather response');
  const d = j.daily || {};
  return { temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, wind: c.wind_speed_10m, code: c.weather_code, isDay: c.is_day,
    daily: (d.time || []).slice(0, 5).map((t, i) => ({ date: t, max: d.temperature_2m_max?.[i], min: d.temperature_2m_min?.[i], code: d.weather_code?.[i] })) };
}
export async function refresh({ force = false } = {}) {
  if (!settings.get('weather.on')) { current = null; return null; }
  const k = key(), cached = await db.get('weatherCache', k), maxAge = settings.get('weather.refreshMin') * 60000;
  if (cached && !force && Date.now() - cached.fetchedAt < maxAge) { current = { ...cached.data, fetchedAt: cached.fetchedAt }; emit('weather:updated', current); return current; }
  const imp = settings.get('weather.units') === 'f';
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${settings.get('location.lat')}&longitude=${settings.get('location.lng')}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=${encodeURIComponent(getZone())}${imp ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : ''}`;
  try {
    const data = parse(await fetchJSON(u, { timeout: 8000, retries: 1 }));
    await db.put('weatherCache', { cacheKey: k, data, fetchedAt: Date.now() });
    current = { ...data, fetchedAt: Date.now() };
  } catch (e) {
    current = cached ? { ...cached.data, fetchedAt: cached.fetchedAt, stale: true } : null;
  }
  emit('weather:updated', current);
  return current;
}
export async function searchLocation(q) {
  const j = await fetchJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`, { timeout: 8000, retries: 1 });
  return (j.results || []).map((r) => ({ name: [r.name, r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lng: r.longitude, tz: r.timezone }));
}
