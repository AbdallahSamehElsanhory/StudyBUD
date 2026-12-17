import 'fake-indexeddb/auto';
import * as tz from '../js/tz.js';
import * as db from '../js/database.js';
import * as settings from '../js/settings.js';
import { calcDay } from '../js/local-calc.js';
import { hijriOf } from '../js/hijri-calendar.js';
let fails=0; const ok=(c,m)=>{ if(!c){fails++;console.log('FAIL',m)} else console.log('ok  ',m)};
// tz: Cairo DST. Egypt: DST from last Friday of April to last Thursday of October (2023+)
ok(tz.tzOffsetMin(Date.UTC(2026,0,15,12),'Africa/Cairo')===120,'Cairo winter UTC+2');
ok(tz.tzOffsetMin(Date.UTC(2026,6,15,12),'Africa/Cairo')===180,'Cairo summer UTC+3');
ok(tz.dateKey(Date.UTC(2026,11,9,22,30),'Africa/Cairo')==='2026-12-10','dateKey rolls past midnight Cairo');
ok(tz.zonedTime(2026,7,1,12,0,0,'Africa/Cairo')===Date.UTC(2026,6,1,9,0,0),'zonedTime summer');
ok(tz.addDays('2026-12-31',1)==='2027-01-01','addDays year roll');
// local prayer calc Alexandria
const t=calcDay('2026-12-09',{lat:31.2001,lng:29.9187,method:5,school:0,zone:'Africa/Cairo'});
const f=(ms)=>new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit'}).format(ms);
console.log('Alex 9 Dec 2026:',Object.fromEntries(Object.entries(t).map(([k,v])=>[k,f(v)])));
const m=(k)=>{const[a,b]=f(t[k]).split(':').map(Number);return a*60+b};
ok(Math.abs(m('fajr')-5*60-20)<12 && Math.abs(m('dhuhr')-11*60-52)<8 && Math.abs(m('maghrib')-16*60-58)<8,'Alexandria winter times plausible (Fajr~5:2x, Dhuhr~11:5x, Maghrib~16:5x)');
const s=calcDay('2026-06-21',{lat:31.2001,lng:29.9187,method:5,school:0,zone:'Africa/Cairo'});
console.log('Alex 21 Jun:',Object.fromEntries(Object.entries(s).map(([k,v])=>[k,f(v)])));
const h=calcDay('2026-12-09',{lat:31.2001,lng:29.9187,method:5,school:1,zone:'Africa/Cairo'});
ok(h.asr>t.asr,'Hanafi Asr is later than Shafi');
// hijri
console.log('hijri 2026-12-09', hijriOf('2026-12-09',0), 'adj+1', hijriOf('2026-12-09',1));
console.log('hijri 2026-03-20', hijriOf('2026-03-20',0));
// db + settings
await db.openDB(); await settings.load();
ok(settings.get('general.addressing')==='male','default addressing male');
await settings.set('general.language','en'); ok(settings.get('general.language')==='en','set lang');
let thrown=false; try{await settings.set('general.addressing','neutral')}catch{thrown=true}; ok(thrown,'neutral addressing rejected');
thrown=false; try{await settings.set('quran.reminder.time','25:99')}catch{thrown=true}; ok(thrown,'invalid time rejected');
await db.put('alarms',{id:'a1',name:'x',enabled:true,time:'07:00'});
const ex=await db.exportAll(); ok(ex.app==='studybud'&&ex.stores.alarms.length===1,'export');
ok(!db.validateExport({app:'other'}).ok,'foreign export rejected');
ok(!db.validateExport({app:'studybud',schemaVersion:1,stores:{alarms:[{noid:1}]}}).ok,'invalid records rejected');
await db.clearStore('alarms'); await db.importAll(ex,'merge'); ok((await db.getAll('alarms')).length===1,'import round-trip');
ok((await db.getAll('backups')).length>=1,'auto backup before import');
console.log(fails?`${fails} FAILED`:'ALL PASSED'); process.exit(fails?1:0);
