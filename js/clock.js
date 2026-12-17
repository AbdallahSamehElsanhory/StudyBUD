// Live clock hero + 24h "day line" (prayers, now). Updates from the shared tick; no per-widget timers.
import * as settings from './settings.js';
import * as prayer from './prayer-times.js';
import * as weather from './weather.js';
import * as hijri from './hijri-calendar.js';
import { on } from './events.js';
import { h, pad, clear } from './utils.js';
import { icon, weatherIcon } from './icons.js';
import { t } from './translations.js';
import { fmtTime, fmtDate, fmtWeekday, lang } from './ui.js';
import { parts, dateKey, getZone, minutesOfDay } from './tz.js';
import { fmtNum } from './ui.js';
export function timeParts(ms) {
  const p = parts(ms), is12 = settings.get('general.timeFormat') === '12';
  const hh = is12 ? p.h % 12 || 12 : p.h;
  return { hh: is12 ? String(hh) : pad(hh), mm: pad(p.mi), ss: pad(p.s), suffix: is12 ? (p.h >= 12 ? t('pm') : t('am')) : '' };
}
export function weatherChip() {
  const w = weather.get(); if (!settings.get('weather.on')) return null;
  if (!w) return h('div', { class: 'chip-static muted' }, icon('cloud', 18), t('weather_unavailable'));
  const wi = weatherIcon(w.code, w.isDay), u = settings.get('weather.units') === 'f' ? '°F' : '°C';
  return h('div', { class: 'chip-static', title: t(wi.key) }, icon(wi.icon, 20), h('strong', null, fmtNum(Math.round(w.temp)) + u), h('span', { class: 'muted' }, t(wi.key)));
}
export function clockHero() {
  const hm = h('span', { class: 'clock-hm' }), ss = h('span', { class: 'clock-ss' }), ap = h('span', { class: 'clock-ap' }), dateEl = h('div', { class: 'clock-date' }), hijriEl = h('div', { class: 'clock-hijri muted' }), meta = h('div', { class: 'row gap wrap' }), line = h('div', { class: 'dayline-wrap' });
  const root = h('section', { class: 'card glass hero clock-' + settings.get('clock.style'), 'aria-label': t('clock') },
    h('div', { class: 'clock-main', dir: 'ltr' }, hm, settings.get('clock.seconds') ? ss : null, ap), dateEl, hijriEl, meta, line);
  const upd = (now = Date.now()) => {
    const p = timeParts(now); hm.textContent = `${p.hh}:${p.mm}`; ss.textContent = `:${p.ss}`; ap.textContent = p.suffix;
    const k = dateKey(now), day = prayer.getDay(k), hj = hijri.hijriNow(k, now, day?.times.maghrib);
    dateEl.textContent = `${fmtWeekday(now)}، ${fmtDate(now)}`.replace('،', lang() === 'ar' ? '،' : ',');
    hijriEl.textContent = hijri.formatHijri(hj, lang());
  };
  const drawMeta = () => { clear(meta); const w = weatherChip(); meta.append(h('span', { class: 'chip-static' }, icon('globe', 16), (lang() === 'ar' && settings.get('location.name') === 'Alexandria, Egypt') ? 'الإسكندرية، مصر' : settings.get('location.name')), h('span', { class: 'chip-static muted', title: t('timezone') }, getZone()), w); };
  const drawLine = () => { clear(line); line.append(dayLine()); };
  upd(); drawMeta(); drawLine();
  const offs = [on('tick', (n) => { upd(n); if (parts(n).s === 0) drawLine(); }), on('weather:updated', drawMeta), on('prayer:updated', drawLine)];
  root.cleanup = () => offs.forEach((f) => f());
  return root;
}
export function dayLine(now = Date.now()) {
  const key = dateKey(now), day = prayer.getDay(key), nowM = minutesOfDay(now);
  const marks = day ? prayer.PRAYERS.map((p) => { const m = minutesOfDay(day.times[p]); return h('div', { class: 'dl-mark' + (p === 'sunrise' ? ' sub' : '') + (m <= nowM ? ' past' : ''), style: { insetInlineStart: (m / 1440) * 100 + '%' }, title: `${t('p_' + p)} ${fmtTime(day.times[p])}` }, h('i'), h('span', null, t('p_' + p))); }) : [];
  return h('div', { class: 'dayline', role: 'img', 'aria-label': t('daily_timeline') }, h('div', { class: 'dl-track' }, h('div', { class: 'dl-fill', style: { width: (nowM / 1440) * 100 + '%' } })), marks, h('div', { class: 'dl-now', style: { insetInlineStart: (nowM / 1440) * 100 + '%' } }));
}
