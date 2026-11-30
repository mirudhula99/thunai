# Thunai (துணை)

A voice guide that helps an elderly Tamil speaker use a phone app by himself.

**It points. He taps.**

He says what he wants in Tamil mixed with English ("current bill kattanum"). Thunai reads the screen, draws a hollow orange ring around the next thing to press, and says one short Tamil instruction. He does every tap himself. Thunai never taps, types or submits for him, and there is no "do it for me" mode. That restraint is the product, not a limitation: the goal is that he keeps doing it himself, not that a machine does it for him.

## Run it

```bash
git clone <this repo> && cd thunai
docker compose up
```

Then open <http://localhost:3000>.

No API keys, no `.env` file, no build step, zero npm dependencies. The whole electricity-bill flow runs on a fresh clone with no network.

Without Docker (Node 22+):

```bash
node server.js
```

## What to try

About 60 seconds:

1. Tap the sample phrase **கரண்ட் பில் கட்டணும்** under the phone. Thunai asks, in Tamil, whether to pay the electricity bill.
2. Tap the sample phrase **ஆமா, சரி** to confirm.
3. Follow the orange ring. On the home screen it rings the electricity tile.
4. On the bill screen Thunai reads back the amount and name it found on screen (₹842, Ramasamy K), then rings **Pay now**.
5. Pick the payment method it rings (UPI).
6. On the PIN screen the ring disappears, a "Not watching" badge appears, and Thunai goes quiet. Enter **1942** yourself. Three wrong tries lock the PIN.
7. The success screen shows a receipt with a generated reference number.

The sample-phrase buttons run through the same code path as real speech, so no microphone is needed. The demo panel beside the phone has a switch or button for each failure case.

Keyboard shortcuts (`public/js/demo.js`):

| Key | Does |
| --- | --- |
| `m` | Tap the mic button |
| `r` | Reset the demo |
| `p` | Show the picture buttons |
| `s` | Force the 8-second silence line |
| `u` | Force an off-task / UNSURE utterance |
| `w` | Force a wrong tap |

## The honest limit

**This is a web simulation.** The real product is an Android accessibility service working over the apps already on his phone. What you are running is a browser prototype of that: a mock electricity-utility app in a phone frame, with Thunai laid over it.

What is simulated and what is real:

- **Simulated:** the payment rail. There is no UPI to call.
- **Real state:** the account and outstanding bill, PIN validation with attempt counting and lockout, the transaction history, and the generated receipt reference. All of it changes as you tap (`public/js/mockapp.js`).

One more thing a judge should know. Real UPI apps deliberately hide their payment and PIN screens from accessibility services (`FLAG_SECURE`). On a real phone Thunai would therefore guide up to the payment hand-off and then go quiet. That is a real limitation of the Android version, not something this prototype solves. It is also exactly what the prototype does on the PIN screen, and the behaviour is right anyway: a guide that is blind to a PIN pad cannot leak a PIN.

## How it works

Thunai never imports the mock app, never calls it and never reads its state. It sees only a flat node list produced by `adapter.js` from the DOM, the same shape an Android `AccessibilityService` gets from an `AccessibilityNodeInfo` tree.

```
  #mockapp         an ordinary, busy utility app, in English
     |  DOM
     v
  adapter.js       reads [data-node] -> flat node list
     |  [{i, text, desc, act, bounds, clickable, sensitive, screen}]
     v
  thunai.js        planner + state machine
     |-> ring      hollow orange, pointer-events: none
     |-> caption   Tamil / romanised / English
     |-> speech.js Web Speech API, or Sarvam if a key is set
```

- **Planner.** It is driven by which screen is showing, not by a step counter. If he taps the wrong thing, goes back or wanders off, the next screen change looks up the step for wherever he now is and re-rings. There is no plan to fall out of sync with reality.
- **Advisory only.** No code path in `thunai.js` dispatches a click, focus or submit. It is told what he tapped, as an accessibility service is told of a click event.
- **Secure nodes are withheld.** Nodes marked `data-sensitive="true"` (the PIN keys) leave the adapter with empty `text` and `desc` and `sensitive: true`, and the planner never rings them. The PIN screen is unreadable by construction, not by promise. The demo panel's node list shows `<withheld: secure>` live.
- **Facts come from nodes, not app state.** The bill amount and name are parsed from node text, because the real Android version has nothing else to go on.

Full contracts are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Designed for one word in three being misheard

Published word-error rates for spontaneous elderly Tamil are around 38-42%, and higher for Tamil-English code-switching. So the transcript is never trusted.

- **Closed set.** `intents.js` reduces whatever comes back to one of five intents (electricity, gas, recharge, balance, family) or `UNSURE`. It compares rough phonetic keys of Tamil-script and romanised spellings with edit distance, so "karandu", "EB", "minsaaram" and "கரண்ட்" all land on electricity.
- **No confident wrong answers.** Filler words are dropped, there is a score floor, and two intents scoring close together give `UNSURE` rather than a guess.
- **Confirm before acting.** Thunai asks "shall we pay the electricity bill?" and waits for a yes. It never rings a payment before he has confirmed the amount.

The failure ladder:

| Case | What Thunai does |
| --- | --- |
| Silence after an instruction | 8 s: repeat it, shorter. 20 s: reassure. 45 s: show picture buttons |
| Not understood (UNSURE) | First time: list the five things it can do. Second time: narrow to two, reworded, and show picture buttons |
| Noise (two failures) | Picture buttons: large, no microphone needed |
| Said "no" to a guess | Offer the next likely task once, then picture buttons |
| Wrong tap | Say it was a different button and put the ring back on the right one |
| Offline | Say so and lean on the scripted path |
| Mic tapped | While speaking: stop. While listening or mid-task: cancel and ask again. Idle: repeat the last line |

## Scam guard

Switch on **Unknown caller on the line** in the demo panel. When the payment-method screen opens, Thunai shows a full-screen Tamil warning and asks whose idea this payment was. There are two buttons: call family, or continue.

It warns and never blocks. Thunai cannot know whether a call is a scam, but he can answer "whose idea was this?".

## Tamil

Every line Thunai can say or show is in one file, `public/js/strings.js`, and every entry has three fields:

```js
confirm_electricity: {
  ta:  'கரண்ட் பில் கட்டலாமா?',               // Tamil script, colloquial spoken Tamil
  rom: 'Karandu bill kattalaamaa?',            // romanised
  en:  'Shall we pay the electricity bill?',   // English gloss, never spoken
},
```

The file is flat and alphabetised within sections so a native speaker can review and edit it without touching logic. Rule: Thunai never speaks an English label. It refers to a target by the ring, then position, then colour or shape, then digits.

## Optional keys

Both are optional. Copy `.env.example` to `.env` to use them.

| Variable | Adds |
| --- | --- |
| `SARVAM_API_KEY` | Tamil speech-to-text and text-to-speech through Sarvam, proxied by `server.js` so the key never reaches the browser |
| `ANTHROPIC_API_KEY` | An LLM that picks which node to ring on a screen the fixed planner does not cover. Model set by `LLM_MODEL` |

Without a key, a small notice appears and everything keeps working: the browser's Web Speech API for voice (captions only if the browser has no Tamil voice), and the local planner. The LLM never touches the scripted path. It only fills the gap where Thunai would otherwise go silent, and it still only points: its reply must name a clickable, non-sensitive node on the current screen, or it is ignored.

## Project layout

```
server.js              static server + optional /api/stt, /api/tts, /api/plan proxies
Dockerfile             node:22-alpine, no install step
docker-compose.yml     one service, port 3000, optional .env
.env.example           every variable is optional
docs/ARCHITECTURE.md   module contracts and failure ownership
public/
  index.html           phone frame, sample phrases, demo panel
  css/                 base.css, mockapp.css, thunai.css
  js/
    adapter.js         DOM -> flat node list; withholds secure nodes
    thunai.js          planner, state machine, ring, captions, failure ladder
    intents.js         fuzzy classifier over five intents
    strings.js         every Tamil line: ta / rom / en
    speech.js          listen and speak (Web Speech, or Sarvam)
    mockapp.js         the utility app, with real account/PIN/receipt state
    main.js            wiring, sample phrases, capability notices
    demo.js            demo panel and keyboard shortcuts
```

## What the full Android version adds

| Prototype | Real app |
| --- | --- |
| `adapter.js` reading `[data-node]` | `AccessibilityService` reading the live `AccessibilityNodeInfo` tree; the planner above it is unchanged |
| Ring as a positioned `div` | A `TYPE_ACCESSIBILITY_OVERLAY` window drawn over any app |
| Web Speech API | On-device STT/TTS, or Sarvam for Tamil |
| Mock utility app | The real apps already on his phone |
| `data-sensitive` withheld by the adapter | Secure windows withheld by the platform; Thunai goes quiet at the payment hand-off |
| Fixed plans for known screens | Same, plus the optional LLM assist for unfamiliar screens, still pointing only |
