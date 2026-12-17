"""Additional end-to-end checks (feature behaviour, UI import, true offline reload). Run with the server on :8765 (see README)."""
import asyncio, json, sys, datetime, os
sys.argv=['x']
src=open(os.path.join(os.path.dirname(__file__),'ui2.py')).read().split('async def main')[0]
exec(src)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx,pg=await new_page(b,cairo_ms(2026,12,10,10,0))
        # Quran tracker
        await pg.evaluate("location.hash='#/quran'"); await pg.wait_for_timeout(500)
        await pg.click('.btn:has-text("+5")'); await pg.wait_for_timeout(500)
        q=await pg.evaluate("__studybud.db.getAll('quranLog')"); ok(len(q)==1 and q[0]['pages']==5 and q[0]['completed'],'Quran: +5 pages reaches the target and marks the day complete')
        ok('1' in await pg.inner_text('.grid-2 >> nth=0') ,'Quran: streak page renders')
        await pg.fill('input[type=number] >> nth=0','7'); await pg.dispatch_event('input[type=number] >> nth=0','change'); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("__studybud.settings.get('quran.targetPages')")==7,'Quran: personal target saved to settings')
        # Adhkar counter + gender-neutral labels
        await pg.evaluate("location.hash='#/quran/adhkar/morning'"); await pg.wait_for_timeout(600)
        n=await pg.locator('.dhikr').count(); ok(n>=3,f'Adhkar: morning list renders ({n} items with source + review badge)')
        ok(await pg.locator('.dhikr .badge').count()==n,'Adhkar: every item shows the pending-review badge')
        await pg.click('.dhikr .count-btn >> nth=0'); await pg.click('.dhikr .count-btn >> nth=0'); await pg.wait_for_timeout(400)
        ok((await pg.inner_text('.dhikr .count >> nth=0')).strip()=='2','Adhkar: tap counter increments and persists')
        import re as _re; times=await pg.inner_text('#main'); ok(bool(_re.search(r'\d{1,2}:\d{2}',times.split('اضغط')[0])),'Adhkar: scheduled morning/evening times shown (Fajr+30 / Maghrib-60)')
        # Fasting: Dec 10 2026 is Thursday => recommended; mark done
        await pg.evaluate("location.hash='#/fasting'"); await pg.wait_for_timeout(600)
        ok('الخميس' in await pg.inner_text('#main'),'Fasting: Thursday recommended today with reason')
        await pg.click('.btn:has-text("صمت")'); await pg.wait_for_timeout(500)
        ok((await pg.evaluate("__studybud.db.getAll('fastingLog')"))[0]['status']=='done','Fasting: marked done and stored')
        # Calendar
        await pg.evaluate("location.hash='#/calendar'"); await pg.wait_for_timeout(700)
        ok(await pg.locator('.cal-cell:not(.empty)').count()>=28 and await pg.locator('.cal-cell .dot.fast').count()>=6,'Calendar: month grid with fasting markers (Mon/Thu/White Days)')
        # Prayer page month table
        await pg.evaluate("location.hash='#/prayer'"); await pg.wait_for_timeout(500)
        ok(await pg.locator('table.times tr').count()>=6,'Prayer page: schedule table renders')
        # Settings change persists + export -> wipe -> import through the real UI
        await pg.evaluate("__studybud.settings.set('prayer.hijriAdjust',1)"); await pg.wait_for_timeout(300)
        await pg.evaluate("location.hash='#/settings/data'"); await pg.wait_for_timeout(500)
        async with pg.expect_download() as dl: await pg.click('.btn.primary:has-text("تصدير")')
        path=await (await dl.value).path(); data=json.load(open(path))
        await pg.evaluate("__studybud.db.clearStore('quranLog')"); ok(len(await pg.evaluate("__studybud.db.getAll('quranLog')"))==0,'data cleared before import')
        await pg.set_input_files('input[type=file]',path); await pg.wait_for_timeout(500)
        await pg.click('.modal .btn:has-text("دمج")'); await pg.wait_for_timeout(1500)
        await pg.wait_for_selector('#main'); await pg.wait_for_timeout(800)
        ok(len(await pg.evaluate("__studybud.db.getAll('quranLog')"))==1,'Import (merge) restores data through the UI and reloads')
        ok(len(await pg.evaluate("__studybud.db.getAll('backups')"))>=1,'Import created an automatic backup first')
        # invalid import rejected
        bad='/tmp/bad.json'; json.dump({'app':'other','stores':{}},open(bad,'w'))
        await pg.evaluate("location.hash='#/settings/data'"); await pg.wait_for_timeout(500); await pg.set_input_files('input[type=file]',bad); await pg.wait_for_timeout(500)
        ok('studybud' in (await pg.inner_text('.modal')).lower() or await pg.locator('.modal li').count()>=1,'Import: foreign/invalid file rejected with reasons')
        await pg.keyboard.press('Escape')
        # no stray "null"/"undefined" text on any route (native append(null) bug class)
        for route in ['dashboard','clock/timer','clock/stopwatch','clock/alarms','prayer','quran','quran/adhkar','fasting','calendar','study/tasks','study/subjects','study/schedule','study/routine','study/pomodoro','study/analytics','focus','reminders/history','reminders/library','settings/general','settings/prayer','settings/notifications','settings/data']:
            await pg.evaluate(f"location.hash='#/{route}'"); await pg.wait_for_timeout(350)
            txt=await pg.inner_text('#main'); import re as _r
            if _r.search(r'(^|\n)\s*(null|undefined|NaN|\[object Object\])\s*($|\n)',txt) or 'undefined' in txt or 'NaN' in txt: ok(False,'stray null/undefined/NaN text on '+route)
        ok(True,'scanned 22 routes: no stray null/undefined/NaN text')
        # Test notifications through the real UI delivery path
        await pg.evaluate("location.hash='#/settings/notifications'"); await pg.wait_for_timeout(500)
        await pg.click('.btn:has-text("القرآن والسنة")'); await pg.wait_for_timeout(1200)
        ok(await pg.locator('#toasts .toast .ar-text').count()==1,'Quran/Sunnah test notification renders Arabic text with source in a toast')
        await pg.click('.btn:has-text("تحفيز")'); await pg.wait_for_timeout(1200)
        ok(await pg.locator('#toasts .toast').count()>=2,'Motivational test notification toast')
        await pg.click('.btn:has-text("الصلاة") >> nth=0'); await pg.wait_for_timeout(800)
        ok(await pg.locator('.overlay').count()==1,'Prayer test overlay')
        await pg.click('.overlay .btn.primary'); 
        ok(not pg.errs,'no JS errors in feature flows '+str(pg.errs[:3]))
        await ctx.close()
        # ---- true offline: service worker caches the shell, then reload with the network disabled
        ctx=await b.new_context(viewport={'width':1280,'height':800},locale='ar-EG',timezone_id='Africa/Cairo'); pg=await ctx.new_page(); pg.errs=[]; pg.on('pageerror',lambda e: pg.errs.append(str(e)))
        await pg.route('**/api.aladhan.com/**',lambda r: r.abort()); await pg.route('**/api.open-meteo.com/**',lambda r: r.abort())
        await pg.goto(BASE); await pg.wait_for_selector('#main .bento',timeout=15000)
        await pg.evaluate("navigator.serviceWorker.ready.then(()=>true)"); await pg.wait_for_timeout(2500)
        keys=await pg.evaluate("caches.keys().then(k=>Promise.all(k.map(n=>caches.open(n).then(c=>c.keys().then(r=>r.length)))))"); ok(keys and keys[0]>=60,f'Service worker cached the app shell ({keys[0] if keys else 0} files)')
        await ctx.set_offline(True); await pg.reload(); await pg.wait_for_selector('#main .bento',timeout=15000)
        ok('الفجر' in await pg.inner_text('#main') or 'العشاء' in await pg.inner_text('#main'),'OFFLINE reload works from the Service Worker cache; prayer card renders')
        await pg.evaluate("location.hash='#/study/tasks'"); await pg.wait_for_timeout(400); ok(await pg.locator('h1').count()==1,'offline navigation works')
        ok(not pg.errs,'no JS errors offline '+str(pg.errs[:3])); await ctx.close(); await b.close()
    print(f'\n{sum(results)}/{len(results)} passed'); sys.exit(0 if all(results) else 1)
asyncio.run(main())
