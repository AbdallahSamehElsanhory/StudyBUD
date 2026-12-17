import * as fasting from '../fasting.js';
import { hijriOf, formatHijri } from '../hijri-calendar.js';
import { on, emit } from '../events.js';
import { h, clear } from '../utils.js';
import { icon } from '../icons.js';
import { t } from '../translations.js';
import { lang, fmtDate, fmtWeekday, fmtNum } from '../ui.js';
import { dateKey, addDays, parseKey } from '../tz.js';
const ms = (k) => Date.parse(k + 'T12:00:00Z');
export async function renderFasting(root) {
  const body = h('div', { class: 'stack' });
  const draw = async () => {
    clear(body); const today = dateKey(), info = fasting.fastingInfo(today), log = await fasting.getLog(today), up = fasting.upcoming(today, 12), next = up.find((x) => x.dateKey > today) || up[0];
    const { y, mo } = parseKey(today), hist = await fasting.monthHistory(y, mo), tot = await fasting.totals();
    const mark = (k, st, cur) => h('div', { class: 'row gap' }, h('button', { class: 'btn' + (cur === 'done' ? ' primary' : ''), onclick: async () => { await fasting.setStatus(k, cur === 'done' ? null : 'done'); draw(); } }, icon('check', 16), t('fast_mark_done')), h('button', { class: 'btn' + (cur === 'missed' ? ' on' : ''), onclick: async () => { await fasting.setStatus(k, cur === 'missed' ? null : 'missed'); draw(); } }, t('fast_mark_missed')));
    body.append(h('div', { class: 'grid-2' },
      h('div', { class: 'card glass' }, h('div', { class: 'card-head' }, icon('calendar', 20), h('h3', null, t('today'))), h('p', null, `${fmtWeekday(Date.now())} · ${formatHijri(info.hijri, lang())}`),
        info.ramadan ? h('p', { class: 'pill' }, t('ramadan_note')) : info.forbidden ? h('p', { class: 'pill warn' }, t('forbidden_note')) : info.recommended ? h('div', null, h('p', null, h('strong', null, t('fast_recommended_today'))), h('ul', { class: 'plain' }, info.reasons.map((r) => h('li', null, t('fast_r_' + r)))), mark(today, null, log?.status)) : h('p', { class: 'muted' }, t('fast_none_today'))),
      h('div', { class: 'card glass' }, h('div', { class: 'card-head' }, icon('flame', 20), h('h3', null, t('next_fast_title'))), next ? h('div', null, h('div', { class: 'big-num' }, next.dateKey === today ? t('today') : t('in_days', { n: fmtNum(Math.round((ms(next.dateKey) - ms(today)) / 86400000)) })), h('p', null, `${fmtWeekday(ms(next.dateKey))} ${fmtDate(ms(next.dateKey), 'short')} · ${formatHijri(next.hijri, lang())}`), next.reasons.map((r) => h('p', { class: 'muted small' }, t('fast_r_' + r)))) : h('p', { class: 'muted' }, t('none'))),
    ), h('div', { class: 'grid-2' },
      h('div', { class: 'card glass' }, h('h3', null, t('upcoming_fasts')), h('ul', { class: 'plain fasts' }, up.map((x) => h('li', null, h('div', null, h('strong', null, `${fmtWeekday(ms(x.dateKey), 'short')} ${fmtDate(ms(x.dateKey), 'short')}`), h('div', { class: 'muted small' }, formatHijri(x.hijri, lang()))), h('div', { class: 'tags' }, x.reasons.map((r) => h('span', { class: 'pill' }, t('fast_tag_' + r)))))))),
      h('div', { class: 'card glass' }, h('h3', null, t('fasting_history')), h('div', { class: 'stat-row' }, h('div', null, h('div', { class: 'big-num sm' }, hist.done), h('small', null, t('this_month_done'))), h('div', null, h('div', { class: 'big-num sm' }, hist.missed), h('small', null, t('this_month_missed'))), h('div', null, h('div', { class: 'big-num sm' }, tot.done), h('small', null, t('total_done')))),
        h('h4', null, t('log_past')), [1, 2, 3, 4, 5, 6, 7].map((i) => addDays(today, -i)).map((k) => ({ k, i: fasting.fastingInfo(k) })).filter((x) => x.i.recommended).map(({ k, i }) => h('div', { class: 'row between wrap' }, h('span', { class: 'small' }, `${fmtWeekday(ms(k), 'short')} ${fmtDate(ms(k), 'short')}`), h('button', { class: 'btn', onclick: async () => { await fasting.setStatus(k, 'done'); draw(); } }, t('fast_mark_done')))))),
      h('div', { class: 'card glass note' }, icon('info', 18), h('p', { class: 'small' }, t('fasting_sources_note'))));
  };
  await draw(); root.append(h('h1', null, t('fasting')), body); return on('settings:changed', draw);
}
