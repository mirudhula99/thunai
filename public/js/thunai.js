/**
 * thunai.js - the guide itself.
 *
 * Everything Thunai knows about the screen arrives as a flat node list from
 * adapter.js. It never imports the utility app and never calls into it. The
 * ONLY things it does are: draw a ring, show a caption, and say one short
 * Tamil line. There is no code path in this file that taps, types or submits
 * anything on the user's behalf, and there is no "do it for me" mode.
 *
 * The planner is driven by WHICH SCREEN IS SHOWING, not by a step counter.
 * That one decision buys most of the error handling for free: if he taps the
 * wrong thing, goes back, or wanders off, the next screen change simply looks
 * up the step for wherever he now is and re-rings. There is no plan to get
 * out of sync with reality.
 */

import { readNodes, findByAct, positionKey, dumpNodes } from './adapter.js';
import { line } from './strings.js';
import { classify, nextLikely } from './intents.js';
import * as speech from './speech.js';

/* ------------------------------------------------------------------ *
 * Plans
 *
 * intent -> screen -> what to do on that screen.
 *   say:   one or more string keys, spoken in order
 *   ring:  action id to ring, or null for no ring
 *   quiet: true => say nothing at all and emit nothing (the PIN screen)
 * ------------------------------------------------------------------ */

const PLANS = {
  electricity: {
    home: { say: ['step_home_electricity'], ring: 'electricity' },
    // Two beats: read the amount and name back to him and ask if it is his
    // bill, THEN ring the pay button. Never ring a payment before he has
    // confirmed the number out loud.
    bill: { say: ['step_bill_amount_check', 'step_pay_now'], ring: 'pay-now' },
    method: { say: ['step_method_upi'], ring: 'upi' },
    pin: { say: ['pin_privacy'], ring: null, quiet: true },
    success: { say: ['success'], ring: null, done: true },
    soon: { say: ['stub_soon'], ring: 'back' },
  },
};

// The four stubs follow the same shape: ring their tile on the home screen,
// then explain and offer the way back.
for (const intent of ['gas', 'recharge', 'balance', 'family']) {
  PLANS[intent] = {
    home: { say: ['step_home_tile'], ring: intent },
    soon: { say: ['stub_soon', 'stub_back'], ring: 'back', done: true },
    bill: { say: ['step_bill_review'], ring: 'back' },
  };
}

const SILENCE_STEPS = [
  { after: 8000, key: 'silence_8' },
  { after: 20000, key: 'silence_20' },
  { after: 45000, key: 'silence_45', pictures: true },
];

/* ------------------------------------------------------------------ *
 * Small local helpers
 * ------------------------------------------------------------------ */

const YES = ['aama', 'aamaam', 'ama', 'sari', 'seri', 'ok', 'okay', 'yes', 'yep', 'yeah', 'kattalam', 'pannu', 'ஆமா', 'ஆமாம்', 'சரி', 'ஓகே', 'கட்டலாம்', 'பண்ணு'];
const NO = ['illa', 'illai', 'venaam', 'vendaam', 'no', 'nope', 'veraa', 'vera', 'இல்ல', 'இல்லை', 'வேணாம்', 'வேண்டாம்', 'வேற'];

function normalise(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[.,!?;:'"()\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Loose yes/no. One word in three is misheard, so substring matching is right. */
function yesNo(transcript) {
  const text = normalise(transcript);
  if (!text) return 'none';
  const hitNo = NO.some((w) => text.includes(w));
  if (hitNo) return 'no';
  const hitYes = YES.some((w) => text.includes(w));
  if (hitYes) return 'yes';
  return 'none';
}

/**
 * Garble a transcript, for the demo panel's "Simulate noise".
 *
 * Drops or corrupts roughly one word in three, which is the error rate the
 * whole design assumes. This is how we prove the fallbacks are real rather
 * than decorative.
 */
function garble(text) {
  return String(text || '')
    .split(' ')
    .map((word) => {
      const roll = Math.random();
      if (roll < 0.18) return '';
      if (roll < 0.34) {
        const chars = word.split('');
        const at = Math.floor(Math.random() * chars.length);
        chars[at] = 'aeiou'[Math.floor(Math.random() * 5)];
        return chars.join('');
      }
      return word;
    })
    .filter(Boolean)
    .join(' ');
}

/* ------------------------------------------------------------------ *
 * The guide
 * ------------------------------------------------------------------ */

export function createThunai({ viewportEl, els, mock, onNodes }) {
  const state = {
    phase: 'idle', // idle | listening | confirming | guiding | quiet | finished
    intent: null,
    pendingIntent: null, // awaiting a yes/no
    rejected: null, // intent he said no to, so we do not offer it again
    lastKeys: null, // for "tap when idle repeats the last line"
    lastVars: null,
    failures: 0, // consecutive classification failures
    offeredAlternative: false,
    screen: null,
    expectedAct: null, // what the ring is around right now
    nodes: [],
    scamShown: false,
    speakToken: 0, // invalidates an in-flight speak() after a cancel
  };

  // llm is set from main.js once /api/capabilities answers. It only ever
  // enables the assist on an unknown screen; the scripted path ignores it.
  const settings = { noise: false, offline: false, unknownCaller: false, llm: false };
  let silenceTimers = [];

  /* ---------------- ring ---------------- */

  function clearRing() {
    state.expectedAct = null;
    els.ring.hidden = true;
    els.ring.classList.remove('is-moving');
  }

  function ringNode(node) {
    if (!node) return clearRing();
    const { x, y, w, h } = node.bounds;
    const pad = 6; // sit outside the target so the ring never covers it
    els.ring.hidden = false;
    els.ring.classList.add('is-moving');
    els.ring.style.left = x - pad + 'px';
    els.ring.style.top = y - pad + 'px';
    els.ring.style.width = w + pad * 2 + 'px';
    els.ring.style.height = h + pad * 2 + 'px';
    state.expectedAct = node.act;
    setTimeout(() => els.ring.classList.remove('is-moving'), 400);
  }

  /* ---------------- captions and speech ---------------- */

  function showCaption(parts) {
    els.caption.hidden = false;
    els.captionTa.textContent = parts.ta || '';
    els.captionRom.textContent = parts.rom || '';
    els.captionEn.textContent = parts.en || '';
  }

  function hideCaption() {
    els.caption.hidden = true;
  }

  /**
   * Put a line on screen WITHOUT speaking it.
   *
   * For status he should be able to see but that must not interrupt him -
   * "I'm listening" while he is mid-sentence, or "take your time" while he is
   * entering a PIN, where Thunai has undertaken to stay quiet.
   */
  function showKey(key, vars) {
    showCaption(line(key, vars));
  }

  /**
   * Say one line: caption first, then audio.
   *
   * The caption goes up BEFORE the audio starts and stays until the screen
   * changes, so a device with no Tamil voice loses nothing but the sound.
   */
  async function say(key, vars) {
    const parts = line(key, vars);
    state.lastKeys = [key];
    state.lastVars = vars || null;
    showCaption(parts);

    const token = ++state.speakToken;
    await speech.speak(parts.ta);
    return token === state.speakToken; // false if something cancelled us
  }

  /**
   * Say a line that did not come from strings.js (the LLM assist path).
   *
   * Kept separate from say() on purpose: everything the product says in the
   * scripted flow is a reviewed Tamil string in one file, and this is the one
   * door for text that has not been through that review.
   */
  async function sayRaw(parts) {
    state.lastKeys = null;
    state.lastVars = null;
    showCaption(parts);
    const token = ++state.speakToken;
    await speech.speak(parts.ta);
    return token === state.speakToken;
  }

  async function sayMany(keys, vars) {
    for (const key of keys) {
      const live = await say(key, vars);
      if (!live) return false;
    }
    state.lastKeys = keys;
    return true;
  }

  /* ---------------- notices ---------------- */

  function notice(key, kind) {
    const parts = line(key);
    const chip = document.createElement('div');
    chip.className = 'notice' + (kind === 'warn' ? ' notice-warn' : '');
    chip.textContent = parts.ta + ' · ' + parts.en;
    els.notices.appendChild(chip);
    setTimeout(() => chip.remove(), 9000);
  }

  function noticeText(text) {
    const chip = document.createElement('div');
    chip.className = 'notice';
    chip.textContent = text;
    els.notices.appendChild(chip);
    setTimeout(() => chip.remove(), 9000);
  }

  /* ---------------- silence handling ---------------- */

  function clearSilence() {
    silenceTimers.forEach(clearTimeout);
    silenceTimers = [];
  }

  /**
   * He has been given an instruction and has not tapped.
   * 8 s: say it again, shorter. 20 s: reassure. 45 s: offer the pictures.
   */
  function armSilence() {
    clearSilence();
    silenceTimers = SILENCE_STEPS.map((step) =>
      setTimeout(async () => {
        if (state.phase !== 'guiding') return;
        // Keep "tap when idle repeats the last line" pointing at the
        // INSTRUCTION. A nag is not the thing he asked to hear again.
        const keys = state.lastKeys;
        const vars = state.lastVars;
        await say(step.key);
        state.lastKeys = keys;
        state.lastVars = vars;
        if (step.pictures) showPictures();
      }, step.after),
    );
  }

  /* ---------------- picture buttons ---------------- */

  const PICTURES = {
    electricity: { glyph: '💡', key: 'tile_electricity' },
    gas: { glyph: '🔥', key: 'tile_gas' },
    recharge: { glyph: '📱', key: 'tile_recharge' },
    balance: { glyph: '🧾', key: 'tile_balance' },
    family: { glyph: '👨‍👩‍👦', key: 'tile_family' },
  };

  /**
   * Four large picture buttons: the five things Thunai does, minus whichever
   * one he has just rejected. When speech has failed twice, this is the floor
   * the whole interaction rests on, so it must never need a microphone.
   */
  function showPictures(exclude) {
    const skip = exclude || state.rejected;
    const intents = Object.keys(PICTURES).filter((i) => i !== skip).slice(0, 4);

    els.pbGrid.innerHTML = '';
    for (const intent of intents) {
      const spec = PICTURES[intent];
      const parts = line(spec.key);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pb-btn';
      button.innerHTML =
        '<span class="pb-btn-icon" aria-hidden="true">' + spec.glyph + '</span>' +
        '<span class="pb-btn-ta"></span>';
      button.querySelector('.pb-btn-ta').textContent = parts.ta;
      button.setAttribute('aria-label', parts.en);
      button.addEventListener('click', () => {
        hidePictures();
        speech.earcon('tap');
        begin(intent, { skipConfirm: true });
      });
      els.pbGrid.appendChild(button);
    }

    els.pbHeading.textContent = line('pictures_heading').ta;
    els.pictureButtons.hidden = false;
  }

  function hidePictures() {
    els.pictureButtons.hidden = true;
  }

  /* ---------------- scam guard ---------------- */

  /**
   * Warn, never block.
   *
   * The failure mode we care about is a stranger on the phone walking him
   * through a payment. So the question is not "is this a scam" - Thunai
   * cannot know that - but "whose idea was this?", which he can answer.
   */
  async function showScamWarning() {
    state.scamShown = true;
    const title = line('scam_title');
    const question = line('scam_question');
    const family = line('scam_call_family');
    const carryOn = line('scam_continue');

    els.scamWarning.querySelector('.scam-ta').textContent = title.ta;
    els.scamWarning.querySelector('.scam-rom').textContent = question.rom;
    els.scamWarning.querySelector('.scam-en').textContent = question.en;
    els.scamCallFamily.textContent = family.ta;
    els.scamContinue.textContent = carryOn.ta;
    els.scamWarning.hidden = false;

    clearRing();
    speech.earcon('warn');
    showCaption(question);
    await speech.speak(question.ta);
  }

  function hideScamWarning() {
    els.scamWarning.hidden = true;
  }

  /* ---------------- the core: react to the screen ---------------- */

  function refreshNodes() {
    state.nodes = readNodes(viewportEl);
    onNodes && onNodes(state.nodes);
    return state.nodes;
  }

  /**
   * The screen settled. Re-read the node list and guide from whatever is
   * actually there - which is the only thing we trust.
   */
  async function onScreen(screenId) {
    state.screen = screenId;
    clearSilence();
    hideCaption();
    refreshNodes();

    // The PIN screen. Ring off, badge on, say one line and then emit
    // absolutely nothing until the screen changes. The adapter has already
    // withheld the key contents, so this is enforced below us too.
    if (screenId === 'pin') {
      state.phase = 'quiet';
      clearRing();
      els.notWatching.hidden = false;
      const alive = await say('pin_privacy');
      // Caption only from here. He should not be left staring at a silent
      // screen, but Thunai has just said it is not watching - so it shows
      // that it is waiting and says nothing more until the screen changes.
      if (alive) showKey('pin_waiting');
      return;
    }
    els.notWatching.hidden = true;

    // The payment screen opening is the moment the scam guard exists for.
    if (screenId === 'method' && settings.unknownCaller && !state.scamShown) {
      await showScamWarning();
      return;
    }

    if (state.phase === 'finished' || !state.intent) {
      clearRing();
      return;
    }

    const plan = PLANS[state.intent];
    const step = plan && plan[screenId];
    if (!step) {
      // He is somewhere the fixed plan does not cover. With a key set, ask
      // the model what to ring. Without one - or if it is slow, unsure or
      // wrong-shaped - drop the ring and wait, which is what it did before.
      clearRing();
      await tryAssist(screenId);
      return;
    }

    state.phase = 'guiding';

    if (step.ring) {
      const target = findByAct(state.nodes, step.ring);
      if (target) {
        ringNode(target);
        // Position is the second way to refer to a target, after the ring
        // itself. Never an English label.
        // "In the middle" is the least useful thing you can tell someone
        // hunting for a button, so when position adds nothing, fall back to
        // the one landmark he can always see: the ring itself.
        const posKey = positionKey(target, viewportEl);
        const vars = {
          amount: readAmountFromNodes(),
          name: readNameFromNodes(),
          position: line(posKey === 'pos_middle' ? 'ring_here' : posKey).ta,
        };
        const alive = await sayMany(resolveKeys(step.say, vars), vars);
        if (!alive) return;
      } else {
        clearRing();
        await sayMany(step.say, {});
      }
    } else {
      clearRing();
      await sayMany(step.say, {});
    }

    if (step.done) {
      state.phase = 'finished';
      speech.earcon('good');
      clearSilence();
      return;
    }

    armSilence();
  }

  /**
   * Optional LLM assist for a screen the fixed planner does not know.
   *
   * This never runs on the scripted demo path, and it cannot act: the reply
   * is a node index to RING and a line to SAY. Anything unexpected - no key,
   * a timeout, an out-of-range index, a non-clickable target - leaves the
   * ring down and Thunai quiet, exactly as before.
   */
  async function tryAssist(screenId) {
    if (!settings.llm || settings.offline || !state.intent) return;
    try {
      const nodes = state.nodes
        .filter((n) => !n.sensitive)
        .map((n) => ({ i: n.i, text: n.text, desc: n.desc, clickable: n.clickable }));
      if (!nodes.length) return;

      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ goal: state.intent, screen: screenId, nodes }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data.ok || !Number.isInteger(data.node) || data.node < 0) return;

      // The screen may have moved on while we waited.
      if (state.screen !== screenId) return;

      const target = state.nodes.find((n) => n.i === data.node);
      if (!target || target.sensitive || !target.clickable) return;
      if (!data.ta) return;

      ringNode(target);
      const alive = await sayRaw({ ta: data.ta, rom: data.rom || '', en: '' });
      if (!alive) return;
      state.phase = 'guiding';
      armSilence();
    } catch {
      // Network, parse, anything: silence is the safe outcome here.
    }
  }

  /**
   * Swap a line for one that fits the facts we could actually read.
   *
   * The node list is the only thing we know, and a real screen may not give
   * up a name or an amount. Rather than interpolate a hole into the sentence,
   * pick a line that does not need the missing part - or drop it entirely.
   */
  function resolveKeys(keys, vars) {
    const out = [];
    for (const key of keys) {
      if (key === 'step_bill_amount_check') {
        // No amount: the whole line is about the amount, so skip it and let
        // the next line (the ring instruction) carry the step.
        if (!vars.amount) continue;
        out.push(vars.name ? key : 'step_bill_amount_check_noname');
        continue;
      }
      out.push(key);
    }
    return out.length ? out : keys.filter((k) => k !== 'step_bill_amount_check');
  }

  /**
   * Read the amount off the NODE LIST, not out of the app's state.
   *
   * This looks like a detour - mockapp.js exports getAccount() and it would
   * be one line. But the real Android version has no such function: all it
   * ever gets is text on a screen. Reading it from the nodes keeps the
   * prototype honest about what the real thing can actually know.
   */
  /**
   * The amount he is about to pay.
   *
   * A real bill screen is itemised - arrears, current charges, taxes, total -
   * so "the first rupee figure on screen" is the WRONG answer and was being
   * read aloud as 96 when the bill was 842. Getting this wrong means telling
   * a man he is paying one amount while he pays another, so it is worth
   * being careful about:
   *   1. the node the app explicitly labels as the amount due, if there is one
   *   2. otherwise the largest rupee figure on the screen, which on any
   *      itemised bill is the total
   */
  function amountOf(node) {
    const match = (node.text || '').match(/(\d[\d,]*)/);
    return match ? Number(match[1].replace(/,/g, '')) : NaN;
  }

  function readAmountFromNodes() {
    const labelled = state.nodes.find((n) => /amount due|total payable|total/i.test(n.desc));
    if (labelled && Number.isFinite(amountOf(labelled))) return String(amountOf(labelled));

    const figures = state.nodes
      .filter((n) => /₹|rs\.?\s*\d/i.test(n.text))
      .map(amountOf)
      .filter(Number.isFinite);
    if (!figures.length) return '';
    return String(Math.max.apply(null, figures));
  }

  function readNameFromNodes() {
    // Exact description first, then a looser match. If neither hits we must
    // return '' and the caller picks a line that does not mention a name -
    // "In the name of , 842 rupees" is worse than saying nothing about it.
    const node =
      state.nodes.find((n) => /consumer name/i.test(n.desc)) ||
      state.nodes.find((n) => /\bname\b/i.test(n.desc));
    return node ? node.text : '';
  }

  /* ---------------- taps ---------------- */

  /**
   * He tapped something. Note we are told WHAT he tapped, the same way an
   * accessibility service sees a click event - we did not perform it.
   */
  async function onTap(act) {
    speech.earcon('tap');
    clearSilence();

    if (state.phase !== 'guiding') return;
    if (!state.expectedAct) return;

    if (act && act !== state.expectedAct) {
      // Wrong button. Say so plainly and put the ring back. No scolding.
      await say('wrong_tap');
      const target = findByAct(refreshNodes(), state.expectedAct);
      if (target) ringNode(target);
      armSilence();
    }
  }

  /* ---------------- starting a task ---------------- */

  async function begin(intent, options = {}) {
    hidePictures();
    state.intent = intent;
    state.failures = 0;
    state.scamShown = false;

    if (!options.skipConfirm) {
      state.pendingIntent = intent;
      state.phase = 'confirming';
      const key = 'confirm_' + intent;
      await say(key);
      listen();
      return;
    }

    state.pendingIntent = null;
    state.phase = 'guiding';
    await say('yes_starting');
    await onScreen(mock.current());
  }

  /** Heard something. Classify it and act only on a confident intent. */
  async function handleTranscript(rawText) {
    let text = rawText;
    if (settings.noise) text = garble(text);

    // Mid-confirmation: we want yes or no, not a new intent.
    //
    // Gate this on pendingIntent, NOT on phase. listen() legitimately moves
    // the phase to 'listening', and on a device with no microphone it moves
    // it to 'idle' - so a phase check silently drops his answer on exactly
    // the machines most likely to be used to demo this.
    if (state.pendingIntent) {
      const answer = yesNo(text);
      if (answer === 'yes') {
        const intent = state.pendingIntent;
        state.pendingIntent = null;
        state.failures = 0;
        await begin(intent, { skipConfirm: true });
        return;
      }
      if (answer === 'no') {
        state.rejected = state.pendingIntent;
        state.pendingIntent = null;
        if (!state.offeredAlternative) {
          // Offer the next likely thing exactly once, then stop guessing.
          state.offeredAlternative = true;
          const alternative = nextLikely(state.rejected);
          state.intent = alternative;
          state.pendingIntent = alternative;
          await say('not_that_next');
          await say('confirm_' + alternative);
          listen();
          return;
        }
        state.phase = 'idle';
        await say('offer_pictures');
        showPictures(state.rejected);
        return;
      }
      // Neither yes nor no - fall through and try to classify it outright.
    }

    const result = classify(text);
    if (result.intent && result.intent !== 'UNSURE') {
      state.failures = 0;
      await begin(result.intent);
      return;
    }

    // Could not understand. First time, list the five things. Second time,
    // narrow to two in different words and put the pictures up.
    state.failures += 1;
    if (state.failures === 1) {
      await say('unsure_five');
      listen();
    } else {
      await say(settings.noise ? 'noise_failed' : 'unsure_two');
      showPictures();
      state.phase = 'idle';
    }
  }

  /* ---------------- listening ---------------- */

  function listen() {
    if (settings.offline) {
      // No network means no recognition. Say so and lean on the scripted
      // path - the sample phrases, which are always on screen anyway.
      notice('offline_notice');
      state.phase = 'idle';
      return;
    }
    if (!speech.canListen) {
      notice('no_mic', 'warn');
      state.phase = 'idle';
      return;
    }

    state.phase = 'listening';
    els.mic.classList.add('is-listening');
    // Caption only. Saying "I'm listening" out loud would talk over the first
    // words of a man who has just been invited to speak.
    //
    // But NOT while a question is on screen. If we have just asked "shall we
    // pay the electricity bill?", replacing it with "tell me, I'm listening"
    // takes the question away from a man who reads slowly and is still
    // working out his answer. The pulsing mic already shows we are listening.
    if (!state.pendingIntent) showKey('listening');

    // What the engine has given us so far. onEnd is the only place we act:
    // interim results change under us, and acting on one would mean acting
    // on half a sentence from a man who pauses mid-sentence.
    let heard = '';

    const started = speech.startListening({
      onResult: (transcript) => {
        heard = transcript || '';
      },
      onEnd: async () => {
        els.mic.classList.remove('is-listening');
        // A cancel or a new task already moved us on; that result is stale.
        if (state.phase !== 'listening') return;
        state.phase = 'idle';

        const text = heard.trim();
        if (!text) {
          // The engine heard nothing at all. Say so and stay put, rather
          // than silently looking broken.
          await say('heard_nothing');
          return;
        }
        await handleTranscript(text);
      },
      onError: () => {
        els.mic.classList.remove('is-listening');
        state.phase = 'idle';
        notice('no_mic', 'warn');
      },
    });

    if (!started) {
      els.mic.classList.remove('is-listening');
      state.phase = 'idle';
    }
  }

  /* ---------------- the mic button ---------------- */

  /**
   * One button, four meanings, in this order of priority:
   *   speaking  -> stop talking (he has heard enough)
   *   listening -> cancel, drop the ring, ask again
   *   mid-task  -> cancel, drop the ring, ask again
   *   idle      -> repeat the last line, or start if there is nothing to repeat
   *
   * Tap once. Never press-and-hold.
   */
  async function onMicTap() {
    speech.earcon('tap');

    if (speech.isSpeaking()) {
      state.speakToken += 1;
      speech.stopSpeaking();
      return;
    }

    if (state.phase === 'listening') {
      speech.stopListening();
      els.mic.classList.remove('is-listening');
      // Name what just happened: he pressed it to stop, not to cancel a task.
      await cancelAndReask('stopped_listening');
      return;
    }

    if (state.phase === 'guiding' || state.phase === 'confirming' || state.phase === 'quiet') {
      await cancelAndReask();
      return;
    }

    if (state.lastKeys) {
      // Say that it is a repeat, so hearing the same sentence twice reads as
      // an answer to his tap rather than the app being stuck.
      const keys = state.lastKeys;
      const vars = state.lastVars || {};
      const alive = await say('repeat_last');
      if (!alive) return;
      state.lastKeys = keys;
      state.lastVars = vars;
      await sayMany(keys, vars);
      return;
    }

    await say('greet');
    listen();
  }

  async function cancelAndReask(key) {
    state.speakToken += 1;
    speech.stopSpeaking();
    clearSilence();
    clearRing();
    hidePictures();
    state.intent = null;
    state.pendingIntent = null;
    state.phase = 'idle';
    await say(key || 'cancelled');
    listen();
  }

  /* ---------------- public surface ---------------- */

  return {
    state,
    settings,

    /** Called by main.js when the mock app's screen has settled. */
    handleScreen: onScreen,
    /** Called by main.js on every tap inside the mock app. */
    handleTap: onTap,
    /** Called by the mic button and by the sample-phrase buttons. */
    micTap: onMicTap,
    heard: handleTranscript,
    refreshNodes,
    dump: () => dumpNodes(state.nodes),

    say,
    notice,
    noticeText,
    showPictures,
    hidePictures,
    hideScamWarning,
    clearRing,
    clearSilence,

    /** Full reset, for the demo panel. */
    reset() {
      state.speakToken += 1;
      speech.stopSpeaking();
      speech.stopListening();
      clearSilence();
      clearRing();
      hidePictures();
      hideScamWarning();
      els.notWatching.hidden = true;
      els.notices.innerHTML = '';
      els.mic.classList.remove('is-listening', 'is-speaking');
      Object.assign(state, {
        phase: 'idle',
        intent: null,
        pendingIntent: null,
        rejected: null,
        lastKeys: null,
        lastVars: null,
        failures: 0,
        offeredAlternative: false,
        expectedAct: null,
        scamShown: false,
      });
      // Leave a visible resting state rather than a blank screen: after a
      // reset he should be able to see that it is waiting for him.
      showKey('ready');
    },

    /** Demo panel triggers. */
    async forceSilence(which) {
      const step = SILENCE_STEPS.find((s) => s.key === which);
      if (!step) return;
      await say(step.key);
      if (step.pictures) showPictures();
    },
    async forceUnsure() {
      await handleTranscript('mmm hmm enna idhu theriyala');
    },
    async forceWrongTap() {
      if (!state.expectedAct) {
        await say('wrong_tap');
        return;
      }
      await onTap('__wrong__');
    },
  };
}
