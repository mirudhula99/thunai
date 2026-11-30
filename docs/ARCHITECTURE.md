# Thunai — architecture and module contracts

The one rule the whole design hangs on:

> **Thunai never reaches into the mock app's code.**
> It reads the mock app's DOM into a flat node list — the same shape an Android
> `AccessibilityService` hands you — and plans from that. Swap the mock app for a
> real `AccessibilityNodeInfo` tree and the guide layer is unchanged.

```
┌─────────────────────────── phone frame ───────────────────────────┐
│                                                                   │
│   #mockapp            ← an ordinary, busy utility app in English  │
│      │                                                            │
│      │  DOM                                                       │
│      ▼                                                            │
│   adapter.js          ← reads [data-node] → flat node list        │
│      │                                                            │
│      │  [{i, text, desc, bounds, clickable, sensitive}]           │
│      ▼                                                            │
│   thunai.js           ← planner + state machine                   │
│      │                                                            │
│      ├─► ring         (hollow orange, pointer-events:none)        │
│      ├─► caption      (Tamil / romanised / English)               │
│      └─► speech.js    (Web Speech API, or Sarvam if a key is set) │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Thunai is **advisory only**. There is no code path anywhere that dispatches a
click, focus, or form submit on a mock-app node. The user performs every tap.

---

## 1. The node list — `adapter.js`

```js
readNodes(viewportEl) -> Node[]
```

```js
/** @typedef {{
 *   i:         number,   // stable index within this snapshot
 *   text:      string,   // visible label, '' if none
 *   desc:      string,   // content description (data-desc)
 *   act:       string,   // action id (data-act), '' if not actionable
 *   bounds:    {x:number, y:number, w:number, h:number}, // px, relative to viewport
 *   clickable: boolean,
 *   sensitive: boolean,  // true => never ring it, never describe its content
 *   screen:    string    // id of the screen it belongs to
 * }} Node */
```

`bounds` are relative to `#phone-viewport`, so the ring can be positioned with
plain `left/top/width/height` and survives the frame being moved or resized.

### DOM contract the mock app must honour

| attribute                | meaning                                                   |
| ------------------------ | --------------------------------------------------------- |
| `data-node`              | presence marks this element as an accessibility node       |
| `data-desc="…"`          | content description (optional)                             |
| `data-act="…"`           | action id; presence also means **clickable**               |
| `data-sensitive="true"`  | PIN-ish; the adapter blanks `text`/`desc` and sets `sensitive` |
| `data-screen="…"`        | on a `<section class="screen">`; `hidden` when inactive    |

Only nodes inside the **visible** screen are returned, matching Android, where
an obscured window is not in the active tree.

---

## 2. The mock utility app — `mockapp.js`

```js
mountMockApp(rootEl, { onScreenChange, onTap }) -> {
  goto(screenId), current(), reset(), setPinDigits(n)
}
```

Screens and their action ids — **fixed, the planner depends on them**:

| screen    | nodes (`data-act`)                                                      |
| --------- | ----------------------------------------------------------------------- |
| `home`    | `electricity`, `gas`, `recharge`, `balance`, `family` (+ non-clickable chrome) |
| `bill`    | `pay-now`, `back`                                                        |
| `method`  | `upi`, `card`, `netbanking`, `back`                                      |
| `pin`     | `pin-0`…`pin-9`, `pin-back`, `pin-ok` — **all `data-sensitive="true"`**  |
| `success` | `done`                                                                   |
| `soon`    | `back`                                                                   |

Bill facts shown on `bill`: consumer name **Ramasamy K**, amount **₹842**, due
date. The amount must also be a node so Thunai can refer to it by its digits.

`onScreenChange(screenId)` fires **after** the DOM has settled.
`onTap(act, screenId)` fires on every tap, including wrong ones.

---

## 3. Intents — `intents.js`

```js
classify(transcript) -> { intent, score, matched }
```

`intent` ∈ `'electricity' | 'gas' | 'recharge' | 'balance' | 'family' | 'UNSURE'`

Fuzzy, because **one word in three is misheard**. Never match on an exact
string. Spelling and dialect variants are first-class:
*karandu, current bill, EB, light bill, minsaaram, கரண்ட்* → `electricity`;
*silinder, gas, சிலிண்டர்* → `gas`; *peran, ponnu, பேரன்* → `family`; etc.

Below a confidence floor the answer is `UNSURE`. Thunai acts only on a
classified intent.

---

## 4. Tamil strings — `strings.js`

One file, every line, three fields. A native speaker reviews this file, so it
stays flat and easy to edit.

```js
export const STRINGS = {
  confirm_electricity: {
    ta:  'கரண்ட் பில் கட்டலாமா?',
    rom: 'Karandu bill kattalaama?',
    en:  'Shall we pay the electricity bill?',
  },
  // …
};
export function line(key, vars) -> { ta, rom, en }   // {amount}, {name} interpolation
```

Rules: colloquial spoken Tamil, not written/literary. Short. **Never speak an
English label** — refer to a target by the ring, then position, then colour or
shape, then digits.

---

## 5. Speech — `speech.js`

* **In**, with no key: `webkitSpeechRecognition` / `SpeechRecognition`,
  `lang = 'ta-IN'`. Tap once to listen; tap again or 2.5 s of silence stops.
  Never press-and-hold.
* **In**, with `SARVAM_API_KEY`: `getUserMedia` + `MediaRecorder` capture the
  audio locally, an `AnalyserNode` watches for 2.5 s of quiet *after he has
  started speaking*, and the clip goes to `/api/stt`. Sarvam is the better
  recogniser for elderly code-switched Tamil. Any failure — permission denied,
  no `MediaRecorder`, a bad response — falls back to the browser recogniser,
  so the microphone is never left dead.
* **Out**: `speechSynthesis`, preferring a `ta-IN` voice, at rate **0.95** —
  near-natural, *not* slowed. Stretching an utterance smears prosody and reads
  worse to an older listener; the pause between short lines is what carries
  comprehension. No Tamil voice → a notice, and the flow carries on with
  captions. With a key, `/api/tts` serves Sarvam audio instead.
* The keyless path stays complete and is what the demo runs on.

### The transcript is never trusted

Published WER for spontaneous elderly Tamil is 38–42%, and 50–68% for
Tamil–English code-switching: roughly **one word in three is wrong**. So
nothing downstream reads the transcript literally. `keyterms` biases the
decode up front, `classify()` reduces whatever comes back to one of five
intents or `UNSURE`, and Thunai acts only on a classified intent. Sarvam
returns no per-utterance confidence score and no n-best list, so there is
deliberately no confidence threshold anywhere in this codebase.

---

## 5a. The optional LLM assist — `/api/plan`

With `ANTHROPIC_API_KEY` set, one case changes: a screen the fixed `PLANS`
table does not cover. Previously Thunai dropped the ring and went silent.
Now it sends the node list and the goal to the model and gets back a node
index plus a Tamil line.

It still only ever **points**. The reply is validated before use — the index
must exist, the node must be clickable and not sensitive, the screen must not
have moved on — and anything unexpected returns to the old behaviour of
staying quiet. The scripted demo path never touches it.

Sample phrase buttons are always on screen, so **no microphone is ever required**.

---

## 6. Failure handling — who owns what

| case          | behaviour                                                       | owner      |
| ------------- | --------------------------------------------------------------- | ---------- |
| silence       | 8 s shorter repeat · 20 s reassure · 45 s picture buttons         | `thunai.js` |
| misheard      | tap mic to cancel anytime · tap while speaking stops speech · tap when idle repeats | `thunai.js` |
| UNSURE        | list the five things once; second failure narrows to two, reworded | `thunai.js` |
| noise         | garble the transcript; two failures → picture buttons            | `demo.js` + `thunai.js` |
| wrong tap     | say it was a different button, re-ring the right one             | `thunai.js` |
| offline       | scripted path, and say so                                        | `demo.js` + `thunai.js` |

---

## 7. What the real Android version replaces

| prototype                           | real app                                              |
| ----------------------------------- | ----------------------------------------------------- |
| `adapter.js` reading `[data-node]`  | `AccessibilityService` + `AccessibilityNodeInfo` tree |
| ring as an absolutely-positioned div | `TYPE_ACCESSIBILITY_OVERLAY` window                   |
| Web Speech API                      | on-device STT/TTS, or Sarvam for Tamil                |
| mock utility app                    | the real apps already on his phone                    |
