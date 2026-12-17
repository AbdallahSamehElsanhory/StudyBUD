import * as quran from '../quran.js';
import * as adhkar from '../adhkar.js';
import * as content from '../content-database.js';
import * as prayer from '../prayer-times.js';
import * as settings from '../settings.js';
import { on } from '../events.js';
import { h, clear } from '../utils.js';
import { icon } from '../icons.js';
import { t } from '../translations.js';
import { hadithCard } from '../notifications.js';
import { fmtTime, lang, field, toast, fmtNum } from '../ui.js';
import { dateKey } from '../tz.js';
async function quranTab(root) {
  const q = await quran.getDay(), streak = await quran.streak(), days = await quran.lastDays(7), pct = Math.min(100, Math.round((q.pages / Math.max(1, q.target)) * 100));
  const target = h('input', { type: 'number', min: 1, max: 604, value: q.target, onchange: async (e) => { try { await quran.setTarget(+e.target.value); } catch { toast(t('invalid_value'), { kind: 'warn' }); } } });
  const msg = quran.PERSONAL_REMINDER[lang()];
  root.append(h('div', { class: 'grid-2' },
    h('div', { class: 'card glass' }, h('div', { class: 'card-head' }, icon('book', 20), h('h3', null, t('todays_reading'))),
      h('div', { class: 'big-num' }, `${fmtNum(q.pages)} / ${fmtNum(q.target)}`), h('div', { class: 'muted' }, t('pages')), h('div', { class: 'meter lg' }, h('i', { style: { width: pct + '%' } })),
      h('div', { class: 'row gap wrap' }, [[-1, '−1'], [1, '+1'], [5, '+5'], [10, '+10']].map(([n, l]) => h('button', { class: 'btn', onclick: () => quran.addPages(n) }, l)),
        h('button', { class: 'btn ' + (q.completed ? '' : 'primary'), onclick: () => quran.setCompleted(!q.completed) }, icon('check', 18), q.completed ? t('mark_incomplete') : t('mark_done'))),
      field(t('daily_target'), target)),
    h('div', { class: 'card glass' }, h('div', { class: 'card-head' }, icon('flame', 20), h('h3', null, t('streak'))), h('div', { class: 'big-num' }, `${fmtNum(streak)} ${t('days')}`),
      h('div', { class: 'week-dots', role: 'img', 'aria-label': t('last_7_days') }, days.map((d) => h('div', { class: 'wd' + (d.completed ? ' on' : ''), title: d.dateKey }, h('i'), h('small', null, d.dateKey.slice(8))))),
      h('div', { class: 'note' }, icon('info', 18), h('p', { dir: 'auto', style: { whiteSpace: 'pre-line' } }, lang() === 'ar' ? content.resolveGender(msg) : msg, h('br'), h('small', { class: 'muted' }, t('personal_reminder_note')))))));
}
async function adhkarTab(root, period) {
  const day = prayer.getDay(dateKey()), tm = adhkar.reminderTimes(day), items = content.adhkar(period === 'all' ? null : period);
  root.append(h('div', { class: 'card glass' }, h('div', { class: 'row between wrap' },
    h('div', { class: 'chips' }, ['all', 'morning', 'evening'].map((p) => h('a', { class: 'chip' + (p === period ? ' on' : ''), href: `#/quran/adhkar${p === 'all' ? '' : '/' + p}` }, t('adh_' + p)))),
    tm ? h('div', { class: 'muted small' }, `${t('adhkar_morning')}: ${fmtTime(tm.morning)} · ${t('adhkar_evening')}: ${fmtTime(tm.evening)}`) : null), h('p', { class: 'muted small' }, t('adhkar_note'))));
  if (!items.length) root.append(h('p', { class: 'muted' }, t('content_unavailable')));
  for (const it of items) {
    const c = h('span', { class: 'count' }, '0'), b = h('button', { class: 'btn count-btn', 'aria-label': t('tap_to_count'), onclick: async () => { c.textContent = fmtNum(await adhkar.bump(it.id)); } }, icon('plus', 18), c);
    adhkar.getCount(it.id).then((n) => (c.textContent = fmtNum(n)));
    root.append(h('div', { class: 'card glass dhikr' }, hadithCard(it), h('div', { class: 'row between' }, h('span', { class: 'pill' }, t('type_' + it.type)), h('div', { class: 'row gap' }, h('button', { class: 'btn ghost', onclick: () => adhkar.resetCount(it.id).then(() => (c.textContent = '0')) }, t('reset')), b))));
  }
}
export async function renderQuran(root, { tab, sub }) {
  tab = tab === 'adhkar' ? 'adhkar' : 'quran'; const body = h('div', { class: 'stack' });
  root.append(h('h1', null, t('quran_adhkar')), h('div', { class: 'tabs', role: 'tablist' }, [['quran', t('quran')], ['adhkar', t('adhkar')]].map(([k, l]) => h('a', { href: `#/quran${k === 'adhkar' ? '/adhkar' : ''}`, role: 'tab', class: k === tab ? 'on' : '', 'aria-selected': k === tab }, l))), body);
  const draw = async () => { clear(body); await (tab === 'quran' ? quranTab(body) : adhkarTab(body, ['morning', 'evening'].includes(sub) ? sub : 'all')); };
  await draw(); return on('quran:changed', () => tab === 'quran' && draw());
}
