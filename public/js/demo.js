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
