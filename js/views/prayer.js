import * as prayer from '../prayer-times.js';
import * as settings from '../settings.js';
import * as hijri from '../hijri-calendar.js';
import { on } from '../events.js';
import { h, clear, fmtDuration, $ } from '../utils.js';
import { icon } from '../icons.js';
import { t } from '../translations.js';
import { fmtTime, fmtDate, lang, toast, fmtNum } from '../ui.js';
import { dateKey, addDays, daysInMonth, parseKey } from '../tz.js';
export function nextPrayerCard({ compact = false } = {}) {
  const name = h('div', { class: 'np-name' }), time = h('div', { class: 'np-time muted' }), count = h('div', { class: 'big-num np-count', dir: 'ltr' }), meter = h('div', { class: 'meter' }, h('i')), status = h('div', { class: 'muted small' }), list = h('ol', { class: 'np-list' });
  const root = h('section', { class: 'card glass np', 'aria-label': t('next_prayer') }, h('div', { class: 'card-head' }, icon('sunrise', 20), h('h3', null, t('next_prayer'))), name, time, count, meter, status, compact ? null : list);
  const upd = (now = Date.now()) => {
    const s = prayer.getStatus(now), day = prayer.getDay(dateKey(now));
    if (!s.next) { name.textContent = '—'; count.textContent = '--:--:--'; time.textContent = t('prayer_unavailable'); return; }
    name.textContent = t('p_' + s.next); time.textContent = fmtTime(s.nextAt); count.textContent = fmtDuration(s.remaining);
    meter.firstChild.style.width = s.progress * 100 + '%';
    status.textContent = s.current ? t('current_prayer', { prayer: t('p_' + s.current), time: fmtTime(s.endsAt || s.nextAt) }) : s.inDuhaGap ? t('after_sunrise') : '';
    if (!compact && day) { clear(list); for (const p of prayer.PRAYERS) list.append(h('li', { class: (p === s.next ? 'next ' : '') + (day.times[p] < now ? 'past' : '') }, h('span', null, t('p_' + p)), h('span', { class: 'mono' }, fmtTime(day.times[p])))); }
  };
  upd(); root.cleanup = on('tick', upd); const o2 = on('prayer:updated', () => upd()); const c = root.cleanup; root.cleanup = () => { c(); o2(); };
  return root;
}
export async function renderPrayer(root) {
  const key = dateKey(), body = h('div', { class: 'stack' });
  const draw = () => {
    clear(body); const st = prayer.status(), day = prayer.getDay(key), p = prayer.getStatus();
    const srcName = st.source === 'local' ? t('src_local') : st.source === 'aladhan' ? 'AlAdhan' : '—';
    body.append(h('div', { class: 'grid-2' }, nextPrayerCard(),
      h('div', { class: 'card glass' }, h('div', { class: 'card-head' }, icon('calendar', 20), h('h3', null, t('todays_schedule'))), day ? h('table', { class: 'times' }, h('tbody', null, prayer.PRAYERS.map((x) => h('tr', { class: x === p.next ? 'next' : x === p.current ? 'current' : '' }, h('th', { scope: 'row' }, t('p_' + x)), h('td', { class: 'mono' }, fmtTime(day.times[x])), h('td', { class: 'muted small' }, x === p.current ? t('now') : x === p.next ? t('next') : ''))))) : h('p', { class: 'muted' }, t('prayer_unavailable')),
        h('p', { class: 'muted small' }, `${t('method')}: ${prayer.METHODS[settings.get('prayer.method')] || settings.get('prayer.method')} · ${t('asr_method')}: ${settings.get('prayer.school') === '0' ? t('asr_standard') : t('asr_hanafi')}`),
        h('p', { class: 'muted small' }, hijri.formatHijri(hijri.hijriOf(key), lang()), ' · ', fmtDate(Date.now())))),
      h('div', { class: 'card glass' }, h('div', { class: 'row between wrap' }, h('div', null, h('strong', null, t('data_source')), h('div', { class: 'muted small' }, `${srcName}${st.fetchedAt ? ' · ' + t('updated') + ' ' + fmtTime(st.fetchedAt) : ''}`)),
        h('button', { class: 'btn', onclick: async () => { { const { y, mo } = parseKey(key); await prayer.ensureMonth(y, mo, { force: true }); } toast(t('refreshed')); draw(); } }, icon('refresh', 18), t('refresh'))),
        st.approx ? h('div', { class: 'note warn' }, icon('warn', 18), h('p', null, t('approx_warning'))) : null, st.error ? h('p', { class: 'muted small' }, t('provider_error'), ': ', h('code', null, st.error)) : null,
        day?.providerHijri ? h('p', { class: 'muted small' }, t('hijri_check', { provider: `${day.providerHijri.d}/${day.providerHijri.m}/${day.providerHijri.y}`, app: (() => { const x = hijri.hijriOf(key); return `${x.d}/${x.m}/${x.y}`; })() })) : null),
      monthTable());
  };
  function monthTable() {
    const { y, mo } = parseKey(key), rows = [];
    for (let d = 1; d <= daysInMonth(y, mo); d++) { const k = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, dd = prayer.getDay(k); if (!dd) continue; rows.push(h('tr', { class: k === key ? 'current' : '' }, h('th', { scope: 'row' }, fmtNum(d)), prayer.PRAYERS.map((x) => h('td', { class: 'mono' }, fmtTime(dd.times[x], { ampm: false }))))); }
    return h('details', { class: 'card glass' }, h('summary', null, t('month_table')), h('div', { class: 'scroll-x' }, h('table', { class: 'times month' }, h('thead', null, h('tr', null, h('th', null), prayer.PRAYERS.map((x) => h('th', null, t('p_' + x))))), h('tbody', null, rows))));
  }
  draw(); root.append(h('h1', null, t('prayer_times')), body);
  const o = on('prayer:updated', draw); return o;
}
