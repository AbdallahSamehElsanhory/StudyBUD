# STUDYBUD — Web Edition

Smart desk clock and study companion: a standalone, dependency-free web app (HTML + CSS + vanilla ES modules).
Everything runs in your browser and your data stays on your device (IndexedDB). No account, no paid service, no build step.

## Requirements
- A modern browser: Chrome/Edge 100+, Firefox 100+, Safari 16+ (uses ES modules, IndexedDB, Web Workers, Intl with the `islamic-umalqura` calendar).
- **To run it:** any static file server. Python 3 *or* Node.js is the easiest.
- **To run the tests (optional):** Node.js 18+ (unit tests), Python 3.9+ with `pip install playwright` and `playwright install chromium` (end-to-end tests).
- Internet is optional: it is only needed for official prayer times (AlAdhan) and weather (Open-Meteo). See *Offline*.

## Run locally

### Windows
1. Install Python 3 from python.org (tick **Add python.exe to PATH**) — or Node.js.
2. Double-click **`start-server.bat`** in this folder. It starts a server and opens http://localhost:8080.
   Manual alternative (PowerShell, inside the folder): `py -m http.server 8080` or `python -m http.server 8080` or `npx serve -l 8080 .`, then open http://localhost:8080.

### macOS / Linux
`./start-server.sh` (or `python3 -m http.server 8080`) then open http://localhost:8080.

Why a server? ES modules and Service Workers do not work from `file://`. `localhost` is a *secure context*, so notifications, the Service Worker and PWA install work. To use it on other devices, host the folder on any **HTTPS** static host (GitHub Pages, Netlify, your own server). Plain `http://192.168.x.x` is not a secure context: the app works but system notifications and install are disabled by the browser.

**Install as an app / use offline:** browser menu → *Install STUDYBUD* (Chrome/Edge) or *Add to Home Screen* (iOS). After the first load the Service Worker caches the whole app (verified by a test that reloads with the network disabled).

## Run the tests
```bash
cd tests
npm install && npm test                     # 5 unit suites (Node + fake-indexeddb)
cd .. && python3 -m http.server 8765 &      # server for the browser tests
cd tests && python3 ui2.py                  # 39 end-to-end checks (mocked APIs, fake clock)
python3 ui3.py                              # 24 more end-to-end checks (feature flows, import/export, true offline reload)
python3 ../tools/contrast.py                # WCAG contrast of every text/background token pair
python3 ../tools/audit_content.py           # re-verify religious content against the source editions (run tools/fetch_sources.sh first; edit SRC path)
```
Windows: use `py` instead of `python3` and run the server in a second terminal.

## Project structure
```
├── assets/
│   ├── fonts/
│   └── icons/
│       ├── icon-192.png
│       ├── icon-512.png
│       └── icon.svg
├── css/
│   ├── base.css
│   ├── components.css
│   ├── layout.css
│   ├── responsive.css
│   ├── themes.css
│   └── variables.css
├── data/
│   ├── adhkar-ar.json
│   ├── adhkar-en.json
│   ├── islamic-reminders-ar.json
│   ├── islamic-reminders-en.json
│   ├── motivational-ar.json
│   └── motivational-en.json
├── js/
│   ├── providers/
│   ├── views/
│   │   ├── calendar.js
│   │   ├── clock-tools.js
│   │   ├── dashboard.js
│   │   ├── fasting.js
│   │   ├── focus.js
│   │   ├── prayer.js
│   │   ├── quran.js
│   │   ├── reminders.js
│   │   ├── settings.js
│   │   └── study.js
│   ├── adhkar.js
│   ├── alarms.js
│   ├── analytics.js
│   ├── app-helpers.js
│   ├── app.js
│   ├── clock.js
│   ├── content-database.js
│   ├── database.js
│   ├── events.js
│   ├── fasting.js
│   ├── hijri-calendar.js
│   ├── icons.js
│   ├── local-calc.js
│   ├── net.js
│   ├── notifications.js
│   ├── pomodoro.js
│   ├── prayer-times.js
│   ├── quran.js
│   ├── router.js
│   ├── scheduler.js
│   ├── settings.js
│   ├── sound.js
│   ├── stopwatch.js
│   ├── storage.js
│   ├── study-planner.js
│   ├── ticker.js
│   ├── timer.js
│   ├── translations.js
│   ├── tz.js
│   ├── ui.js
│   ├── utils.js
│   └── weather.js
├── tests/
│   ├── package.json
│   ├── t_basic.mjs
│   ├── t_content.mjs
│   ├── t_i18n.mjs
│   ├── t_sched.mjs
│   ├── t_study.mjs
│   ├── ui2.py
│   └── ui3.py
├── tools/
│   ├── arnorm.py
│   ├── audit_content.py
│   ├── build_content.py
│   ├── build_motivational.py
│   ├── contrast.py
│   ├── ctx.py
│   ├── fetch_sources.sh
│   ├── find.py
│   ├── islamic_spec.py
│   └── motivational_src.txt
├── README.md
├── index.html
├── manifest.json
├── start-server.bat
├── start-server.sh
└── sw.js
```
Key modules: `js/scheduler.js` (the only place that decides when notifications fire), `js/notifications.js` (how they look), `js/database.js` (IndexedDB, migrations, export/import), `js/prayer-times.js` + `js/local-calc.js` (providers), `js/tz.js` (all wall-clock logic, Egypt DST via `Intl`).

## External APIs (all replaceable, all optional)
| Service | Used for | Provider module | If unavailable |
|---|---|---|---|
| AlAdhan `api.aladhan.com` | Official prayer times (Egyptian General Authority of Survey, Shafi'i Asr, Alexandria) | `js/prayer-times.js` adapter `aladhan` | cached month is used, else offline astronomical calculation (flagged *approximate*) |
| Open-Meteo `api.open-meteo.com`, `geocoding-api.open-meteo.com` | Weather and city search | `js/weather.js` | stale cache, else the weather chip says unavailable |
No API keys are used or stored. Add a prayer provider with `registerProvider({id, fetchMonth})`.

## Offline behaviour and limitations
- After the first load the app starts and works fully offline: clock, timers, stopwatch, alarms, tasks, Pomodoro, Quran/Adhkar/fasting, Hijri dates, cached prayer times and local prayer calculation.
- **A closed browser cannot fire alarms or reminders** and a sleeping device cannot either; browsers offer no reliable background scheduling without a push server. While the app is open (also in a background tab) events fire reliably; on reopening, missed events are listed and the schedule recalculated. System notifications need permission and are best-effort. Use the ESP32 edition for an always-on clock.
- Browsers block sound until you interact with the page; the first-run banner unlocks it.
- Offline prayer times are astronomical calculations (accurate to a few minutes), not an official timetable.
- Hijri dates use Umm al-Qura with a −3…+3 day adjustment; Egyptian moon sighting can differ by a day, which matters for White Days.
- Several tabs: only one "leader" tab fires events (Web Locks) to avoid duplicate alerts.
- iOS/Safari PWAs have stricter background and notification limits.

## Known issues
- Religious content is **not human-reviewed**: every item is flagged *pending human review* in the UI. Fewer than 200 religious items (94) by design; scholar quotations are excluded because none could be verified.
- Arabic Egyptian-dialect text and the gendered forms were written without a native-speaker review; please review before wider release.
- Tested in headless Chromium only; Firefox/Safari were not exercised.
- National Park and Amiri fonts are bundled (SIL OFL 1.1, licenses in `assets/fonts/`).
- Large `assets/fonts/*.ttf` files (~1 MB) are loaded on first visit.

## Features

| Area | Features |
|---|---|
| Dashboard | Bento grid: live clock (12/24h, seconds toggle), Gregorian + Hijri date, weather, 24h day-line, next prayer + countdown, quick controls, daily overview, Quran/fasting strip, missed-event list |
| Clock tools | Multiple timers (presets, background-safe), stopwatch with laps (ms), multiple alarms (weekday repeat, one-time, snooze, 4 synthesised sounds, volume) |
| Prayer | AlAdhan provider (Egyptian General Authority of Survey, Shafi'i Asr by default, Alexandria, Africa/Cairo), month cache, offline local astronomical fallback (flagged *approximate*), manual correction, per-prayer reminders, 5-minute follow-up, whole-month table |
| Quran & Adhkar | Daily pages/target/streak, 13:00 personal reminder, morning Adhkar (Fajr + 30 min) and evening Adhkar (Maghrib − 60 min) following the real schedule, tap counters |
| Fasting | Mondays, Thursdays, White Days (13–15 Hijri) with reasons, countdown, eve/before-Fajr reminders, history; Ramadan, Eid and Tashreeq handled |
| Study | Subjects/topics/tasks (priority, deadline, notes), weekly schedule, routines + daily timeline, Pomodoro (25/5, 50/10, custom, long breaks), Focus mode, analytics |
| Notifications | One scheduler: prayer + follow-up, Adhkar, Quran, fasting, alarms, timers, study, and random motivational / Quran-Sunnah messages every 5–15 min (alternating, no repeats, quiet hours) |
| Settings | General, Clock, Prayer, Notifications, Study, Data (export/import/backups/clear), Hardware (info) |

Languages: Arabic (RTL, Amiri) and English (LTR, National Park). **Arabic addressing** is a Male/Female setting (default Male) applied to UI text, notifications and motivational messages.

## Architecture notes

- `events.js` pub/sub bus; modules never call each other's internals.
- `database.js` IndexedDB + numbered migrations + snapshots + export/import validation + in-memory fallback. `settings.js` validates every value against a schema; invalid stored values fall back to defaults.
- `tz.js` all wall-clock logic through `Intl` for the configured zone (Egypt DST handled by the tz database).
- `scheduler.js` the **only** place that decides when notifications fire (mandatory first, dedupe, missed detection, quiet hours, focus rules, tab-leader lock). `notifications.js` only decides how they look.
- `prayer-times.js` provider adapters (`aladhan`, `local`) behind one interface; add a provider with `registerProvider({id, fetchMonth})`. `weather.js` (Open-Meteo) is separate. `net.js` gives timeout + retry/backoff.
- Timers, stopwatch and Pomodoro store timestamps (`endAt`), never counters, so they survive throttled tabs, reloads and sleep.
- `ticker.js` heartbeat from a Web Worker; on resume the scheduler does a catch-up pass.

## Religious content policy
Arabic Quran/Hadith text is **extracted by script** (`tools/build_content.py`) from digital editions (Quran: risan/quran-json v3.1.2; Bukhari & Muslim: AhmedBaset/hadith-json), never typed from memory; `tools/audit_content.py` re-verifies every item. English is an original paraphrase of the meaning, not an official translation. Every item carries `source`, `verification` and `needsHumanReview: true` and the UI shows "pending human review". Hadith numbers use the digital edition's numbering (not Fath al-Bari). **Scholar quotations were excluded** because none could be verified against a primary source; the schema supports them when verified. The 1 PM Quran message is shown as a personal reminder and is never attributed to anyone. Final review by a knowledgeable person is recommended before relying on the content. Count: 94 religious items (84 reminders + 10 Adhkar) and 202 motivational messages (fewer than 200 religious items by design: accuracy over quota).

## Fonts & licenses
Amiri and National Park (SIL Open Font License 1.1) from `github.com/google/fonts`; license texts in `assets/fonts/`.


## Deploy / update
Static files only. After changing any file, bump `VERSION` in `sw.js` so installed copies refresh. Export a backup from Settings → Data before major changes.
#   S t u d y B U D  
 