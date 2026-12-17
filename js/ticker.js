// One-second heartbeat from a Web Worker (less throttled than page timers in background tabs).
import { emit } from './events.js';
let worker = null, fallback = null, last = 0;
function beat() { const now = Date.now(); last = now; emit('tick', now); }
export function startTicker() {
  if (worker || fallback) return;
  try {
    const src = 'let t=setInterval(()=>postMessage(1),1000);onmessage=e=>{if(e.data==="stop")clearInterval(t)}';
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = beat; worker.onerror = () => { worker.terminate(); worker = null; fallback = setInterval(beat, 1000); };
  } catch { fallback = setInterval(beat, 1000); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { beat(); emit('resumed', Date.now()); } });
  window.addEventListener('focus', () => { beat(); emit('resumed', Date.now()); });
  window.addEventListener('online', () => emit('online'));
  beat();
}
export const lastTick = () => last;
