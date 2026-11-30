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
// Resolver for an in-flight Sarvam clip. stopSpeaking() must settle it, or a
// barge-in leaves speak() pending forever and every awaiting caller deadlocks.
let currentAudioResolve = null;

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
  // Settle the clip's promise. Pausing fires no 'ended' event, so without
  // this the await in speakViaSarvam never returns.
  if (currentAudioResolve) {
    const resolve = currentAudioResolve;
    currentAudioResolve = null;
    resolve();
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
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        currentAudioResolve = null;
        resolve();
      };
      currentAudioResolve = finish;

      const audio = new Audio('data:' + (data.mimeType || 'audio/wav') + ';base64,' + data.audioBase64);
      currentAudio = audio;
      audio.onended = finish;
      audio.onerror = finish;
      // A cancel pauses the clip, which fires no 'ended'; cover it here too.
      audio.onpause = finish;
      audio.play().catch(finish);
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
    // Near-natural pace, NOT slowed. Stretching an utterance smears the
    // prosody and is usually less intelligible, not more; what helps an
    // older listener is a pause between phrases, which say() handles by
    // speaking one short line at a time.
    utterance.rate = options.rate != null ? options.rate : 0.95;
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

// Which capture path is live: 'web' (SpeechRecognition) or 'sarvam'
// (MediaRecorder -> /api/stt). stopListening() has to tear down the right one.
let listenMode = null;
let mediaRecorder = null;
let mediaStream = null;
let silenceWatch = null;

export function isListening() {
  return listening;
}

/* ------------------------------------------------------------------ *
 * Sarvam capture
 *
 * The browser's own recogniser is trained mostly on fluent, non-code-mixed
 * speech. For elderly Tanglish it is the weaker of the two, so when a key is
 * present we record the audio ourselves and send it to Sarvam through the
 * server proxy. If ANYTHING here fails we fall back to the browser path
 * rather than leaving him with a dead microphone.
 * ------------------------------------------------------------------ */

/** Watch the live input and call back after `quietMs` below the threshold. */
function watchForSilence(stream, quietMs, onQuiet) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return () => {};
  const ctx = new Ctx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);

  const buffer = new Uint8Array(analyser.fftSize);
  let quietSince = null;
  let heardAnything = false;
  let stopped = false;

  const tick = () => {
    if (stopped) return;
    analyser.getByteTimeDomainData(buffer);
    let sum = 0;
    for (let i = 0; i < buffer.length; i += 1) {
      const v = (buffer[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / buffer.length);

    if (rms > 0.02) {
      heardAnything = true;
      quietSince = null;
    } else if (heardAnything) {
      // Only start the clock once he has actually said something, or we
      // would cut him off before he begins.
      if (quietSince == null) quietSince = Date.now();
      else if (Date.now() - quietSince > quietMs) {
        stopped = true;
        onQuiet();
        return;
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  return () => {
    stopped = true;
    try { source.disconnect(); } catch { /* ignore */ }
    try { ctx.close(); } catch { /* ignore */ }
  };
}

async function startListeningSarvam({ onResult, onEnd, onError }) {
  if (!navigator.mediaDevices || !window.MediaRecorder) return false;
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return false; // permission refused or no device: caller falls back
  }

  let chunks = [];
  try {
    mediaRecorder = new MediaRecorder(mediaStream);
  } catch {
    stopTracks();
    return false;
  }

  listenMode = 'sarvam';
  listening = true;

  mediaRecorder.ondataavailable = (event) => {
    if (event.data && event.data.size) chunks.push(event.data);
  };

  mediaRecorder.onstop = async () => {
    listening = false;
    if (silenceWatch) { silenceWatch(); silenceWatch = null; }
    stopTracks();

    const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
    chunks = [];
    if (!blob.size) {
      onEnd && onEnd('silence');
      return;
    }
    try {
      const base64 = await blobToBase64(blob);
      const res = await fetch('/api/stt', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ audioBase64: base64, mimeType: blob.type }),
      });
      const data = res.ok ? await res.json() : null;
      const transcript = data && data.ok ? String(data.transcript || '') : '';
      if (transcript) onResult && onResult(transcript, true);
      onEnd && onEnd(transcript ? 'done' : 'silence');
    } catch {
      onError && onError('stt_failed');
      onEnd && onEnd('error');
    }
  };

  silenceWatch = watchForSilence(mediaStream, SILENCE_MS, () => stopListening());
  mediaRecorder.start();
  return true;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function stopTracks() {
  if (mediaStream) {
    for (const track of mediaStream.getTracks()) {
      try { track.stop(); } catch { /* ignore */ }
    }
    mediaStream = null;
  }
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
export function startListening(handlers) {
  if (listening) return true;

  // Prefer Sarvam when a key is set: it is the better recogniser for elderly
  // code-switched Tamil. It is async to start, so we fall back inside the
  // promise rather than making every caller await.
  if (sarvamAvailable && navigator.mediaDevices && window.MediaRecorder) {
    startListeningSarvam(handlers).then((ok) => {
      if (!ok) startWebRecognition(handlers);
    });
    return true;
  }
  return startWebRecognition(handlers);
}

function startWebRecognition({ onResult, onEnd, onError }) {
  if (!SpeechRecognitionImpl) {
    onError && onError('no_recognition');
    return false;
  }

  listenMode = 'web';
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
      stopListening();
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

  if (listenMode === 'sarvam') {
    // Do NOT clear `listening` here: the transcript arrives in onstop, and
    // the recorder's own handler closes the session once it has it.
    if (silenceWatch) { silenceWatch(); silenceWatch = null; }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try {
        mediaRecorder.stop();
      } catch {
        listening = false;
        stopTracks();
      }
    } else {
      listening = false;
      stopTracks();
    }
    return;
  }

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

/* ------------------------------------------------------------------ *
 * Live microphone level (for the orb and the 5-bar meter)
 *
 * Purely cosmetic and strictly optional: it NEVER throws and never blocks.
 * With no mic, a denied permission or an insecure origin, startMetering()
 * resolves false and levelRef.current stays 0, so the meter lies flat.
 * It opens its own stream so it cannot disturb the recognisers above.
 * Call it from a user gesture (first mic tap); never on load.
 * ------------------------------------------------------------------ */

export const levelRef = { current: 0 };

let meterStream = null;
let meterCtx = null;
let meterSource = null;
let meterRaf = 0;
let meterStarting = null;

export function isMetering() {
  return meterRaf !== 0;
}

export function stopMetering() {
  meterStarting = null; // invalidates any start still awaiting permission
  if (meterRaf) {
    try { cancelAnimationFrame(meterRaf); } catch { /* ignore */ }
    meterRaf = 0;
  }
  if (meterSource) {
    try { meterSource.disconnect(); } catch { /* ignore */ }
    meterSource = null;
  }
  if (meterStream) {
    for (const track of meterStream.getTracks()) {
      try { track.stop(); } catch { /* ignore */ }
    }
    meterStream = null;
  }
  if (meterCtx) {
    try { meterCtx.close(); } catch { /* ignore */ }
    meterCtx = null;
  }
  levelRef.current = 0;
}

/** @returns {Promise<boolean>} true if metering is live; false on any failure */
export async function startMetering() {
  try {
    if (isMetering()) return true;
    if (meterStarting) return await meterStarting;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (
      !window.isSecureContext ||
      !Ctx ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      return false;
    }

    const attempt = (async () => {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        return false;
      }
      // stopMetering() ran while the permission prompt was open: release.
      if (meterStarting !== attempt) {
        for (const t of stream.getTracks()) { try { t.stop(); } catch { /* ignore */ } }
        return false;
      }
      try {
        meterStream = stream;
        meterCtx = new Ctx();
        if (meterCtx.state === 'suspended') meterCtx.resume().catch(() => {});
        meterSource = meterCtx.createMediaStreamSource(stream);
        const analyser = meterCtx.createAnalyser();
        analyser.fftSize = 1024;
        meterSource.connect(analyser);
        const buffer = new Uint8Array(analyser.fftSize);

        const tick = () => {
          try {
            analyser.getByteTimeDomainData(buffer);
            let sum = 0;
            for (let i = 0; i < buffer.length; i += 1) {
              const v = (buffer[i] - 128) / 128;
              sum += v * v;
            }
            // Speech RMS sits around 0.02-0.3; scale so normal talk reaches ~1.
            const target = Math.min(1, Math.sqrt(sum / buffer.length) * 4);
            const prev = levelRef.current;
            levelRef.current = prev + (target - prev) * (target > prev ? 0.5 : 0.15);
            if (levelRef.current < 0.01) levelRef.current = 0;
          } catch { /* keep looping */ }
          meterRaf = requestAnimationFrame(tick);
        };
        meterRaf = requestAnimationFrame(tick);
        return true;
      } catch {
        stopMetering();
        return false;
      }
    })();
    meterStarting = attempt;
    const ok = await attempt;
    if (meterStarting === attempt) meterStarting = null;
    return ok;
  } catch {
    return false;
  }
}
