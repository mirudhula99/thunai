# Thunai (துணை): pitch deck

## 1. Thunai
- **It points. He taps.**
- A voice guide that helps an elderly Tamil speaker use a phone app by himself.
- He asks in Tamil mixed with English. Thunai reads the screen, rings the next thing to press, and says one short Tamil instruction.
- It never taps, types or submits for him. There is no "do it for me" mode.
- The restraint is the product. The goal is that he keeps his independence, not that a machine does it for him.

## 2. The problem
- A 70-year-old in South Tamil Nadu opens an app written in English, designed for someone 40 years younger.
- He reads numerals. He does not read English labels.
- Today he has two options:
  - Give up, and walk to the office, queue, or go without.
  - Hand over his phone and his PIN to someone else.
- Both cost him something: time and independence in the first case, control of his money in the second.

## 3. Who it is for, and how many
- About **149 million** Indians are aged 60+ (UNFPA India Ageing Report 2023).
- The same report projects roughly **347 million by 2050**, about 20% of the population.
- We are narrowing this, and we say so: 149 million is not our market.
- Our actual target is the subset who are Tamil-speaking, own a smartphone, and struggle with English interfaces.
- We do not have a number for that subset. Sizing it is the first thing a pilot would do.
- The ageing figures show the direction of travel. They are not a revenue claim.

## 4. Why handing over the phone is the real harm
- Dependence: every bill, every recharge, needs a younger person to be present and willing.
- Exposure: giving a PIN to a relative or a helper means giving it to whoever that person talks to next.
- A stranger on a call who says "I will guide you through it" is the same pattern at its worst.
- This motivates two design rules:
  - No-tap rule: Thunai never acts, so there is nothing to hand over to it.
  - Scam guard: at the payment step it asks whose idea this payment was.

## 5. The solution: it points, he taps
- The bill flow, in five lines:
  - 1. He says "current bill kattanum". Thunai asks in Tamil whether to pay the electricity bill. He says yes.
  - 2. On the home screen a hollow orange ring appears around the electricity tile.
  - 3. On the bill screen Thunai reads back the amount and name it found on screen (Rs 842, Ramasamy K), then rings Pay now.
  - 4. On the payment screen it rings UPI.
  - 5. On the PIN screen the ring disappears and Thunai goes quiet. He enters the PIN himself.
- Every tap is his. A wrong tap gets a plain line and the ring goes back to the right place.

## 6. Demo: what the judges will see
- Tap the sample phrase for "current bill kattanum", then "aama, sari" to confirm. No microphone needed.
- The orange ring moves from tile to button as each screen changes.
- A Tamil caption (Tamil script, romanised, English gloss) appears before the audio, and stays.
- On the PIN screen the ring vanishes, a "Not watching" badge appears, and the demo panel's node list shows `<withheld: secure>` live.
- He enters 1942. Three wrong tries lock the PIN.
- The flow ends on a receipt screen with a generated reference number, and Thunai's line "Bill kattiyaachu. Neengale senjeenga!" (The bill is paid. You did it yourself.)
- The demo panel has a switch for each failure case, and the keys m, r, p, s, u, w drive them.
- Runs with `docker compose up`, no keys, no build step, no npm dependencies.

## 7. The architecture, and why it is the interesting part
- The adapter boundary: `adapter.js` reads the DOM into a flat node list: `{i, text, desc, act, bounds, clickable, sensitive, screen}`.
- That is the same shape Android's AccessibilityService gets from an AccessibilityNodeInfo tree.
- Thunai never imports the app it guides, never calls it, never reads its state. Even the bill amount is parsed from node text.
- Swap the adapter for a real accessibility binding and the planner, ring, captions and failure handling work unchanged over real apps.
- The planner is driven by which screen is showing, not by a step counter. Wrong tap, back button, wandering off: the next screen change looks up the step for where he is now.
- Secure nodes are withheld by the adapter: empty text and description, `sensitive: true`, never rung.
- So the PIN screen is unreadable by construction, not by promise.
- No code path in `thunai.js` dispatches a click, focus or submit.

## 8. Built for one word in three being misheard
- Published word-error rates for spontaneous elderly Tamil are about 38-42%, and higher for Tamil-English code-switching. The transcript is never trusted.
- A closed set of five intents (electricity, gas, recharge, balance, family) or UNSURE.
- Fuzzy matching on phonetic keys, never an exact transcript. "karandu", "EB", "minsaaram" all land on electricity.
- A score floor, and two close scores give UNSURE rather than a guess.
- Confirm before acting. No payment is rung before he has confirmed the amount.
- The failure ladder:
  - Silence after an instruction: 8 s repeat shorter, 20 s reassure, 45 s picture buttons.
  - UNSURE: first time list the five things, second time narrow to two and show picture buttons.
  - Noise (two failures): large picture buttons.
  - Wrong tap: say so, put the ring back.
  - Offline: say so, lean on the scripted path.
- The sample-phrase buttons run the same code path as speech, so the whole flow works with no microphone.

## 9. Scam guard
- Warn, never block.
- Thunai cannot know whether a call is a scam. A fraud score is something he cannot act on.
- When the payment-method screen opens with an unknown caller on the line, it shows a full-screen Tamil warning and asks:
- "Yaaru phone pannadhu? Neenga-aa, avanga-aa?" (Who made the call? You, or them?)
- That is a question he can actually answer.
- Two buttons: call family, or continue. The choice stays his.
- In the prototype the unknown-caller state is a demo switch. A real build needs a real signal (see slide 13).

## 10. What it depends on, and what happens if that gets costly or stops
- Dependencies, all optional:
  - Browser or on-device speech (Web Speech API) for listening and speaking.
  - Sarvam for Tamil speech-to-text and text-to-speech, only if a key is set.
  - An LLM (Anthropic API) to pick a node on a screen the fixed planner does not cover, only if a key is set.
- Already built, not aspirational:
  - The keyless path is complete, and it is what the demo runs on.
  - The intent set is closed and matched locally, so no network is needed to understand him.
  - The offline toggle switches to the scripted path and says so.
  - The picture buttons need no speech at all.
  - The LLM never touches the scripted path. Its reply must name a clickable, non-sensitive node on the current screen or it is ignored. It has a 5 s timeout, and silence is the fallback.
  - Sarvam failures fall back to the browser recogniser, so the microphone is never left dead.
  - Keys sit on the server proxy and never reach the browser.
- Cost shape, honestly:
  - With Sarvam, each turn is one short STT call plus one short TTS call (TTS text is capped at 500 characters).
  - With the LLM, a call only happens on an unknown screen.
  - The local path costs nothing per interaction.
- We have not priced these at scale. If a provider became expensive or stopped, the product degrades to the local path. It does not stop.

## 11. The honest limit
- This prototype is a web simulation of an Android accessibility service.
- Simulated: the payment rail. There is no UPI to call.
- Real state: the account, the outstanding bill, PIN validation with attempt counting and lockout, transaction history, and generated receipt references.
- Real payment apps deliberately hide payment and PIN screens from accessibility services. A view marked `accessibilityDataSensitive` is hidden from any service not declared `isAccessibilityTool`.
- So on a real phone Thunai guides up to the payment hand-off and then goes quiet. That is what it already does here on the PIN screen.
- We are not spinning this. It is a real limit of the Android version.
- The behaviour is right anyway: a guide that is blind to the PIN pad cannot leak a PIN.
- We have not tested against any real app. Whether a given app's screens expose usable text is open until we do.

## 12. Launch plan
- Staged, with rough timeframes. These are plans, not commitments.
- Months 0-3: Android accessibility service with an overlay ring, over a handful of high-value flows: electricity, gas, recharge.
- Months 3-6: closed pilot in a few Tamil-speaking towns.
- Months 6-12: other Indian languages. Tamil is already in one file, `strings.js`, with three fields per line (ta, rom, en), so a language is a new strings file reviewed by a native speaker.
- Distribution goes through the people who already help elderly relatives: family, self-help groups, pensioners' associations, panchayat e-service centres.
- A pilot would measure:
  - Tasks completed unaided.
  - PINs not handed over to someone else.
  - The drop-off point per flow, where he stops and gives up.

## 13. What we would build next, and the ask
- Next:
  - The Android AccessibilityService binding behind the existing node-list contract.
  - An overlay window for the ring.
  - On-device speech where it is good enough for Tamil.
  - A real signal for the scam guard (for example, whether a call is active), replacing the demo switch.
  - Native-speaker review of every line in `strings.js`.
- The ask:
  - Native Tamil speakers and elderly users to test with and correct us.
  - An introduction to a self-help group, pensioners' association, or panchayat e-service centre for a pilot.
  - Android accessibility and payments-app expertise to tell us what real apps expose.
- **It points. He taps.**
