/**
 * speech.js - voice in and voice out.
 *
 * Two hard constraints shape this file.
 *
 * 1. NOTHING MAY DEPEND ON A MICROPHONE. Browsers disagree about Tamil
 *    recognition, hackathon halls are loud, and a judge may be on a laptop
 *    with no mic at all. So every function here degrades to a no-op that
 *    reports why, and the sample-phrase buttons drive the identical code path.
 *
 * 2. NOTHING MAY DEPEND ON AN API KEY. With SARVAM_API_KEY set we route
 *    through the server proxy for better Tamil. Without it we use the
 *    browser's Web Speech API. Without that, captions carry the whole flow.
 *
 * Tap once to listen. Never press-and-hold: holding a button steady is
 * exactly the motor task this user struggles with.
 */

const SILENCE_MS = 2500; // stop listening after this much quiet
const LANG = 'ta-IN';

/* ------------------------------------------------------------------ *
 * Capability detection
 * ------------------------------------------------------------------ */

const SpeechRecognitionImpl =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition || null
    : null;

export const canListen = Boolean(SpeechRecognitionImpl);
export const canSpeak =
  typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Set from main.js once /api/capabilities has answered. */
let sarvamAvailable = false;
export function setSarvamAvailable(value) {
  sarvamAvailable = Boolean(value);
}
export function usingSarvam() {
  return sarvamAvailable;
}

/* ------------------------------------------------------------------ *
 * Voice selection
 *
 * Voice lists load asynchronously in every browser and the first call
 * usually returns []. We resolve once they arrive, and give up after a
 * short wait rather than hanging the first instruction.
 * ------------------------------------------------------------------ */

let voicesReady = null;

function loadVoices() {
  if (voicesReady) return voicesReady;
  voicesReady = new Promise((resolve) => {
    if (!canSpeak) return resolve([]);

    const existing = window.speechSynthesis.getVoices();
    if (existing && existing.length) return resolve(existing);

    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve(window.speechSynthesis.getVoices() || []);
    };
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1200);
  });
  return voicesReady;
}

/**
 * Find the best Tamil voice, or null.
 *
 * Prefer an exact ta-IN, then any Tamil at all. We do NOT fall back to an
 * English voice: an English engine reading Tamil script is worse than
 * silence, and the captions are always there.
 */
export async function findTamilVoice() {
  const voices = await loadVoices();
  return (
    voices.find((v) => v.lang && v.lang.toLowerCase() === 'ta-in') ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ta')) ||
    null
  );
}

export async function hasTamilVoice() {
  return Boolean(await findTamilVoice());
}

/* ------------------------------------------------------------------ *
 * Voice out
 * ------------------------------------------------------------------ */

let currentUtterance = null;
let currentAudio = null;
let speakingFlag = false;

export function isSpeaking() {
  return speakingFlag;
}

/** Stop any speech immediately. Tapping the mic while Thunai talks calls this. */
export function stopSpeaking() {
  speakingFlag = false;
  if (canSpeak) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* some browsers throw if nothing is queued */
    }
  }
  currentUtterance = null;
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      /* ignore */
    }
    currentAudio = null;
  }
}

/** Speak via the Sarvam proxy. Returns false if unavailable, so we can fall back. */
async function speakViaSarvam(text) {
  if (!sarvamAvailable) return false;
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data.ok || !data.audioBase64) return false;

    await new Promise((resolve) => {
      const audio = new Audio('data:' + (data.mimeType || 'audio/wav') + ';base64,' + data.audioBase64);
      currentAudio = audio;
      audio.onended = resolve;
      audio.onerror = resolve;
      audio.play().catch(resolve);
    });
    currentAudio = null;
    return true;
  } catch {
    return false;
  }
}

/**
 * Say a Tamil line.
 *
 * Resolves when speech finishes, is cancelled, or cannot happen. It never
 * rejects: the caller shows the caption regardless and must not branch on
 * whether audio worked.
 *
 * @param {string} tamilText
 * @param {{rate?: number}} [options]
 */
export async function speak(tamilText, options = {}) {
  const text = String(tamilText || '').trim();
  if (!text) return;

  stopSpeaking();
  speakingFlag = true;

  if (await speakViaSarvam(text)) {
    speakingFlag = false;
    return;
  }

  if (!canSpeak) {
    speakingFlag = false;
    return;
  }

  const voice = await findTamilVoice();
  if (!voice) {
    // No Tamil voice on this device. The caller has already shown the
    // notice; stay silent rather than mangle it in an English engine.
    speakingFlag = false;
    return;
  }

  await new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang || LANG;
    // Slow. The listener is 70+ and following an instruction, not browsing.
    utterance.rate = options.rate != null ? options.rate : 0.82;
    utterance.pitch = 1;
    utterance.volume = 1;

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    // Chrome silently drops long utterances; a ceiling guarantees we resolve.
    setTimeout(finish, Math.min(20000, 2500 + text.length * 120));

    currentUtterance = utterance;
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish();
    }
  });

  speakingFlag = false;
  currentUtterance = null;
}

/* ------------------------------------------------------------------ *
 * Voice in
 * ------------------------------------------------------------------ */

let recognition = null;
let listening = false;
let silenceTimer = null;

export function isListening() {
  return listening;
}

/**
 * Start listening. Tap once to start; it stops on a second tap, on
 * SILENCE_MS of quiet, or when the engine decides the phrase ended.
 *
 * @param {{
 *   onResult: (transcript: string, isFinal: boolean) => void,
 *   onEnd:    (reason: 'silence'|'stopped'|'error'|'done') => void,
 *   onError:  (code: string) => void,
 * }} handlers
 * @returns {boolean} false if this browser cannot listen at all
 */
export function startListening({ onResult, onEnd, onError }) {
  if (!SpeechRecognitionImpl) {
    onError && onError('no_recognition');
    return false;
  }
  if (listening) return true;

  recognition = new SpeechRecognitionImpl();
  recognition.lang = LANG;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 3;

  let best = '';
  let ended = false;

  const armSilence = () => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      // 2.5s of quiet. He pauses mid-sentence, so this is deliberately not
      // shorter; anything tighter cuts him off halfway.
      stopListening('silence');
    }, SILENCE_MS);
  };

  recognition.onresult = (event) => {
    let interim = '';
    let isFinal = false;
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const text = result[0] ? result[0].transcript : '';
      if (result.isFinal) {
        best += text + ' ';
        isFinal = true;
      } else {
        interim += text;
      }
    }
    armSilence();
    onResult && onResult((best + interim).trim(), isFinal);
  };

  recognition.onerror = (event) => {
    const code = event && event.error ? event.error : 'unknown';
    // 'no-speech' is the ordinary case of him not having started yet; the
    // silence timers in thunai.js handle it, so it is not an error here.
    if (code !== 'no-speech' && code !== 'aborted') {
      onError && onError(code);
    }
  };

  recognition.onend = () => {
    if (ended) return;
    ended = true;
    listening = false;
    clearTimeout(silenceTimer);
    onEnd && onEnd(best.trim() ? 'done' : 'silence');
  };

  try {
    recognition.start();
    listening = true;
    armSilence();
    return true;
  } catch {
    listening = false;
    onError && onError('start_failed');
    return false;
  }
}

/** Stop listening now. Safe to call when not listening. */
export function stopListening() {
  clearTimeout(silenceTimer);
  if (!recognition || !listening) {
    listening = false;
    return;
  }
  listening = false;
  try {
    recognition.stop();
  } catch {
    try {
      recognition.abort();
    } catch {
      /* already gone */
    }
  }
}

/* ------------------------------------------------------------------ *
 * Earcons
 *
 * A short tone after each tap, so a user who cannot read the screen still
 * gets confirmation that the tap registered. WebAudio, so there is no audio
 * file to ship and nothing to 404 on a judge's machine.
 * ------------------------------------------------------------------ */

let audioContext = null;

function getAudioContext() {
  if (audioContext) return audioContext;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  audioContext = new Ctx();
  return audioContext;
}

/**
 * @param {'tap'|'good'|'warn'} kind
 */
export function earcon(kind = 'tap') {
  const ctx = getAudioContext();
  if (!ctx) return;
  // Browsers suspend audio until a gesture; every earcon follows a tap, so
  // resuming here is always allowed.
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const tones =
    kind === 'good' ? [660, 880] : kind === 'warn' ? [320, 240] : [520];

  tones.forEach((frequency, index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + index * 0.11;

    osc.type = 'sine';
    osc.frequency.value = frequency;
    // Short, soft, with a quick fade so it never sounds like an alarm.
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);

    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.12);
  });
}
