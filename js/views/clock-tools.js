import { h } from '../utils.js';
import { t } from '../translations.js';
import { renderTimers } from '../timer.js';
import { renderStopwatch } from '../stopwatch.js';
import { renderAlarms } from '../alarms.js';
export function renderClockTools(root, { tab }) {
  tab = ['timer', 'stopwatch', 'alarms'].includes(tab) ? tab : 'timer';
  const body = h('div', { class: 'stack' });
  root.append(h('h1', null, t('clock_tools')), h('div', { class: 'tabs', role: 'tablist' }, [['timer', t('timer')], ['stopwatch', t('stopwatch')], ['alarms', t('alarms')]].map(([k, l]) => h('a', { href: `#/clock/${k}`, role: 'tab', class: k === tab ? 'on' : '', 'aria-selected': k === tab }, l))), body);
  return { timer: renderTimers, stopwatch: renderStopwatch, alarms: renderAlarms }[tab](body);
}
