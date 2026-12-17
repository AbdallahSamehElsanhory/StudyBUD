import 'fake-indexeddb/auto';
import fs from 'fs';
globalThis.fetch=async(u)=>({ok:true,json:async()=>JSON.parse(fs.readFileSync('../'+u.replace('./','') ,'utf8'))});
import * as db from '../js/database.js';
import * as settings from '../js/settings.js';
import * as cd from '../js/content-database.js';
import * as quran from '../js/quran.js';
import * as fasting from '../js/fasting.js';
import * as pt from '../js/prayer-times.js';
let fails=0; const ok=(c,m)=>{ if(!c){fails++;console.log('FAIL',m)} else console.log('ok  ',m)};
await db.openDB(); await settings.load(); await cd.loadContent('./data/');
const c=cd.counts(); console.log(c);
ok(c.motivational>=200,'>=200 motivational'); ok(cd.islamic().length>=80,'islamic items loaded');
ok(cd.islamic().every(x=>x.ar&&x.sourceAr&&x.verification&&x.needsHumanReview===true),'every religious item has text, source, verification, review flag');
ok(!cd.islamic().some(x=>x.type==='scholar'),'no unverified scholar quotes');
ok(cd.motivational('ar','male').every(x=>!x.text.includes('{')),'male resolution complete');
const mf=cd.motivational('ar','male'), ff=cd.motivational('ar','female');
ok(ff.some((x,i)=>x.text!==mf[i].text),'female differs from male'); ok(!ff.some(x=>x.text.includes('{')||x.text.includes('/')&&/\{/.test(x.text)),'female resolution complete');
ok(cd.resolveGender('{قوم/قومي}','female')==='قومي'&&cd.resolveGender('{قوم/قومي}','male')==='قوم','resolveGender');
// no-repeat
await settings.set('general.language','en');
const seen=new Set(); let dup=false; const n=cd.motivational('en').length; const cap=Math.floor(n*0.4);
const hist=[]; for(let i=0;i<300;i++){const p=await cd.pickRandom('motivational'); if(hist.slice(-cap+1).includes(p.id)) dup=true; hist.push(p.id);}
ok(!dup,'no repeat within recent window (40%)');
// quran
await quran.setPages(2); let d=await quran.getDay(); ok(d.pages===2&&!d.completed,'quran pages'); await quran.setPages(5); d=await quran.getDay(); ok(d.completed,'quran target auto-complete');
ok(await quran.streak()===1,'streak 1');
// fasting
let info=fasting.fastingInfo('2026-12-07'); // Monday
console.log(info); ok(info.reasons.includes('monday'),'Monday recommended');
ok(fasting.fastingInfo('2026-12-10').reasons.includes('thursday'),'Thursday recommended');
const wd=['2026-12-23','2026-12-24','2026-12-25'].map(k=>fasting.fastingInfo(k)); console.log(wd.map(x=>[x.dateKey,x.hijri,x.reasons]));
ok(fasting.isForbidden({m:12,d:13})&&fasting.isForbidden({m:10,d:1})&&!fasting.isForbidden({m:9,d:1}),'forbidden days');
const up=fasting.upcoming('2026-12-09',10); ok(up.length===10&&up.every(x=>x.recommended),'upcoming list'); console.log(up.map(x=>x.dateKey+':'+x.reasons.join('+')).join(' '));
// computeStatus
const list=[{name:'fajr',at:100},{name:'sunrise',at:200},{name:'dhuhr',at:300},{name:'asr',at:400},{name:'maghrib',at:500},{name:'isha',at:600},{name:'fajr',at:1100}];
let s=pt.computeStatus(list,350); ok(s.current==='dhuhr'&&s.next==='asr'&&s.remaining===50&&Math.abs(s.progress-.5)<1e-9,'status mid-day');
s=pt.computeStatus(list,250); ok(s.current===null&&s.next==='dhuhr','between sunrise and dhuhr: no current prayer');
s=pt.computeStatus(list,150); ok(s.current==='fajr'&&s.endsAt===200,'fajr window ends at sunrise');
s=pt.computeStatus(list,700); ok(s.next==='fajr'&&s.nextAt===1100,'after isha next is tomorrow fajr');
console.log(fails?`${fails} FAILED`:'ALL PASSED'); process.exit(fails?1:0);
