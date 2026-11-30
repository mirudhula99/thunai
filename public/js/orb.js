/**
 * orb.js - animated voice orb with a 5-bar live mic meter.
 * Lives inside Thunai's #mic button. Decoration only (aria-hidden).
 */
import { levelRef } from './speech.js';

const STATES = ['idle', 'listening', 'speaking', 'thinking'];
const BAR_COUNT = 5;
// Per-bar sensitivity so the bars form a gentle uneven shape, not a block.
const BAR_GAIN = [0.7, 1.0, 0.85, 1.0, 0.65];
const RISE = 0.5;  // quick up
const FALL = 0.14; // slow down
// Bars are 14px tall in CSS; 2px / 14px is the flat "dead mic" floor.
const FLAT = 2 / 14;

function span(cls, parent) {
  const el = document.createElement('span');
  el.className = cls;
  if (parent) parent.appendChild(el);
  return el;
}

/**
 * DOM: span.orb[aria-hidden] > span.orb-halo, span.orb-body >
 *      (span.orb-swirl, span.orb-core), span.orb-bars > 5 x span.orb-bar
 * @param {HTMLElement} hostEl
 * @param {{size?: number}} [opts]
 */
export function createOrb(hostEl, { size } = {}) {
  const orb = span('orb orb-idle');
  orb.setAttribute('aria-hidden', 'true');
  if (size) orb.style.setProperty('--orb-size', size + 'px');
  orb.style.setProperty('--level', '0');

  span('orb-halo', orb);
  const body = span('orb-body', orb);
  span('orb-swirl', body);
  span('orb-core', body);
  const barsEl = span('orb-bars', orb);
  const bars = [];
  for (let i = 0; i < BAR_COUNT; i += 1) bars.push(span('orb-bar', barsEl));
  hostEl.appendChild(orb);

  let level = 0;
  const barLevels = new Array(BAR_COUNT).fill(0);
  let raf = 0;
  let alive = true;

  const frame = () => {
    if (!alive) return;
    const raw = Math.max(0, Math.min(1, levelRef.current || 0));
    level += (raw - level) * (raw > level ? RISE : FALL);
    if (level < 0.005) level = 0;
    orb.style.setProperty('--level', level.toFixed(3));

    const t = performance.now();
    for (let i = 0; i < BAR_COUNT; i += 1) {
      // A little wobble so the bars feel alive; it is multiplied by the
      // level, so at zero it contributes nothing.
      const wobble = 1 + 0.25 * Math.sin(t / 120 + i * 1.7);
      const target = Math.min(1, raw * BAR_GAIN[i] * wobble);
      const prev = barLevels[i];
      barLevels[i] = prev + (target - prev) * (target > prev ? RISE : FALL);
      if (barLevels[i] < 0.01) barLevels[i] = 0;
      // IMPORTANT: at level 0 the bars lie FLAT (a 2px line). That is the
      // point of the meter: a dead, muted or permission-denied microphone
      // is obvious at a glance instead of looking "fine".
      bars[i].style.transform = 'scaleY(' + Math.max(FLAT, barLevels[i]).toFixed(3) + ')';
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    setState(state) {
      if (!STATES.includes(state)) state = 'idle';
      for (const s of STATES) orb.classList.toggle('orb-' + s, s === state);
    },
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      orb.remove();
    },
  };
}
