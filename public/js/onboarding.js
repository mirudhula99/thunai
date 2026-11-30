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
export function startOnboarding(hostEl, opts) {
  const onDone = (opts && opts.onDone) || function () {};
  const host = hostEl || document.body;
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const prevFocus = document.activeElement;

  const state = { step: 0, lang: lsGet(LANG) === 'en' ? 'en' : 'ta', heard: null, finished: false };
  const timers = [];

  const root = el('div', 'ob-root');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Thunai');
  root.dataset.lang = state.lang;
  const top = el('div', 'ob-top');
  const body = el('div', 'ob-body');
  const foot = el('div', 'ob-foot');
  root.append(top, body, foot);

  document.documentElement.classList.add('ob-open');
  host.appendChild(root);

  function finish(skipped) {
    if (state.finished) return;
    state.finished = true;
    lsSet(FLAG, '1');
    lsSet(LANG, state.lang);
    try { if (window.speechSynthesis) { window.speechSynthesis.cancel(); window.speechSynthesis.onvoiceschanged = null; } } catch (e) { /* ignore */ }
    timers.forEach(clearTimeout);
    document.removeEventListener('keydown', onKey, true);
    document.documentElement.classList.remove('ob-open');
    root.remove();
    try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) { /* ignore */ }
    onDone({ lang: state.lang, heard: state.heard, skipped: !!skipped });
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(true); return; }
    if (e.key !== 'Tab') return;
    const f = Array.from(root.querySelectorAll('button:not([disabled])'));
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener('keydown', onKey, true);

  function go(n) {
    try { if (window.speechSynthesis) { window.speechSynthesis.cancel(); window.speechSynthesis.onvoiceschanged = null; } } catch (e) { /* ignore */ }
    timers.forEach(clearTimeout);
    timers.length = 0;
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
    sk.addEventListener('click', () => finish(true));
    top.appendChild(sk);
  }

  // ------------------------------------------------ screens
  function screenSplash() {
    const hero = el('div', 'ob-hero');
    const ring = svg('svg', { class: 'ob-ringsvg', viewBox: '0 0 320 160', 'aria-hidden': 'true', focusable: 'false' });
    ring.appendChild(svg('rect', { class: 'ob-ringtrack', x: 8, y: 8, width: 304, height: 144, rx: 72 }));
    ring.appendChild(svg('rect', { class: 'ob-ringdraw', x: 8, y: 8, width: 304, height: 144, rx: 72, pathLength: 1 }));
    hero.appendChild(ring);
    const word = el('h1', 'ob-word', 'துணை');
    word.lang = 'ta';
    hero.appendChild(word);
    body.appendChild(hero);
    body.appendChild(trio(OB.tagline, 'ob-lede ob-in'));
    body.appendChild(el('p', 'ob-honest ob-in', OB.honest));
    const b = button(OB.begin, 'ob-primary', () => go(1));
    foot.appendChild(b);
    return b;
  }

  function screenLang() {
    body.appendChild(trio(OB.langHead, 'ob-h ob-in'));
    const list = el('div', 'ob-choices ob-in');
    const pick = (l) => { state.lang = l; root.dataset.lang = l; lsSet(LANG, l); go(2); };
    const a = button(OB.langTa, 'ob-primary', () => pick('ta'));
    const b = button(OB.langEn, 'ob-secondary', () => pick('en'));
    list.append(a, b);
    body.appendChild(list);
    return a;
  }

  function screenPromise() {
    body.appendChild(trio(OB.promise, 'ob-h ob-in'));
    // A small static picture of the promise: a tile, the ring on it, a touch mark.
    const demo = el('div', 'ob-demo ob-in');
    demo.setAttribute('role', 'img');
    demo.setAttribute('aria-label', 'A tile with an orange ring around it and a finger touching it');
    const tile = el('div', 'ob-tile');
    tile.appendChild(el('span', 'ob-tile-amt', OB.tileAmt));
    const rg = el('span', 'ob-tile-ring');
    rg.setAttribute('aria-hidden', 'true');
    const fg = el('span', 'ob-touch');
    fg.setAttribute('aria-hidden', 'true');
    fg.appendChild(el('span', 'ob-touch-dot'));
    tile.append(rg, fg);
    demo.appendChild(tile);
    body.appendChild(demo);
    body.appendChild(trio(OB.never, 'ob-lede ob-in'));
    const b = button(OB.okay, 'ob-primary', () => go(3));
    foot.appendChild(b);
    return b;
  }

  function screenVoice() {
    body.appendChild(trio(OB.voiceHead, 'ob-h ob-in'));
    const note = el('div', 'ob-note ob-in');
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
    const paint = () => {
      note.textContent = '';
      note.classList.remove('is-silent');
      note.appendChild(trio(OB.voiceSay, 'ob-said'));
      if (!tamilVoice()) {
        // Do not pretend: say so, and show the words instead.
        note.classList.add('is-silent');
        note.appendChild(trio(noTamil(), 'ob-said ob-said-warn'));
      }
    };
    paint();
    body.appendChild(note);
    // Voices often load late; repaint if a Tamil one shows up. Never blocks.
    try {
      if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => { if (state.step === 3) paint(); };
    } catch (e) { /* ignore */ }
    body.appendChild(button(OB.replay, 'ob-ghost ob-in', () => say()));
    if (tamilVoice()) timers.push(setTimeout(say, reduce ? 200 : 700));
    const yes = button(OB.heard, 'ob-primary', () => { state.heard = true; go(4); });
    const no = button(OB.notHeard, 'ob-secondary', () => { state.heard = false; go(4); });
    foot.classList.add('is-two');
    foot.append(yes, no);
    return yes;
  }

  function screenReady() {
    body.appendChild(trio(OB.readyHead, 'ob-h ob-h-big ob-in'));
    body.appendChild(trio(OB.readyLede, 'ob-lede ob-in'));
    if (state.heard === false) body.appendChild(trio(OB.readyText, 'ob-lede ob-lede-quiet ob-in'));
    const b = button(OB.readyHead, 'ob-primary', () => finish(false));
    foot.appendChild(b);
    return b;
  }

  const SCREENS = [screenSplash, screenLang, screenPromise, screenVoice, screenReady];

  function render() {
    body.textContent = '';
    foot.textContent = '';
    foot.className = 'ob-foot';
    root.dataset.step = String(state.step);
    renderTop();
    const focusEl = SCREENS[state.step]();
    body.scrollTop = 0;
    // Stagger entrance (CSS ignores --i under reduced motion).
    Array.from(body.querySelectorAll('.ob-in')).forEach((n, i) => n.style.setProperty('--i', i));
    if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }

  render();
}
