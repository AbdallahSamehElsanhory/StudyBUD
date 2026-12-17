// Study analytics computed from sessions + tasks.
import * as db from './database.js';
import * as settings from './settings.js';
import { dateKey, addDays } from './tz.js';
import { h, clear } from './utils.js';
import { icon } from './icons.js';
import { t } from './translations.js';
import { on } from './events.js';
import { fmtMinutes } from './utils.js';
import * as planner from './study-planner.js';
import { fmtWeekday, empty } from './ui.js';
/** Pure computation (exported for tests). */
export function compute({ sessions, tasks, today, goalMin }) {
  const min = (k) => sessions.filter((s) => s.dateKey === k).reduce((a, s) => a + s.focusMs / 60000, 0);
  const days = (n, from = today) => Array.from({ length: n }, (_, i) => addDays(from, -(n - 1 - i)));
  const week = days(7).map((k) => ({ key: k, min: min(k) }));
  const prev = days(7, addDays(today, -7)).reduce((a, k) => a + min(k), 0), cur = week.reduce((a, d) => a + d.min, 0);
  const wk = new Set(week.map((d) => d.key)), bySubject = {};
  for (const s of sessions) if (wk.has(s.dateKey)) bySubject[s.subjectId || ''] = (bySubject[s.subjectId || ''] || 0) + s.focusMs / 60000;
  const doneOn = (k) => tasks.filter((x) => x.completedAt && dateKey(x.completedAt) === k).length;
  let streak = 0, k = min(today) > 0 ? today : addDays(today, -1);
  while (min(k) > 0) { streak++; k = addDays(k, -1); }
  return { todayMin: min(today), week, weekMin: cur, prevWeekMin: prev, trendPct: prev ? Math.round(((cur - prev) / prev) * 100) : null, bySubject, focusToday: sessions.filter((s) => s.dateKey === today && s.kind === 'focus' && s.completed).length, focusWeek: sessions.filter((s) => wk.has(s.dateKey) && s.kind === 'focus' && s.completed).length, tasksToday: doneOn(today), tasksWeek: week.reduce((a, d) => a + doneOn(d.key), 0), tasksOpen: tasks.filter((x) => x.status !== 'done').length, streak, goalPct: Math.min(100, Math.round((min(today) / goalMin) * 100)) };
}
export async function load() { return compute({ sessions: await db.getAll('sessions'), tasks: await db.getAll('tasks'), today: dateKey(), goalMin: settings.get('study.dailyGoalMin') }); }
export function barChart(week) {
  const NS = 'http://www.w3.org/2000/svg', max = Math.max(30, ...week.map((d) => d.min)), W = 320, H = 140, bw = 28, gap = (W - bw * 7) / 8;
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H + 24}`); svg.setAttribute('class', 'chart'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', t('weekly_study'));
  week.forEach((d, i) => { const hh = (d.min / max) * H, x = gap + i * (bw + gap); const r = document.createElementNS(NS, 'rect'); r.setAttribute('x', x); r.setAttribute('y', H - hh); r.setAttribute('width', bw); r.setAttribute('height', Math.max(2, hh)); r.setAttribute('rx', 6); r.setAttribute('class', i === 6 ? 'bar today' : 'bar'); const tt = document.createElementNS(NS, 'title'); tt.textContent = `${d.key}: ${Math.round(d.min)} ${t('min')}`; r.append(tt); svg.append(r); const tx = document.createElementNS(NS, 'text'); tx.setAttribute('x', x + bw / 2); tx.setAttribute('y', H + 16); tx.setAttribute('text-anchor', 'middle'); tx.setAttribute('class', 'axis'); tx.textContent = fmtWeekday(Date.parse(d.key + 'T12:00:00Z'), 'narrow'); svg.append(tx); });
  return svg;
}
export async function renderAnalytics(root) {
  const body = h('div', { class: 'stack' });
  const draw = async () => {
    const a = await load(), subs = new Map((await planner.subjects()).map((s) => [s.id, s])); clear(body);
    const stat = (v, l, ic) => h('div', { class: 'card glass stat' }, icon(ic, 20), h('div', { class: 'big-num sm' }, v), h('small', null, l));
    const total = Object.values(a.bySubject).reduce((x, y) => x + y, 0) || 1;
    body.append(h('div', { class: 'grid-4' }, stat(fmtMinutes(a.todayMin), t('study_today'), 'clock'), stat(fmtMinutes(a.weekMin), t('study_week'), 'calendar'), stat(a.focusWeek, t('focus_sessions_week'), 'target'), stat(a.streak, t('study_streak'), 'flame')),
      h('div', { class: 'grid-2' }, h('div', { class: 'card glass' }, h('h3', null, t('weekly_study')), barChart(a.week), h('p', { class: 'muted' }, a.trendPct == null ? t('no_prev_week') : t(a.trendPct >= 0 ? 'trend_up' : 'trend_down', { pct: Math.abs(a.trendPct) }))),
        h('div', { class: 'card glass' }, h('h3', null, t('by_subject')), Object.keys(a.bySubject).length ? Object.entries(a.bySubject).sort((x, y) => y[1] - x[1]).map(([id, m]) => h('div', { class: 'subj-bar' }, h('div', { class: 'row between small' }, h('span', { dir: 'auto' }, subs.get(id)?.name || t('no_subject')), h('span', null, fmtMinutes(m))), h('div', { class: 'meter' }, h('i', { style: { width: (m / total) * 100 + '%', background: subs.get(id)?.color || '#9AABD0' } })))) : empty(t('no_sessions')))),
      h('div', { class: 'grid-2' }, h('div', { class: 'card glass' }, h('h3', null, t('tasks')), h('p', null, t('tasks_done_today', { n: a.tasksToday })), h('p', null, t('tasks_done_week', { n: a.tasksWeek })), h('p', null, t('tasks_open', { n: a.tasksOpen }))), h('div', { class: 'card glass' }, h('h3', null, t('daily_goal')), h('div', { class: 'meter lg' }, h('i', { style: { width: a.goalPct + '%' } })), h('p', { class: 'muted' }, t('goal_progress', { done: Math.round(a.todayMin), goal: settings.get('study.dailyGoalMin') })))));
  };
  await draw(); root.append(body);
  const o = [on('sessions:changed', draw), on('study:changed', draw)]; return () => o.forEach((f) => f());
}
