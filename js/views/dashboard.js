import * as prayer from '../prayer-times.js';
import * as settings from '../settings.js';
import * as scheduler from '../scheduler.js';
import * as quran from '../quran.js';
import * as fasting from '../fasting.js';
import * as analytics from '../analytics.js';
import * as planner from '../study-planner.js';
import { clockHero } from '../clock.js';
import { nextPrayerCard } from './prayer.js';
import { on } from '../events.js';
import { h, clear, fmtMinutes } from '../utils.js';
import { icon } from '../icons.js';
import { t } from '../translations.js';
import { fmtTime, fmtDate, lang, fmtNum } from '../ui.js';
import { dateKey } from '../tz.js';
import * as db from '../database.js';
const QUICK = [['clock/timer', 'timer', 'timer'], ['clock/stopwatch', 'stopwatch', 'stopwatch'], ['clock/alarms', 'alarms', 'alarm'], ['prayer', 'prayer_times', 'sunrise'], ['study/tasks', 'study', 'cap'], ['focus', 'focus', 'target'], ['quran/adhkar', 'adhkar', 'book'], ['calendar', 'calendar', 'calendar']];
export async function renderDashboard(root) {
  const cleanups = [];
  const hero = clockHero(); cleanups.push(hero.cleanup);
  const np = nextPrayerCard({ compact: true }); cleanups.push(np.cleanup);
  const quick = h('section', { class: 'card glass quick', 'aria-label': t('quick_controls') }, h('div', { class: 'card-head' }, icon('layers', 20), h('h3', null, t('quick_controls'))), h('div', { class: 'quick-grid' }, QUICK.map(([href, label, ic]) => h('a', { class: 'quick-btn', href: `#/${href}` }, icon(ic, 22), h('span', null, t(label))))));
  const overview = h('section', { class: 'card glass overview', 'aria-label': t('daily_overview') }), strip = h('section', { class: 'card glass strip' }), missed = h('div');
  const draw = async () => {
    const a = await analytics.load(), tasks = await planner.tasks(), today = dateKey(), due = tasks.filter((x) => x.status !== 'done' && x.deadline && x.deadline <= today).length;
    const upcoming = scheduler.getEvents().filter((e) => e.fireAt > Date.now() && e.cls !== 'content').sort((x, y) => x.fireAt - y.fireAt).slice(0, 3);
    clear(overview);
    overview.append(h('div', { class: 'card-head' }, icon('bars', 20), h('h3', null, t('daily_overview'))),
      h('div', { class: 'ov-grid' }, ov(`${a.tasksToday}`, t('tasks_completed')), ov(fmtMinutes(a.todayMin), t('study_time')), ov(a.focusToday, t('focus_sessions')), ov(due, t('tasks_due'))),
      h('div', { class: 'meter lg', title: t('daily_progress') }, h('i', { style: { width: a.goalPct + '%' } })), h('div', { class: 'muted small' }, t('goal_progress', { done: Math.round(a.todayMin), goal: settings.get('study.dailyGoalMin') })),
      h('h4', null, t('upcoming_reminders')), upcoming.length ? h('ul', { class: 'plain' }, upcoming.map((e, i) => h('li', { class: i === 0 ? 'strong' : '' }, h('span', null, label(e)), h('span', { class: 'mono muted' }, fmtTime(e.fireAt))))) : h('p', { class: 'muted small' }, t('nothing_upcoming')));
    const q = await quran.getDay(), qs = await quran.streak(), nf = fasting.nextRecommended(today), fl = await fasting.getLog(today), fi = fasting.fastingInfo(today);
    clear(strip);
    strip.append(h('a', { class: 'strip-item', href: '#/quran' }, icon('book', 20), h('div', null, h('strong', null, t('quran')), h('div', { class: 'muted small' }, q.completed ? t('quran_done') : t('quran_progress', { pages: q.pages, target: q.target }), qs ? ` · ${qs} ${t('days')}` : ''))),
      h('a', { class: 'strip-item', href: '#/fasting' }, icon('calendar', 20), h('div', null, h('strong', null, t('fasting')), h('div', { class: 'muted small' }, fi.recommended ? (fl?.status === 'done' ? t('fast_done_today') : t('fast_today')) : nf ? t('next_fast', { date: fmtDate(Date.parse(nf.dateKey + 'T12:00:00Z'), 'short') }) : '—'))));
    const ms = scheduler.getState().missed; clear(missed);
    if (ms.length) missed.append(h('section', { class: 'card glass note warn' }, icon('warn', 18), h('div', null, h('strong', null, t('missed_title')), h('ul', { class: 'plain' }, ms.map((m) => h('li', null, label(m), ' · ', h('span', { class: 'mono' }, fmtTime(m.fireAt))))), h('button', { class: 'btn', onclick: () => { scheduler.clearMissed(); draw(); } }, t('clear')))));
  };
  const ov = (v, l) => h('div', { class: 'ov' }, h('div', { class: 'big-num sm' }, typeof v === 'number' ? fmtNum(v) : v), h('small', null, l));
  const label = (e) => e.category === 'prayer' || e.category === 'followup' ? t(e.category === 'prayer' ? 'prayer_reminder' : 'followup_reminder', { prayer: t('p_' + e.payload.prayer) }) : e.category === 'adhkar' ? t(e.payload.period === 'morning' ? 'adhkar_morning' : 'adhkar_evening') : e.category === 'alarm' ? (e.payload.name || t('alarm')) : t(e.category);
  await draw();
  root.append(h('div', { class: 'bento' }, hero, np, quick, overview, strip), missed);
  cleanups.push(on('study:changed', draw), on('sessions:changed', draw), on('quran:changed', draw), on('missed:changed', draw), on('scheduler:rebuilt', draw), on('scheduler:acked', draw));
  return () => cleanups.forEach((f) => f?.());
}
