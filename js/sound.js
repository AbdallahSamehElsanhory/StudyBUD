// Synthesised sounds (no audio files). Browsers require a user gesture before audio: unlock() is called on first interaction.
import * as settings from './settings.js';
let ctx = null, unlocked = false, mult = 1;
export function unlock() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    unlocked = true;
  } catch { /* no audio */ }
  return unlocked;
}
export const isUnlocked = () => unlocked && ctx && ctx.state === 'running';
export const SOUNDS = ['chime', 'bell', 'beep', 'rise'];
function note(freq, start, dur, type = 'sine', vol = 0.3) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  const v = vol * mult * (settings.get('general.volume') ?? 0.7);
  g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0002), ctx.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + start); o.stop(ctx.currentTime + start + dur + 0.05);
}
const PATTERNS = {
  chime: () => { note(659.25, 0, 1.2); note(880, 0.25, 1.4); return 1.8; },
  bell: () => { note(523.25, 0, 1.6, 'triangle'); note(1046.5, 0, 1.0, 'sine', 0.15); return 1.8; },
  beep: () => { for (let i = 0; i < 4; i++) note(880, i * 0.25, 0.14, 'square', 0.12); return 1.2; },
  rise: () => { [440, 554, 659, 880].forEach((f, i) => note(f, i * 0.18, 0.4, 'sine', 0.25)); return 1.2; },
};
/** Play once, or repeat until stop() when loop=true. Returns stop(). Silent if audio is disabled/locked. */
export function play(name = 'chime', { loop = false, volume = 1 } = {}) {
  mult = volume;
  if (!settings.get('general.soundEnabled') || !isUnlocked()) return () => {};
  let stopped = false, timer = null;
  const run = () => { if (stopped) return; const len = (PATTERNS[name] || PATTERNS.chime)(); if (loop) timer = setTimeout(run, (len + 0.6) * 1000); };
  run();
  return () => { stopped = true; clearTimeout(timer); };
}
