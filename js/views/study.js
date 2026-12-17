import { h } from '../utils.js';
import { t } from '../translations.js';
import { renderPlanner } from '../study-planner.js';
import { renderPomodoro } from '../pomodoro.js';
import { renderAnalytics } from '../analytics.js';
const TABS = [['tasks', 'tasks'], ['subjects', 'subjects'], ['schedule', 'study_schedule'], ['routine', 'routines'], ['pomodoro', 'pomodoro'], ['analytics', 'analytics']];
export function renderStudy(root, { tab }) {
  tab = TABS.some(([k]) => k === tab) ? tab : 'tasks'; const body = h('div', { class: 'stack' });
  root.append(h('h1', null, t('study')), h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([k, l]) => h('a', { href: `#/study/${k}`, role: 'tab', class: k === tab ? 'on' : '', 'aria-selected': k === tab }, t(l)))), body);
  if (tab === 'pomodoro') return renderPomodoro(body);
  if (tab === 'analytics') return renderAnalytics(body);
  return renderPlanner(body, tab);
}
