// Shared UI helpers: formatting, toasts, modals, confirm.
import { h, clear, pad } from './utils.js';
import { icon } from './icons.js';
import * as settings from './settings.js';
import { parts, getZone } from './tz.js';
import { t } from './translations.js';
export const lang = () => settings.get('general.language');
export function fmtTime(ms, { seconds = false, ampm = true } = {}) {
  const p = parts(ms), is12 = settings.get('general.timeFormat') === '12';
  let hh = p.h, suffix = '';
  if (is12) { suffix = hh >= 12 ? t('pm') : t('am'); hh = hh % 12 || 12; }
  const core = `${is12 ? hh : pad(hh)}:${pad(p.mi)}${seconds ? ':' + pad(p.s) : ''}`;
  return is12 && ampm ? `${core} ${suffix}` : core;
}
export function fmtHM(hm) { const [a, b] = hm.split(':').map(Number); const d = new Date(Date.UTC(2000, 0, 1, a, b)); return fmtTimeUTC(d); }
function fmtTimeUTC(d) {
  const hh0 = d.getUTCHours(), mm = d.getUTCMinutes();
  if (settings.get('general.timeFormat') === '24') return `${pad(hh0)}:${pad(mm)}`;
  return `${hh0 % 12 || 12}:${pad(mm)} ${hh0 >= 12 ? t('pm') : t('am')}`;
}
const locale = () => (lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');
export function fmtDate(ms, style) {
  style = style || settings.get('general.dateFormat');
  const tz = getZone();
  if (style === 'iso') { const p = parts(ms); return `${p.y}-${pad(p.mo)}-${pad(p.d)}`; }
  const opts = style === 'short' ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' };
  return new Intl.DateTimeFormat(locale(), { ...opts, timeZone: tz }).format(ms);
}
export const fmtWeekday = (ms, width = 'long') => new Intl.DateTimeFormat(locale(), { weekday: width, timeZone: getZone() }).format(ms);
export const fmtMonthYear = (ms) => new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: getZone() }).format(ms);
export const fmtNum = (n, d = 0) => Number(n).toLocaleString(lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', { maximumFractionDigits: d });
// ---- toasts ----
let toastRoot;
export function toast(msg, { kind = 'info', duration, title, link } = {}) {
  toastRoot = toastRoot || document.getElementById('toasts');
  if (!toastRoot) return;
  const sec = duration ?? settings.get('notify.durationSec') ?? 8;
  const el = h('div', { class: `toast toast-${kind}`, role: 'status' },
    h('div', { class: 'toast-body', onclick: link ? () => { location.hash = link; close(); } : null, style: link ? { cursor: 'pointer' } : null }, title && h('strong', null, title), h('span', { dir: 'auto' }, msg)),
    h('button', { class: 'icon-btn sm', 'aria-label': t('dismiss'), onclick: () => close() }, icon('x', 16)));
  let closed = false;
  const close = () => { if (closed) return; closed = true; el.classList.add('out'); setTimeout(() => el.remove(), 250); };
  toastRoot.append(el);
  while (toastRoot.children.length > 4) toastRoot.firstChild.remove();
  setTimeout(close, sec * 1000);
  return close;
}
// ---- modal ----
export function modal(title, body, actions = [], { wide = false } = {}) {
  const prev = document.activeElement;
  const back = h('div', { class: 'modal-back' });
  const dlg = h('div', { class: 'modal glass' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-head' }, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': t('close'), onclick: () => close() }, icon('x'))),
    h('div', { class: 'modal-body' }, body),
    actions.length ? h('div', { class: 'modal-actions' }, actions.map((a) => h('button', { class: `btn ${a.primary ? 'primary' : ''} ${a.danger ? 'danger' : ''}`, onclick: async () => { const r = await a.onClick?.(); if (r !== false) close(); } }, a.label))) : null);
  back.append(dlg);
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  document.body.append(back);
  (dlg.querySelector('input,select,textarea,button.primary') || dlg.querySelector('button'))?.focus();
  return close;
}
export function confirmDialog(message, { danger = false, okLabel } = {}) {
  return new Promise((res) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; res(v); } };
    const close = modal(t('confirm'), h('p', null, message), [
      { label: t('cancel'), onClick: () => finish(false) },
      { label: okLabel || t('ok'), primary: !danger, danger, onClick: () => finish(true) },
    ]);
    // closing via Esc / X resolves false
    const obs = new MutationObserver(() => { if (!document.body.contains(document.querySelector('.modal-back'))) { finish(false); obs.disconnect(); } });
    obs.observe(document.body, { childList: true });
  });
}
export function empty(text, action) { return h('div', { class: 'empty' }, h('p', null, text), action || null); }
export function field(label, input, hint) { return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input, hint && h('span', { class: 'hint' }, hint)); }
export function segmented(options, value, onChange, aria) {
  const wrap = h('div', { class: 'segmented', role: 'group', 'aria-label': aria || '' });
  const draw = (v) => { clear(wrap); for (const [val, label] of options) wrap.append(h('button', { type: 'button', class: String(val) === String(v) ? 'on' : '', 'aria-pressed': String(val) === String(v), onclick: () => { onChange(val); draw(val); } }, label)); };
  draw(value); return wrap;
}
export function switchEl(checked, onChange, label) {
  const i = h('input', { type: 'checkbox', role: 'switch', checked, 'aria-label': label || '', onchange: (e) => onChange(e.target.checked) });
  return h('span', { class: 'switch' }, i, h('span', { class: 'track' }));
}
