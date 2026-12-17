// STUDYBUD boot: storage -> settings -> content -> prayer data -> scheduler -> UI.
import * as db from './database.js';
import * as settings from './settings.js';
import * as content from './content-database.js';
import * as prayer from './prayer-times.js';
import * as weather from './weather.js';
import * as scheduler from './scheduler.js';
import * as notifications from './notifications.js';
import * as sound from './sound.js';
import * as timer from './timer.js';
import * as stopwatch from './stopwatch.js';
import * as pomo from './pomodoro.js';
import * as router from './router.js';
import * as quran from './quran.js';
import { startTicker } from './ticker.js';
import { on, emit } from './events.js';
import { h, clear, $ } from './utils.js';
import { icon } from './icons.js';
import { t, applyLanguage } from './translations.js';
import { toast, lang } from './ui.js';
import { keyOfNow } from './app-helpers.js';
import { renderDashboard } from './views/dashboard.js';
import { renderClockTools } from './views/clock-tools.js';
import { renderPrayer } from './views/prayer.js';
import { renderQuran } from './views/quran.js';
import { renderFasting } from './views/fasting.js';
import { renderCalendar } from './views/calendar.js';
import { renderStudy } from './views/study.js';
import { renderFocus } from './views/focus.js';
import { renderReminders } from './views/reminders.js';
import { renderSettings } from './views/settings.js';
const NAV = [['dashboard', 'dashboard', 'home'], ['clock/timer', 'clock_tools', 'timer'], ['prayer', 'prayer_times', 'sunrise'], ['quran', 'quran_adhkar', 'book'], ['fasting', 'fasting', 'calendar'], ['study/tasks', 'study', 'cap'], ['focus', 'focus', 'target'], ['calendar', 'calendar', 'list'], ['reminders/history', 'reminders', 'bell'], ['settings/general', 'settings', 'sliders']];
const NAVKEY = { dashboard: 'dashboard', clock: 'clock', prayer: 'prayer', quran: 'quran', fasting: 'fasting', study: 'study', focus: 'focus', calendar: 'calendar', reminders: 'reminders', settings: 'settings' };
function applyTheme() {
  const th = settings.get('general.theme'); if (th === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = th;
  const dark = th === 'dark' || (th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name=theme-color]')?.setAttribute('content', dark ? '#171B22' : '#F4F6FA');
}
function buildShell() {
  const app = $('#app'); clear(app);
  const themeBtn = h('button', { class: 'icon-btn', 'aria-label': t('theme'), title: t('theme'), onclick: async () => { const order = ['auto', 'light', 'dark'], cur = settings.get('general.theme'); await settings.set('general.theme', order[(order.indexOf(cur) + 1) % 3]); toast(t(settings.get('general.theme')), { duration: 1.5 }); } }, icon('contrast', 20));
  const langBtn = h('button', { class: 'icon-btn lang-btn', 'aria-label': t('language'), title: t('language'), onclick: () => settings.set('general.language', lang() === 'ar' ? 'en' : 'ar') }, lang() === 'ar' ? 'EN' : 'ع');
  const banner = h('div', { class: 'banner', id: 'audio-banner', hidden: sound.isUnlocked() || sessionStorage.getItem('sb-banner') === '0' }, icon('bell', 18), h('span', null, t('enable_banner')), h('button', { class: 'btn primary sm', onclick: async () => { sound.unlock(); await notifications.requestPermission(); $('#audio-banner').hidden = true; sound.play('chime'); } }, t('enable_alerts')), h('button', { class: 'icon-btn sm', 'aria-label': t('dismiss'), onclick: () => { sessionStorage.setItem('sb-banner', '0'); $('#audio-banner').hidden = true; } }, icon('x', 16)));
  app.append(h('a', { class: 'skip', href: '#main' }, t('skip_to_content')),
    h('nav', { class: 'rail', 'aria-label': t('main_nav') }, h('a', { class: 'brand', href: '#/dashboard' }, icon('clock', 24), h('span', null, 'STUDYBUD')), h('ul', null, NAV.map(([href, label, ic]) => h('li', null, h('a', { href: `#/${href}`, 'data-nav': NAVKEY[href.split('/')[0]], 'aria-label': t(label) }, icon(ic, 22), h('span', null, t(label))))))),
    h('div', { class: 'main-col' }, h('header', { class: 'topbar' }, h('a', { class: 'brand mobile', href: '#/dashboard' }, 'STUDYBUD'), h('div', { class: 'row gap' }, !db.isPersistent() ? h('span', { class: 'pill warn', title: t('memory_only_hint') }, t('memory_only')) : null, langBtn, themeBtn)), banner, h('main', { id: 'main', tabindex: '-1' })),
    h('div', { id: 'toasts', class: 'toasts', 'aria-live': 'polite' }));
  router.setRoot($('#main'));
  setActiveNav();
}
function setActiveNav() { const c = router.getCurrent(); document.querySelectorAll('.rail a[data-nav]').forEach((a) => { const on_ = a.dataset.nav === c?.nav; a.classList.toggle('on', on_); on_ ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }); }
function defineRoutes() {
  const d = router.define;
  d('dashboard', renderDashboard, 'dashboard'); d('clock/:tab', renderClockTools, 'clock'); d('prayer', renderPrayer, 'prayer'); d('quran/:tab/:sub', renderQuran, 'quran'); d('quran/:tab', renderQuran, 'quran'); d('fasting', renderFasting, 'fasting');
  d('calendar', renderCalendar, 'calendar'); d('study/:tab', renderStudy, 'study'); d('focus', renderFocus, 'focus'); d('reminders/:tab', renderReminders, 'reminders'); d('settings/:tab', renderSettings, 'settings');
  d('clock', (r) => renderClockTools(r, {}), 'clock'); d('quran', (r) => renderQuran(r, {}), 'quran'); d('study', (r) => renderStudy(r, {}), 'study'); d('reminders', (r) => renderReminders(r, {}), 'reminders'); d('settings', (r) => renderSettings(r, {}), 'settings');
}
async function reloadPrayerData() { prayer.invalidate(); await prayer.loadAround(keyOfNow()).catch(() => {}); await scheduler.rebuild(); emit('prayer:updated', prayer.status()); }
async function boot() {
  try {
    await db.openDB(); await settings.load(); await content.loadContent();
    applyLanguage(); applyTheme();
    $('#app').textContent = ''; $('#app').append(h('div', { class: 'boot' }, h('div', { class: 'spinner' }), h('p', null, t('loading'))));
    await Promise.all([timer.load(), stopwatch.load(), pomo.load()]);
    await prayer.loadAround(keyOfNow()).catch((e) => console.warn(e));
    quran.getDay().then((q) => scheduler.setQuranDone(q.completed));
    await scheduler.init(); notifications.init(); scheduler.setFocusActive(pomo.isFocusRunning());
    weather.refresh().catch(() => {}); prayer.startAutoRefresh(); setInterval(() => weather.refresh().catch(() => {}), 15 * 60000);
    defineRoutes(); buildShell(); await router.start($('#main'));
    document.addEventListener('route', setActiveNav);
    document.addEventListener('pointerdown', () => sound.unlock(), { once: true });
    on('tick', (now) => scheduler.onTick(now).catch((e) => console.error(e)));
    on('resumed', () => scheduler.onTick(Date.now()));
    on('online', () => { reloadPrayerData(); weather.refresh({ force: true }).catch(() => {}); });
    on('quran:changed', (q) => scheduler.setQuranDone(q.completed && q.dateKey === keyOfNow()));
    on('alarms:changed', () => scheduler.rebuild()); on('prayer:updated', () => scheduler.rebuild());
    on('pomodoro:changed', () => scheduler.setFocusActive(pomo.isFocusRunning() || router.getCurrent()?.nav === 'focus'));
    on('settings:changed', async ({ key }) => {
      if (key === 'general.language' || key === 'general.addressing' || key === '*') { applyLanguage(); buildShell(); router.render(); }
      if (key === 'general.theme' || key === '*') applyTheme();
      if (key === 'general.timeFormat' || key === 'general.dateFormat' || key === 'clock.seconds' || key === 'clock.style' || key === 'general.timezone') router.render();
      if (/^(location\.|prayer\.(provider|method|school|hijriAdjust))/.test(key) || key === 'general.timezone' || key === '*') { await reloadPrayerData(); weather.refresh({ force: true }).catch(() => {}); }
      else if (scheduler.SCHEDULE_KEYS.test(key)) await scheduler.rebuild();
      if (/^weather\./.test(key)) weather.refresh({ force: true }).catch(() => {});
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
    startTicker();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
    window.__studybud = { db, settings, scheduler, prayer, router }; // for diagnostics only
  } catch (e) {
    console.error(e); const app = $('#app'); clear(app); app.append(h('div', { class: 'boot' }, h('h2', null, 'STUDYBUD'), h('p', null, 'Could not start the app.'), h('button', { class: 'btn', onclick: () => location.reload() }, 'Reload')));
  }
}
boot();
