// strings.js -- every line Thunai can say or show.
//
// Each entry has three fields:
//   ta  : Tamil script, colloquial SPOKEN Tamil (Madurai / Tirunelveli ear), not literary
//   rom : romanised, readable by a non-Tamil judge
//   en  : English gloss (never spoken, only for reviewers and the demo caption)
//
// Rules: 12 words or fewer. No English label is ever spoken as a target; targets are
// named by the orange ring first, then position, colour or shape, then digits.
// Placeholders: {amount} {name} {thing} {position}
//
// Sections are in alphabetical order; keys inside a section are too.

export const STRINGS = {

  // ---------------------------------------------------------------- Confirm
  // Spoken after the intent is understood; he answers by tapping the mic or a picture.
  confirm_balance: {
    ta: 'கணக்குல எவ்வளவு பணம் இருக்குன்னு பாக்கலாமா?',
    rom: 'Kanakkula evvalavu panam irukkunnu paakkalaamaa?',
    en: 'Shall we look at how much money is in the account?',
  },
  confirm_electricity: {
    ta: 'கரண்ட் பில் கட்டலாமா?',
    rom: 'Karandu bill kattalaamaa?',
    en: 'Shall we pay the electricity bill?',
  },
  confirm_family: {
    ta: 'பேரனுக்கோ பொண்ணுக்கோ போன் பண்ணலாமா?',
    rom: 'Peranukko ponnukko phone pannalaamaa?',
    en: 'Shall we phone your grandson or daughter?',
  },
  confirm_gas: {
    ta: 'காஸ் சிலிண்டர் புக் பண்ணலாமா?',
    rom: 'Gas cylinder book pannalaamaa?',
    en: 'Shall we book the gas cylinder?',
  },
  confirm_recharge: {
    ta: 'போன் ரீசார்ஜ் பண்ணலாமா?',
    rom: 'Phone recharge pannalaamaa?',
    en: 'Shall we recharge the phone?',
  },

  // ------------------------------------------------- Errors and recovery
  cancelled: {
    ta: 'சரி, விட்டுடலாம்.',
    rom: 'Sari, vittudalaam.',
    en: 'Alright, let us leave it.',
  },
  key_not_set: {
    ta: 'தமிழ் குரல் சாவி இல்ல. இந்த போனோட குரல்ல பேசுறேன்.',
    rom: 'Tamil kural saavi illa. Indha phone-oda kuralla pesuren.',
    en: "The Tamil voice key is not set. I will use this phone's own voice.",
  },
  no_mic: {
    ta: 'மைக் வேலை செய்யல. படத்த தொடுங்க.',
    rom: 'Mike velai seyyala. Padatha thodunga.',
    en: 'The microphone is not working. Touch a picture.',
  },
  no_tamil_voice: {
    ta: 'இந்த போன்ல தமிழ் குரல் இல்ல. எழுத்துல காட்டுறேன்.',
    rom: 'Indha phone-la Tamil kural illa. Ezhuthula kaatturen.',
    en: 'This phone has no Tamil voice. I will show the words instead.',
  },
  noise_failed: {
    ta: 'சத்தத்துல சரியா கேக்கல. படத்த தொடுங்க.',
    rom: 'Saththathula sariyaa kekkala. Padatha thodunga.',
    en: 'Too noisy, I could not hear well. Touch a picture.',
  },
  offline_notice: {
    ta: 'இன்டர்நெட் இல்ல. ஆனாலும் வழி காட்டுறேன்.',
    rom: 'Internet illa. Aanaalum vazhi kaatturen.',
    en: 'There is no internet. I will still show you the way.',
  },
  repeat_last: {
    ta: 'மறுபடி சொல்றேன்.',
    rom: 'Marupadi solren.',
    en: 'I will say it again.',
  },
  wrong_tap: {
    ta: 'அது வேற இடம். வட்டம் போட்ட இடத்த தொடுங்க.',
    rom: 'Adhu vera idam. Vattam potta idatha thodunga.',
    en: 'That was a different place. Touch where the circle is.',
  },

  // ------------------------------------------------ Greeting and listening
  greet: {
    ta: 'வணக்கம். நான் துணை. மைக்கை தொட்டு, என்ன வேணும்னு சொல்லுங்க.',
    rom: 'Vanakkam. Naan Thunai. Mikka thottu, enna venumnu sollunga.',
    en: 'Hello. I am Thunai. Touch the mic and tell me what you need.',
  },
  heard_nothing: {
    ta: 'எனக்கு ஒண்ணும் கேக்கல. இன்னொரு தடவ சொல்லுங்க.',
    rom: 'Enakku onnum kekkala. Innoru thadava sollunga.',
    en: 'I heard nothing. Please say it once more.',
  },
  listening: {
    ta: 'சொல்லுங்க, கேக்குறேன்.',
    rom: 'Sollunga, kekkuren.',
    en: 'Go ahead, I am listening.',
  },
  ready: {
    ta: 'தயார். மைக்கை தொடுங்க.',
    rom: 'Thayaar. Mikka thodunga.',
    en: 'Ready. Touch the mic.',
  },
  stopped_listening: {
    ta: 'சரி, நிறுத்திட்டேன்.',
    rom: 'Sari, niruthitten.',
    en: 'Alright, I have stopped listening.',
  },

  // ------------------------------------------------------------------ Flow
  // Said once when a task actually starts, and when a guess was wrong.
  yes_starting: {
    ta: 'சரி, ஆரம்பிக்கலாம்.',
    rom: 'Sari, aarambikkalaam.',
    en: 'Alright, let us begin.',
  },
  not_that_next: {
    ta: 'அது இல்லையா? அப்போ இது?',
    rom: 'Adhu illaiyaa? Appo idhu?',
    en: 'Not that one? Then this?',
  },

  // --------------------------------------------------------------- Pictures
  // The five big picture buttons, for when talking is not working.
  offer_pictures: {
    ta: 'பேச வேண்டாம். படத்த தொடுங்க.',
    rom: 'Pesa vendaam. Padatha thodunga.',
    en: 'No need to talk. Touch a picture.',
  },
  pictures_heading: {
    ta: 'எது வேணும்? தொடுங்க.',
    rom: 'Edhu venum? Thodunga.',
    en: 'Which one do you need? Touch it.',
  },

  // ---------------------------------------------------------- PIN, success
  pin_privacy: {
    ta: 'இப்போ உங்க பின் நம்பர் போடுங்க. நான் பாக்க மாட்டேன்.',
    rom: 'Ippo unga PIN number podunga. Naan paakka maatten.',
    en: 'Now enter your PIN. I will not look.',
  },
  pin_waiting: {
    ta: 'மெதுவா போடுங்க. நான் காத்திருக்கேன்.',
    rom: 'Medhuvaa podunga. Naan kaaththirukken.',
    en: 'Take your time. I am waiting.',
  },
  // The dignity line: he did it, not the machine.
  success: {
    ta: 'பில் கட்டியாச்சு. நீங்களே செஞ்சீங்க!',
    rom: 'Bill kattiyaachu. Neengale senjeenga!',
    en: 'The bill is paid. You did it yourself!',
  },

  // --------------------------------------------------------------- Position
  // Locative fragments that slot after a verb phrase, e.g.
  // "... இருக்குற இடத்துல" + fragment is NOT needed; the fragment goes BEFORE
  // "இருக்கு": "{position} இருக்கு" = "it is at {position}".
  pos_bottom: { ta: 'கீழ பக்கம்', rom: 'Keezha pakkam', en: 'at the bottom' },
  pos_bottom_left: { ta: 'கீழ இடது பக்கம்', rom: 'Keezha idadhu pakkam', en: 'bottom left' },
  pos_bottom_right: { ta: 'கீழ வலது பக்கம்', rom: 'Keezha valadhu pakkam', en: 'bottom right' },
  pos_left: { ta: 'இடது பக்கம்', rom: 'Idadhu pakkam', en: 'on the left' },
  pos_middle: { ta: 'நடுவுல', rom: 'Naduvula', en: 'in the middle' },
  pos_right: { ta: 'வலது பக்கம்', rom: 'Valadhu pakkam', en: 'on the right' },
  pos_top: { ta: 'மேல பக்கம்', rom: 'Mela pakkam', en: 'at the top' },
  pos_top_left: { ta: 'மேல இடது பக்கம்', rom: 'Mela idadhu pakkam', en: 'top left' },
  pos_top_right: { ta: 'மேல வலது பக்கம்', rom: 'Mela valadhu pakkam', en: 'top right' },

  // The first way Thunai refers to any target, before falling back to position.
  ring_here: {
    ta: 'வட்டம் போட்ட இடத்துல',
    rom: 'Vattam potta idathula',
    en: 'at the place with the circle around it',
  },

  // ------------------------------------------------------------------ Scam
  // Shown when he is about to pay and may be on a phone call with a stranger.
  scam_call_family: {
    ta: 'அவங்கதான்னா நிறுத்துங்க. உங்க மகனுக்கு போன் பண்ணுங்க.',
    rom: 'Avangathaannaa niruthunga. Unga maganukku phone pannunga.',
    en: 'If it was them, stop. Phone your son.',
  },
  scam_continue: {
    ta: 'நானே பண்ணேன், தொடரலாம்.',
    rom: 'Naane pannen, thodaralaam.',
    en: 'I made the call myself, let us continue.',
  },
  scam_question: {
    ta: 'யார் போன் பண்ணது? நீங்களா, அவங்களா?',
    rom: 'Yaaru phone pannadhu? Neenga-aa, avanga-aa?',
    en: 'Who made the call? You, or them?',
  },
  scam_title: {
    ta: 'ஒரு நிமிஷம்!',
    rom: 'Oru nimisham!',
    en: 'Wait a moment!',
  },

  // --------------------------------------------------------------- Silence
  // 8 s: shorter repeat. 20 s: reassure. 45 s: offer the picture buttons.
  silence_20: {
    ta: 'அவசரம் இல்ல. மெதுவா செய்ங்க. நான் இங்கதான் இருக்கேன்.',
    rom: 'Avasaram illa. Medhuvaa seyyunga. Naan ingathaan irukken.',
    en: 'No hurry. Go slowly. I am right here.',
  },
  silence_45: {
    ta: 'பேச வேண்டாம். கீழ இருக்குற படத்த தொடுங்க.',
    rom: 'Pesa vendaam. Keezha irukkura padatha thodunga.',
    en: 'No need to talk. Touch a picture below.',
  },
  silence_8: {
    ta: 'வட்டம் போட்ட இடத்த தொடுங்க.',
    rom: 'Vattam potta idatha thodunga.',
    en: 'Touch where the circle is.',
  },

  // ----------------------------------------------------------------- Steps
  // One instruction per screen. Target named by the ring, never by an English label.
  step_bill_amount_check: {
    ta: '{name} பேருல {amount} ரூபாய். இது உங்க பில்தானா?',
    rom: '{name} perula {amount} roobaai. Idhu unga bill-thaanaa?',
    en: 'In the name of {name}, {amount} rupees. Is this your bill?',
  },
  // Used when the screen has an amount but no readable consumer name. Never
  // interpolate an empty {name}: "In the name of , 842 rupees" is gibberish
  // spoken aloud, and this user has only the audio to go on.
  step_bill_amount_check_noname: {
    ta: '{amount} ரூபாய் கட்டணும். இது உங்க பில்தானா?',
    rom: '{amount} roobaai kattanum. Idhu unga bill-thaanaa?',
    en: '{amount} rupees to pay. Is this your bill?',
  },
  step_bill_review: {
    ta: 'பில் வந்துடுச்சு. வட்டம் போட்ட இடத்த பாருங்க.',
    rom: 'Bill vandhuduchu. Vattam potta idatha paarunga.',
    en: 'The bill has come. Look where the circle is.',
  },
  step_home_electricity: {
    ta: 'ஆரஞ்சு வட்டம் போட்ட இடத்த தொடுங்க.',
    rom: 'Orange vattam potta idatha thodunga.',
    en: 'Touch the place with the orange circle.',
  },
  // Generic home-screen step for the non-electricity tiles. Refers to the
  // target by the ring first, then position - never by its English label.
  step_home_tile: {
    ta: 'வட்டம் {position} இருக்கு. அத தொடுங்க.',
    rom: 'Vattam {position} irukku. Adha thodunga.',
    en: 'The circle is {position}. Touch it.',
  },
  step_method_upi: {
    ta: 'போன்ல கட்டுற வழி இது. வட்டம் போட்ட இடத்த தொடுங்க.',
    rom: 'Phone-la kattura vazhi idhu. Vattam potta idatha thodunga.',
    en: 'This is the pay-by-phone way. Touch where the circle is.',
  },
  step_pay_now: {
    ta: 'இப்போ கட்டலாம். வட்டம் போட்ட இடத்த தொடுங்க.',
    rom: 'Ippo kattalaam. Vattam potta idatha thodunga.',
    en: 'Now we can pay. Touch where the circle is.',
  },

  // ----------------------------------------------------------------- Stubs
  // Screens the prototype does not build out yet.
  stub_back: {
    ta: 'பின்னாடி போகலாம். வட்டம் போட்ட இடத்த தொடுங்க.',
    rom: 'Pinnaadi pogalaam. Vattam potta idatha thodunga.',
    en: 'Let us go back. Touch where the circle is.',
  },
  stub_soon: {
    ta: 'இது இன்னும் தயாராகல. சீக்கிரம் வரும்.',
    rom: 'Idhu innum thayaaraagala. Seekkiram varum.',
    en: 'This is not ready yet. It will come soon.',
  },

  // ----------------------------------------------------------------- Tiles
  // Names under the five picture buttons.
  tile_balance: { ta: 'பாக்கி', rom: 'Baaki', en: 'Balance' },
  tile_electricity: { ta: 'கரண்ட் பில்', rom: 'Karandu bill', en: 'Electricity bill' },
  tile_family: { ta: 'குடும்பம்', rom: 'Kudumbam', en: 'Family' },
  tile_gas: { ta: 'காஸ்', rom: 'Gas', en: 'Gas cylinder' },
  tile_recharge: { ta: 'ரீசார்ஜ்', rom: 'Recharge', en: 'Phone recharge' },

  // ---------------------------------------------------------------- Unsure
  // First failure lists all five; second failure narrows to two, in different words.
  unsure_five: {
    ta: 'கரண்ட் பில், காஸ், ரீசார்ஜ், பாக்கி, இல்லன்னா குடும்பம். எது வேணும்?',
    rom: 'Karandu bill, gas, recharge, baaki, illannaa kudumbam. Edhu venum?',
    en: 'Electricity bill, gas, recharge, balance, or family. Which one?',
  },
  unsure_two: {
    ta: 'கரண்ட் பில் வேணுமா, இல்ல காஸ் வேணுமா? ஒண்ணு மட்டும் சொல்லுங்க.',
    rom: 'Karandu bill venumaa, illa gas venumaa? Onnu mattum sollunga.',
    en: 'Do you want the electricity bill or gas? Say just one.',
  },
};

const FALLBACK_EN = 'Missing line';

// Fill {amount} {name} {thing} {position} in a string. A placeholder with no value
// is removed rather than printed, so a missing variable never shows braces on screen.
function fill(text, vars) {
  return String(text)
    .replace(/\{(\w+)\}/g, (_, k) =>
      vars && vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function hasLine(key) {
  return Object.prototype.hasOwnProperty.call(STRINGS, key);
}

// Returns {ta, rom, en}. Never throws; an unknown key yields a visible fallback so a
// typo shows up on screen during review instead of crashing the guide.
export function line(key, vars) {
  if (!hasLine(key)) {
    const tag = '[' + String(key) + ']';
    return { ta: tag, rom: tag, en: FALLBACK_EN + ' ' + tag };
  }
  const s = STRINGS[key];
  return { ta: fill(s.ta, vars), rom: fill(s.rom, vars), en: fill(s.en, vars) };
}
