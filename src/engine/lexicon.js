'use strict';
/**
 * Nenapu lexicons — the vocabulary of the built-in, offline understanding engine.
 *
 * Parents speak Kannada script, romanised Kannada ("Kanglish"), Indian English,
 * a few Hindi words, and regional dialects (North Karnataka: ಹೌದ್ರಿ, ಇಲ್ಲರಿ,
 * ತಗೊಂಡೀನಿ, ಎದಿ ನೋವು, ಹತ್ತೈತಿ …). Browser STT output is just as mixed.
 *
 * Two kinds of patterns are used (see nlu.js for how they are applied):
 *   kn  — RegExps over the *de-spaced* normalised text. Kannada is agglutinative
 *         and STT is inconsistent with spaces ("ಎದೆ ನೋವು" vs "ಎದೆನೋವು"), so we
 *         remove all spaces and match on stems.
 *   lat — RegExps over the *spaced* normalised text (lowercase, no punctuation),
 *         with \b word boundaries so "ha" never matches inside "chat".
 *
 * Normalisation removes apostrophes, so "can't" arrives as "cant".
 */

/* ------------------------------------------------------------------ */
/* YES / NO                                                            */
/* ------------------------------------------------------------------ */

// Phrases that contain a negative word but are NOT a "no" answer
// ("ಪರವಾಗಿಲ್ಲ" = it's okay, "ತೊಂದರೆ ಇಲ್ಲ" = no problem). Removed before scoring.
const YESNO_NEUTRAL = [
  /ಪರ(ವ|್ವ)ಾಗಿಲ್ಲ/g, /(ಏನೂ)?(ತೊಂದರೆ|ತೊಂದ್ರೆ|ಸಮಸ್ಯೆ|ಪ್ರಾಬ್ಲಂ|ಪ್ರಾಬ್ಲಮ್)\s*ಇಲ್ಲ/g,
  /\bno (problem|problems|issue|issues|tension)\b/g, /\bpar(a)?vagilla\b/g,
  /\bnot a problem\b/g,
];

// Each entry: [pattern, strength]. Strength 2 = a real verb answer
// ("ತಗೊಂಡೆ" I took it / "ಮರೆತೆ" I forgot), 1 = a bare particle (ಹೂಂ / ಇಲ್ಲ / ok).
// Kannada stems are matched *inside* a token; short particles must equal the token.
const YES_KN_STEMS = [
  // took (medicine)
  ['ತಗೊಂಡೆ', 2], ['ತಗೊಂಡಿದ್ದೀನಿ', 2], ['ತಗೊಂಡಿದೀನಿ', 2], ['ತಗೊಂಡೀನಿ', 2], ['ತಗೊಂಡಿದ್ದೇನೆ', 2],
  ['ತಗೊಂಡಿದ್ದೆ', 2], ['ತಗಂಡೆ', 2], ['ತಗಂಡಿದೀನಿ', 2], ['ತೊಗೊಂಡೆ', 2], ['ತೊಗೊಂಡಿದ್ದೀನಿ', 2],
  ['ತಗೋಂಡೆ', 2], ['ತಗೊಂಡ್ವಿ', 2], ['ತಗೊಂಡೇನಿ', 2],
  // ate
  ['ತಿಂದೆ', 2], ['ತಿಂದಿದ್ದೀನಿ', 2], ['ತಿಂದೀನಿ', 2], ['ತಿಂದಿದೀನಿ', 2], ['ತಿಂದೇನಿ', 2],
  ['ಊಟಮಾಡಿದೆ', 2], ['ತಿಂಡಿಮಾಡಿದೆ', 2],
  // did / happened / done
  ['ಮಾಡಿದೆ', 2], ['ಮಾಡಿದ್ದೀನಿ', 2], ['ಮಾಡೀನಿ', 2], ['ಆಗಿದೆ', 2], ['ಆಗೈತಿ', 2], ['ಆಯ್ತು', 2], ['ಆಯ್ತ್', 2],
  // yes particles that are distinctive enough to match as stems
  ['ಹೌದ', 1], ['ಹ್ಞೂ', 1], ['ಹ್ಞಾ', 1], ['ಹಾಂಜಿ', 1],
];
const YES_KN_TOKENS = [
  ['ಹೂಂ', 1], ['ಹೂಂ', 1], ['ಹೂ', 1], ['ಹುಂ', 1], ['ಹಾಂ', 1], ['ಹಾ', 1], ['ಹಂ', 1],
  ['ಸರಿ', 1], ['ಓಕೆ', 1], ['ಆತು', 2], ['ಆತ್ರಿ', 2], ['ಹೌದು', 1],
];
const YES_LAT_TOKENS = [
  // romanised Kannada
  ['haudu', 1], ['houdu', 1], ['howdu', 1], ['haudri', 1], ['haud', 1], ['hoon', 1], ['hoom', 1], ['hum', 1],
  ['hu', 1], ['hoo', 1], ['sari', 1], ['aaytu', 2], ['aytu', 2], ['aaitu', 2], ['aaithu', 2], ['aitu', 2],
  ['tagonde', 2], ['thagonde', 2], ['tagondidini', 2], ['tagondiddini', 2], ['tagondini', 2], ['togonde', 2],
  ['tinde', 2], ['thinde', 2], ['tindidini', 2], ['tindini', 2], ['madide', 2], ['maadide', 2], ['aagide', 2], ['agide', 2],
  // English
  ['yes', 1], ['yeah', 1], ['yep', 1], ['yup', 1], ['ya', 1], ['yah', 1], ['ok', 1], ['okay', 1], ['okk', 1],
  ['done', 2], ['took', 2], ['taken', 2], ['ate', 2], ['had', 2], ['finished', 2], ['eaten', 2],
  // Hindi
  ['haan', 1], ['han', 1], ['ha', 1], ['haa', 1], ['ji', 1], ['haanji', 1], ['hanji', 1],
];

const NO_KN_STEMS = [
  // forgot
  ['ಮರೆತೆ', 2], ['ಮರೆತು', 2], ['ಮರೆತ್', 2], ['ಮರ್ತೆ', 2], ['ಮರ್ತು', 2], ['ಮರೆತಿದ್ದೆ', 2], ['ಮರೆತೋಯ್ತು', 2],
  ['ಮರೆತುಹೋಯ್ತು', 2], ['ಮರೆತ್ಹೋಯ್ತು', 2],
  ['ಇನ್ನೂಇಲ್ಲ', 2],
];
const NO_LAT_TOKENS = [
  ['illa', 1], ['ila', 1], ['illri', 1], ['illari', 1], ['ilri', 1], ['illappa', 1], ['illamma', 1], ['illa ri', 1],
  ['marete', 2], ['maretu', 2], ['martu', 2], ['marthe', 2], ['marethe', 2],
  ['tagondilla', 2], ['agilla', 2], ['aagilla', 2], ['tindilla', 2], ['madilla', 2], ['maadilla', 2],
  ['no', 1], ['nope', 1], ['nah', 1], ['nahi', 1], ['nahin', 1], ['nai', 1], ['na', 1],
  ['forgot', 2], ['forget', 2], ['forgotten', 2], ['didnt', 2], ['havent', 2], ['skipped', 2], ['missed', 2],
];
// Multi-word negative phrases (spaced text).
const NO_LAT_PHRASES = [/\bnot (yet|taken|eaten|done)\b/, /\bnot\b/, /\byet to\b/];

// Topic words: when the answer contains a verb about *this* question's topic
// ("ಮಾತ್ರೆ ತಗೊಂಡೆ, ಆದ್ರೆ ಊಟ ಆಗಿಲ್ಲ" at the medicine question), that signal wins.
const TOPIC_STEMS = {
  med: ['ತಗೊ', 'ತಗಂ', 'ತೊಗೊ', 'ತಗೋ', 'tago', 'thago', 'togo', 'took', 'taken', 'take'],
  food: ['ತಿಂ', 'ಊಟ', 'ತಿಂಡಿ', 'tin', 'thin', 'oota', 'ate', 'eaten', 'eat', 'had'],
};

/* ------------------------------------------------------------------ */
/* RED FLAGS — checked on EVERY parent utterance                       */
/* ------------------------------------------------------------------ */
const RED_FLAGS = [
  {
    kind: 'chest_pain', label: 'Chest pain',
    kn: [
      /ಎದ[ೆಿ](ಯ|ಯಲ್ಲಿ|ಲ್ಲಿ|ಹತ್ರ|ಭಾಗ|ಭಾಗದಲ್ಲಿ)?(ನೋವ|ನೋಯ|ಭಾರ|ಹಿಡಿದ|ಹಿಡ್ಕ|ಒತ್ತ|ಬಿಗಿ)/,
      /ಹಾರ್ಟ್ಅಟ್ಯಾಕ್/, /ಚೆಸ್ಟ್ಪೇನ್/,
    ],
    lat: [/\b(chest|ede|edi|edhe|yede)\s*(pain|novu|novvu|noovu|heavy|heaviness|tight|tightness|pressure)\b/, /\bheart attack\b/, /\bpain in (my )?chest\b/],
  },
  {
    kind: 'breathing', label: 'Breathing difficulty',
    kn: [
      /ಉಸಿರಾಟ(ದ)?(ತೊಂದರೆ|ಕಷ್ಟ|ಸಮಸ್ಯೆ)/, /ಉಸಿರು?(ಕಟ್ಟ|ಸಿಗ್ತಿಲ್ಲ|ಸಿಗ್ತಾಇಲ್ಲ|ಬರ್ತಿಲ್ಲ|ತಗೊಳ್ಳೋಕೆ)/,
      /ಉಸಿರಾಡ(ೋಕೆ|ೋಕ್ಕೆ|ಕ್ಕೆ|ಲು|ಾಕ|ೋದಕ್ಕೆ|ಲಿಕ್ಕೆ)?(ಆಗ್ತಿಲ್ಲ|ಆಗ್ತಾಇಲ್ಲ|ಕಷ್ಟ|ಆಗಲ್ಲ|ಆಗವಲ್ದು|ತೊಂದರೆ|ತೊಂದ್ರೆ|ಸಮಸ್ಯೆ)/, /ಉಸಿರು?(ಕಷ್ಟ|ತೊಂದರೆ)/, /ದಮ್ಮು?ಕಟ್ಟ/, /ದಮ್ಕಟ್ಟ/, /ಏದುಸಿರು/,
    ],
    lat: [/\b(breathless|breathlessness|short(ness)? of breath|cant breathe|cannot breathe|unable to breathe|difficulty (in )?breathing|breathing (problem|difficulty|trouble))\b/, /\busiru\s*(kattu|kattutte|kattide|sigtilla)\b/],
  },
  {
    kind: 'fall', label: 'Had a fall',
    // ಬಿದ್ದ… = fell (ಬಿದ್ದೆ, ಬಿದ್ದುಬಿಟ್ಟೆ, ಬಿದ್ದಿದ್ದೆ, ಜಾರಿ ಬಿದ್ದೆ). "ಮಳೆ ಬಿದ್ದಿದೆ" (rain fell) excluded.
    // Lookahead (not a consumed vowel sign) so the negative "ಬಿದ್ದಿಲ್ಲ" (didn't fall) hits NEG_AFTER_KN.
    kn: [/(?<!ಮಳೆ)ಬಿದ್ದ(?=[ೆುಿೋ್])/, /ಜಾರಿಬಿದ್ದ/],
    lat: [/\b(fell|fallen|fell down|had a fall|have fallen|slipped and fell|bidde|biddhe|biddu|biddubitte|biddbitte)\b/],
    exclude: [/\bfell asleep\b/, /\bfallen asleep\b/],
  },
  {
    kind: 'fainting', label: 'Fainted / lost consciousness',
    kn: [/ಪ್ರಜ್ಞೆ(ತಪ್ಪ|ಹೋಗ|ಇರಲಿಲ್ಲ|ಇಲ್ಲದೆ)/, /ಎಚ್ಚರ(ತಪ್ಪ|ಇರಲಿಲ್ಲ)/, /ಮೂರ್ಛೆ/, /ಕಣ್ಣು?ಕತ್ತಲೆ(ಬಂತು|ಬಂದ)/],
    lat: [/\b(faint|fainted|fainting|unconscious|passed out|blacked out|blackout)\b/],
  },
  {
    kind: 'dizziness', label: 'Severe dizziness',
    kn: [/ತಲ[ೆಿ](ಸುತ್ತ|ತಿರುಗ|ಗಿರ)/, /ತಲೆಸುತ್ತು/],
    lat: [/\b(dizzy|dizziness|giddy|giddiness|vertigo)\b/, /\b(tale|thale|tali)\s*(suttu|suttutte|tirugtide|tirugutte)\b/],
  },
  {
    kind: 'bleeding', label: 'Bleeding',
    // ರಕ್ತ = blood; but ರಕ್ತದೊತ್ತಡ = blood pressure and ರಕ್ತ ಪರೀಕ್ಷೆ = blood test are not bleeding.
    kn: [/ರಕ್ತ(?!ದೊತ್ತಡ|ಪರೀಕ್ಷೆ|ಟೆಸ್ಟ್|ದಒತ್ತಡ)/],
    lat: [/\b(bleeding|bleed|blood (coming|in|vomit)|vomiting blood|rakta|raktha)\b/],
    exclude: [/\bblood (test|pressure|sugar)\b/],
  },
  {
    kind: 'stroke', label: 'Possible stroke signs',
    kn: [
      /(ಕೈ|ಕಾಲು|ಕೈಕಾಲು|ಕೈಕಾಲ್|ಮುಖ)(ಜೋಮು|ಜೋಮ್|ಜೊಮ್ಮು|ಸ್ವಾಧೀನ(ಇಲ್ಲ|ತಪ್ಪ)|ಮರಗಟ್ಟ|ಎತ್ತೋಕೆಆಗ್ತಿಲ್ಲ)/,
      /ಬಾಯಿ(ಸೊಟ್ಟ|ವಾರೆ|ಒಂದುಕಡೆ)/, /ಮುಖ(ಸೊಟ್ಟ|ವಾರೆ)/, /ಮಾತು(ತೊದಲ|ಬರ್ತಿಲ್ಲ|ಸರಿಯಾಗಿಬರ್ತಿಲ್ಲ|ಎಳೀತಿದೆ)/,
      /ಒಂದು?ಕಡೆ(ಜೋಮು|ಸ್ವಾಧೀನ|ಬಲ)/, /ಲಕ್ವ/, /ಪಾರ್ಶ್ವವಾಯು/,
    ],
    lat: [/\b(slurred|slurring|numb(ness)?( on)? one side|face droop(ing)?|mouth (twisted|crooked)|cant lift (my )?(arm|hand|leg)|paralysis|paralysed|paralyzed|stroke)\b/, /\b(kai|kaalu|kalu)\s*jomu\b/, /\bbaayi sotta\b/],
  },
  {
    kind: 'sugar', label: 'Severe sugar symptoms',
    kn: [/(ಶುಗರ್|ಸಕ್ಕರೆ)(ತುಂಬಾ)?(ಕಡಿಮೆ|ಲೋ|ಡೌನ್|ಇಳಿದ)/, /ಮೈ(ಎಲ್ಲಾ)?ಬೆವರು.*ನಡುಕ/, /ನಡುಕ.*ಬೆವರು/, /ಕೈನಡುಗ/],
    lat: [/\b(sugar (is )?(very )?(low|down|crash(ed)?|dropped)|low sugar|hypo|sweating and shaking|shaking and sweating)\b/],
  },
  {
    kind: 'cannot_get_up', label: "Can't get up",
    kn: [
      /(ಏಳ|ಎದ್ದೇಳ|ಎದ್ದೇಳ್)(ೋಕೆ|ಕ್ಕೆ|ಲು|ಾಕ|ಾಕೆ|ೋದಕ್ಕೆ|ಕ್ಕಾಗ)(ಆಗ್ತಿಲ್ಲ|ಆಗ್ತಾಇಲ್ಲ|ಆಗಲ್ಲ|ಆಗುತ್ತಿಲ್ಲ|ಆಗವಲ್ದು|ಬರ್ತಿಲ್ಲ|ಆಗ್ತಿಲ್ರಿ|ತ್ತಿಲ್ಲ|ಆಗ್ತಿಲ್ಲರಿ)/,
      /ನಡಿಯೋಕೆ(ಆಗ್ತಿಲ್ಲ|ಆಗಲ್ಲ)/, /ಎದ್ದೇಳೋಕಾಗ್ತಿಲ್ಲ/, /ಏಳೋಕಾಗ್ತಿಲ್ಲ/,
    ],
    lat: [/\b(cant|cannot|unable to|not able to) (get up|stand( up)?|walk|move)\b/, /\b(eloke|elok|eloka) (aagtilla|agtilla|agalla)\b/],
  },
];

/* ------------------------------------------------------------------ */
/* CONCERNS — non-urgent things the child should know                  */
/* kind: pain | sleep | mood | other  (medical_question is added by    */
/* the engine)                                                          */
/* ------------------------------------------------------------------ */
const CONCERNS = [
  {
    key: 'knee_pain', kind: 'pain', label: 'Knee pain',
    kn: [/ಮಂಡಿ(ಯ|ಗಳು|ಯಲ್ಲಿ)?(ನೋವ|ನೋಯ|ಊತ|ಬಾವು)/, /ಮೊಣಕಾಲ(ು|ಿನ)?(ನೋವ|ನೋಯ)/, /ಮೊಳಕಾಲ/, /ನೀಪೇನ್/, /ಮಂಡಿನೋವ/],
    lat: [/\b(knee|knees|mandi|monakaalu|monakalu)\b.{0,25}\b(pain|paining|ache|aching|hurt|hurts|hurting|novu|noovu|swelling|jaasti|jasti)\b/, /\b(pain|ache) in (my )?knees?\b/],
  },
  {
    key: 'back_pain', kind: 'pain', label: 'Back pain',
    kn: [/ಬೆನ್ನು?(ನೋವ|ನೋಯ)/, /ಸೊಂಟ(ದ)?(ನೋವ|ನೋಯ)/, /ಬ್ಯಾಕ್ಪೇನ್/],
    lat: [/\b(back pain|backache|back ache|bennu novu|sonta novu|waist pain|hip pain)\b/],
  },
  {
    key: 'headache', kind: 'pain', label: 'Headache',
    kn: [/ತಲ[ೆಿ](ನೋವ|ನೋಯ|ಭಾರ)/, /ಹೆಡೇಕ್/],
    lat: [/\b(headache|head ache|head pain|tale novu|thale novu|tali novu)\b/],
  },
  {
    key: 'stomach_pain', kind: 'pain', label: 'Stomach pain',
    kn: [/ಹೊಟ್ಟೆ(ನೋವ|ನೋಯ|ಯಲ್ಲಿನೋವ)/],
    lat: [/\b(stomach pain|stomach ache|stomachache|tummy pain|hotte novu)\b/],
  },
  {
    key: 'body_pain', kind: 'pain', label: 'Body / joint pain',
    kn: [/ಮೈ(ಕೈ)?(ನೋವ|ನೋಯ)/, /ಕೀಲು?(ನೋವ|ನೋಯ)/, /ಕಾಲು?(ನೋವ|ನೋಯ|ಊತ|ಬಾವು)/, /ಕೈ(ನೋವ|ನೋಯ)/, /ಭುಜ(ನೋವ|ನೋಯ)/, /ಕುತ್ತಿಗೆ(ನೋವ|ನೋಯ)/, /ಹಲ್ಲು?(ನೋವ|ನೋಯ)/],
    lat: [/\b(body pain|body ache|joint pain|joints pain|leg pain|legs pain|hand pain|shoulder pain|neck pain|tooth pain|toothache|swelling|mai kai novu|kaalu novu)\b/],
  },
  {
    key: 'sleep', kind: 'sleep', label: 'Not sleeping well',
    kn: [/ನಿದ್ದ?[ೆರ್]ೆ?(ಸರಿಯಾಗಿ)?(ಬರ್ತಿಲ್ಲ|ಬರಲ್ಲ|ಬಂದಿಲ್ಲ|ಬರ್ತಾಇಲ್ಲ|ಆಗ್ತಿಲ್ಲ|ಆಗಿಲ್ಲ|ಇಲ್ಲ|ಕಡಿಮೆ|ಬರುತ್ತಿಲ್ಲ|ಬರವಲ್ದು)/, /ನಿದ್ರೆ(ಸರಿಯಾಗಿ)?(ಬರ್ತಿಲ್ಲ|ಬರಲ್ಲ|ಬಂದಿಲ್ಲ|ಆಗ್ತಿಲ್ಲ|ಇಲ್ಲ|ಕಡಿಮೆ)/],
    lat: [/\b(cant sleep|cannot sleep|could not sleep|couldnt sleep|no sleep|not sleeping|insomnia|sleepless|less sleep|nidde bartilla|nidde illa|nidde barlilla)\b/],
  },
  {
    key: 'mood_low', kind: 'mood', label: 'Feeling low / lonely',
    kn: [/ಬೇಜಾರ/, /ಬೇಸರ/, /ಒಬ್ಬಳೇ/, /ಒಬ್ಬನೇ/, /ಒಂಟಿ/, /ದುಃಖ/, /ಅಳು(ಬರ್ತಿದೆ|ಬರುತ್ತೆ|ಬಂತು)/, /ಮನಸ್ಸು?(ಸರಿಇಲ್ಲ|ಬೇಜಾರ|ಸರಿಯಿಲ್ಲ)/, /ನೆನಪಾಗ್ತಿ/],
    lat: [/\b(lonely|loneliness|sad|alone|depressed|bejaru|bejaar|bore|bored|boring|unhappy|upset|worried|tension|missing (you|him|her|them))\b/],
  },
  {
    key: 'fever', kind: 'other', label: 'Fever',
    kn: [/ಜ್ವರ/, /ಮೈಬಿಸಿ/, /ಫೀವರ್/],
    lat: [/\b(fever|feverish|jwara|jvara|temperature)\b/],
  },
  {
    key: 'cough_cold', kind: 'other', label: 'Cough / cold',
    kn: [/ಕೆಮ್ಮ/, /ನೆಗಡಿ/, /ಶೀತ/, /ಗಂಟಲು?(ನೋವ|ಕೆರೆತ)/, /ಕೋಲ್ಡ್/],
    lat: [/\b(cough|coughing|cold|sore throat|throat pain|kemmu|negadi|sheeta)\b/],
  },
  {
    key: 'tired', kind: 'other', label: 'Tired / weak',
    kn: [/ಸುಸ್ತ/, /ಆಯಾಸ/, /ಶಕ್ತಿ(ಇಲ್ಲ|ಯಿಲ್ಲ|ಕಡಿಮೆ)/, /ನಿಶ್ಶಕ್ತಿ/, /ನಿತ್ರಾಣ/],
    lat: [/\b(tired|weak|weakness|fatigue|exhausted|sustu|susthu)\b/],
  },
  {
    key: 'appetite', kind: 'other', label: 'Low appetite',
    kn: [/ಹಸಿವ(ಿಲ್ಲ|ುಇಲ್ಲ|ೇಇಲ್ಲ|ುಆಗ್ತಿಲ್ಲ|ಾಗ್ತಿಲ್ಲ|ುಕಡಿಮೆ|ೇಆಗ್ತಿಲ್ಲ|ುಆಗಲ್ಲ)/, /ಊಟ(ಸೇರ್ತಿಲ್ಲ|ಸೇರಲ್ಲ|ರುಚಿಸ್ತಿಲ್ಲ|ಬೇಡ)/],
    lat: [/\b(no appetite|not hungry|loss of appetite|hasivilla|hasivu illa|oota serthilla)\b/],
  },
  {
    key: 'digestion', kind: 'other', label: 'Gas / acidity',
    kn: [/ಗ್ಯಾಸ್/, /ಅಸಿಡಿಟಿ/, /ಎದೆ?ಉರಿ/, /ಹೊಟ್ಟೆ(ಉಬ್ಬರ|ಉಬ್ಬ|ಸರಿಇಲ್ಲ|ಕೆಟ್ಟಿದೆ)/, /ಮಲಬದ್ಧತೆ/, /ಭೇದಿ/, /ಹುಳಿತೇಗು/],
    lat: [/\b(gas|gastric|acidity|indigestion|constipation|heartburn|loose motion|loose motions|motions|bloating)\b/],
  },
  {
    key: 'vomiting', kind: 'other', label: 'Vomiting',
    kn: [/ವಾಂತಿ/],
    lat: [/\b(vomit|vomiting|vomited|vaanti|vanthi)\b/],
  },
  {
    key: 'bp', kind: 'other', label: 'Mentioned BP',
    // "BP ಮಾತ್ರೆ" / "BP tablet" is a medicine name, not a symptom.
    kn: [/(ಬಿಪಿ|ರಕ್ತದೊತ್ತಡ)(?!ಮಾತ್ರೆ|ಗುಳಿಗೆ|ಟ್ಯಾಬ್ಲೆಟ್)/],
    lat: [/\b(bp|blood pressure|pressure)\b(?!\s*(tablet|tablets|maatre|matre|ಮಾತ್ರೆ|ಗುಳಿಗೆ|medicine))/],
  },
  {
    key: 'sugar', kind: 'other', label: 'Mentioned sugar',
    kn: [/(ಶುಗರ್|ಸಕ್ಕರೆಕಾಯಿಲೆ|ಡಯಾಬಿಟಿಸ್)(?!ಮಾತ್ರೆ|ಗುಳಿಗೆ|ಟ್ಯಾಬ್ಲೆಟ್)/],
    lat: [/\b(sugar|diabetes)\b(?!\s*(tablet|tablets|maatre|matre|ಮಾತ್ರೆ|ಗುಳಿಗೆ|medicine))/],
  },
  {
    key: 'unwell', kind: 'other', label: 'Not feeling well',
    kn: [/ಹುಷಾರ(ಿಲ್ಲ|ಾಗಿಲ್ಲ|ುಇಲ್ಲ)/, /ಆರೋಗ್ಯ(ಸರಿ)?(ಇಲ್ಲ|ಯಿಲ್ಲ|ಸರಿಯಿಲ್ಲ)/, /ಮೈ(ಸರಿ)(ಇಲ್ಲ|ಯಿಲ್ಲ)/],
    lat: [/\b(not well|unwell|not feeling well|sick|hushar illa|husharilla)\b/],
  },
  {
    key: 'eyes', kind: 'other', label: 'Eye trouble',
    kn: [/ಕಣ್ಣು?(ಉರಿ|ನೋವ|ಮಂಜು|ಕಾಣ್ತಿಲ್ಲ|ಸರಿಯಾಗಿಕಾಣ್ತಿಲ್ಲ)/],
    lat: [/\b(eye pain|eyes pain|blurry|blurred|cant see|kannu)\b/],
  },
];

// Generic "pain" fallback, used only when no specific pain/red flag matched.
const GENERIC_PAIN = {
  key: 'pain', kind: 'pain', label: 'Pain',
  kn: [/ನೋವ/, /ನೋಯ್ತ/, /ಪೇನ್/],
  lat: [/\b(pain|paining|ache|aching|hurts|novu|noovu)\b/],
};

/* ------------------------------------------------------------------ */
/* NEGATION GUARDS                                                     */
/* "ಎದೆ ನೋವು ಇಲ್ಲ" / "no chest pain" must NOT trigger anything.         */
/* ------------------------------------------------------------------ */
// Applied to the de-spaced text right AFTER a Kannada match (a vowel sign or
// a short filler like ಏನೂ may sit in between).
// Also: the negative suffix glued straight onto the matched stem ("ಎದೆ ನೋವಿಲ್ಲ", "ತಲೆ ಸುತ್ತಿಲ್ಲ",
// "ಜ್ವರವಿಲ್ಲ", "ಬಿದ್ದಿಲ್ಲ"), and ಇಲ್ಲ but not ಇಲ್ಲಿ ("here": "ಎದೆ ನೋವು ಇಲ್ಲಿ ಜಾಸ್ತಿ" is NOT a negation).
const NEG_AFTER_KN = /^(?:ವ?ಿ(?:ಲ್ಲ|ರಲಿಲ್ಲ)|.{0,4}?(ಇಲ್ಲ(?![ಿೇ])|ಇಲ್ರಿ|ಏನಿಲ್ಲ|ಆಗ್ತಿಲ್ಲ|ಆಗಿಲ್ಲ|ಇರಲಿಲ್ಲ|ಬಂದಿಲ್ಲ|ಬರ್ತಿಲ್ಲ|ಬರ್ತಾಇಲ್ಲ|ಆಗಲ್ಲ|ಕಡಿಮೆಆಗಿದೆ|ಹೋಗಿದೆ|ವಾಸಿ))/;
// Applied to the spaced text right AFTER / BEFORE a Latin match.
const NEG_AFTER_LAT = /^\s*(illa|ila|illri|ilri|ಇಲ್ಲ|ಇಲ್ರಿ|ಏನಿಲ್ಲ|nahi|nahin|is gone|gone|is better|has gone)\b/;
const NEG_BEFORE_LAT = /(\bno|\bnot|\bdont have|\bdont|\bnever|\bwithout|\bno more)\s+(\w+\s+)?$/;

/* ------------------------------------------------------------------ */
/* MOOD                                                                */
/* Priority when several match: low > good > okay                      */
/* ------------------------------------------------------------------ */
const MOOD = {
  low: {
    kn: [/ಬೇಜಾರ/, /ಬೇಸರ/, /ದುಃಖ/, /ಒಂಟಿ/, /ಒಬ್ಬಳೇ/, /ಒಬ್ಬನೇ/, /ಚೆನ್ನಾಗಿಲ್ಲ/, /ಹುಷಾರಿಲ್ಲ/, /ಮನಸ್ಸು?ಸರಿ(ಇಲ್ಲ|ಯಿಲ್ಲ)/, /ಆರಾಮ(ಿಲ್ಲ|್ಇಲ್ಲ|ಾಗಿಲ್ಲ)/, /ಅಳು(ಬರ್ತಿದೆ|ಬರುತ್ತೆ|ಬಂತು)/, /ಚೊಲೋಇಲ್ಲ/, /ಛಲೋಇಲ್ಲ/],
    lat: [/\b(sad|lonely|alone|low|depressed|unhappy|upset|worried|tension|bejaru|bejaar|bored|not good|not fine|not well|not ok|not okay|not happy|chennagilla|aaramilla)\b/],
  },
  good: {
    kn: [/ಚೆನ್ನಾಗಿ(ದ್ದೀ|ದೀ|ದ್ದೇ|ದೆ|ದ್ದ|ದೇನಿ|ದೀನ)/, /ಚೆನ್ನಾಗೈತಿ/, /ಚೆನ್ನಾಗಿ(ದ್ದ)?ೀನಿ/, /ಆರಾಮ(ಾಗಿ|್|ಿದ್ದೀ|ಿದೀ|ಾಗಿದ್ದೀ|ಾಗಿದೀ|ಾಗೀನಿ)?(?!ಿಲ್ಲ|್ಇಲ್ಲ|ಾಗಿಲ್ಲ)/, /ಖುಷಿ/, /ಸಂತೋಷ/, /ಹುಷಾರಾಗಿ(ದ್ದೀ|ದೀ)/, /(ಏನೂ)?(ತೊಂದರೆ|ತೊಂದ್ರೆ|ಸಮಸ್ಯೆ|ಪ್ರಾಬ್ಲಂ)ಇಲ್ಲ/, /ಛಲೋ(ಅದೀನಿ|ಇದೀನಿ|ಅದೇನಿ)?(?!ಇಲ್ಲ)/, /ಚೊಲೋ(?!ಇಲ್ಲ)/, /ಫೈನ್/, /ಸೂಪರ್/],
    lat: [/\b(fine|good|great|happy|very well|doing well|all good|no problem|no problems|no issue|super|chennagiddini|chennagidini|chennagidivi|chennagide|aaram|aram|araam|aaramagi|khushi|santosha|perfect)\b/],
  },
  okay: {
    kn: [/ಪರ(ವ|್ವ)ಾಗಿಲ್ಲ/, /ಹೀಗೇ/, /ಸುಮಾರಾಗಿ/, /ಓಕೆ/, /ಏನೋಒಂದು/, /ನಡೀತಿದೆ/],
    lat: [/\b(okay|ok|so so|theek|thik|paravagilla|parvagilla|not bad|alright|manageable|managing)\b/],
  },
};

/* ------------------------------------------------------------------ */
/* MEDICAL QUESTIONS — the parent asks for advice. Never answer; deflect. */
/* ------------------------------------------------------------------ */
const MEDICAL_QUESTION = {
  kn: [
    /ಯಾವ(ಮಾತ್ರೆ|ಗುಳಿಗೆ|ಔಷಧ|ಟ್ಯಾಬ್ಲೆಟ್)/, /ಎಷ್ಟು(ಮಾತ್ರೆ|ಗುಳಿಗೆ|ಡೋಸ್)/,
    /(ತಗೋ|ತಗೊಳ್|ತೊಗೊ|ತಗೊ|ತಿನ್ನ|ನುಂಗ)[^\s]{0,6}ಬೇಕಾ/, /(ತಗೋ|ತಗೊ|ತಗೊಳ್)[^\s]{0,4}(ಬೋದಾ|ಬಹುದಾ|ಳ್ಳಲಾ|ಲಾ)/,
    /ನಿಲ್ಲಿಸ[^\s]{0,4}(ಬೇಕಾ|ಬಹುದಾ|ಲಾ)/, /ಡಬಲ್ಡೋಸ್/, /ಡೋಸ್(ಎಷ್ಟು|ಜಾಸ್ತಿ)/,
  ],
  lat: [
    /\b(which|what) (tablet|tablets|medicine|medicines|pill|pills)\b/, /\bhow many (tablet|tablets|pills)\b/,
    /\b(should|can|shall|must) i (take|stop|skip|eat|double|have)\b/, /\bdose\b/,
    /\b(yaava|yava) (maatre|matre|tablet)\b/, /\b(eshtu|estu) (maatre|matre|tablet)\b/, /\b(tagobeka|tagobeku|togobeka|tagolla)\b/,
  ],
  // If the raw text had a "?" and mentions a medicine word, treat as a question too.
  medicineWords: /(ಮಾತ್ರೆ|ಗುಳಿಗೆ|ಔಷಧ|ಟ್ಯಾಬ್ಲೆಟ್|\btablet|\bmedicine|\bpill|\bmaatre|\bmatre)/,
};

/* ------------------------------------------------------------------ */
/* "Nothing to say" — answers to "anything to tell your son?"          */
/* ------------------------------------------------------------------ */
const NOTHING_TOKENS = new Set([
  'ಇಲ್ಲ', 'ಇಲ್ಲಾ', 'ಇಲ್ಲರಿ', 'ಇಲ್ರಿ', 'ಇಲ್ಲಮ್ಮ', 'ಇಲ್ಲಪ್ಪ', 'ಏನಿಲ್ಲ', 'ಏನೂ', 'ಏನು', 'ಏನೂಇಲ್ಲ', 'ಬೇಡ', 'ಬೇಡಾ', 'ಬೇಡಮ್ಮ',
  'ಅಷ್ಟೇ', 'ಸಾಕು', 'ಸರಿ', 'ಹೇಳೋದು', 'ಹೇಳೋಕೆ', 'ವಿಶೇಷ', 'ಏನಿಲ್ಲಾ', 'ಏನಿಲ್ರಿ', 'ಮತ್ತೆ', 'ಅಂಥದ್ದು', 'ಈಗ',
  'nothing', 'no', 'nope', 'illa', 'ila', 'illri', 'enilla', 'enu', 'enoo', 'enu', 'beda', 'ashte', 'saaku', 'saku',
  'thats', 'that', 'all', 'its', 'ok', 'okay', 'nahi', 'nahin', 'kuch', 'thanks', 'thank', 'you', 'special', 'as', 'such', 'else', 'more',
]);
// Tokens that make an answer *mean* "nothing" (the rest may be filler).
const NOTHING_CORE = /^(ಇಲ್ಲ|ಇಲ್ಲಾ|ಇಲ್ಲರಿ|ಇಲ್ರಿ|ಇಲ್ಲಮ್ಮ|ಇಲ್ಲಪ್ಪ|ಏನಿಲ್ಲ|ಏನಿಲ್ಲಾ|ಏನಿಲ್ರಿ|ಏನೂಇಲ್ಲ|ಬೇಡ|ಬೇಡಾ|ಬೇಡಮ್ಮ|ಅಷ್ಟೇ|ಸಾಕು|nothing|no|nope|illa|ila|illri|enilla|beda|ashte|nahi|nahin)$/;

/* ------------------------------------------------------------------ */
/* DURATION                                                            */
/* ------------------------------------------------------------------ */
// Kannada, romanised Kannada and English number words → value.
const NUMBER_WORDS = {
  'ಒಂದು': 1, 'ಒಂದ್': 1, 'ಒಂದೇ': 1, 'ಒಂದ': 1,
  'ಎರಡು': 2, 'ಎರಡ್': 2, 'ಎಡ್ಡು': 2, 'ಎರಡ': 2,
  'ಮೂರು': 3, 'ಮೂರ್': 3, 'ಮೂರ': 3,
  'ನಾಲ್ಕು': 4, 'ನಾಕು': 4, 'ನಾಲ್ಕ್': 4, 'ನಾಲ್ಕ': 4,
  'ಐದು': 5, 'ಅಯ್ದು': 5, 'ಐದ್': 5, 'ಐದ': 5,
  'ಆರು': 6, 'ಆರ್': 6,
  'ಏಳು': 7, 'ಏಳ್': 7,
  'ಎಂಟು': 8, 'ಎಂಟ್': 8,
  'ಒಂಬತ್ತು': 9, 'ಒಂಬತ್': 9,
  'ಹತ್ತು': 10, 'ಹತ್': 10,
  'ಹದಿನೈದು': 15, 'ಇಪ್ಪತ್ತು': 20,
  ondu: 1, ond: 1, eradu: 2, yeradu: 2, erdu: 2, mooru: 3, muru: 3, moor: 3, naalku: 4, nalku: 4, naaku: 4,
  aidu: 5, aydu: 5, aaru: 6, elu: 7, yelu: 7, entu: 8, ombattu: 9, hattu: 10, hadinaidu: 15, ippattu: 20,
  one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, couple: 2,
  // Hindi (sometimes mixed in)
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5,
};
// "ಒಂದೆರಡು" = one-or-two = a couple of
const RANGE_WORDS = { 'ಒಂದೆರಡು': [1, 2], 'ಒಂದೆರಡ್': [1, 2], 'ಎರಡುಮೂರು': [2, 3], ondeerdu: [1, 2], onderadu: [1, 2] };

// Unit stems: a token that STARTS with one of these is a unit.
const UNIT_STEMS = [
  ['ದಿನ', 'day'], ['ದಿವಸ', 'day'], ['ದಿನಾ', 'day'], ['ವಾರ', 'week'], ['ತಿಂಗಳ', 'month'], ['ತಿಂಗ್ಳ', 'month'], ['ವರ್ಷ', 'year'],
  ['dina', 'day'], ['divasa', 'day'], ['dinagalinda', 'day'], ['vaara', 'week'], ['vara', 'week'], ['tingalu', 'month'],
  ['tingla', 'month'], ['thingalu', 'month'], ['varsha', 'year'],
  ['day', 'day'], ['days', 'day'], ['week', 'week'], ['weeks', 'week'], ['month', 'month'], ['months', 'month'],
  ['year', 'year'], ['years', 'year'], ['din', 'day'], ['hafte', 'week'], ['mahina', 'month'],
];

// Relative "since …" expressions (checked on de-spaced text for Kannada, spaced for Latin).
const RELATIVE_SINCE = [
  { kn: /ಮೊನ್ನೆ/, lat: /\b(day before yesterday|monne)\b/, text: 'since day before yesterday' },
  { kn: /ನಿನ್ನೆರಾತ್ರಿ/, lat: /\b(last night|ninne raatri|ninne ratri)\b/, text: 'since last night' },
  { kn: /ನಿನ್ನೆ/, lat: /\b(yesterday|ninne|ninneyinda|kal)\b/, text: 'since yesterday' },
  { kn: /(ಇವತ್ತು|ಇವತ್ತ್)?ಬೆಳಿಗ್ಗೆ(ಯಿಂದ|ಇಂದ)/, lat: /\b(since morning|this morning|today morning|beligge(yinda)?)\b/, text: 'since this morning' },
  { kn: /ಇವತ್ತಿಂದ|ಇವತ್ತು?ಇಂದ|ಇಂದಿನಿಂದ|ಇವತ್ತೇ/, lat: /\b(since today|today only|ivattinda|ivattu inda)\b/, text: 'since today' },
  { kn: /ಕಳೆದವಾರ|ಹೋದವಾರ/, lat: /\b(last week|hoda vaara)\b/, text: 'since last week' },
  { kn: /ಹೋದತಿಂಗಳ|ಕಳೆದತಿಂಗಳ/, lat: /\b(last month)\b/, text: 'since last month' },
  { kn: /(ತುಂಬಾ|ಬಹಳ|ಸುಮಾರು)ದಿನ/, lat: /\b(many days|long time|a long time|for long|tumba dina|bahala dina)\b/, text: 'many days' },
  { kn: /ಯಾವಾಗಲೂ|ಯಾವಾಗ್ಲೂ|ಮುಂಚಿಂದ|ಮೊದಲಿಂದ/, lat: /\b(always|since long|for years)\b/, text: 'a long time (ongoing)' },
];

module.exports = {
  YESNO_NEUTRAL, YES_KN_STEMS, YES_KN_TOKENS, YES_LAT_TOKENS, NO_KN_STEMS, NO_LAT_TOKENS, NO_LAT_PHRASES, TOPIC_STEMS,
  RED_FLAGS, CONCERNS, GENERIC_PAIN, NEG_AFTER_KN, NEG_AFTER_LAT, NEG_BEFORE_LAT,
  MOOD, MEDICAL_QUESTION, NOTHING_TOKENS, NOTHING_CORE,
  NUMBER_WORDS, RANGE_WORDS, UNIT_STEMS, RELATIVE_SINCE,
};
