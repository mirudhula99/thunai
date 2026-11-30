# Thunai: 3-minute demo script (12 shots, 3:00 exactly)

Rules while recording: you do every tap inside the phone yourself (that is the point). Panel buttons are named exactly as the UI labels them. Voiceover is English; read a Tamil caption aloud yourself if the browser has no Tamil voice. The demo PIN is **1942**.

## Shot list

### 1. 0:00-0:20 The problem
- SCREEN: Phone on the "TN Power Connect" home screen: ticker, "PAY & WIN!" promo, ad strip, tiny tab bar. Caption reads "Thayaar. Mikka thodunga." (from Reset).
- DO: Move the cursor slowly over the ticker, the promo, the "Ad" strip, then the tab bar. Click nothing.
- SAY: "About 149 million Indians are over sixty. Picture one: seventy, South Tamil Nadu. He reads numbers, not English. His electricity bill is due, and this is the app. Small text, banners, ads. His grandson is not home. Meet Thunai."

### 2. 0:20-0:32 Ask in Tamil
- SCREEN: Sample phrase buttons under the phone.
- DO: Click the phrase "கரண்ட் பில் கட்டணும்" (Karandu bill kattanum).
- SAY: "He says what he wants, in Tamil. No microphone here: this button runs the exact same code path as his voice."

### 3. 0:32-0:40 Confirm before acting
- SCREEN: Caption "கரண்ட் பில் கட்டலாமா?" (Karandu bill kattalaamaa?). No ring yet.
- DO: Wait for the caption. Click **Picture buttons** in the Demo panel (or press `p`), then click the 💡 "கரண்ட் பில்" picture. That is his yes, by touch.
- SAY: "Thunai asks first: shall we pay the electricity bill? Nothing moves until he agrees. He can answer by voice, or by touching a picture."
- NOTE: Do not use the "ஆமா, சரி" phrase button as the yes. After the confirm line, Thunai hands over to listening, so the typed yes is read as a new request and gets the "five things" reply. Use the picture route. Rehearse it once.

### 4. 0:40-0:50 The ring
- SCREEN: Caption "சரி, ஆரம்பிக்கலாம்." then "ஆரஞ்சு வட்டம் போட்ட இடத்த தொடுங்க." A hollow orange ring around the Electricity Bill tile.
- DO: Hover over the ring. Click the Electricity Bill tile, clicking INSIDE the ring.
- SAY: "A hollow orange ring. It never covers the button and it never blocks the tap. It only points. He presses."

### 5. 0:50-1:10 The bill screen
- SCREEN: Bill for Ramasamy K, ₹842. Ring on Pay Now. Caption reads the name and amount back, then "இப்போ கட்டலாம்...".
- DO: Point at the Tamil caption, then at the node list in the Demo panel. Then click **Pay Now** yourself.
- SAY: "It reads the amount back: eight hundred forty-two rupees, in Ramasamy's name. Is this your bill? Every line is also a big Tamil caption, so a loud room loses nothing. And I am doing every tap. Thunai never taps for him."

### 6. 1:10-1:30 Payment method
- SCREEN: Method screen, ring on the UPI row. Caption "போன்ல கட்டுற வழி இது...".
- DO: Click the **UPI** row inside the ring.
- SAY: "One instruction per screen, never an English label. Just the ring, then position. Ring, tap, next screen. That is the whole loop."

### 7. 1:30-1:50 The PIN screen: the strongest 20 seconds
- SCREEN: Keypad. Ring gone. Badge "நான் பார்க்க மாட்டேன் / Not watching". Caption "இப்போ உங்க பின் நம்பர் போடுங்க. நான் பாக்க மாட்டேன்." then "மெதுவா போடுங்க. நான் காத்திருக்கேன்."
- DO: Hands off for 3 seconds. Point at the badge. Point at the "Accessibility node list" panel: every key now reads `<withheld: secure>`. Only then tap 1, 9, 4, 2, then OK.
- SAY: "Here the ring disappears and Thunai goes silent. This is not a promise. The adapter withholds secure nodes, so Thunai cannot read these keys even if it wanted to. Look at the live node list: withheld, secure. It is what Android does for a sensitive view. He enters his own PIN, and nobody is watching."

### 8. 1:50-2:05 Success
- SCREEN: "Payment successful", ₹842 paid, a Ref TN... number, the date. Caption "பில் கட்டியாச்சு. நீங்களே செஞ்சீங்க!"
- DO: Hold still 4 seconds. Click **Done**. Click the Electricity Bill tile: the bill now shows "No dues". Click the back arrow.
- SAY: "Bill kattiyaachu. Neengale senjeenga. The bill is paid. You did it yourself." (Pause one beat.) "And it is real state: eight forty-two became No dues, with a real receipt number."

### 9. 2:05-2:17 Built for failure: noise
- SCREEN: Home screen, Demo panel visible.
- DO: Flip **Simulate noise** ON. Click the phrase "இது என்னன்னே தெரியல" twice. After the first click the caption lists the five things; after the second, picture buttons appear with "சத்தத்துல சரியா கேக்கல. படத்த தொடுங்க." (If the second click does nothing odd-looking, click again.)
- SAY: "One word in three is misheard, so nothing trusts the transcript. After two failures it stops asking him to talk and shows big pictures instead."

### 10. 2:17-2:30 Silence and a wrong tap
- SCREEN: Picture buttons over the phone.
- DO: Click **Silence 8s** (caption "வட்டம் போட்ட இடத்த தொடுங்க."). Click the 💡 "கரண்ட் பில்" picture. Wait for the ring on the Electricity Bill tile. Click **Wrong tap**.
- SAY: "Silence: it repeats, shorter; later it reassures, then offers pictures. A wrong tap: no scolding. It says that was a different place, and puts the ring back."

### 11. 2:30-2:45 Scam guard
- SCREEN: Home, then the Method screen, then the full-screen warning.
- DO: Click the Electricity Bill tile, click **Pay Now**. On the Method screen flip **Unknown caller on the line** ON. The warning "ஒரு நிமிஷம்!" fills the phone. Pause 3 seconds, then click "நானே பண்ணேன், தொடரலாம்." The ring returns to UPI. Do not tap UPI.
- SAY: "A stranger on the phone walking him through a payment is the real danger. Thunai cannot know it is a scam, so it asks the one question he can answer: who made the call, you or them? It warns. It never blocks. He can still continue."

### 12. 2:45-3:00 The honest limit and the ask
- SCREEN: Page scrolled down to the footer, "The honest limit".
- DO: Scroll slowly with the mouse wheel and stop on the footer text.
- SAY: "The honest limit: this is a web simulation of an Android accessibility service. Real UPI apps hide payment screens from accessibility services, so on a real phone Thunai guides him up to the payment and goes quiet, exactly like the PIN screen here. We want to build that real version with Tamil-speaking elders. Thunai. It points. He taps."

## Before you record
- [ ] `docker compose up`, then open http://localhost:3000 in Chrome or Edge.
- [ ] Browser zoom 100% (Ctrl+0). Window about 1920x1080 so the phone, phrase buttons and the Demo panel node list are all visible without scrolling the page.
- [ ] Click **Reset demo** (or press `r`). The bill must show ₹842 and PIN attempts 3.
- [ ] Toggles that start OFF: **Unknown caller on the line**, **Simulate noise**, **Simulate offline**. All three. Reset clears them.
- [ ] No microphone needed: phrase buttons call the identical `thunai.heard()` path as speech. Set the site microphone to Block so nothing listens to your voiceover; a "mic not working" chip may appear, ignore it.
- [ ] Notice chips fade after 9 s. Wait 10 s after page load before recording.
- [ ] No Tamil TTS voice: a notice says "இந்த போன்ல தமிழ் குரல் இல்ல". Thunai then runs on captions only. Say each Tamil line yourself in the voiceover.
- [ ] Rehearse shot 3 once to confirm the Picture buttons route works in your browser.

## If something goes wrong on camera
- Click **Reset demo** or press `r`. It resets the guide, the app, the ₹842 bill, PIN attempts and all three toggles. Restart from shot 2 and cut in the edit.
- Three wrong PINs lock the pad; Reset clears that too.
- Other panel shortcuts if you prefer keys: `p` picture buttons, `s` Silence 8s, `u` Off-task / UNSURE, `w` Wrong tap, `m` mic.

## Captions as they appear
| Beat | Tamil | Romanised |
| --- | --- | --- |
| Confirm | கரண்ட் பில் கட்டலாமா? | Karandu bill kattalaamaa? |
| Start | சரி, ஆரம்பிக்கலாம். | Sari, aarambikkalaam. |
| Home | ஆரஞ்சு வட்டம் போட்ட இடத்த தொடுங்க. | Orange vattam potta idatha thodunga. |
| Bill | Ramasamy K பேருல 842 ரூபாய். இது உங்க பில்தானா? | Ramasamy K perula 842 roobaai. Idhu unga bill-thaanaa? |
| Pay | இப்போ கட்டலாம். வட்டம் போட்ட இடத்த தொடுங்க. | Ippo kattalaam. Vattam potta idatha thodunga. |
| Method | போன்ல கட்டுற வழி இது. வட்டம் போட்ட இடத்த தொடுங்க. | Phone-la kattura vazhi idhu. Vattam potta idatha thodunga. |
| PIN | இப்போ உங்க பின் நம்பர் போடுங்க. நான் பாக்க மாட்டேன். | Ippo unga PIN number podunga. Naan paakka maatten. |
| PIN, waiting | மெதுவா போடுங்க. நான் காத்திருக்கேன். | Medhuvaa podunga. Naan kaaththirukken. |
| Success | பில் கட்டியாச்சு. நீங்களே செஞ்சீங்க! | Bill kattiyaachu. Neengale senjeenga! |
| Unsure | கரண்ட் பில், காஸ், ரீசார்ஜ், பாக்கி, இல்லன்னா குடும்பம். எது வேணும்? | Karandu bill, gas, recharge, baaki, illannaa kudumbam. Edhu venum? |
| Noise | சத்தத்துல சரியா கேக்கல. படத்த தொடுங்க. | Saththathula sariyaa kekkala. Padatha thodunga. |
| Silence 8s | வட்டம் போட்ட இடத்த தொடுங்க. | Vattam potta idatha thodunga. |
| Wrong tap | அது வேற இடம். வட்டம் போட்ட இடத்த தொடுங்க. | Adhu vera idam. Vattam potta idatha thodunga. |
| Scam | ஒரு நிமிஷம்! யார் போன் பண்ணது? நீங்களா, அவங்களா? | Oru nimisham! Yaaru phone pannadhu? Neenga-aa, avanga-aa? |
| Scam button | நானே பண்ணேன், தொடரலாம். | Naane pannen, thodaralaam. |
