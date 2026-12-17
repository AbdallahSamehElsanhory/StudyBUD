import * as db from '../database.js';
import * as content from '../content-database.js';
import { on } from '../events.js';
import { h, clear } from '../utils.js';
import { t } from '../translations.js';
import { hadithCard } from '../notifications.js';
import { lang, empty, fmtTime, fmtDate } from '../ui.js';
async function history(root) {
  const rows = (await db.getAll('notifLog')).sort((a, b) => b.ts - a.ts).slice(0, 100);
  root.append(h('div', { class: 'card glass' }, rows.length ? h('ul', { class: 'plain log' }, rows.map((r) => h('li', null, h('div', { class: 'row between' }, h('strong', null, r.title), h('span', { class: 'muted small mono' }, `${fmtDate(r.ts, 'short')} ${fmtTime(r.ts)}`)), r.text ? h('div', { class: 'small', dir: 'auto' }, r.text) : null, r.source ? h('div', { class: 'muted small', dir: 'auto' }, r.source) : null))) : empty(t('no_history'))));
}
function library(root) {
  const q = h('input', { type: 'search', placeholder: t('search') }), kind = h('select', null, [['all', t('all')], ['motivational', t('motivation')], ['quran', t('type_quran')], ['hadith', t('type_hadith')]].map(([v, l]) => h('option', { value: v }, l))), list = h('div', { class: 'stack' }), c = content.counts();
  const draw = () => {
    clear(list); const s = q.value.trim().toLowerCase(), items = [];
    if (kind.value === 'all' || kind.value === 'motivational') for (const m of content.motivational()) if (!s || m.text.toLowerCase().includes(s)) items.push(h('div', { class: 'card glass' }, h('p', { dir: 'auto' }, m.text), h('span', { class: 'pill' }, t('tone_' + m.tone))));
    if (kind.value !== 'motivational') for (const it of content.islamic()) if ((kind.value === 'all' || it.type === kind.value) && (!s || it.ar.includes(s) || it.en.toLowerCase().includes(s) || it.sourceEn.toLowerCase().includes(s))) items.push(h('div', { class: 'card glass' }, hadithCard(it), h('span', { class: 'pill' }, t('type_' + it.type)), ' ', h('span', { class: 'pill' }, t('cat_' + it.category))));
    list.append(...(items.length ? items.slice(0, 120) : [empty(t('no_results'))]));
  };
  q.oninput = draw; kind.onchange = draw; draw();
  root.append(h('div', { class: 'card glass note' }, h('p', null, t('library_note', { m: c.motivational, i: c.islamic + c.adhkar })), h('p', { class: 'small muted' }, t('scholars_excluded'))), h('div', { class: 'row gap' }, q, kind), list);
}
export async function renderReminders(root, { tab }) {
  tab = tab === 'library' ? 'library' : 'history'; const body = h('div', { class: 'stack' });
  root.append(h('h1', null, t('reminders')), h('div', { class: 'tabs', role: 'tablist' }, [['history', t('history')], ['library', t('library')]].map(([k, l]) => h('a', { href: `#/reminders/${k}`, role: 'tab', class: k === tab ? 'on' : '', 'aria-selected': k === tab }, l))), body);
  await (tab === 'history' ? history(body) : library(body));
}
