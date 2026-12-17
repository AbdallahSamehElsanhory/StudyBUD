import * as settings from '../settings.js';
import * as db from '../database.js';
import * as prayer from '../prayer-times.js';
import * as weather from '../weather.js';
import * as sound from '../sound.js';
import * as notifications from '../notifications.js';
import * as scheduler from '../scheduler.js';
import { searchLocation } from '../weather.js';
import { isValidZone } from '../tz.js';
import { h, clear, debounce } from '../utils.js';
import { icon } from '../icons.js';
import { t } from '../translations.js';
import { field, toast, switchEl, segmented, confirmDialog, modal, lang } from '../ui.js';
import { emit } from '../events.js';
const row = (label, ctl, hint) => h('div', { class: 'srow' }, h('div', { class: 'srow-text' }, h('div', null, label), hint ? h('div', { class: 'muted small' }, hint) : null), h('div', { class: 'srow-ctl' }, ctl));
const sw = (key, label, hint) => row(label, switchEl(settings.get(key), (v) => settings.set(key, v), label), hint);
const num = (key, label, { min, max, step = 1, unit } = {}, hint) => { const i = h('input', { type: 'number', min, max, step, value: settings.get(key), 'aria-label': label, onchange: async () => { try { await settings.set(key, +i.value); i.classList.remove('bad'); } catch { i.classList.add('bad'); toast(t('invalid_value'), { kind: 'warn' }); i.value = settings.get(key); } } }); return row(label, h('span', { class: 'row gap' }, i, unit ? h('small', { class: 'muted' }, unit) : null), hint); };
const sel = (key, label, opts, hint) => { const s = h('select', { 'aria-label': label, onchange: () => settings.set(key, s.value) }, opts.map(([v, l]) => h('option', { value: v, selected: String(v) === String(settings.get(key)) }, l))); return row(label, s, hint); };
const hm = (key, label, hint) => { const i = h('input', { type: 'time', value: settings.get(key), 'aria-label': label, onchange: () => i.value && settings.set(key, i.value).catch(() => toast(t('invalid_value'), { kind: 'warn' })) }); return row(label, i, hint); };
const seg = (key, label, opts, hint) => row(label, segmented(opts, settings.get(key), (v) => settings.set(key, v), label), hint);
const group = (title, ...kids) => h('section', { class: 'card glass sgroup' }, h('h3', null, title), ...kids);
const PRAYER_KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
function general() {
  const tz = h('input', { type: 'text', list: 'tzlist', value: settings.get('general.timezone'), onchange: async () => { if (tz.value === 'device' || isValidZone(tz.value)) await settings.set('general.timezone', tz.value); else { toast(t('invalid_timezone'), { kind: 'warn' }); tz.value = settings.get('general.timezone'); } } });
  const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['Africa/Cairo', 'UTC'];
  const q = h('input', { type: 'search', placeholder: t('search_city') }), res = h('div', { class: 'loc-results' });
  const search = async () => { clear(res); if (q.value.trim().length < 2) return; try { const r = await searchLocation(q.value.trim()); if (!r.length) res.append(h('p', { class: 'muted' }, t('no_results'))); for (const l of r) res.append(h('button', { class: 'btn', onclick: async () => { await settings.setMany({ 'location.name': l.name.slice(0, 80), 'location.lat': l.lat, 'location.lng': l.lng, ...(l.tz ? { 'general.timezone': l.tz } : {}) }); toast(t('location_set', { name: l.name })); render(); } }, l.name)); } catch { res.append(h('p', { class: 'muted' }, t('offline_search'))); } };
  return [group(t('general'),
    seg('general.language', t('language'), [['ar', 'العربية'], ['en', 'English']]),
    seg('general.addressing', t('addressing'), [['male', t('male')], ['female', t('female')]], t('addressing_hint')),
    seg('general.theme', t('theme'), [['auto', t('auto')], ['light', t('light')], ['dark', t('dark')]]),
    seg('general.timeFormat', t('time_format'), [['12', '12h'], ['24', '24h']]),
    sel('general.dateFormat', t('date_format'), [['long', t('df_long')], ['short', t('df_short')], ['iso', 'YYYY-MM-DD']]),
    row(t('timezone'), tz, t('timezone_hint')), h('datalist', { id: 'tzlist' }, zones.map((z) => h('option', { value: z }))),
    sw('general.soundEnabled', t('sound_enabled')), row(t('volume'), h('input', { type: 'range', min: 0, max: 100, value: Math.round(settings.get('general.volume') * 100), onchange: (e) => settings.set('general.volume', e.target.value / 100) }))),
  group(t('location'), h('p', null, h('strong', null, settings.get('location.name')), h('span', { class: 'muted' }, ` (${settings.get('location.lat').toFixed(3)}, ${settings.get('location.lng').toFixed(3)})`)), row(t('search_city'), h('span', { class: 'row gap' }, q, h('button', { class: 'btn', onclick: search }, icon('refresh', 16), t('search')))), res,
    num('location.lat', t('latitude'), { min: -90, max: 90, step: 0.0001 }), num('location.lng', t('longitude'), { min: -180, max: 180, step: 0.0001 }), h('p', { class: 'muted small' }, t('location_hint')))];
}
const clockTab = () => [group(t('clock'), sw('clock.seconds', t('show_seconds')), seg('clock.style', t('clock_style'), [['light', t('cs_light')], ['bold', t('cs_bold')]]), sw('clock.showWeather', t('show_weather')), sw('weather.on', t('weather_on')), seg('weather.units', t('units'), [['c', '°C'], ['f', '°F']]), num('weather.refreshMin', t('weather_refresh'), { min: 15, max: 360 }, t('weather_cache_hint')))];
function prayerTab() {
  return [group(t('prayer_calc'), sel('prayer.provider', t('provider'), [['aladhan', 'AlAdhan (API)'], ['local', t('src_local')]], t('provider_hint')),
    sel('prayer.method', t('method'), Object.entries(prayer.METHODS).map(([k, v]) => [k, v])), seg('prayer.school', t('asr_method'), [['0', t('asr_standard')], ['1', t('asr_hanafi')]]),
    num('prayer.hijriAdjust', t('hijri_adjust'), { min: -3, max: 3 }, t('hijri_adjust_hint')), seg('prayer.hijriRollover', t('hijri_rollover'), [['midnight', t('midnight')], ['maghrib', t('at_maghrib')]]), num('prayer.refreshHours', t('refresh_interval'), { min: 1, max: 168, unit: t('h') })),
  group(t('prayer_reminders'), sw('prayer.reminders', t('prayer_reminders_on')), sw('prayer.followUp', t('followup_on'), t('followup_hint')), num('prayer.followUpMin', t('followup_min'), { min: 1, max: 30, unit: t('min') }), sw('prayer.chimeLoop', t('chime_loop')), sw('prayer.sunriseReminder', t('sunrise_reminder')),
    ...PRAYER_KEYS.filter((p) => p !== 'sunrise').map((p) => sw(`prayer.${p}.on`, t('p_' + p)))),
  group(t('prayer_adjust'), h('p', { class: 'muted small' }, t('prayer_adjust_hint')), ...PRAYER_KEYS.map((p) => h('div', { class: 'srow' }, h('div', { class: 'srow-text' }, t('p_' + p)), h('div', { class: 'srow-ctl row gap' }, h('label', { class: 'small muted' }, t('manual_corr'), num2(`prayer.${p}.manual`, -30, 30)), p === 'sunrise' ? null : h('label', { class: 'small muted' }, t('reminder_offset'), num2(`prayer.${p}.offset`, -60, 60)))))),
  group(t('adhkar_quran'), sw('adhkar.morning.on', t('adhkar_morning')), num('adhkar.morning.afterFajrMin', t('after_fajr_min'), { min: 0, max: 240, unit: t('min') }), sw('adhkar.evening.on', t('adhkar_evening')), num('adhkar.evening.beforeMaghribMin', t('before_maghrib_min'), { min: 0, max: 240, unit: t('min') }), sw('quran.reminder.on', t('quran_reminder')), hm('quran.reminder.time', t('quran_time')), num('quran.targetPages', t('daily_target'), { min: 1, max: 604, unit: t('pages') })),
  group(t('fasting'), sw('fasting.on', t('fasting_reminders')), sw('fasting.monday', t('fast_tag_monday')), sw('fasting.thursday', t('fast_tag_thursday')), sw('fasting.whiteDays', t('fast_tag_white13')), sw('fasting.eveBefore', t('fast_eve')), hm('fasting.eveTime', t('fast_eve_time')), sw('fasting.beforeFajr', t('fast_before_fajr')), num('fasting.beforeFajrMin', t('fast_before_fajr_min'), { min: 10, max: 120, unit: t('min') }))];
}
function num2(key, min, max) { const i = h('input', { type: 'number', class: 'mini', min, max, value: settings.get(key), onchange: async () => { try { await settings.set(key, +i.value); } catch { toast(t('invalid_value'), { kind: 'warn' }); i.value = settings.get(key); } } }); return i; }
function notifTab() {
  const perm = typeof Notification === 'undefined' ? t('unsupported') : Notification.permission;
  return [group(t('notifications'), sw('notify.motivational', t('motivational_msgs')), sw('notify.islamic', t('islamic_msgs')), num('notify.minMin', t('interval_min'), { min: 1, max: 60, unit: t('min') }), num('notify.maxMin', t('interval_max'), { min: 1, max: 120, unit: t('min') }, t('interval_hint')), num('notify.durationSec', t('toast_duration'), { min: 3, max: 30, unit: t('sec') }),
    sw('notify.quietOn', t('quiet_hours')), hm('notify.quietFrom', t('quiet_from')), hm('notify.quietTo', t('quiet_to')), sw('notify.quietReminders', t('quiet_reminders'), t('quiet_hint')),
    sw('notify.os', t('os_notifications')), row(t('permission'), h('span', { class: 'row gap' }, h('span', { class: 'pill' }, perm), h('button', { class: 'btn', onclick: async () => { sound.unlock(); const r = await notifications.requestPermission(); toast(r); render(); } }, t('enable_alerts')))), h('p', { class: 'muted small' }, t('tests'))),
    group(t('test_notifications'), h('div', { class: 'row gap wrap' }, [['prayer', t('test_prayer')], ['followup', t('test_followup')], ['motivational', t('test_motivational')], ['islamic', t('test_islamic')], ['quran', t('test_quran')], ['adhkar', t('test_adhkar')]].map(([c, l]) => h('button', { class: 'btn', onclick: () => { sound.unlock(); emit('notify:fire', { key: 'test:' + c + Date.now(), category: c, cls: 'mandatory', fireAt: Date.now(), payload: { prayer: 'dhuhr', of: 'test', period: 'morning', dateKey: '' } }); } }, l)))),
    group(t('reliability'), h('p', null, t('reliability_1')), h('p', null, t('reliability_2')), h('p', null, t('reliability_3')))];
}
const studyTab = () => [group(t('study'), num('study.focusMin', t('focus_min'), { min: 1, max: 180, unit: t('min') }), num('study.breakMin', t('break_min'), { min: 1, max: 60, unit: t('min') }), num('study.longBreakMin', t('long_break_min'), { min: 1, max: 90, unit: t('min') }), num('study.sessionsBeforeLong', t('sessions_before_long'), { min: 2, max: 8 }), sw('study.autoStartNext', t('auto_start_next')), num('study.dailyGoalMin', t('daily_goal_min'), { min: 10, max: 960, unit: t('min') }), sw('study.focusSuppressOptional', t('focus_suppress_optional')), sw('study.focusSuppressPrayer', t('focus_suppress_prayer'), t('focus_suppress_prayer_hint')))];
async function dataTab() {
  const backups = (await db.getAll('backups')).sort((a, b) => b.ts - a.ts), persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => { const f = file.files[0]; if (!f) return; if (f.size > 20e6) return toast(t('file_too_big'), { kind: 'warn' }); let data; try { data = JSON.parse(await f.text()); } catch { return toast(t('invalid_json'), { kind: 'warn' }); } const v = db.validateExport(data); if (!v.ok) return modal(t('import_failed'), h('ul', null, v.errors.map((e) => h('li', null, e)))); const mode = await new Promise((res) => { modal(t('import_data'), h('div', null, h('p', null, t('import_summary', { n: Object.values(v.counts).reduce((a, b) => a + b, 0) })), h('p', { class: 'muted small' }, t('import_backup_note'))), [{ label: t('cancel'), onClick: () => res(null) }, { label: t('merge'), onClick: () => res('merge') }, { label: t('replace'), danger: true, onClick: () => res('replace') }]); }); if (!mode) return; try { await db.importAll(data, mode); await settings.load(); toast(t('import_done'), { kind: 'ok' }); setTimeout(() => location.reload(), 600); } catch (e) { toast(String(e.message), { kind: 'warn' }); } } });
  return [group(t('backup_restore'), h('div', { class: 'row gap wrap' }, h('button', { class: 'btn primary', onclick: async () => { const blob = new Blob([JSON.stringify(await db.exportAll(), null, 1)], { type: 'application/json' }), a = h('a', { href: URL.createObjectURL(blob), download: `studybud-backup-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); a.remove(); }}, icon('download', 18), t('export')), h('button', { class: 'btn', onclick: () => file.click() }, icon('upload', 18), t('import')), h('button', { class: 'btn', onclick: async () => { await db.snapshot('manual'); toast(t('backup_created')); render(); } }, icon('save', 18), t('create_backup'))), file,
    h('h4', null, t('local_backups')), backups.length ? h('ul', { class: 'plain' }, backups.map((b) => h('li', { class: 'row between' }, h('span', { class: 'small' }, `${new Date(b.ts).toLocaleString(lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')} · ${b.reason}`), h('button', { class: 'btn', onclick: async () => { if (await confirmDialog(t('restore_confirm'), { danger: true })) { await db.restoreBackup(b.id); await settings.load(); location.reload(); } } }, t('restore'))))) : h('p', { class: 'muted' }, t('no_backups'))),
    group(t('storage'), row(t('persistent_storage'), h('span', { class: 'row gap' }, h('span', { class: 'pill' }, persisted ? t('yes') : t('no')), !persisted && navigator.storage?.persist ? h('button', { class: 'btn', onclick: async () => { toast((await navigator.storage.persist()) ? t('granted') : t('denied')); render(); } }, t('request')) : null)), row(t('engine'), h('span', { class: 'pill' }, db.isPersistent() ? 'IndexedDB' : t('memory_only')))),
    group(t('danger_zone'), h('button', { class: 'btn danger', onclick: () => { const inp = h('input', { type: 'text', placeholder: 'DELETE' }); modal(t('clear_data'), h('div', null, h('p', null, t('clear_confirm')), inp), [{ label: t('cancel') }, { label: t('clear_data'), danger: true, onClick: async () => { if (inp.value !== 'DELETE') { toast(t('type_delete'), { kind: 'warn' }); return false; } await db.wipe(); localStorage.clear(); location.reload(); } }]); } }, icon('trash', 18), t('clear_data')), h('button', { class: 'btn', onclick: async () => { if (await confirmDialog(t('reset_settings_confirm'))) { await settings.resetAll(); render(); } } }, t('reset_settings')))];
}
const hardwareTab = () => [group(t('hardware'), h('p', null, t('hardware_web_note')), h('p', { class: 'muted' }, t('hardware_esp32_note')))];
const TABS = { general, clock: clockTab, prayer: prayerTab, notifications: notifTab, study: studyTab, data: dataTab, hardware: hardwareTab };
let render = () => {};
export function renderSettings(root, { tab }) {
  tab = TABS[tab] ? tab : 'general'; const body = h('div', { class: 'stack' });
  render = async () => { const y = window.scrollY; clear(body); body.append(...(await TABS[tab]())); window.scrollTo(0, y); };
  root.append(h('h1', null, t('settings')), h('div', { class: 'tabs', role: 'tablist' }, Object.keys(TABS).map((k) => h('a', { href: `#/settings/${k}`, role: 'tab', class: k === tab ? 'on' : '', 'aria-selected': k === tab }, t('set_' + k)))), body);
  return render();
}
