// Alarm manager: multiple alarms, weekday repeat, one-time, snooze, sounds. Firing is done by scheduler.js; ringing UI by notifications.js.
import * as db from './database.js';
import * as sound from './sound.js';
import * as settings from './settings.js';
import { emit, on } from './events.js';
import { h, clear, uid, cleanText, parseHM } from './utils.js';
import { icon } from './icons.js';
import { t } from './translations.js';
import { dateKey, addDays, timeAt } from './tz.js';
import { field, modal, switchEl, confirmDialog, toast } from './ui.js';
import { fmtHM } from './ui.js';
export const list = async () => (await db.getAll('alarms')).sort((a, b) => a.time.localeCompare(b.time));
/** One-time alarms ring at the next occurrence of the time (today if still ahead, otherwise tomorrow). */
export function nextDate(time, now = Date.now()) { const k = dateKey(now); return timeAt(k, time) > now ? k : addDays(k, 1); }
export function validate(a) {
  const name = cleanText(a.name, 40), time = a.time;
  if (parseHM(time) == null) throw new Error('Invalid time');
  const repeatDays = [...new Set((a.repeatDays || []).map(Number).filter((d) => d >= 0 && d <= 6))].sort();
  const snoozeMin = Math.min(60, Math.max(1, Math.round(+a.snoozeMin || 9)));
  const volume = Math.min(1, Math.max(0.05, +a.volume || 1));
  const sd = sound.SOUNDS.includes(a.sound) ? a.sound : 'beep';
  return { id: a.id || uid(), name, time, repeatDays, date: repeatDays.length ? null : a.date || nextDate(time), enabled: a.enabled !== false, sound: sd, snoozeMin, volume };
}
export async function save(a) { const v = validate(a); await db.put('alarms', v); emit('alarms:changed'); return v; }
export async function remove(id) { await db.del('alarms', id); emit('alarms:changed'); }
export async function setEnabled(id, on_) { const a = await db.get('alarms', id); if (!a) return; a.enabled = on_; if (on_ && !a.repeatDays?.length) a.date = nextDate(a.time); await db.put('alarms', a); emit('alarms:changed'); }
on('notify:fire', async (ev) => { if (ev.category !== 'alarm') return; const a = await db.get('alarms', ev.payload.alarmId); if (a && !a.repeatDays?.length) { a.enabled = false; await db.put('alarms', a); emit('alarms:changed'); } });
const DAYS = [0, 1, 2, 3, 4, 5, 6];
function editor(existing) {
  const a = existing || { name: '', time: '07:00', repeatDays: [], sound: 'beep', snoozeMin: 9, volume: 1 };
  const name = h('input', { type: 'text', maxlength: 40, value: a.name, placeholder: t('alarm_name') }), time = h('input', { type: 'time', value: a.time, required: true });
  const days = new Set(a.repeatDays || []);
  const dayBtns = DAYS.map((d) => { const b = h('button', { type: 'button', class: 'chip' + (days.has(d) ? ' on' : ''), 'aria-pressed': days.has(d), onclick: () => { days.has(d) ? days.delete(d) : days.add(d); b.classList.toggle('on'); b.setAttribute('aria-pressed', days.has(d)); } }, t('wd_s' + d)); return b; });
  const snd = h('select', null, sound.SOUNDS.map((s) => h('option', { value: s, selected: s === a.sound }, t('snd_' + s)))), snooze = h('input', { type: 'number', min: 1, max: 60, value: a.snoozeMin }), vol = h('input', { type: 'range', min: 5, max: 100, value: Math.round((a.volume ?? 1) * 100) });
  const body = h('div', { class: 'form' }, field(t('label'), name), field(t('time'), time), field(t('repeat'), h('div', { class: 'chips' }, dayBtns), t('repeat_hint')),
    field(t('sound'), h('div', { class: 'row gap' }, snd, h('button', { type: 'button', class: 'btn', onclick: () => { sound.unlock(); sound.play(snd.value, { volume: vol.value / 100 }); } }, icon('volume', 18), t('preview')))),
    field(t('volume'), vol, t('volume_hint')), field(t('snooze_min'), snooze));
  modal(existing ? t('edit_alarm') : t('new_alarm'), body, [{ label: t('cancel') }, { label: t('save'), primary: true, onClick: async () => { try { await save({ ...a, name: name.value, time: time.value, repeatDays: [...days], sound: snd.value, snoozeMin: snooze.value, volume: vol.value / 100, date: null }); } catch { toast(t('invalid_time'), { kind: 'warn' }); return false; } } }]);
}
export function renderAlarms(root) {
  const listEl = h('div', { class: 'alarm-list' });
  const draw = async () => {
    const items = await list(); clear(listEl);
    if (!items.length) listEl.append(h('p', { class: 'muted' }, t('no_alarms')));
    for (const a of items) listEl.append(h('div', { class: 'card glass alarm-card' + (a.enabled ? '' : ' off') },
      h('div', null, h('div', { class: 'big-num sm' }, fmtHM(a.time)), h('div', { class: 'muted' }, a.name || t('alarm'), ' · ', a.repeatDays.length ? (a.repeatDays.length === 7 ? t('every_day') : a.repeatDays.map((d) => t('wd_s' + d)).join(' ')) : t('once'))),
      h('div', { class: 'row gap' }, switchEl(a.enabled, (v) => setEnabled(a.id, v), t('enabled')), h('button', { class: 'icon-btn', 'aria-label': t('edit'), onclick: () => editor(a) }, icon('edit', 18)), h('button', { class: 'icon-btn', 'aria-label': t('delete'), onclick: async () => { if (await confirmDialog(t('confirm_delete'), { danger: true })) remove(a.id); } }, icon('trash', 18)))));
  };
  draw();
  const off = on('alarms:changed', draw);
  root.append(h('div', { class: 'card glass note' }, icon('info', 18), h('p', null, t('alarm_limit_note'))), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { sound.unlock(); editor(null); } }, icon('plus', 18), t('new_alarm'))), listEl);
  return off;
}
