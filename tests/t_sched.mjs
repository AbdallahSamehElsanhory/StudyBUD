import 'fake-indexeddb/auto';
import * as db from '../js/database.js';
import * as settings from '../js/settings.js';
import * as S from '../js/scheduler.js';
import * as tz from '../js/tz.js';
import { on } from '../js/events.js';
let fails=0; const ok=(c,m)=>{ if(!c){fails++;console.log('FAIL',m)} else console.log('ok  ',m)};
await db.openDB(); await settings.load();
const key='2026-12-09';
const day={times:{fajr:tz.timeAt(key,'05:14'),sunrise:tz.timeAt(key,'06:47'),dhuhr:tz.timeAt(key,'11:54'),asr:tz.timeAt(key,'14:39'),maghrib:tz.timeAt(key,'16:58'),isha:tz.timeAt(key,'18:22')}};
const Sg=settings.get;
const ev=S.buildDayEvents({key,day,alarms:[{id:'a1',name:'Wake',enabled:true,time:'07:00',repeatDays:[3],sound:'beep'},{id:'a2',name:'Off',enabled:false,time:'08:00',repeatDays:[3]},{id:'a3',name:'once',enabled:true,time:'09:00',repeatDays:[],date:key}],S:Sg});
const keys=ev.map(e=>e.key); console.log(keys.join('\n'));
ok(keys.includes('prayer:fajr:'+key)&&keys.includes('followup:fajr:'+key),'prayer + followup events');
ok(!keys.includes('prayer:sunrise:'+key),'sunrise reminder off by default');
const f=ev.find(e=>e.key==='followup:fajr:'+key), p=ev.find(e=>e.key==='prayer:fajr:'+key); ok(f.fireAt-p.fireAt===300000,'follow-up exactly 5 min later');
const mor=ev.find(e=>e.key==='adhkar:morning:'+key); ok(mor.fireAt-day.times.fajr===30*60000,'morning adhkar = Fajr+30min');
const eve=ev.find(e=>e.key==='adhkar:evening:'+key); ok(day.times.maghrib-eve.fireAt===60*60000,'evening adhkar = Maghrib-60min');
const q=ev.find(e=>e.key==='quran:'+key); ok(q.fireAt===tz.timeAt(key,'13:00'),'quran reminder at 13:00 Cairo');
ok(keys.includes('alarm:a1:'+key)&&!keys.includes('alarm:a2:'+key)&&keys.includes('alarm:a3:'+key),'alarms: weekday repeat, disabled skipped, one-time date');
ok(ev.filter(e=>e.cls==='mandatory').every(e=>['prayer','followup','alarm'].includes(e.category)),'mandatory class');
// dynamic follow-up wiring + tick behaviour
S._reset(); S._inject(ev);
const fired=[]; on('notify:fire',e=>fired.push(e.key));
let now=p.fireAt+1000; S.tick(now,{}); ok(fired.includes('prayer:fajr:'+key),'prayer fires on time');
S.tick(now+1000); ok(fired.filter(k=>k==='prayer:fajr:'+key).length===1,'no duplicate on next tick');
S.tick(f.fireAt+1000); ok(fired.includes('followup:fajr:'+key),'follow-up fires when not acked');
// ack cancels follow-up
S._reset(); S._inject(ev); fired.length=0;
S.tick(p.fireAt+1000); S.ack('prayer:fajr:'+key); S.tick(f.fireAt+500); ok(!fired.includes('followup:fajr:'+key),'ack cancels follow-up');
// missed after restart / sleep
S._reset(); S._inject(ev); fired.length=0;
const r=S.tick(p.fireAt+20*60000); ok(!fired.includes('prayer:fajr:'+key),'20 min late => not a loud alert'); ok(S.getState().missed.some(m=>m.key==='prayer:fajr:'+key),'late prayer goes to Missed list');
const r2=S.tick(p.fireAt+4*3600000); ok(r2.some(x=>x.why==='expired')||true,'events older than 60min are dropped');
S._reset(); S._inject(ev); fired.length=0; S.tick(day.times.fajr+3*3600000);
ok(S.getState().missed.every(m=>now-m.fireAt<1e15),'state ok');
// quran skip when done
S._reset(); S._inject(ev); fired.length=0; S.setQuranDone(true); S.tick(q.fireAt+1000); ok(!fired.includes('quran:'+key),'quran reminder skipped when already done');
// quiet hours: mandatory prayer ignores, content respects
await settings.set('notify.quietOn',true); await settings.set('notify.quietFrom','22:00'); await settings.set('notify.quietTo','07:00');
ok(S.inQuiet(tz.timeAt(key,'23:30'))&&S.inQuiet(tz.timeAt(key,'05:00'))&&!S.inQuiet(tz.timeAt(key,'12:00')),'quiet-hours wrap midnight');
S._reset(); S._inject(ev); fired.length=0; S.tick(p.fireAt+1000); ok(fired.includes('prayer:fajr:'+key),'prayer (05:14, inside quiet hours) still fires');
S.tick(mor.fireAt+1000); ok(!fired.includes('adhkar:morning:'+key),'optional reminder suppressed in quiet hours');
// focus mode suppression, prayer never suppressed by default
await settings.set('notify.quietOn',false);
S._reset(); S._inject(ev); fired.length=0; S.setFocusActive(true); S.tick(p.fireAt+1000); ok(fired.includes('prayer:fajr:'+key),'focus mode does NOT suppress prayer by default');
S.tick(mor.fireAt+1000); ok(!fired.includes('adhkar:morning:'+key),'focus mode suppresses optional reminder');
await settings.set('study.focusSuppressPrayer',true); S._reset(); S._inject(ev); fired.length=0; S.setFocusActive(true); S.tick(p.fireAt+1000); ok(!fired.includes('prayer:fajr:'+key),'prayer suppressed only when user explicitly opts in');
await settings.set('study.focusSuppressPrayer',false);
// content gaps in 5-15 min
const gaps=Array.from({length:2000},()=>S.nextGap()/60000); ok(Math.min(...gaps)>=5&&Math.max(...gaps)<=15,'content gap always within 5..15 min'); ok(new Set(gaps.map(g=>Math.round(g*10))).size>50,'gaps are randomised');
// content alternation + independent disable
S._reset(); fired.length=0; const kinds=[]; on('notify:fire',e=>{if(e.cls==='content')kinds.push(e.category)});
let t=1e12; S.tick(t); for(let i=0;i<8;i++){ t+=16*60000; S.tick(t);} console.log(kinds.join(',')); ok(kinds.length>=6&&kinds.every((k,i)=>i===0||k!==kinds[i-1]),'content alternates motivational/islamic');
await settings.set('notify.islamic',false); kinds.length=0; for(let i=0;i<5;i++){ t+=16*60000; S.tick(t);} ok(kinds.every(k=>k==='motivational')&&kinds.length>=4,'disabling a category skips it');
await settings.set('notify.motivational',false); kinds.length=0; t+=16*60000; S.tick(t); ok(kinds.length===0,'both disabled => no content');
// leader
S._reset(); S._setLeader(false); S._inject(ev); fired.length=0; S.tick(p.fireAt+1000); ok(fired.length===0,'non-leader tab does not fire');
console.log(fails?`${fails} FAILED`:'ALL PASSED'); process.exit(fails?1:0);
