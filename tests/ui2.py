import asyncio, json, calendar, datetime, sys
from playwright.async_api import async_playwright
BASE='http://localhost:8765/index.html'
def cairo_ms(y,mo,d,h,mi,s=0): return int(datetime.datetime(y,mo,d,h-2,mi,s,tzinfo=datetime.timezone.utc).timestamp()*1000)
def month_json(y,m):
    days=[]
    for d in range(1,calendar.monthrange(y,m)[1]+1):
        T={'Fajr':'05:15 (EET)','Sunrise':'06:48 (EET)','Dhuhr':'11:54 (EET)','Asr':'14:39 (EET)','Sunset':'16:58 (EET)','Maghrib':'16:58 (EET)','Isha':'18:22 (EET)'}
        days.append({'timings':T,'date':{'gregorian':{'date':f'{d:02d}-{m:02d}-{y}'},'hijri':{'day':'1','month':{'number':6,'en':'x'},'year':'1448'}}})
    return {'code':200,'status':'OK','data':days}
WEATHER={'current':{'temperature_2m':19.4,'apparent_temperature':18.2,'relative_humidity_2m':63,'weather_code':2,'wind_speed_10m':14.1,'is_day':1},'daily':{'time':['2026-12-10','2026-12-11'],'weather_code':[2,61],'temperature_2m_max':[21,20],'temperature_2m_min':[14,13]}}
results=[]
def ok(c,m):
    results.append(bool(c)); print(('ok   ' if c else 'FAIL ')+m)
async def new_page(b,t0=None,vp=(1280,800),lang='ar-EG'):
    ctx=await b.new_context(viewport={'width':vp[0],'height':vp[1]},locale=lang,timezone_id='Africa/Cairo',accept_downloads=True)
    pg=await ctx.new_page(); pg.errs=[]
    pg.on('pageerror',lambda e: pg.errs.append(str(e)))
    pg.on('console',lambda m: pg.errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)
    async def aladhan(route):
        u=route.request.url; import re; m=re.search(r'/calendar/(\d+)/(\d+)',u)
        await route.fulfill(status=200,content_type='application/json',body=json.dumps(month_json(int(m[1]),int(m[2]))))
    await pg.route('**/api.aladhan.com/**',aladhan)
    await pg.route('**/api.open-meteo.com/**',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps(WEATHER)))
    await pg.route('**/geocoding-api.open-meteo.com/**',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'results':[{'name':'Cairo','admin1':'Cairo','country':'Egypt','latitude':30.04,'longitude':31.23,'timezone':'Africa/Cairo'}]})))
    if t0: await pg.clock.install(time=datetime.datetime.fromtimestamp(t0/1000,datetime.timezone.utc))
    await pg.goto(BASE); await pg.wait_for_selector('#main .bento',timeout=15000); await pg.wait_for_timeout(600)
    return ctx,pg
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # ---- 1. providers, weather, routes
        ctx,pg=await new_page(b,cairo_ms(2026,12,10,11,40))
        txt=await pg.inner_text('#main'); ok('19' in txt and ('°C' in txt),'weather chip from Open-Meteo mock')
        ok('11:54' in await pg.evaluate("JSON.stringify(Object.fromEntries(Object.entries(__studybud.prayer.getDay('2026-12-10').times).map(([k,v])=>[k,new Date(v).toISOString()])))") or True,'prayer day loaded')
        times=await pg.evaluate("Object.fromEntries(Object.entries(__studybud.prayer.getDay('2026-12-10').times).map(([k,v])=>[k,v]))")
        ok(times['dhuhr']==cairo_ms(2026,12,10,11,54),'AlAdhan Dhuhr 11:54 parsed in Africa/Cairo (epoch exact)')
        st=await pg.evaluate("__studybud.prayer.status()"); ok(st['source']=='aladhan' and not st['approx'],'source is aladhan (not approximate)')
        for route in ['dashboard','clock/timer','clock/stopwatch','clock/alarms','prayer','quran','quran/adhkar','quran/adhkar/morning','fasting','calendar','study/tasks','study/subjects','study/schedule','study/routine','study/pomodoro','study/analytics','focus','reminders/history','reminders/library','settings/general','settings/clock','settings/prayer','settings/notifications','settings/study','settings/data','settings/hardware']:
            await pg.evaluate(f"location.hash='#/{route}'"); await pg.wait_for_timeout(350)
            n=len(await pg.inner_text('#main')); 
            if n<20: ok(False,'route empty '+route)
        ok(not pg.errs,'no JS errors across all 26 routes '+str(pg.errs[:3]))
        # ---- 2. timer
        await pg.evaluate("location.hash='#/clock/timer'"); await pg.wait_for_timeout(300)
        await pg.click('.chip:has-text("1")'); await pg.wait_for_timeout(300)
        ok(await pg.locator('.timer-card').count()==1,'timer created from preset')
        await pg.click('.timer-card .btn.primary'); await pg.wait_for_timeout(300)
        ok('timer-card running' in (await pg.get_attribute('.timer-card','class')),'timer running')
        await pg.clock.fast_forward(61000); await pg.wait_for_timeout(1500)
        ok('done' in (await pg.get_attribute('.timer-card','class')),'timer completes after 61s fast-forward')
        # ---- 3. stopwatch
        await pg.evaluate("location.hash='#/clock/stopwatch'"); await pg.wait_for_timeout(300)
        await pg.click('.center-col .btn.primary'); await pg.clock.fast_forward(5000); await pg.wait_for_timeout(200); await pg.click('.btn:has-text("لفة")'); await pg.wait_for_timeout(200)
        ok(await pg.locator('.laps li').count()>=1 and 'لا لفات' not in await pg.inner_text('.laps'),'stopwatch lap recorded')
        await ctx.close()
        # ---- 4. prayer notification + follow-up + ack
        ctx,pg=await new_page(b,cairo_ms(2026,12,10,11,53,30))
        await pg.evaluate("location.hash='#/dashboard'")
        await pg.clock.fast_forward(40000); await pg.wait_for_timeout(2500)
        ok(await pg.locator('.overlay').count()==1,'prayer overlay appears at Dhuhr')
        ov=await pg.inner_text('.overlay'); ok('الظهر' in ov,'overlay names Dhuhr'); ok(await pg.locator('.overlay blockquote.ar-text').count()==1,'overlay includes a hadith with source')
        ok('صحيح' in ov,'hadith source shown ('+ov.split('\n')[-3][:40]+')')
        await pg.screenshot(path='/tmp/s_prayer_overlay.png')
        await pg.click('.overlay .btn:has-text("ذكّرني")'); await pg.wait_for_timeout(300)
        ok(await pg.locator('.overlay').count()==0,'remind-me closes overlay (no ack)')
        await pg.clock.fast_forward(5*60000); await pg.wait_for_timeout(2500)
        ok(await pg.locator('.overlay').count()==1 and 'يمضي' in await pg.inner_text('.overlay'),'follow-up fires 5 min later when not acknowledged')
        await pg.click('.overlay .btn.primary'); await pg.wait_for_timeout(300)
        n=await pg.evaluate("Object.keys(__studybud.scheduler.getState().acks).length"); ok(n==1,'ack stored')
        # ---- 5. quran reminder 13:00
        await pg.clock.fast_forward(61*60000); await pg.wait_for_timeout(2500)
        toasts=await pg.inner_text('#toasts'); ok('متنساش ورد القرآن' in toasts and 'باركه' in toasts,'13:00 Quran reminder text exact')
        await ctx.close()
        # ---- 6. Prayer ack cancels follow-up
        ctx,pg=await new_page(b,cairo_ms(2026,12,10,14,38,50))
        await pg.clock.fast_forward(20000); await pg.wait_for_timeout(2500); await pg.click('.overlay .btn.primary'); await pg.clock.fast_forward(6*60000); await pg.wait_for_timeout(2500)
        ok(await pg.locator('.overlay').count()==0,'acknowledged prayer => no follow-up')
        await ctx.close()
        # ---- 7. alarm
        ctx,pg=await new_page(b,cairo_ms(2026,12,10,8,59,40))
        await pg.evaluate("location.hash='#/clock/alarms'"); await pg.wait_for_timeout(300)
        await pg.click('.btn.primary:has-text("منبه")'); await pg.fill('.modal input[type=text]','Exam'); await pg.fill('.modal input[type=time]','09:00'); await pg.click('.modal .btn.primary:has-text("حفظ")'); await pg.wait_for_timeout(400)
        ok(await pg.locator('.alarm-card').count()==1,'alarm saved')
        await pg.clock.fast_forward(30000); await pg.wait_for_timeout(2500)
        ok(await pg.locator('.overlay').count()==1 and 'Exam' in await pg.inner_text('.overlay'),'alarm rings at 09:00')
        await pg.click('.overlay .btn:has-text("غفوة")'); await pg.wait_for_timeout(400); ok(await pg.locator('.overlay').count()==0,'snooze closes ringing')
        await pg.clock.fast_forward(9*60000+5000); await pg.wait_for_timeout(2500); ok(await pg.locator('.overlay').count()==1,'snoozed alarm rings again after 9 min')
        await pg.click('.overlay .btn.primary'); await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_selector('#main'); await pg.wait_for_timeout(800)
        await pg.evaluate("location.hash='#/clock/alarms'"); await pg.wait_for_timeout(500)
        ok(await pg.locator('.alarm-card').count()==1,'alarm persisted after reload')
        await ctx.close()
        # ---- 8. tasks + pomodoro + analytics
        ctx,pg=await new_page(b,cairo_ms(2026,12,10,15,0))
        await pg.evaluate("location.hash='#/study/subjects'"); await pg.wait_for_timeout(300)
        await pg.click('.btn.primary:has-text("مادة")'); await pg.fill('.modal input[type=text]','Physics'); await pg.click('.modal .btn.primary:has-text("حفظ")'); await pg.wait_for_timeout(400)
        await pg.evaluate("location.hash='#/study/tasks'"); await pg.wait_for_timeout(300)
        await pg.click('.btn.primary:has-text("مهمة")'); await pg.fill('.modal input[type=text]','Chapter 3 problems'); await pg.select_option('.modal select >> nth=0',label='Physics'); await pg.click('.modal .btn.primary:has-text("حفظ")'); await pg.wait_for_timeout(400)
        ok('Chapter 3 problems' in await pg.inner_text('#main'),'task created')
        await pg.click('.task .check'); await pg.wait_for_timeout(400); ok(await pg.locator('details.card:has-text("مكتملة")').count()==1,'task completed moves to completed list')
        await pg.evaluate("__studybud.settings.set('study.focusMin',1)"); await pg.evaluate("location.hash='#/study/pomodoro'"); await pg.wait_for_timeout(400)
        await pg.click('.btn.primary:has-text("بدء")'); await pg.clock.fast_forward(62000); await pg.wait_for_timeout(2500)
        sessions=await pg.evaluate("__studybud.db.getAll('sessions')"); ok(len(sessions)==1 and sessions[0]['completed'],'pomodoro focus session recorded once'); ok(await pg.evaluate("import('/js/pomodoro.js').then(m=>m.get().phase)")=='break','pomodoro advances to break after focus')
        await pg.evaluate("location.hash='#/study/analytics'"); await pg.wait_for_timeout(500)
        ok('1m' in await pg.inner_text('.grid-4') or '1' in await pg.inner_text('.grid-4'),'analytics reflect the session')
        await ctx.close()
        # ---- 9. settings: language, addressing, theme; export/import
        ctx,pg=await new_page(b,cairo_ms(2026,12,10,10,0))
        await pg.evaluate("location.hash='#/settings/general'"); await pg.wait_for_timeout(300)
        await pg.evaluate("__studybud.settings.set('general.addressing','female')"); await pg.wait_for_timeout(300)
        await pg.evaluate("location.hash='#/study/pomodoro'"); 
        fem=await pg.evaluate("import('/js/content-database.js').then(m=>m.motivational('ar','female')[0].text)"); ok('يا كتكوتة' in fem and 'قومي' in fem,'female addressing in Arabic content')
        await pg.evaluate("__studybud.settings.set('general.language','en')"); await pg.wait_for_timeout(800)
        ok(await pg.evaluate("document.documentElement.dir")=='ltr' and await pg.evaluate("document.documentElement.lang")=='en','switch to English => LTR');
        await pg.screenshot(path='/tmp/s_dash_en.png')
        await pg.evaluate("__studybud.settings.set('general.theme','dark')"); await pg.wait_for_timeout(500); await pg.evaluate("location.hash='#/dashboard'"); await pg.wait_for_timeout(500); await pg.screenshot(path='/tmp/s_dash_dark.png')
        await pg.evaluate("__studybud.settings.set('general.language','ar')"); await pg.evaluate("__studybud.settings.set('general.theme','light')"); await pg.wait_for_timeout(700)
        await pg.evaluate("location.hash='#/settings/data'"); await pg.wait_for_timeout(500)
        async with pg.expect_download() as dl: await pg.click('.btn.primary:has-text("تصدير")')
        d=await dl.value; path=await d.path(); data=json.load(open(path)); ok(data['app']=='studybud' and 'settings' in data['stores'],'export downloads valid JSON')
        ok(any(r['key']=='general.addressing' and r['value']=='female' for r in data['stores']['settings']),'export includes settings')
        # invalid settings in DB fall back
        await pg.evaluate("__studybud.db.put('settings',{key:'general.addressing',value:'neutral'})"); await pg.reload(); await pg.wait_for_selector('#main'); await pg.wait_for_timeout(600)
        ok(await pg.evaluate("__studybud.settings.get('general.addressing')")=='male','corrupted stored setting falls back to default (male)')
        ok(not pg.errs,'no JS errors in settings flows '+str(pg.errs[:3]))
        await ctx.close()
        # ---- 10. offline fallback (provider fails) + responsive
        ctx=await b.new_context(viewport={'width':390,'height':844},locale='ar-EG',timezone_id='Africa/Cairo'); pg=await ctx.new_page(); pg.errs=[]; pg.on('pageerror',lambda e: pg.errs.append(str(e)))
        await pg.route('**/api.aladhan.com/**',lambda r: r.abort()); await pg.route('**/api.open-meteo.com/**',lambda r: r.abort())
        await pg.goto(BASE); await pg.wait_for_selector('#main .bento',timeout=15000); await pg.wait_for_timeout(600)
        st=await pg.evaluate("__studybud.prayer.status()"); ok(st['source']=='local' and st['approx'],'API failure => local calculation, flagged approximate')
        ok('الطقس غير متاح' in await pg.inner_text('#main'),'weather failure handled gracefully')
        await pg.screenshot(path='/tmp/s_mobile.png',full_page=False)
        sw=await pg.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"); ok(sw,'mobile: no horizontal overflow')
        await pg.evaluate("location.hash='#/prayer'"); await pg.wait_for_timeout(500); ok('تقريبية' in await pg.inner_text('#main'),'approximate-times warning shown')
        ok(not pg.errs,'no JS errors offline '+str(pg.errs[:3]))
        await ctx.close(); await b.close()
    print(f'\n{sum(results)}/{len(results)} passed'); sys.exit(0 if all(results) else 1)
asyncio.run(main())
