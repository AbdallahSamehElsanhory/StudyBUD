// Static content (motivational + religious). Loaded once, merged by id, gender-resolved at read time.
import * as db from './database.js';
import * as settings from './settings.js';
import { sample } from './utils.js';
const C = { mot: { ar: [], en: [] }, isl: { ar: [], en: [] }, adh: { ar: [], en: [] }, loaded: false };
async function j(url) { try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return (await r.json()).items || []; } catch (e) { console.warn('content load failed', url, e); return []; } }
export async function loadContent(base = './data/') {
  const [ma, me, ia, ie, aa, ae] = await Promise.all(['motivational-ar', 'motivational-en', 'islamic-reminders-ar', 'islamic-reminders-en', 'adhkar-ar', 'adhkar-en'].map((n) => j(`${base}${n}.json`)));
  C.mot = { ar: ma, en: me }; C.isl = { ar: ia, en: ie }; C.adh = { ar: aa, en: ae }; C.loaded = true;
}
/** Replace {male/female} markers with the chosen form. */
export function resolveGender(text, gender = settings.get('general.addressing')) {
  return String(text).replace(/\{([^/{}]*)\/([^{}]*)\}/g, (_, m, f) => (gender === 'female' ? f : m));
}
export function motivational(lang = settings.get('general.language'), gender) {
  return C.mot[lang].map((x) => ({ ...x, text: lang === 'ar' ? resolveGender(x.text, gender) : x.text }));
}
function merge(ar, en) {
  const byId = new Map(en.map((x) => [x.id, x]));
  return ar.map((a) => { const e = byId.get(a.id) || {}; return { id: a.id, type: a.type, category: a.category, tags: a.tags, period: a.period, ar: a.text, sourceAr: `${a.source.work} — ${a.source.ref}`, en: e.text || '', sourceEn: e.source ? `${e.source.work} — ${e.source.ref}` : '', verification: a.verification, needsHumanReview: a.needsHumanReview, grade: a.grade }; });
}
export const islamic = () => merge(C.isl.ar, C.isl.en);
export const adhkar = (period) => merge(C.adh.ar, C.adh.en).filter((x) => !period || x.period?.includes(period) || x.period?.includes('anytime'));
export const counts = () => ({ motivational: C.mot.ar.length, islamic: C.isl.ar.length, adhkar: C.adh.ar.length });
export const isLoaded = () => C.loaded;
/** Random item avoiding the most recent ~40% (persisted so a reload does not repeat). */
export async function pickRandom(kind, rnd = Math.random) {
  const lang = settings.get('general.language');
  const items = kind === 'motivational' ? motivational(lang) : islamic();
  if (!items.length) return null;
  const key = `recent:${kind}`, rec = (await db.get('schedulerState', key))?.ids || [];
  const cap = Math.max(1, Math.floor(items.length * 0.4));
  let pool = items.filter((x) => !rec.includes(x.id));
  if (!pool.length) pool = items;
  const pick = sample(pool, rnd);
  await db.put('schedulerState', { key, ids: [...rec.filter((i) => i !== pick.id), pick.id].slice(-cap) });
  return pick;
}
