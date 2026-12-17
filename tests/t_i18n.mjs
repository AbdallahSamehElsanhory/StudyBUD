import fs from 'fs';
import 'fake-indexeddb/auto';
const {STR}=await import('../js/translations.js');
const src=fs.readdirSync('../js',{recursive:true}).filter(f=>f.endsWith('.js')).map(f=>fs.readFileSync('../js/'+f,'utf8')).join('\n');
const used=new Set([...src.matchAll(/\bt\('([a-z0-9_]+)'/g)].map(m=>m[1]).filter(k=>!k.endsWith('_')&&k!=='wd_s'));
const dyn={adh_:['all','morning','evening'],cat_:['knowledge','honesty','taqwa','parents','time','patience','sincerity','benefit','prayer','manners','tawakkul','quran','gratitude','fasting','adhkar'],fast_r_:['monday','thursday','white13','white14','white15'],fast_tag_:['monday','thursday','white13','white14','white15'],p_:['fajr','sunrise','dhuhr','asr','maghrib','isha'],phase_:['idle','focus','break','long'],prio_:['1','2','3'],set_:['general','clock','prayer','notifications','study','data','hardware'],snd_:['chime','bell','beep','rise'],timer_:['idle','running','paused','done'],tone_:['study','discipline','encourage','tawakkul','small','hope','patience','procrastination','confidence','humor','gratitude'],type_:['quran','hadith','scholar'],wd_:[0,1,2,3,4,5,6],wd_s:[0,1,2,3,4,5,6],w_:['clear','partly','cloudy','fog','rain','snow','storm'],routine_:['fajr','university','study','quran','exercise','sleep']};
for(const [p,l] of Object.entries(dyn)) for(const x of l) used.add(p+x);
for(const k of ['prayer_reminder','followup_reminder','adhkar_morning_msg','adhkar_evening_msg','fast_tomorrow_msg','fast_today_msg','pomo_focus_done','pomo_break_done','trend_up','trend_down','sunrise']) used.add(k);
let miss=0; for(const L of ['en','ar']) for(const k of used) if(!(k in STR[L])){miss++;console.log('MISSING',L,k)}
for(const k of Object.keys(STR.ar)) if(!(k in STR.en)) console.log('ar-only',k);
for(const k of Object.keys(STR.en)) if(!(k in STR.ar)) {miss++;console.log('en-only (no ar)',k)}
console.log('keys used',used.size,'missing',miss); process.exit(miss?1:0);
