/**
 * demo.js - the judges' panel.
 *
 * Every failure case in the brief has a visible trigger here, because a
 * claim that something is handled is worth nothing next to a button that
 * makes it happen in front of you.
 *
 * This file is NOT part of the product. On a real phone there is no panel:
 * silence happens because he is silent, noise happens because the room is
 * loud, and offline happens because the signal dropped. The panel only
 * makes those conditions reproducible on demand.
 */

import * as speech from './speech.js';

const $ = (id) => document.getElementById(id);

export function wireDemoPanel({ thunai, mock, els }) {
  /* ---------------- conditions ---------------- */

  const unknownCaller = $('t-unknown-caller');
  const noise = $('t-noise');
  const offline = $('t-offline');

  unknownCaller.addEventListener('change', () => {
    thunai.settings.unknownCaller = unknownCaller.checked;
    // If he is already standing on the payment screen when the toggle flips,
    // fire the guard immediately rather than waiting for a navigation.
    if (unknownCaller.checked && mock.current() === 'method') {
      thunai.handleScreen('method');
    }
  });

  noise.addEventListener('change', () => {
    thunai.settings.noise = noise.checked;
    if (noise.checked) {
      thunai.noticeText('Noise on: roughly one word in three will be corrupted.');
    }
  });

  offline.addEventListener('change', () => {
    thunai.settings.offline = offline.checked;
    if (offline.checked) {
      // Say it out loud as well as showing it: he cannot read the chip.
      thunai.say('offline_notice');
    }
  });

  /* ---------------- triggers ---------------- */

  const triggers = [
    ['b-silence-8', () => thunai.forceSilence('silence_8')],
    ['b-silence-20', () => thunai.forceSilence('silence_20')],
    ['b-silence-45', () => thunai.forceSilence('silence_45')],
    ['b-unsure', () => thunai.forceUnsure()],
    ['b-wrong-tap', () => thunai.forceWrongTap()],
    ['b-pictures', () => thunai.showPictures()],
  ];

  for (const [id, handler] of triggers) {
    const button = $(id);
    if (!button) continue;
    button.addEventListener('click', () => {
      speech.earcon('tap');
      handler();
    });
  }

  /* ---------------- session ---------------- */

  $('b-reset').addEventListener('click', () => {
    speech.earcon('tap');

    // Reset the guide first so no in-flight speech or timer fires against
    // a screen that is about to change underneath it.
    thunai.reset();
    mock.reset();

    unknownCaller.checked = false;
    noise.checked = false;
    offline.checked = false;
    thunai.settings.unknownCaller = false;
    thunai.settings.noise = false;
    thunai.settings.offline = false;

    thunai.refreshNodes();
    thunai.noticeText('Demo reset: bill back to ₹842, PIN attempts back to 3.');
  });

  initMobileSheet();

  /* ---------------- keyboard shortcuts ---------------- */

  // Presenting with a clicker or from across a table is easier with keys
  // than with a cursor. Ignored while typing into a field.
  window.addEventListener('keydown', (event) => {
    if (event.target && /INPUT|TEXTAREA/.test(event.target.tagName)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    switch (event.key.toLowerCase()) {
      case 'm':
        thunai.micTap();
        break;
      case 'r':
        $('b-reset').click();
        break;
      case 'p':
        thunai.showPictures();
        break;
      case 's':
        thunai.forceSilence('silence_8');
        break;
      case 'u':
        thunai.forceUnsure();
        break;
      case 'w':
        thunai.forceWrongTap();
        break;
      default:
        break;
    }
  });
}

/* ------------------------------------------------------------------------
 * Mobile bottom sheet (<= 900px, styled by css/mobile.css).
 * Builds a handle, scrim and tabbed shell while the breakpoint matches and
 * tears them down again above it, so desktop markup is never touched.
 * Closes on scrim tap, Escape, grip tap, or a downward drag of the grip.
 * ---------------------------------------------------------------------- */
function initMobileSheet() {
  const mql = window.matchMedia('(max-width: 900px)');
  const root = document.documentElement;
  const TABS = [['phrases', 'Phrases'], ['panel', 'Demo panel'], ['about', 'About']];
  let parts = null;

  const setOpen = (open) => {
    if (!parts) return;
    root.classList.toggle('m-open', open);
    parts.scrim.hidden = !open;
    parts.handle.setAttribute('aria-expanded', String(open));
    parts.sheet.setAttribute('aria-hidden', String(!open));
    if (open) parts.tabs.querySelector('[aria-selected="true"]').focus();
    else if (parts.sheet.contains(document.activeElement)) parts.handle.focus();
  };

  const setTab = (name) => {
    root.dataset.mTab = name;
    for (const b of parts.tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  };

  const onKey = (e) => {
    if (e.key === 'Escape' && root.classList.contains('m-open')) setOpen(false);
  };

  const build = () => {
    const el = (tag, cls, attrs = {}) => {
      const n = document.createElement(tag);
      n.className = cls;
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      return n;
    };
    const handle = el('button', 'm-handle', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'm-sheet' });
    handle.append('Phrases, demo panel and about');
    const scrim = el('div', 'm-scrim', { 'aria-hidden': 'true' });
    scrim.hidden = true;
    const sheet = el('div', 'm-sheet', { id: 'm-sheet', 'aria-hidden': 'true' });
    const grip = el('button', 'm-grip', { type: 'button', 'aria-label': 'Close' });
    const tabs = el('div', 'm-tabs', { role: 'tablist' });
    for (const [name, label] of TABS) {
      const b = el('button', 'm-tab', { type: 'button', role: 'tab', 'data-tab': name });
      b.textContent = label;
      b.addEventListener('click', () => setTab(name));
      tabs.appendChild(b);
    }
    sheet.append(grip, tabs);
    document.body.append(handle, scrim, sheet);
    parts = { handle, scrim, sheet, grip, tabs };
    setTab('phrases');

    handle.addEventListener('click', () => setOpen(true));
    scrim.addEventListener('click', () => setOpen(false));

    // Grip: tap closes; dragging down more than 60px closes.
    let startY = null;
    let moved = false;
    grip.addEventListener('pointerdown', (e) => { startY = e.clientY; moved = false; grip.setPointerCapture(e.pointerId); });
    grip.addEventListener('pointermove', (e) => {
      if (startY === null) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 6) moved = true;
      if (dy > 60) { startY = null; setOpen(false); }
    });
    grip.addEventListener('pointerup', () => { if (startY !== null && !moved) setOpen(false); startY = null; });
    grip.addEventListener('pointercancel', () => { startY = null; });
    document.addEventListener('keydown', onKey);
  };

  const teardown = () => {
    if (!parts) return;
    document.removeEventListener('keydown', onKey);
    parts.handle.remove();
    parts.scrim.remove();
    parts.sheet.remove();
    root.classList.remove('m-open');
    delete root.dataset.mTab;
    parts = null;
  };

  const sync = () => (mql.matches ? (parts || build()) : teardown());
  mql.addEventListener('change', sync);
  sync();
}
