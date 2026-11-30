// onboarding.js -- splash + five-screen introduction for Thunai.
//
// Thunai asks for nothing: no number, no OTP, no account. It introduces itself,
// makes one promise (it points, he touches), checks he can hear, and leaves.
//
// API
//   shouldShowOnboarding()                 -> boolean (reads localStorage 'thunai.onboarded')
//   startOnboarding(hostEl, { onDone })    -> mounts div.ob-root full-screen; onDone(choice)
//   resetOnboarding()                      -> clears the flag (and the stored language)
//
// choice = { lang: 'ta' | 'en', heard: true | false | null, skipped: boolean }
//
// Nothing here depends on a microphone, a Tamil voice or the network. The one
// copy we need that already exists (no_tamil_voice) is reused from strings.js;
// everything new lives below in the same {ta, rom, en} shape.

import { line, hasLine } from './strings.js';

const FLAG = 'thunai.onboarded';
const LANG = 'thunai.lang';

// ---------------------------------------------------------------- copy
const OB = {
  tagline:   { ta: 'உங்க போன்ல ஒரு துணை.', rom: 'Unga phone-la oru thunai.', en: 'A companion on your phone.' },
  begin:     { ta: 'தொடங்கு', rom: 'Thodangu', en: 'Begin' },
  skip:      { ta: 'தவிர்', rom: 'Thavir', en: 'Skip' },
  honest:    'Prototype. A web simulation of an Android accessibility service.',
  langHead:  { ta: 'எந்த மொழி?', rom: 'Entha mozhi?', en: 'Which language?' },
  langTa:    { ta: 'தமிழ்', rom: 'Tamil', en: 'Tamil' },
  langEn:    { ta: 'English', rom: 'Aangilam', en: 'English' },
  promise:   { ta: 'நான் காட்டுவேன். நீங்க தொடுவீங்க.', rom: 'Naan kaattuven. Neenga thoduveenga.', en: 'I will point. You will touch.' },
  never:     { ta: 'நான் தொடமாட்டேன். எழுதமாட்டேன். அனுப்பமாட்டேன்.', rom: 'Naan thodamaatten. Ezhuthamaatten. Anuppamaatten.', en: 'I never tap, type or send for you.' },
  okay:      { ta: 'சரி', rom: 'Sari', en: 'Okay' },
  tileAmt:   '₹ 480',
  voiceHead: { ta: 'கேட்குதா?', rom: 'Kettkudhaa?', en: 'Can you hear me?' },
  voiceSay:  { ta: 'வணக்கம். நான் துணை. கேட்குதா?', rom: 'Vanakkam. Naan Thunai. Kettkudhaa?', en: 'Hello. I am Thunai. Can you hear?' },
  replay:    { ta: 'மறுபடி சொல்லு', rom: 'Marupadi sollu', en: 'Say it again' },
  heard:     { ta: 'கேட்குது', rom: 'Kettkudhu', en: 'I can hear' },
  notHeard:  { ta: 'கேட்கல', rom: 'Kettkala', en: 'I cannot hear' },
  readyHead: { ta: 'ஆரம்பிக்கலாம்', rom: 'Aarambikkalaam', en: 'Let us begin' },
  readyLede: { ta: 'என்ன வேலை வேணும்னு சொல்லுங்க.', rom: 'Enna velai venumnu sollunga.', en: 'Tell me which job you need.' },
  readyText: { ta: 'சரி, எழுத்துலயும் காட்டுறேன்.', rom: 'Sari, ezhuthulayum kaatturen.', en: 'Alright, I will show the words too.' },
};

const noTamil = () => (hasLine('no_tamil_voice')
  ? line('no_tamil_voice')
  : { ta: 'இந்த போன்ல தமிழ் குரல் இல்ல.', rom: 'Indha phone-la Tamil kural illa.', en: 'This phone has no Tamil voice. I will show the words instead.' });

// ---------------------------------------------------------------- storage
function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } }

export function shouldShowOnboarding() { return lsGet(FLAG) !== '1'; }
export function resetOnboarding() { lsDel(FLAG); lsDel(LANG); }

// ---------------------------------------------------------------- dom helpers
const SVGNS = 'http://www.w3.org/2000/svg';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function svg(tag, attrs) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
}
// Three-line block: Tamil large, romanised + English small beneath.
function trio(s, cls) {
  const d = el('div', 'ob-tx ' + (cls || ''));
  d.appendChild(el('p', 'ob-ta', s.ta));
  d.appendChild(el('p', 'ob-rom', s.rom));
  d.appendChild(el('p', 'ob-en', s.en));
  return d;
}
function button(s, cls, onClick) {
  const b = el('button', 'ob-btn ' + cls);
  b.type = 'button';
  b.appendChild(trio(s, 'ob-btn-tx'));
  b.addEventListener('click', onClick);
  return b;
}

// ---------------------------------------------------------------- speech
function tamilVoice() {
  try {
    const vs = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    return vs.find((v) => /^ta([-_]|$)/i.test(v.lang)) || null;
  } catch (e) { return null; }
}

// ---------------------------------------------------------------- main
// Structure inside the host (the phone viewport):
//   div.ob-root                 absolute, fills the host, above Thunai's overlay
//     div.ob-stage              field + lamp glow + chrome; this is what the finale "opens"
//     div.ob-ring               THE ring: one element for the whole journey
//
// The ring is never rebuilt. It draws itself once around the word on the splash,
// then every step just gives it a new target rectangle and it travels there.
// On the last step it swells into a hole that opens onto the app underneath.
export function startOnboarding(hostEl, opts) {
  const onDone = (opts && opts.onDone) || function () {};
  const host = hostEl || document.body;
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const prevFocus = document.activeElement;

  const state = { step: 0, lang: lsGet(LANG) === 'en' ? 'en' : 'ta', heard: null, done: false, leaving: false };
  const timers = [];
  let raf = 0;
  let target = null;

  const root = el('div', 'ob-root');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Thunai');
  root.dataset.lang = state.lang;
  if (host === document.body) root.classList.add('ob-page');
  // Inside the framed handset (rounded viewport) the camera island overlaps the top edge.
  if (host.closest && host.closest('.phone') && parseFloat(getComputedStyle(host).borderTopLeftRadius) > 8) {
    root.classList.add('ob-has-notch');
  }

  const stage = el('div', 'ob-stage');
  const lamp = el('div', 'ob-lamp');
  lamp.appendChild(el('i'));
  const top = el('div', 'ob-top');
  const body = el('div', 'ob-body');
  const foot = el('div', 'ob-foot');
  stage.append(lamp, top, body, foot);
  const ring = el('div', 'ob-ring');
  ring.setAttribute('aria-hidden', 'true');
  ring.appendChild(el('span', 'ob-ring-in'));
  root.append(stage, ring);
  host.appendChild(root);

  function halt() {
    try { if (window.speechSynthesis) { window.speechSynthesis.cancel(); window.speechSynthesis.onvoiceschanged = null; } } catch (e) { /* ignore */ }
    timers.forEach(clearTimeout);
    timers.length = 0;
  }

  function unmount(skipped) {
    if (state.done) return;
    state.done = true;
    cancelAnimationFrame(raf);
    halt();
    lsSet(FLAG, '1');
    lsSet(LANG, state.lang);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    if (ro) ro.disconnect();
    root.remove();
    try { if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    onDone({ lang: state.lang, heard: state.heard, skipped: !!skipped });
  }

  // Skip / Escape: cut straight to the app, no ceremony.
  function skip() { if (!state.leaving) { state.leaving = true; unmount(true); } }

  // ------------------------------------------------ the ring
  // Where the ring goes on each step: the thing he is meant to look at or touch.
  const TARGETS = [
    { sel: '.ob-hero',                  pad: 0,  round: 'pill' },
    { sel: '.ob-choices .ob-primary',   pad: 9,  round: 30 },
    { sel: '.ob-tile',                  pad: 13, round: 28 },
    { sel: '.ob-speaker',               pad: 11, round: 'circle' },
    { sel: '.ob-foot .ob-btn',          pad: 9,  round: 30 },
  ];

  // The phone frame may be CSS-scaled to fit a short window; work in the root's own pixels.
  function scaleOf(rect) { return (root.offsetWidth && rect.width / root.offsetWidth) || 1; }

  function geometry() {
    const t = TARGETS[state.step];
    const node = root.querySelector(t.sel);
    if (!node) return null;
    const r = root.getBoundingClientRect();
    const n = node.getBoundingClientRect();
    const k = scaleOf(r);
    const w = n.width / k + t.pad * 2;
    const h = n.height / k + t.pad * 2;
    const rad = t.round === 'pill' ? Math.min(w, h) / 2 : t.round === 'circle' ? Math.min(w, h) / 2 : t.round + t.pad;
    return { x: (n.left - r.left) / k - t.pad, y: (n.top - r.top) / k - t.pad, w, h, rad, cy: (n.top - r.top + n.height / 2) / k };
  }

  function placeRing(instant) {
    if (state.leaving) return;
    const g = geometry();
    if (!g) return;
    ring.classList.toggle('is-instant', !!instant);
    ring.style.left = g.x + 'px';
    ring.style.top = g.y + 'px';
    ring.style.width = g.w + 'px';
    ring.style.height = g.h + 'px';
    ring.style.borderRadius = g.rad + 'px';
    lamp.style.top = g.cy + 'px';
    if (instant) { void ring.offsetWidth; ring.classList.remove('is-instant'); }
  }

  // ------------------------------------------------ keyboard
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); skip(); return; }
    if (e.key !== 'Tab' || state.leaving) return;
    const f = Array.from(root.querySelectorAll('button:not([disabled])')).filter((b) => !b.closest('[inert]'));
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener('keydown', onKey, true);

  const onResize = () => placeRing(true);
  window.addEventListener('resize', onResize);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => placeRing(true)) : null;
  if (ro) ro.observe(root);
  body.addEventListener('scroll', () => placeRing(true), { passive: true });

  function go(n) {
    if (state.leaving) return;
    halt();
    // The old screen lingers as a ghost and cross-fades out while the ring travels.
    if (!reduce) {
      [body, foot].forEach((src) => {
        const g = src.cloneNode(true);
        g.classList.add('ob-ghost');
        g.setAttribute('inert', '');
        g.setAttribute('aria-hidden', 'true');
        g.style.cssText = 'top:' + src.offsetTop + 'px;left:' + src.offsetLeft + 'px;width:' + src.offsetWidth + 'px;height:' + src.offsetHeight + 'px;';
        stage.appendChild(g);
        timers.push(setTimeout(() => g.remove(), 360));
      });
    }
    state.step = n;
    render();
  }

  // ------------------------------------------------ chrome (dots + skip)
  function renderTop() {
    top.textContent = '';
    top.appendChild(el('span', 'ob-top-gap'));
    const dots = el('div', 'ob-dots');
    if (state.step > 0) {
      dots.setAttribute('role', 'img');
      dots.setAttribute('aria-label', 'Step ' + state.step + ' of 4');
      for (let i = 1; i <= 4; i++) {
        dots.appendChild(el('span', 'ob-dot' + (i === state.step ? ' is-on' : i < state.step ? ' is-done' : '')));
      }
    }
    top.appendChild(dots);
    const sk = el('button', 'ob-skip');
    sk.type = 'button';
    sk.setAttribute('aria-label', 'Skip. ' + OB.skip.rom);
    sk.appendChild(el('span', 'ob-skip-ta', OB.skip.ta));
    sk.appendChild(el('span', 'ob-skip-en', OB.skip.en));
    sk.addEventListener('click', skip);
    top.appendChild(sk);
  }

  // ------------------------------------------------ screens
  function screenSplash() {
    const hero = el('div', 'ob-hero');
    const word = el('h1', 'ob-word', 'துணை');
    word.lang = 'ta';
    hero.appendChild(word);
    body.appendChild(hero);
    body.appendChild(trio(OB.tagline, 'ob-lede ob-late'));
    body.appendChild(el('p', 'ob-honest ob-late', OB.honest));
    const b = button(OB.begin, 'ob-primary ob-late', () => go(1));
    foot.appendChild(b);
    return b;
  }

  function screenLang() {
    body.appendChild(trio(OB.langHead, 'ob-h'));
    const list = el('div', 'ob-choices');
    const pick = (l) => { state.lang = l; root.dataset.lang = l; lsSet(LANG, l); go(2); };
    const a = button(OB.langTa, 'ob-primary', () => pick('ta'));
    const b = button(OB.langEn, 'ob-secondary', () => pick('en'));
    list.append(a, b);
    body.appendChild(list);
    return a;
  }

  function screenPromise() {
    body.appendChild(trio(OB.promise, 'ob-h'));
    // The promise, shown: a tile (the ring travels to it) and a touch mark beside it.
    const demo = el('div', 'ob-demo');
    demo.setAttribute('role', 'img');
    demo.setAttribute('aria-label', 'A tile with an orange ring around it and a finger touching it');
    const tile = el('div', 'ob-tile');
    tile.appendChild(el('span', 'ob-tile-amt', OB.tileAmt));
    const fg = el('span', 'ob-touch');
    fg.setAttribute('aria-hidden', 'true');
    fg.appendChild(el('span', 'ob-touch-dot'));
    tile.appendChild(fg);
    demo.appendChild(tile);
    body.appendChild(demo);
    body.appendChild(trio(OB.never, 'ob-lede'));
    const b = button(OB.okay, 'ob-primary', () => go(3));
    foot.appendChild(b);
    return b;
  }

  function screenVoice() {
    body.appendChild(trio(OB.voiceHead, 'ob-h'));
    const say = () => {
      const synth = window.speechSynthesis;
      if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') return false;
      const v = tamilVoice();
      if (!v) return false;
      try {
        synth.cancel();
        const u = new window.SpeechSynthesisUtterance(OB.voiceSay.ta);
        u.lang = v.lang || 'ta-IN';
        u.voice = v;
        u.rate = 0.85;
        synth.speak(u);
        return true;
      } catch (e) { return false; }
    };
    // The speaker is the thing to touch to hear it again.
    const wrap = el('div', 'ob-speaker-wrap');
    const sp = el('button', 'ob-speaker');
    sp.type = 'button';
    sp.setAttribute('aria-label', OB.replay.en + '. ' + OB.replay.rom);
    const ic = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' });
    ic.appendChild(svg('path', { d: 'M4 9.5v5h3.6L12 18.5v-13L7.6 9.5H4Z', fill: 'currentColor' }));
    ic.appendChild(svg('path', { d: 'M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round' }));
    sp.appendChild(ic);
    sp.addEventListener('click', say);
    wrap.appendChild(sp);
    wrap.appendChild(trio(OB.replay, 'ob-replay'));
    body.appendChild(wrap);

    const note = el('div', 'ob-note');
    const paint = () => {
      note.textContent = '';
      note.classList.remove('is-silent');
      const voiced = !!tamilVoice();
      wrap.classList.toggle('is-mute', !voiced);
      if (!voiced) {
        // Do not pretend: say so first, then show the words instead.
        note.classList.add('is-silent');
        note.appendChild(trio(noTamil(), 'ob-said ob-said-warn'));
      }
      note.appendChild(trio(OB.voiceSay, 'ob-said'));
    };
    paint();
    body.appendChild(note);
    // Voices often load late; repaint if a Tamil one shows up. Never blocks.
    try {
      if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => { if (state.step === 3) paint(); };
    } catch (e) { /* ignore */ }
    if (tamilVoice()) timers.push(setTimeout(say, reduce ? 200 : 900));
    const yes = button(OB.heard, 'ob-primary', () => { state.heard = true; go(4); });
    const no = button(OB.notHeard, 'ob-secondary', () => { state.heard = false; go(4); });
    foot.classList.add('is-two');
    foot.append(yes, no);
    return yes;
  }

  function screenReady() {
    body.appendChild(trio(OB.readyHead, 'ob-h ob-h-big'));
    body.appendChild(trio(OB.readyLede, 'ob-lede'));
    if (state.heard === false) body.appendChild(trio(OB.readyText, 'ob-lede ob-lede-quiet'));
    const b = button(OB.readyHead, 'ob-primary', (ev) => finale(ev.currentTarget));
    foot.appendChild(b);
    return b;
  }

  const SCREENS = [screenSplash, screenLang, screenPromise, screenVoice, screenReady];

  function render() {
    body.textContent = '';
    foot.textContent = '';
    foot.className = 'ob-foot';
    body.className = 'ob-body';
    root.dataset.step = String(state.step);
    renderTop();
    const focusEl = SCREENS[state.step]();
    body.scrollTop = 0;
    if (state.step > 0 && !reduce) {
      body.classList.add('ob-enter');
      foot.classList.add('ob-enter');
    }
    if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    const first = !ring.classList.contains('is-placed');
    placeRing(first);
    if (first) {
      ring.classList.add('is-placed');
      // The one orchestrated moment of the splash: the ring draws itself.
      if (!reduce) {
        ring.classList.add('is-pre');
        void ring.offsetWidth;
        ring.classList.remove('is-pre');
        ring.classList.add('is-draw');
      }
    }
    ring.classList.toggle('is-pulse', state.step === 2 || state.step === 3);
  }

  // ------------------------------------------------ the finale
  // The ring swells out from the button and the field inside it opens onto the
  // app underneath. The guide steps back.
  function finale(btn) {
    if (state.leaving) return;
    if (reduce) { state.leaving = true; unmount(false); return; }
    state.leaving = true;
    halt();
    const rr = root.getBoundingClientRect();
    const g = ring.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    const k = scaleOf(rr);
    const cx = (b.left - rr.left + b.width / 2) / k;
    const cy = (b.top - rr.top + b.height / 2) / k;
    const w0 = g.width / k, h0 = g.height / k;
    const R = Math.hypot(Math.max(cx, root.offsetWidth - cx), Math.max(cy, root.offsetHeight - cy)) + 14;
    root.classList.add('is-leaving');
    ring.classList.add('is-free');
    ring.classList.remove('is-pulse');
    const D = 1150;
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / D);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const w = w0 + (2 * R - w0) * e;
      const h = h0 + (2 * R - h0) * e;
      const m = Math.min(w, h);
      ring.style.left = (cx - w / 2) + 'px';
      ring.style.top = (cy - h / 2) + 'px';
      ring.style.width = w + 'px';
      ring.style.height = h + 'px';
      ring.style.borderRadius = (m / 2) + 'px';
      ring.style.opacity = t < 0.65 ? '1' : String(Math.max(0, (1 - t) / 0.35));
      const hole = Math.max(0, (m - h0) / 2 + (h0 / 2) * e * e);
      const mask = 'radial-gradient(circle at ' + cx + 'px ' + cy + 'px, transparent ' + hole + 'px, #000 ' + (hole + 1.5) + 'px)';
      stage.style.webkitMaskImage = mask;
      stage.style.maskImage = mask;
      if (t < 1) raf = requestAnimationFrame(step);
      else unmount(false);
    };
    raf = requestAnimationFrame(step);
  }

  render();
}
