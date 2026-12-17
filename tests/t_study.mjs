import { compute } from '../js/analytics.js';
let fails=0; const ok=(c,m)=>{ if(!c){fails++;console.log('FAIL',m)} else console.log('ok  ',m)};
const mk=(k,m,o={})=>({dateKey:k,focusMs:m*60000,kind:'focus',completed:true,subjectId:'s1',...o});
const a=compute({sessions:[mk('2026-12-10',50),mk('2026-12-09',30),mk('2026-12-08',20,{subjectId:'s2'}),mk('2026-12-02',100),mk('2026-12-01',20)],tasks:[{status:'done',completedAt:Date.UTC(2026,11,10,10)},{status:'todo'}],today:'2026-12-10',goalMin:100});
ok(a.todayMin===50&&a.weekMin===100,'today/week minutes'); ok(a.prevWeekMin===120&&a.trendPct===-17,'trend vs previous week');
ok(a.streak===3,'streak counts consecutive days'); ok(a.bySubject.s1===80&&a.bySubject.s2===20,'by subject'); ok(a.tasksToday===1&&a.tasksOpen===1,'tasks'); ok(a.goalPct===50,'goal pct');
ok(compute({sessions:[mk('2026-12-09',10)],tasks:[],today:'2026-12-10',goalMin:60}).streak===1,'streak continues from yesterday');
console.log(fails?'FAILED':'ALL PASSED');process.exit(fails?1:0);
