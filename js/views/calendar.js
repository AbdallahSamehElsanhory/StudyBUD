import * as fasting from '../fasting.js';
import * as prayer from '../prayer-times.js';
import * as planner from '../study-planner.js';
import { hijriOf, formatHijri } from '../hijri-calendar.js';
import { h, clear, pad } from '../utils.js';
import { icon } from '../icons.js';
import { t } from '../translations.js';
import { lang, fmtMonthYear, fmtDate, fmtWeekday, fmtTime, fmtNum } from '../ui.js';
import { dateKey, parseKey, daysInMonth, weekdayOf, addDays } from '../tz.js';
export async function renderCalendar(root) {
  const t0 = parseKey(dateKey()); let y = t0.y, mo = t0.mo, sel = dateKey(); const body = h('div');
  const draw = async () => {
    clear(body); await prayer.ensureMonth(y, mo).catch(() => {}); const tasks = await planner.tasks(), first = weekdayOf(`${y}-${pad(mo)}-01`), n = daysInMonth(y, mo), cells = [];
    for (let i = 0; i < first; i++) cells.push(h('div', { class: 'cal-cell empty' }));
    for (let d = 1; d <= n; d++) { const k = `${y}-${pad(mo)}-${pad(d)}`, hj = hijriOf(k), fi = fasting.fastingInfo(k), due = tasks.filter((x) => x.deadline === k && x.status !== 'done').length;
      cells.push(h('button', { class: 'cal-cell' + (k === dateKey() ? ' today' : '') + (k === sel ? ' sel' : ''), onclick: () => { sel = k; draw(); }, 'aria-label': `${k} ${formatHijri(hj, lang())}` }, h('span', { class: 'g' }, fmtNum(d)), h('span', { class: 'hj' }, fmtNum(hj.d)), h('span', { class: 'dots' }, fi.recommended ? h('i', { class: 'dot fast', title: t('fasting') }) : null, due ? h('i', { class: 'dot task', title: t('tasks_due') }) : null))); }
    const info = fasting.fastingInfo(sel), day = prayer.getDay(sel), due = tasks.filter((x) => x.deadline === sel);
    const wk = [0, 1, 2, 3, 4, 5, 6].map((i) => fmtWeekday(Date.UTC(2023, 0, 1 + i, 12), 'short'));
    body.append(h('div', { class: 'grid-2 cal' }, h('div', { class: 'card glass' }, h('div', { class: 'row between' }, h('button', { class: 'icon-btn', 'aria-label': t('prev'), onclick: () => { mo--; if (mo < 1) { mo = 12; y--; } draw(); } }, icon(lang() === 'ar' ? 'right' : 'left')), h('h3', null, fmtMonthYear(Date.UTC(y, mo - 1, 15, 12))), h('button', { class: 'icon-btn', 'aria-label': t('next'), onclick: () => { mo++; if (mo > 12) { mo = 1; y++; } draw(); } }, icon(lang() === 'ar' ? 'left' : 'right'))),
      h('div', { class: 'cal-grid' }, wk.map((w) => h('div', { class: 'cal-wd' }, w)), cells), h('div', { class: 'row gap small muted' }, h('span', null, h('i', { class: 'dot fast' }), ' ', t('fasting')), h('span', null, h('i', { class: 'dot task' }), ' ', t('tasks_due')), h('span', null, t('cal_legend')))),
      h('div', { class: 'card glass' }, h('h3', null, `${fmtWeekday(Date.parse(sel + 'T12:00:00Z'))} ${fmtDate(Date.parse(sel + 'T12:00:00Z'))}`), h('p', { class: 'muted' }, formatHijri(info.hijri, lang())),
        info.recommended ? h('ul', { class: 'plain' }, info.reasons.map((r) => h('li', null, t('fast_r_' + r)))) : null, info.ramadan ? h('p', { class: 'pill' }, t('ramadan_note')) : null,
        day ? h('table', { class: 'times' }, h('tbody', null, prayer.PRAYERS.map((p) => h('tr', null, h('th', { scope: 'row' }, t('p_' + p)), h('td', { class: 'mono' }, fmtTime(day.times[p])))))) : h('p', { class: 'muted small' }, t('prayer_unavailable')),
        due.length ? h('div', null, h('h4', null, t('tasks_due')), h('ul', { class: 'plain' }, due.map((x) => h('li', { dir: 'auto' }, x.title)))) : null)));
  };
  root.append(h('h1', null, t('calendar')), body); await draw();
}
