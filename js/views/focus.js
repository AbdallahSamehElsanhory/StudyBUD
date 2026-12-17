import * as pomo from '../pomodoro.js';
import * as scheduler from '../scheduler.js';
import * as planner from '../study-planner.js';
import * as settings from '../settings.js';
import * as prayer from '../prayer-times.js';
import { timeParts } from '../clock.js';
import { on } from '../events.js';
import { h, clear, fmtDuration } from '../utils.js';
import { icon } from '../icons.js';
import { t } from '../translations.js';
import { fmtTime } from '../ui.js';
export async function renderFocus(root) {
  scheduler.setFocusActive(true);
  const subs = await planner.subjects(), tasks = (await planner.tasks()).filter((x) => x.status !== 'done'), st = () => pomo.get();
  const clock = h('div', { class: 'focus-clock', dir: 'ltr' }), pr = h('div', { class: 'focus-prayer muted' });
  const task = h('select', { 'aria-label': t('task'), onchange: () => pomo.setContext('', task.value) }, h('option', { value: '' }, t('no_task')), tasks.map((x) => h('option', { value: x.id, selected: x.id === st().taskId }, x.title)));
  const stage = h('div', { class: 'focus' }); const body = h('div', { class: 'center-col' });
  const draw = () => { clear(body); body.append(pomo.ring(st().phase === 'idle' ? 0 : pomo.remainingMs() / (st().plannedMs || 1), fmtDuration(pomo.remainingMs()), pomo.phaseLabel()), pomo.controls()); };
  const upd = (now = Date.now()) => { const p = timeParts(now); clock.textContent = `${p.hh}:${p.mm}${p.suffix ? ' ' + p.suffix : ''}`; const s = prayer.getStatus(now); pr.textContent = s.next ? `${t('p_' + s.next)} · ${fmtDuration(s.remaining)}` : ''; };
  draw(); upd();
  stage.append(h('div', { class: 'row between' }, h('a', { class: 'btn ghost', href: '#/dashboard' }, icon('left', 18), t('exit_focus')), h('button', { class: 'btn ghost', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen?.()) }, t('fullscreen'))), clock, h('div', { class: 'row gap center' }, icon('target', 18), task), body, h('div', { class: 'row gap center' }, icon('sunrise', 18), pr), h('p', { class: 'muted small center' }, settings.get('study.focusSuppressOptional') ? t('focus_suppress_on') : t('focus_suppress_off')));
  root.append(stage);
  const o = [on('tick', upd), on('pomodoro:changed', draw), pomo.liveUpdater(root)];
  return () => { scheduler.setFocusActive(pomo.isFocusRunning()); o.forEach((f) => f()); if (document.fullscreenElement) document.exitFullscreen(); };
}
