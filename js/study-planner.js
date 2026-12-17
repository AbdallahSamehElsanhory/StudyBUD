// Study planner: subjects, topics, tasks, weekly schedule, recurring routines + daily timeline.
import * as db from './database.js';
import * as prayer from './prayer-times.js';
import { emit, on } from './events.js';
import { h, add, clear, uid, cleanText, parseHM, hmFromMin, pad } from './utils.js';
import { icon } from './icons.js';
import { t } from './translations.js';
import { field, modal, confirmDialog, toast, switchEl, segmented, empty, fmtHM, fmtDate } from './ui.js';
import { dateKey, weekdayOf, minutesOfDay, parts } from './tz.js';
export const COLORS = ['#7395C6', '#9AABD0', '#8BB5A5', '#B3A6D6', '#D9B48F', '#8FB8C9'];
const changed = () => emit('study:changed');
// ---- data API ----
export const subjects = async () => (await db.getAll('subjects')).filter((s) => !s.archived).sort((a, b) => a.name.localeCompare(b.name));
export async function saveSubject(s) { const name = cleanText(s.name, 40); if (!name) throw new Error('Name required'); const v = { id: s.id || uid(), name, course: cleanText(s.course, 60), color: COLORS.includes(s.color) ? s.color : COLORS[0], archived: false }; await db.put('subjects', v); changed(); return v; }
export async function removeSubject(id) { await db.del('subjects', id); for (const tk of await db.getByIndex('tasks', 'subjectId', id)) { tk.subjectId = null; await db.put('tasks', tk); } for (const tp of await db.getByIndex('topics', 'subjectId', id)) await db.del('topics', tp.id); changed(); }
export const topics = (subjectId) => db.getByIndex('topics', 'subjectId', subjectId);
export async function saveTopic(tp) { const name = cleanText(tp.name, 60); if (!name || !tp.subjectId) throw new Error('Invalid topic'); const v = { id: tp.id || uid(), subjectId: tp.subjectId, name, done: !!tp.done }; await db.put('topics', v); changed(); return v; }
export async function removeTopic(id) { await db.del('topics', id); changed(); }
export const tasks = async () => (await db.getAll('tasks')).sort((a, b) => (a.status === 'done') - (b.status === 'done') || (a.deadline || '9999').localeCompare(b.deadline || '9999') || b.priority - a.priority);
export async function saveTask(tk) {
  const title = cleanText(tk.title, 100); if (!title) throw new Error('Title required');
  const deadline = /^\d{4}-\d{2}-\d{2}$/.test(tk.deadline || '') ? tk.deadline : '';
  const v = { id: tk.id || uid(), title, subjectId: tk.subjectId || null, topicId: tk.topicId || null, priority: [1, 2, 3].includes(+tk.priority) ? +tk.priority : 2, deadline, notes: cleanText(tk.notes, 500), estimateMin: Math.max(0, Math.min(1440, Math.round(+tk.estimateMin || 0))), status: tk.status === 'done' ? 'done' : 'todo', completedAt: tk.completedAt || null, created: tk.created || Date.now() };
  await db.put('tasks', v); changed(); return v;
}
export async function toggleTask(id) { const tk = await db.get('tasks', id); if (!tk) return; tk.status = tk.status === 'done' ? 'todo' : 'done'; tk.completedAt = tk.status === 'done' ? Date.now() : null; await db.put('tasks', tk); changed(); }
export async function removeTask(id) { await db.del('tasks', id); changed(); }
export const schedule = async () => (await db.getAll('schedule')).sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
export async function saveBlock(b) { if (parseHM(b.start) == null || parseHM(b.end) == null || parseHM(b.end) <= parseHM(b.start)) throw new Error('Invalid time range'); const v = { id: b.id || uid(), subjectId: b.subjectId || null, weekday: +b.weekday, start: b.start, end: b.end, label: cleanText(b.label, 40) }; await db.put('schedule', v); changed(); return v; }
export async function removeBlock(id) { await db.del('schedule', id); changed(); }
export const routines = async () => (await db.getAll('routines')).sort((a, b) => a.start.localeCompare(b.start));
export async function saveRoutine(r) { const title = cleanText(r.title, 40); if (!title || parseHM(r.start) == null || parseHM(r.end) == null) throw new Error('Invalid routine'); const days = [...new Set((r.days || []).map(Number).filter((d) => d >= 0 && d <= 6))]; const v = { id: r.id || uid(), title, start: r.start, end: r.end, days: days.length ? days : [0, 1, 2, 3, 4, 5, 6], category: r.category || 'other', color: COLORS.includes(r.color) ? r.color : COLORS[1], enabled: r.enabled !== false }; await db.put('routines', v); changed(); return v; }
export async function removeRoutine(id) { await db.del('routines', id); changed(); }
export const routineDone = async (id, key = dateKey()) => !!(await db.get('routineLog', `${id}:${key}`));
export async function toggleRoutine(id, key = dateKey()) { const k = `${id}:${key}`; if (await db.get('routineLog', k)) await db.del('routineLog', k); else await db.put('routineLog', { id: k, dateKey: key, routineId: id }); changed(); }
export const SAMPLE_ROUTINE = [['routine_fajr', '05:00', '05:30', 'worship'], ['routine_university', '09:00', '14:00', 'study'], ['routine_study', '17:00', '19:00', 'study'], ['routine_quran', '20:00', '20:30', 'worship'], ['routine_exercise', '18:00', '18:45', 'health'], ['routine_sleep', '23:00', '23:59', 'rest']];
// ---- timeline (24h strip; positions use logical properties so it mirrors in RTL) ----
export async function timelineEl(key = dateKey(), now = Date.now()) {
  const wd = weekdayOf(key), rs = (await routines()).filter((r) => r.enabled && r.days.includes(wd)), sc = (await schedule()).filter((b) => b.weekday === wd), subs = new Map((await subjects()).map((s) => [s.id, s]));
  const pos = (hm) => (parseHM(hm) / 1440) * 100, bar = (s, e, color, label, cls) => h('div', { class: 'tl-bar ' + cls, title: `${label} ${fmtHM(s)}–${fmtHM(e)}`, style: { insetInlineStart: pos(s) + '%', width: Math.max(1.2, pos(e) - pos(s)) + '%', background: color } }, h('span', null, label));
  const day = prayer.getDay(key), marks = [];
  if (day) for (const p of prayer.PRAYERS) { const m = minutesOfDay(day.times[p]); marks.push(h('div', { class: 'tl-mark', title: `${t('p_' + p)} ${fmtHM(hmFromMin(m))}`, style: { insetInlineStart: (m / 1440) * 100 + '%' } }, h('i'), h('span', null, t('p_' + p)))); }
  const nowM = key === dateKey(now) ? minutesOfDay(now) : null;
  return h('div', { class: 'timeline', role: 'img', 'aria-label': t('daily_timeline') },
    h('div', { class: 'tl-lane' }, rs.map((r) => bar(r.start, r.end, r.color, r.title.startsWith('routine_') ? t(r.title) : r.title, 'routine'))),
    h('div', { class: 'tl-lane' }, sc.map((b) => bar(b.start, b.end, subs.get(b.subjectId)?.color || COLORS[0], subs.get(b.subjectId)?.name || b.label || t('study'), 'block'))),
    h('div', { class: 'tl-axis' }, marks, nowM != null ? h('div', { class: 'tl-now', style: { insetInlineStart: (nowM / 1440) * 100 + '%' } }) : null),
    h('div', { class: 'tl-hours' }, [0, 6, 12, 18, 24].map((x) => h('span', { style: { insetInlineStart: (x / 24) * 100 + '%' } }, x === 24 ? '' : fmtHM(`${pad(x)}:00`)))));
}
// ---- views ----
const prioLabel = (p) => t('prio_' + p);
async function taskModal(tk) {
  const subs = await subjects(), a = tk || { title: '', priority: 2, deadline: '', notes: '', estimateMin: 0 };
  const title = h('input', { type: 'text', maxlength: 100, value: a.title }), sub = h('select', null, h('option', { value: '' }, t('no_subject')), subs.map((s) => h('option', { value: s.id, selected: s.id === a.subjectId }, s.name))), pr = h('select', null, [1, 2, 3].map((p) => h('option', { value: p, selected: p === a.priority }, prioLabel(p)))), dl = h('input', { type: 'date', value: a.deadline }), est = h('input', { type: 'number', min: 0, max: 1440, value: a.estimateMin }), notes = h('textarea', { rows: 3, maxlength: 500 }, a.notes || '');
  modal(tk ? t('edit_task') : t('new_task'), h('div', { class: 'form' }, field(t('title'), title), field(t('subject'), sub), field(t('priority'), pr), field(t('deadline'), dl), field(t('estimate_min'), est), field(t('notes'), notes)),
    [{ label: t('cancel') }, { label: t('save'), primary: true, onClick: async () => { try { await saveTask({ ...a, title: title.value, subjectId: sub.value, priority: pr.value, deadline: dl.value, estimateMin: est.value, notes: notes.value }); } catch { toast(t('title_required'), { kind: 'warn' }); return false; } } }]);
}
async function tasksTab(root) {
  const subs = new Map((await subjects()).map((s) => [s.id, s])), all = await tasks(), today = dateKey();
  const open = all.filter((x) => x.status !== 'done'), done = all.filter((x) => x.status === 'done');
  const row = (tk) => h('div', { class: 'task' + (tk.status === 'done' ? ' done' : '') },
    h('button', { class: 'check' + (tk.status === 'done' ? ' on' : ''), role: 'checkbox', 'aria-checked': tk.status === 'done', 'aria-label': t('complete'), onclick: () => toggleTask(tk.id) }, tk.status === 'done' ? icon('check', 16) : null),
    h('div', { class: 'task-main' }, h('strong', { dir: 'auto' }, tk.title), h('div', { class: 'muted small' }, subs.get(tk.subjectId) ? h('span', { class: 'dot', style: { background: subs.get(tk.subjectId).color } }) : null, subs.get(tk.subjectId)?.name, tk.deadline ? h('span', { class: tk.deadline < today && tk.status !== 'done' ? 'late' : '' }, ' · ', fmtDate(Date.parse(tk.deadline + 'T12:00:00Z'), 'short')) : null, tk.estimateMin ? ` · ${tk.estimateMin} ${t('min')}` : '', ' · ', h('span', { class: 'prio p' + tk.priority }, prioLabel(tk.priority))), tk.notes ? h('div', { class: 'muted small', dir: 'auto' }, tk.notes) : null),
    h('button', { class: 'icon-btn', 'aria-label': t('edit'), onclick: () => taskModal(tk) }, icon('edit', 18)), h('button', { class: 'icon-btn', 'aria-label': t('delete'), onclick: async () => { if (await confirmDialog(t('confirm_delete'), { danger: true })) removeTask(tk.id); } }, icon('trash', 18)));
  add(root, h('div', { class: 'row between' }, h('h3', null, t('tasks')), h('button', { class: 'btn primary', onclick: () => taskModal(null) }, icon('plus', 18), t('new_task'))),
    h('div', { class: 'card glass' }, open.length ? open.map(row) : empty(t('no_tasks'))), done.length ? h('details', { class: 'card glass' }, h('summary', null, `${t('completed')} (${done.length})`), done.slice(0, 30).map(row)) : null);
}
async function subjectsTab(root) {
  const subs = await subjects();
  const edit = (s) => { const n = h('input', { type: 'text', maxlength: 40, value: s?.name || '' }), c = h('input', { type: 'text', maxlength: 60, value: s?.course || '' }); let color = s?.color || COLORS[0];
    const sw = h('div', { class: 'chips' }, COLORS.map((col) => h('button', { type: 'button', class: 'swatch' + (col === color ? ' on' : ''), style: { background: col }, 'aria-label': col, onclick: (e) => { color = col; sw.querySelectorAll('.swatch').forEach((x) => x.classList.remove('on')); e.currentTarget.classList.add('on'); } })));
    modal(s ? t('edit_subject') : t('new_subject'), h('div', { class: 'form' }, field(t('subject'), n), field(t('course'), c), field(t('color'), sw)), [{ label: t('cancel') }, { label: t('save'), primary: true, onClick: async () => { try { await saveSubject({ ...s, name: n.value, course: c.value, color }); } catch { toast(t('title_required'), { kind: 'warn' }); return false; } } }]); };
  const topicsFor = async (s, box) => { clear(box); const list = await topics(s.id); for (const tp of list) box.append(h('div', { class: 'row between topic' }, h('label', { class: 'row gap' }, h('input', { type: 'checkbox', checked: tp.done, onchange: (e) => saveTopic({ ...tp, done: e.target.checked }) }), h('span', { dir: 'auto', class: tp.done ? 'strike' : '' }, tp.name)), h('button', { class: 'icon-btn sm', 'aria-label': t('delete'), onclick: () => removeTopic(tp.id) }, icon('x', 14)))); const inp = h('input', { type: 'text', maxlength: 60, placeholder: t('new_topic') }); box.append(h('div', { class: 'row gap' }, inp, h('button', { class: 'btn', onclick: async () => { if (inp.value.trim()) await saveTopic({ subjectId: s.id, name: inp.value }); } }, icon('plus', 16)))); };
  root.append(h('div', { class: 'row between' }, h('h3', null, t('subjects')), h('button', { class: 'btn primary', onclick: () => edit(null) }, icon('plus', 18), t('new_subject'))));
  if (!subs.length) root.append(h('div', { class: 'card glass' }, empty(t('no_subjects'))));
  for (const s of subs) { const box = h('div', { class: 'topics' }); topicsFor(s, box); root.append(h('details', { class: 'card glass subject' }, h('summary', null, h('span', { class: 'dot lg', style: { background: s.color } }), h('strong', { dir: 'auto' }, s.name), s.course ? h('span', { class: 'muted', dir: 'auto' }, ' · ' + s.course) : null), box, h('div', { class: 'row gap' }, h('button', { class: 'btn', onclick: () => edit(s) }, icon('edit', 16), t('edit')), h('button', { class: 'btn danger', onclick: async () => { if (await confirmDialog(t('confirm_delete'), { danger: true })) removeSubject(s.id); } }, icon('trash', 16), t('delete'))))); }
}
async function scheduleTab(root) {
  const subs = await subjects(), blocks = await schedule();
  const edit = () => { const wd = h('select', null, [0, 1, 2, 3, 4, 5, 6].map((d) => h('option', { value: d }, t('wd_' + d)))), sub = h('select', null, h('option', { value: '' }, t('no_subject')), subs.map((s) => h('option', { value: s.id }, s.name))), st = h('input', { type: 'time', value: '17:00' }), en = h('input', { type: 'time', value: '18:00' });
    modal(t('new_block'), h('div', { class: 'form' }, field(t('weekday'), wd), field(t('subject'), sub), field(t('from'), st), field(t('to'), en)), [{ label: t('cancel') }, { label: t('save'), primary: true, onClick: async () => { try { await saveBlock({ weekday: wd.value, subjectId: sub.value, start: st.value, end: en.value }); } catch { toast(t('invalid_range'), { kind: 'warn' }); return false; } } }]); };
  root.append(h('div', { class: 'row between' }, h('h3', null, t('study_schedule')), h('button', { class: 'btn primary', onclick: edit }, icon('plus', 18), t('new_block'))));
  const byDay = [0, 1, 2, 3, 4, 5, 6].map((d) => [d, blocks.filter((b) => b.weekday === d)]);
  root.append(h('div', { class: 'week-grid' }, byDay.map(([d, bs]) => h('div', { class: 'card glass day-col' }, h('strong', null, t('wd_' + d)), bs.length ? bs.map((b) => { const s = subs.find((x) => x.id === b.subjectId); return h('div', { class: 'block', style: { borderInlineStartColor: s?.color || COLORS[0] } }, h('span', null, s?.name || b.label || t('study')), h('small', { class: 'muted' }, `${fmtHM(b.start)}–${fmtHM(b.end)}`), h('button', { class: 'icon-btn sm', 'aria-label': t('delete'), onclick: () => removeBlock(b.id) }, icon('x', 14))); }) : h('small', { class: 'muted' }, '—')))));
}
async function routineTab(root) {
  const rs = await routines(), key = dateKey(), wd = weekdayOf(key);
  const edit = (r) => { const a = r || { title: '', start: '07:00', end: '08:00', days: [0, 1, 2, 3, 4, 5, 6], color: COLORS[1] }; const ti = h('input', { type: 'text', maxlength: 40, value: a.title.startsWith?.('routine_') ? t(a.title) : a.title }), st = h('input', { type: 'time', value: a.start }), en = h('input', { type: 'time', value: a.end }); const days = new Set(a.days); let color = a.color;
    const dayBtns = [0, 1, 2, 3, 4, 5, 6].map((d) => { const b = h('button', { type: 'button', class: 'chip' + (days.has(d) ? ' on' : ''), onclick: () => { days.has(d) ? days.delete(d) : days.add(d); b.classList.toggle('on'); } }, t('wd_s' + d)); return b; });
    const sw = h('div', { class: 'chips' }, COLORS.map((col) => h('button', { type: 'button', class: 'swatch' + (col === color ? ' on' : ''), style: { background: col }, 'aria-label': col, onclick: (e) => { color = col; sw.querySelectorAll('.swatch').forEach((x) => x.classList.remove('on')); e.currentTarget.classList.add('on'); } })));
    modal(r ? t('edit_routine') : t('new_routine'), h('div', { class: 'form' }, field(t('title'), ti), field(t('from'), st), field(t('to'), en), field(t('repeat'), h('div', { class: 'chips' }, dayBtns)), field(t('color'), sw)), [{ label: t('cancel') }, { label: t('save'), primary: true, onClick: async () => { try { await saveRoutine({ ...a, title: ti.value, start: st.value, end: en.value, days: [...days], color }); } catch { toast(t('title_required'), { kind: 'warn' }); return false; } } }]); };
  const logs = new Set((await db.getByIndex('routineLog', 'dateKey', key)).map((l) => l.routineId));
  root.append(h('div', { class: 'card glass' }, h('h3', null, t('daily_timeline')), await timelineEl(key)),
    h('div', { class: 'row between' }, h('h3', null, t('routines')), h('div', { class: 'row gap' }, !rs.length ? h('button', { class: 'btn', onclick: async () => { for (const [ti, s, e, c] of SAMPLE_ROUTINE) await saveRoutine({ title: ti, start: s, end: e, category: c }); } }, t('add_sample')) : null, h('button', { class: 'btn primary', onclick: () => edit(null) }, icon('plus', 18), t('new_routine')))));
  const card = h('div', { class: 'card glass' });
  if (!rs.length) card.append(empty(t('no_routines')));
  for (const r of rs) card.append(h('div', { class: 'task' }, h('button', { class: 'check' + (logs.has(r.id) ? ' on' : ''), role: 'checkbox', 'aria-checked': logs.has(r.id), 'aria-label': t('complete'), disabled: !r.days.includes(wd), onclick: () => toggleRoutine(r.id) }, logs.has(r.id) ? icon('check', 16) : null), h('div', { class: 'task-main' }, h('strong', { dir: 'auto' }, r.title.startsWith('routine_') ? t(r.title) : r.title), h('div', { class: 'muted small' }, `${fmtHM(r.start)}–${fmtHM(r.end)} · `, r.days.length === 7 ? t('every_day') : r.days.map((d) => t('wd_s' + d)).join(' '))), switchEl(r.enabled, (v) => saveRoutine({ ...r, enabled: v }), t('enabled')), h('button', { class: 'icon-btn', 'aria-label': t('edit'), onclick: () => edit(r) }, icon('edit', 18)), h('button', { class: 'icon-btn', 'aria-label': t('delete'), onclick: async () => { if (await confirmDialog(t('confirm_delete'), { danger: true })) removeRoutine(r.id); } }, icon('trash', 18))));
  root.append(card);
}
export function renderPlanner(root, tab = 'tasks') {
  const body = h('div', { class: 'stack' });
  const draw = async () => { clear(body); await ({ tasks: tasksTab, subjects: subjectsTab, schedule: scheduleTab, routine: routineTab }[tab] || tasksTab)(body); };
  root.append(body); draw(); return on('study:changed', draw);
}
