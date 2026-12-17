// Notification delivery (DOM side). scheduler.js decides WHEN; this module decides HOW it is shown.
import * as settings from './settings.js';
import * as db from './database.js';
import * as sound from './sound.js';
import * as scheduler from './scheduler.js';
import * as content from './content-database.js';
import * as quran from './quran.js';
import { on, emit } from './events.js';
import { h, sample, uid } from './utils.js';
import { icon } from './icons.js';
import { t } from './translations.js';
import { toast, fmtHM, lang } from './ui.js';
import { fmtTime } from './ui.js';
const PRAYER_MSG = {
  first: {
    ar: ['حان الآن موعد الصلاة، {قوم/قومي} يلا عشان الصلاة. {سيب/سيبي} اللي في إيدك و{اغتنم/اغتنمي} وقت الصلاة.', 'الصلاة أولًا.. {قوم/قومي} {صلّي/صلّي} وارجع {كمّل/كمّلي}، الشغل مش هيهرب.', 'نداء الصلاة وصل. {اترك/اتركي} اللي في إيدك لدقايق، والباقي هيستناك.'],
    en: ["It's prayer time. Get up and pray. Put down what's in your hands and make the most of the prayer's time.", 'Prayer comes first. Go pray and come back to it; your work will still be here.', 'The time for prayer has come. Step away for a few minutes; the rest can wait.'],
  },
  follow: {
    ar: ['{لا تجعل/لا تجعلي} ما في يدك يشغلك عما هو أعظم.', 'ما {تتركه/تتركيه} الآن من عمل {تستطيع/تستطيعين} العودة إليه بعد الصلاة.', '{اجعل/اجعلي} الصلاة أولويتك، و{ستجد/ستجدين} للوقت بركة.'],
    en: ["Don't let what's in your hands distract you from what matters more.", "What you leave now, you can return to after prayer.", 'Make prayer your priority and you will find blessing in your time.'],
  },
};
const HADITH_TAGS = ['congregation', 'mosque', 'time', 'reminder'];
async function logIt(rec) { try { await db.put('notifLog', { ts: Date.now(), ...rec }); if (Math.random() < 0.05) await db.trim('notifLog', 500); } catch { /* ignore */ } }
export async function osNotify(title, body, { tag, urgent = false } = {}) {
  if (!settings.get('notify.os') || !document.hidden || typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  const opts = { body, tag, lang: lang(), dir: lang() === 'ar' ? 'rtl' : 'ltr', requireInteraction: urgent, icon: './assets/icons/icon-192.png' };
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) { await reg.showNotification(title, opts); return true; } new Notification(title, opts); return true; } catch { return false; }
}
export async function requestPermission() { if (typeof Notification === 'undefined') return 'unsupported'; try { return await Notification.requestPermission(); } catch { return Notification.permission; } }
const msg = (pool) => { const l = lang(); const s = sample(pool[l]); return l === 'ar' ? content.resolveGender(s) : s; };
function pickHadith() {
  const all = content.islamic().filter((x) => x.category === 'prayer' && x.tags?.some((g) => HADITH_TAGS.includes(g)) && x.type === 'hadith');
  return all.length ? sample(all) : null;
}
export function hadithCard(item) {
  const ar = lang() === 'ar';
  return h('figure', { class: 'quote' },
    h('blockquote', { class: 'ar-text', lang: 'ar', dir: 'rtl' }, item.ar),
    !ar && item.en ? h('blockquote', { class: 'en-text', lang: 'en' }, item.en) : null,
    h('figcaption', null, ar ? item.sourceAr : item.sourceEn || item.sourceAr, item.needsHumanReview ? h('span', { class: 'badge', title: t('review_hint') }, t('pending_review')) : null));
}
let overlayEl = null;
function closeOverlay() { overlayEl?.remove(); overlayEl = null; }
function prayerOverlay(ev, isFollow) {
  closeOverlay();
  const p = ev.payload.prayer, name = t('p_' + p), text = msg(isFollow ? PRAYER_MSG.follow : PRAYER_MSG.first), item = pickHadith();
  const baseKey = isFollow ? ev.payload.of : ev.key;
  const stop = sound.play('chime', { loop: settings.get('prayer.chimeLoop') });
  const done = (acknowledge) => { stop(); if (acknowledge) scheduler.ack(baseKey); closeOverlay(); };
  overlayEl = h('div', { class: 'overlay', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': name },
    h('div', { class: 'overlay-card glass' },
      h('div', { class: 'overlay-icon' }, icon('sunrise', 34)),
      h('h2', null, isFollow ? t('followup_title', { prayer: name }) : t('prayer_title', { prayer: name })),
      h('p', { class: 'overlay-msg', dir: 'auto' }, text),
      item ? hadithCard(item) : null,
      h('div', { class: 'row gap center wrap' },
        h('button', { class: 'btn primary', onclick: () => done(true) }, t('going_to_pray')),
        !isFollow ? h('button', { class: 'btn', onclick: () => done(false) }, t('remind_me', { min: settings.get('prayer.followUpMin') })) : null,
        h('button', { class: 'btn ghost', onclick: () => done(true) }, t('dismiss')))));
  document.body.append(overlayEl); overlayEl.querySelector('button.primary')?.focus();
  osNotify(isFollow ? t('followup_title', { prayer: name }) : t('prayer_title', { prayer: name }), text, { tag: ev.key, urgent: true });
  logIt({ category: isFollow ? 'followup' : 'prayer', title: name, text });
}
let ringing = null;
function ringAlarm(ev) {
  ringing?.stop();
  const { alarmId, name, sound: snd, snoozeMin } = ev.payload;
  db.get('alarms', alarmId).then((a) => {
    const stop = sound.play(snd || 'beep', { loop: true, volume: a?.volume ?? 1 });
    let el; const end = () => { stop(); el?.remove(); ringing = null; clearTimeout(auto); };
    const auto = setTimeout(end, 120000);
    el = h('div', { class: 'overlay', role: 'alertdialog', 'aria-modal': 'true' }, h('div', { class: 'overlay-card glass' },
      h('div', { class: 'overlay-icon' }, icon('alarm', 34)), h('h2', null, name || t('alarm')), h('p', { class: 'big-num sm' }, fmtTime(Date.now())),
      h('div', { class: 'row gap center' },
        h('button', { class: 'btn', onclick: () => { scheduler.addDynamic({ key: `snooze:${alarmId}:${Date.now()}`, category: 'alarm', fireAt: Date.now() + (snoozeMin || 9) * 60000, cls: 'mandatory', payload: ev.payload }); toast(t('snoozed', { min: snoozeMin || 9 })); end(); } }, t('snooze')),
        h('button', { class: 'btn primary', onclick: end }, t('dismiss')))));
    document.body.append(el); el.querySelector('.primary').focus(); ringing = { stop: end };
  });
  osNotify(name || t('alarm'), fmtTime(Date.now()), { tag: ev.key, urgent: true });
  logIt({ category: 'alarm', title: name || t('alarm'), text: '' });
}
async function handle(ev) {
  const c = ev.category;
  if (c === 'prayer') return prayerOverlay(ev, false);
  if (c === 'followup') return prayerOverlay(ev, true);
  if (c === 'alarm') return ringAlarm(ev);
  if (c === 'timer') { sound.play('bell'); const m = t('timer_finished', { label: ev.payload.label || '' }); toast(m, { kind: 'ok', duration: 15 }); osNotify(t('timer'), m, { tag: ev.key, urgent: true }); return logIt({ category: 'timer', title: t('timer'), text: m }); }
  if (c === 'pomodoro') { sound.play('rise'); toast(ev.payload.text, { kind: 'ok', duration: 15, title: t('pomodoro') }); osNotify(t('pomodoro'), ev.payload.text, { tag: ev.key }); return logIt({ category: 'study', title: t('pomodoro'), text: ev.payload.text }); }
  if (c === 'sunrise') { const m = t('sunrise_msg'); toast(m, { title: t('p_sunrise') }); return logIt({ category: c, title: t('p_sunrise'), text: m }); }
  if (c === 'adhkar') { const m = t(ev.payload.period === 'morning' ? 'adhkar_morning_msg' : 'adhkar_evening_msg'); sound.play('chime'); toast(m, { title: t('adhkar'), kind: 'ok', duration: 12, link: '#/quran' }); osNotify(t('adhkar'), m, { tag: ev.key }); return logIt({ category: c, title: t('adhkar'), text: m }); }
  if (c === 'quran') { const m = quran.PERSONAL_REMINDER[lang()]; sound.play('chime'); toast(lang() === 'ar' ? content.resolveGender(m) : m, { title: t('quran'), duration: 12 }); osNotify(t('quran'), m, { tag: ev.key }); return logIt({ category: c, title: t('quran'), text: m }); }
  if (c === 'fasting') { const m = t(ev.payload.when === 'tomorrow' ? 'fast_tomorrow_msg' : 'fast_today_msg') + ' ' + ev.payload.reasons.map((r) => t('fast_r_' + r)).join(' · '); toast(m, { title: t('fasting'), duration: 12 }); osNotify(t('fasting'), m, { tag: ev.key }); return logIt({ category: c, title: t('fasting'), text: m }); }
  if (c === 'motivational' || c === 'islamic') {
    const item = await content.pickRandom(c); if (!item) return;
    const ar = lang() === 'ar';
    if (c === 'motivational') { toast(item.text, { title: t('motivation') }); logIt({ category: c, title: t('motivation'), text: item.text, contentId: item.id }); osNotify(t('motivation'), item.text, { tag: ev.key }); }
    else {
      const text = ar ? item.ar : item.en || item.ar;
      toast(h('span', null, h('span', { class: 'ar-text', lang: 'ar', dir: 'rtl' }, item.ar), !ar && item.en ? h('em', { class: 'toast-en' }, item.en) : null, h('small', { class: 'toast-src' }, ar ? item.sourceAr : item.sourceEn || item.sourceAr)), { title: t('knowledge'), duration: 14 });
      logIt({ category: c, title: t('knowledge'), text, contentId: item.id, source: ar ? item.sourceAr : item.sourceEn }); osNotify(t('knowledge'), text, { tag: ev.key });
    }
  }
}
export function init() {
  on('notify:fire', (ev) => handle(ev).catch((e) => console.error('notify', e)));
  on('scheduler:missed', () => emit('missed:changed'));
}
export const closeAll = closeOverlay;
