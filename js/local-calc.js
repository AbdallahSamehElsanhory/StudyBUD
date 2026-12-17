// Offline astronomical prayer-time calculation (same algorithm family as PrayTimes.org).
// Used ONLY as a fallback when no provider data is available; always labelled "approximate" in the UI.
import { zonedTime, tzOffsetMin, parseKey, getZone } from './tz.js';
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const sin = (d) => Math.sin(d * D2R), cos = (d) => Math.cos(d * D2R), tan = (d) => Math.tan(d * D2R);
const asin = (x) => R2D * Math.asin(x), acos = (x) => R2D * Math.acos(x), atan2 = (y, x) => R2D * Math.atan2(y, x), acot = (x) => R2D * Math.atan(1 / x);
const fixA = (a) => ((a % 360) + 360) % 360, fixH = (h) => ((h % 24) + 24) % 24;
// method id (AlAdhan numbering) -> [fajrAngle, ishaAngle | {min after maghrib}]
export const LOCAL_METHODS = {
  1: [18, 18], 2: [15, 15], 3: [18, 17], 4: [18.5, { min: 90 }], 5: [19.5, 17.5], 7: [16, 14], 8: [19.5, { min: 90 }],
  9: [18, { min: 90 }], 10: [18, { min: 90 }], 11: [20, 18], 12: [12, 12], 13: [18, 17], 14: [16, 15],
};
function julian(y, m, d) { if (m <= 2) { y -= 1; m += 12; } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4); return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5; }
function sunPos(jd) {
  const D = jd - 2451545.0, g = fixA(357.529 + 0.98560028 * D), q = fixA(280.459 + 0.98564736 * D);
  const L = fixA(q + 1.915 * sin(g) + 0.02 * sin(2 * g)), e = 23.439 - 0.00000036 * D;
  const RA = fixH(atan2(cos(e) * sin(L), cos(L)) / 15);
  return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - RA };
}
/** Returns {fajr,sunrise,dhuhr,asr,maghrib,isha} as epoch ms for the date key in the given zone. */
export function calcDay(key, { lat, lng, method = 5, school = 0, zone = getZone(), elevation = 0 }) {
  const { y, mo, d } = parseKey(key);
  const [fa, ia] = LOCAL_METHODS[method] || LOCAL_METHODS[5];
  const noonMs = zonedTime(y, mo, d, 12, 0, 0, zone), tzh = tzOffsetMin(noonMs, zone) / 60;
  const jd = julian(y, mo, d) - lng / (15 * 24);
  const mid = (t) => fixH(12 - sunPos(jd + t).eqt);
  const ang = (a, t, ccw) => { const dec = sunPos(jd + t).decl, v = (-sin(a) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec)); return (1 / 15) * acos(Math.max(-1, Math.min(1, v))) * (ccw ? -1 : 1); };
  const asrT = (t) => { const dec = sunPos(jd + t).decl; const A = acot(school + 1 + tan(Math.abs(lat - dec))); return (1 / 15) * acos((sin(A) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec))); };
  const horizon = 0.833 + 0.0347 * Math.sqrt(Math.max(0, elevation));
  let T = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
  for (let it = 0; it < 2; it++) {
    const t = (x) => x / 24;
    const dh = mid(t(T.dhuhr));
    T = {
      fajr: dh + ang(fa, t(T.fajr), true), sunrise: dh + ang(horizon, t(T.sunrise), true), dhuhr: dh,
      asr: dh + asrT(t(T.asr)), maghrib: dh + ang(horizon, t(T.maghrib), false),
      isha: 0,
    };
    T.isha = typeof ia === 'object' ? T.maghrib + ia.min / 60 : dh + ang(ia, t(18), false);
  }
  // Instants are computed from UTC midnight and the offset at local noon, so they stay correct on DST-change days
  // (local midnight does not exist on Egypt's spring-forward day).
  const adj = tzh - lng / 15, utc0 = Date.UTC(y, mo - 1, d), out = {};
  for (const k of Object.keys(T)) { const h = T[k] + adj; out[k] = utc0 + (Math.round(h * 60) - Math.round(tzh * 60) + (k === 'dhuhr' ? 1 : 0)) * 60000; }
  return out; // dhuhr +1 min: common safety margin after zenith
}
