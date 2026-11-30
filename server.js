/**
 * Thunai - static server and optional stretch-feature proxy.
 *
 * Zero npm dependencies on purpose. Node 22's standard library is enough, and
 * every dependency we do not add is a dependency that cannot break a judge's
 * `docker compose up` five minutes before the deadline.
 *
 * The server does three things:
 *   1. Serves public/ as the app.
 *   2. Reports which optional API keys are present (/api/capabilities), so the
 *      browser can show a quiet "key not set" notice instead of failing.
 *   3. Proxies Sarvam speech calls IF a key exists, so the key never reaches
 *      the browser. With no key these endpoints return 503 and the browser
 *      falls back to the Web Speech API. Nothing in the demo path needs them.
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('./public/', import.meta.url));
const ROOT_BASE = ROOT.replace(/[\\/]$/, '');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const SARVAM_API_KEY = (process.env.SARVAM_API_KEY || '').trim();
const ANTHROPIC_API_KEY = (process.env.ANTHROPIC_API_KEY || '').trim();
const LLM_MODEL = (process.env.LLM_MODEL || 'claude-haiku-5-5').trim();

// Sarvam speech-to-text. Defaults to the current model; both are overridable
// because Sarvam's model names move and a hackathon build should not need a
// code change to follow them. 'codemix' keeps English words in Latin script
// and Tamil in Tamil script. NEVER use 'translate' here - it returns English
// only, and the whole app would silently stop understanding Tamil.
const STT_MODEL = (process.env.SARVAM_STT_MODEL || 'saaras:v4').trim();
const STT_MODE = (process.env.SARVAM_STT_MODE || 'codemix').trim();
// Retried once, without mode or keyterms, if the model above is rejected.
const STT_FALLBACK_MODEL = (process.env.SARVAM_STT_FALLBACK || 'saarika:v2.5').trim();

// The words this app listens for, biased into the decode. Spelling variants
// live in intents.js; these are the canonical forms.
const KEYTERMS = [
  'karandu', 'current bill', 'EB', 'minsaaram',
  'silinder', 'gas', 'recharge', 'balance', 'baaki',
  'peran', 'ponnu', 'magan', 'magal',
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.md': 'text/markdown; charset=utf-8',
};

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  res.end(payload);
}

function sendText(res, status, text) {
  res.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(text);
}

/** Read a JSON request body, with a hard cap so a bad client cannot exhaust memory. */
async function readJsonBody(req, limitBytes = 2 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limitBytes) throw new Error('request body too large');
    chunks.push(chunk);
  }
  if (!total) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/**
 * Resolve a URL path to a file inside public/, refusing anything that escapes
 * it. normalize() collapses ../ before we test the prefix, so traversal fails.
 */
function resolveStatic(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch {
    return null;
  }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const full = normalize(join(ROOT, relative));
  if (full !== ROOT_BASE && !full.startsWith(ROOT_BASE + sep)) return null;
  return full;
}

async function serveStatic(req, res) {
  const path = resolveStatic(req.url || '/');
  if (!path) return sendText(res, 403, 'Forbidden');

  let target = path;
  try {
    const info = await stat(target);
    if (info.isDirectory()) target = join(target, 'index.html');
  } catch {
    return sendText(res, 404, 'Not found');
  }

  try {
    const body = await readFile(target);
    res.writeHead(200, {
      'content-type': MIME[extname(target).toLowerCase()] || 'application/octet-stream',
      'content-length': body.length,
      // The demo is edited live during a hackathon; never serve a stale file.
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    sendText(res, 404, 'Not found');
  }
}

/* -------------------------------------------------------------------------
 * Stretch endpoints. Each one is a no-op without its key.
 * ---------------------------------------------------------------------- */

async function sarvamSpeechToText(req, res) {
  if (!SARVAM_API_KEY) {
    return sendJson(res, 503, { ok: false, reason: 'no_key', provider: 'sarvam' });
  }
  try {
    const body = await readJsonBody(req);
    if (!body.audioBase64) return sendJson(res, 400, { ok: false, reason: 'no_audio' });

    const bytes = Buffer.from(body.audioBase64, 'base64');
    const mimeType = body.mimeType || 'audio/webm';

    /** Build a fresh FormData - a body cannot be replayed across two fetches. */
    const buildForm = (model, withExtras) => {
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: mimeType }), 'speech.webm');
      form.append('model', model);
      form.append('language_code', 'ta-IN');
      if (!withExtras) return form;

      // He speaks Tanglish in every sentence, so ask for code-mixed output:
      // English words stay in Latin script, Tamil in Tamil script, which is
      // exactly the shape intents.js is built to match.
      if (STT_MODE) form.append('mode', STT_MODE);

      // Bias the decode toward the words this app listens for. Published WER
      // for elderly code-switched Tamil is 40%+, so the win is in the decode,
      // not in fixing up the text afterwards. Keyterms are saaras:v4+ only.
      if (/saaras:v([4-9]|\d{2})/.test(model)) {
        form.append('keyterms', JSON.stringify(KEYTERMS));
      }
      return form;
    };

    const call = (model, withExtras) =>
      fetch('https://api.sarvam.ai/speech-to-text', {
        method: 'POST',
        headers: { 'api-subscription-key': SARVAM_API_KEY },
        body: buildForm(model, withExtras),
        signal: AbortSignal.timeout(20000),
      });

    let upstream = await call(STT_MODEL, true);

    // Sarvam's model names move, and a rejected model or parameter must not
    // leave him with a dead microphone on stage. A 4xx that is not an auth or
    // rate-limit problem means the request shape is wrong, so retry once on a
    // known-good model with no extras, and report which one actually answered.
    let usedModel = STT_MODEL;
    const shapeError =
      !upstream.ok && upstream.status >= 400 && upstream.status < 500 &&
      ![401, 403, 429].includes(upstream.status);

    if (shapeError && STT_MODEL !== STT_FALLBACK_MODEL) {
      console.warn(
        '[thunai] STT model "' + STT_MODEL + '" rejected (' + upstream.status +
        '); retrying with "' + STT_FALLBACK_MODEL + '"',
      );
      upstream = await call(STT_FALLBACK_MODEL, false);
      usedModel = STT_FALLBACK_MODEL;
    }

    if (!upstream.ok) {
      return sendJson(res, 502, { ok: false, reason: 'upstream', status: upstream.status });
    }
    const data = await upstream.json();
    sendJson(res, 200, { ok: true, transcript: data.transcript || '', model: usedModel });
  } catch (err) {
    sendJson(res, 502, { ok: false, reason: 'error', message: String(err && err.message) });
  }
}

async function sarvamTextToSpeech(req, res) {
  if (!SARVAM_API_KEY) {
    return sendJson(res, 503, { ok: false, reason: 'no_key', provider: 'sarvam' });
  }
  try {
    const body = await readJsonBody(req);
    const text = String(body.text || '').slice(0, 500);
    if (!text) return sendJson(res, 400, { ok: false, reason: 'no_text' });

    const upstream = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'api-subscription-key': SARVAM_API_KEY,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        text,
        target_language_code: 'ta-IN',
        speaker: body.speaker || 'anushka',
        model: 'bulbul:v2',
        // Near-natural. Slowing a whole utterance smears prosody and tends to
        // READ WORSE to an older listener; the pause between short lines is
        // what carries comprehension, and the client speaks one line at a time.
        pace: 0.95,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!upstream.ok) {
      return sendJson(res, 502, { ok: false, reason: 'upstream', status: upstream.status });
    }
    const data = await upstream.json();
    const audio = Array.isArray(data.audios) ? data.audios[0] : null;
    if (!audio) return sendJson(res, 502, { ok: false, reason: 'no_audio_returned' });
    sendJson(res, 200, { ok: true, audioBase64: audio, mimeType: 'audio/wav' });
  } catch (err) {
    sendJson(res, 502, { ok: false, reason: 'error', message: String(err && err.message) });
  }
}

/**
 * Optional: ask an LLM which node to ring on a screen the fixed planner does
 * not cover. This NEVER drives the scripted demo path - that runs on the local
 * planner with no key and no network. It only fills the gap where Thunai would
 * otherwise fall silent, and it still only ever points: the reply is a node to
 * ring and a line to say, never an action to take.
 */
async function planNextStep(req, res) {
  if (!ANTHROPIC_API_KEY) {
    return sendJson(res, 503, { ok: false, reason: 'no_key', provider: 'anthropic' });
  }
  try {
    const body = await readJsonBody(req);
    const nodes = Array.isArray(body.nodes) ? body.nodes.slice(0, 60) : [];
    const goal = String(body.goal || '').slice(0, 80);
    if (!nodes.length) return sendJson(res, 400, { ok: false, reason: 'no_nodes' });

    const system =
      'You help an elderly Tamil speaker who reads no English use a phone app. ' +
      'You are given his goal and a flat list of accessibility nodes from the screen he is on. ' +
      'Choose the ONE node he should tap next to move toward the goal. ' +
      'Reply with JSON only: {"node": <i>, "ta": "<Tamil>", "rom": "<romanised>"}. ' +
      'The Tamil line must be 12 words or fewer, colloquial spoken Tamil, and must NEVER ' +
      'read out an English label - refer to the target by the orange ring first, then its ' +
      'position on screen, then its colour or shape, then any digits it shows. ' +
      'If no node fits the goal, reply {"node": -1, "ta": "", "rom": ""}.';

    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: LLM_MODEL,
        max_tokens: 300,
        system,
        messages: [{
          role: 'user',
          content: 'Goal: ' + goal + '\nNodes:\n' + JSON.stringify(nodes),
        }],
      }),
      // He is standing there waiting. A slow answer is worse than none.
      signal: AbortSignal.timeout(5000),
    });
    if (!upstream.ok) {
      return sendJson(res, 502, { ok: false, reason: 'upstream', status: upstream.status });
    }

    const data = await upstream.json();
    const text = (data.content || []).map((c) => c.text || '').join('').trim();
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return sendJson(res, 502, { ok: false, reason: 'unparseable' });

    const plan = JSON.parse(match[0]);
    const index = Number(plan.node);
    if (!Number.isInteger(index) || index < 0) {
      return sendJson(res, 200, { ok: true, node: -1 });
    }
    sendJson(res, 200, {
      ok: true,
      node: index,
      ta: String(plan.ta || '').slice(0, 200),
      rom: String(plan.rom || '').slice(0, 200),
    });
  } catch (err) {
    sendJson(res, 502, { ok: false, reason: 'error', message: String(err && err.message) });
  }
}

const server = createServer(async (req, res) => {
  const url = (req.url || '/').split('?')[0];

  if (url === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'thunai',
      uptimeSeconds: Math.round(process.uptime()),
    });
  }

  // The browser asks this on load so it can show "key not set" notices.
  if (url === '/api/capabilities') {
    return sendJson(res, 200, {
      ok: true,
      sarvam: Boolean(SARVAM_API_KEY),
      llm: Boolean(ANTHROPIC_API_KEY),
      llmModel: ANTHROPIC_API_KEY ? LLM_MODEL : null,
    });
  }

  if (req.method === 'POST' && url === '/api/stt') return sarvamSpeechToText(req, res);
  if (req.method === 'POST' && url === '/api/tts') return sarvamTextToSpeech(req, res);
  if (req.method === 'POST' && url === '/api/plan') return planNextStep(req, res);

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendText(res, 405, 'Method not allowed');
  }
  return serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
  const keys = [
    SARVAM_API_KEY ? 'sarvam:on' : 'sarvam:off (browser speech)',
    ANTHROPIC_API_KEY ? 'llm:on' : 'llm:off (local planner)',
  ].join('  ');
  console.log('Thunai listening on http://localhost:' + PORT + '  [' + keys + ']');
});

// Containers stop with SIGTERM; exit cleanly so `docker compose down` is quick.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
