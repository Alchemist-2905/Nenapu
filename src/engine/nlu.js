'use strict';
/**
 * Nenapu built-in understanding (NLU) — pure functions, no I/O, works offline.
 *
 * Every function takes the raw transcript string (from browser STT, Sarvam STT
 * or the fallback text box) and returns plain data. See lexicon.js for the
 * vocabulary and the reasoning behind the two matching modes.
 */
const L = require('./lexicon');

const CLAUSE = '|'; // marks a clause boundary (comma, full stop, danda …) so negation never leaks across it

/** Lowercase, NFC, drop zero-width joiners, apostrophes and all punctuation (incl. Kannada danda । ॥). */
function normalize(text) {
  return prep(text).spaced.replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Internal: returns
 *   spaced — normalised text with words separated by single spaces and "|" at clause boundaries
 *   flat   — same, with all spaces removed (for Kannada stem matching)
 */
function prep(text) {
  let s = String(text == null ? '' : text).normalize('NFC').toLowerCase();
  s = s.replace(/[​-‍⁠﻿]/g, ''); // ZWSP/ZWNJ/ZWJ often appear in Kannada STT output
  s = s.replace(/['’‘`´]/g, '');                   // can't → cant
  s = s.replace(/[,.;:!?।॥…\n\r]+/g, ` ${CLAUSE} `); // clause boundaries
  s = s.replace(/[^\p{L}\p{M}\p{N}\s|]/gu, ' ');     // any other punctuation / symbols / emoji
  s = s.replace(/\s+/g, ' ').replace(/(\|\s*)+/g, '| ').trim();
  s = s.replace(/^\|\s*/, '').replace(/\s*\|$/, '');
  return { spaced: s, flat: s.replace(/\s+/g, '') };
}

function tokens(spaced) {
  return spaced.split(/[\s|]+/).filter(Boolean);
}

const globalCache = new WeakMap();
function asGlobal(re) {
  if (re.flags.includes('g')) return re;
  let g = globalCache.get(re);
  if (!g) { g = new RegExp(re.source, re.flags + 'g'); globalCache.set(re, g); }
  return g;
}

/**
 * Find the first NON-negated match of a lexicon entry ({kn:[], lat:[], exclude?:[]}).
 * Returns the matched string, or null.
 */
function findMatch(entry, p) {
  let spaced = p.spaced;
  for (const ex of entry.exclude || []) spaced = spaced.replace(asGlobal(ex), ' ');

  for (const re of entry.kn || []) {
    const g = asGlobal(re); g.lastIndex = 0;
    let m;
    while ((m = g.exec(p.flat))) {
      const after = p.flat.slice(m.index + m[0].length);
      if (!negatedAfterKn(after)) return m[0];
      if (m[0].length === 0) g.lastIndex++;
    }
  }
  for (const re of entry.lat || []) {
    const g = asGlobal(re); g.lastIndex = 0;
    let m;
    while ((m = g.exec(spaced))) {
      const before = spaced.slice(0, m.index);
      const after = spaced.slice(m.index + m[0].length);
      if (!L.NEG_BEFORE_LAT.test(before) && !L.NEG_AFTER_LAT.test(after)) return m[0];
      if (m[0].length === 0) g.lastIndex++;
    }
  }
  return null;
}

function negatedAfterKn(after) {
  // only look inside the current clause
  const clause = after.split(CLAUSE)[0];
  return L.NEG_AFTER_KN.test(clause);
}

/* ------------------------------------------------------------------ */
/* YES / NO                                                            */
/* ------------------------------------------------------------------ */

const NEGATORS_LAT = new Set(['not', 'no', 'didnt', 'havent', 'never', 'nahi']);

/**
 * Classify one token. Returns {polarity:'yes'|'no', strength} or null.
 * Negatives are checked FIRST so "ತಗೊಂಡಿಲ್ಲ" (didn't take) beats the "ತಗೊಂಡ" (took) stem inside it.
 */
function classifyToken(tok) {
  // Kannada negation: standalone ಇಲ್ಲ… (but not ಇಲ್ಲಿ "here" / ಇಲ್ಲೇ "right here"),
  // or a verb with the negative suffix -ಇಲ್ಲ (ತಗೊಂಡಿಲ್ಲ, ಆಗಿಲ್ಲ, ತಿಂದಿಲ್ಲ, ಕೇಳಿಸ್ಲಿಲ್ಲ).
  if (/^ಇಲ್ಲ(?![ಿೇ])/.test(tok) || /^ಇಲ್ರಿ/.test(tok) || tok === 'ಏನಿಲ್ಲ') return { polarity: 'no', strength: 1 };
  if (tok.includes('ಿಲ್ಲ') || tok.includes('ಲ್ಲಿಲ್ಲ')) return { polarity: 'no', strength: 2 };
  for (const [stem, s] of L.NO_KN_STEMS) if (tok.includes(stem)) return { polarity: 'no', strength: s };
  for (const [w, s] of L.NO_LAT_TOKENS) if (tok === w) return { polarity: 'no', strength: s };
  if (/^[a-z]{3,}illa$/.test(tok)) return { polarity: 'no', strength: 2 }; // tagondilla, aagilla, tindilla …
  if (tok === 'not') return { polarity: 'no', strength: 2 };

  for (const [w, s] of L.YES_KN_TOKENS) if (tok === w) return { polarity: 'yes', strength: s };
  for (const [stem, s] of L.YES_KN_STEMS) if (tok.includes(stem)) return { polarity: 'yes', strength: s };
  for (const [w, s] of L.YES_LAT_TOKENS) if (tok === w) return { polarity: 'yes', strength: s };
  return null;
}

/**
 * parseYesNo("ಹೌದು, ತಗೊಂಡೆ") → { value: true, confidence: 0.95 }
 * value is true | false | null (couldn't tell).
 *
 * Conflicts ("ಇಲ್ಲ… ತಗೊಂಡೆ" — "no… I did take it") are resolved by the strongest
 * signal (a real verb beats a bare particle; a verb about this question's topic
 * beats everything), and on a tie the LATER signal wins — people correct themselves.
 *
 * @param {string} text
 * @param {{topic?: 'med'|'food'}} [opts]
 */
function parseYesNo(text, opts = {}) {
  const p = prep(text);
  let spaced = p.spaced;
  for (const re of L.YESNO_NEUTRAL) spaced = spaced.replace(asGlobal(re), ' ');
  const toks = tokens(spaced);
  const topicStems = (opts.topic && L.TOPIC_STEMS[opts.topic]) || [];

  const signals = [];
  toks.forEach((tok, i) => {
    let sig = classifyToken(tok);
    if (!sig) return;
    // "not taken", "didnt take", "no took" → the yes-word is part of a negation
    if (sig.polarity === 'yes' && i > 0 && NEGATORS_LAT.has(toks[i - 1])) {
      signals.pop();
      sig = { polarity: 'no', strength: Math.max(2, sig.strength) };
    }
    let strength = sig.strength;
    if (topicStems.some((s) => tok.includes(s))) strength = 3;
    signals.push({ polarity: sig.polarity, strength, index: i, token: tok });
  });

  if (signals.length === 0) return { value: null, confidence: 0 };

  const maxStrength = Math.max(...signals.map((s) => s.strength));
  const top = signals.filter((s) => s.strength === maxStrength);
  const winner = top[top.length - 1];
  const opposite = signals.filter((s) => s.polarity !== winner.polarity);

  let confidence;
  if (opposite.length === 0) confidence = maxStrength >= 2 ? 0.95 : 0.85;
  else {
    const oppMax = Math.max(...opposite.map((s) => s.strength));
    confidence = oppMax < maxStrength ? 0.75 : 0.6;
  }
  return { value: winner.polarity === 'yes', confidence };
}

/* ------------------------------------------------------------------ */
/* RED FLAGS / CONCERNS / MOOD / MEDICAL QUESTION                      */
/* ------------------------------------------------------------------ */

/** → [{ kind, text, match }] — text is a short English label for the child. */
function detectRedFlags(text) {
  const p = prep(text);
  const out = [];
  for (const rf of L.RED_FLAGS) {
    const m = findMatch(rf, p);
    if (m) out.push({ kind: rf.kind, text: rf.label, match: m });
  }
  return out;
}

/** → [{ key, kind, text, match }] (non-urgent). */
function detectConcerns(text) {
  const p = prep(text);
  const out = [];
  for (const c of L.CONCERNS) {
    const m = findMatch(c, p);
    if (m) out.push({ key: c.key, kind: c.kind, text: c.label, match: m });
  }
  // Generic "pain" only if nothing more specific (and no red flag like chest pain) matched.
  if (!out.some((c) => c.kind === 'pain') && detectRedFlags(text).length === 0) {
    const m = findMatch(L.GENERIC_PAIN, p);
    if (m) out.push({ key: L.GENERIC_PAIN.key, kind: 'pain', text: L.GENERIC_PAIN.label, match: m });
  }
  return out;
}

/** → 'low' | 'good' | 'okay' | null. Priority: low > good > okay. A negated "good" ("ಆರಾಮ್ ಇಲ್ಲ") counts as low. */
function detectMood(text) {
  const p = prep(text);
  if (findMatch(L.MOOD.low, p)) return 'low';
  if (findMatch(L.MOOD.good, p)) return 'good';
  // A "good" word that exists but was negated → low
  const goodRaw = [...L.MOOD.good.kn.map((re) => re.test(p.flat)), ...L.MOOD.good.lat.map((re) => re.test(p.spaced))].some(Boolean);
  if (goodRaw) return 'low';
  if (findMatch(L.MOOD.okay, p)) return 'okay';
  return null;
}

/** Is the parent asking for medical advice? ("ಯಾವ ಮಾತ್ರೆ ತಗೋಬೇಕು?", "should I take…") */
function detectMedicalQuestion(text) {
  const raw = String(text == null ? '' : text);
  const p = prep(raw);
  if (L.MEDICAL_QUESTION.kn.some((re) => re.test(p.flat))) return true;
  if (L.MEDICAL_QUESTION.lat.some((re) => re.test(p.spaced))) return true;
  return /[?？]/.test(raw) && L.MEDICAL_QUESTION.medicineWords.test(p.spaced);
}

/* ------------------------------------------------------------------ */
/* DURATION                                                            */
/* ------------------------------------------------------------------ */

const KN_NUMBER_WORDS = Object.keys(L.NUMBER_WORDS).filter((w) => /[ಀ-೿]/.test(w)).sort((a, b) => b.length - a.length);
const LATIN_UNIT_SUFFIX = /^(|s|inda|dinda|galinda|galu|gale|a|da)$/;

function unitOf(tok) {
  if (!tok) return null;
  for (const [stem, unit] of L.UNIT_STEMS) {
    if (/[ಀ-೿]/.test(stem)) {
      if (tok.startsWith(stem)) return unit;
    } else if (tok === stem || (stem.length >= 4 && tok.startsWith(stem) && LATIN_UNIT_SUFFIX.test(tok.slice(stem.length)))) {
      return unit;
    }
  }
  return null;
}

function numberOf(tok) {
  if (/^\d{1,3}$/.test(tok)) return [parseInt(tok, 10)];
  if (L.RANGE_WORDS[tok]) return L.RANGE_WORDS[tok];
  if (L.NUMBER_WORDS[tok] != null) return [L.NUMBER_WORDS[tok]];
  return null;
}

function fmtDuration(nums, unit) {
  const [a, b] = nums;
  if (b != null && b !== a) return `${a}-${b} ${unit}s`;
  return `${a} ${unit}${a === 1 ? '' : 's'}`;
}

/**
 * "ಮೂರು ದಿನದಿಂದ" → "3 days", "two days inda" → "2 days", "ಎರಡು ಮೂರು ವಾರ" → "2-3 weeks",
 * "ನಿನ್ನೆಯಿಂದ" → "since yesterday". Returns null if no duration is mentioned.
 */
function extractDuration(text) {
  const p = prep(text);
  const spaced = p.spaced.replace(/(\d)(?=[^\d\s|])/g, '$1 ').replace(/([^\d\s|])(?=\d)/g, '$1 ');
  const toks = tokens(spaced);

  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    let nums = numberOf(tok);
    if (nums) {
      // number [number] unit   e.g. "ಎರಡು ಮೂರು ದಿನ", "2 3 days" (from "2-3 days")
      const next = toks[i + 1];
      const nextNums = numberOf(next || '');
      if (nextNums && unitOf(toks[i + 2]) && !unitOf(next)) {
        return fmtDuration([nums[0], nextNums[nextNums.length - 1]], unitOf(toks[i + 2]));
      }
      const u = unitOf(next);
      if (u) return fmtDuration(nums, u);
      continue;
    }
    // glued Kannada: "ಮೂರುದಿನ", "ಎರಡ್ವಾರ"
    for (const w of KN_NUMBER_WORDS) {
      if (tok.startsWith(w) && tok.length > w.length) {
        const u = unitOf(tok.slice(w.length));
        if (u) return fmtDuration([L.NUMBER_WORDS[w]], u);
      }
    }
    for (const [w, range] of Object.entries(L.RANGE_WORDS)) {
      if (tok.startsWith(w) && unitOf(tok.slice(w.length))) return fmtDuration(range, unitOf(tok.slice(w.length)));
    }
  }

  for (const r of L.RELATIVE_SINCE) {
    if (r.kn.test(p.flat) || r.lat.test(p.spaced)) return r.text;
  }

  // a bare "since a week" in Kannada: "ವಾರದಿಂದ", "ತಿಂಗಳಿಂದ"
  for (const tok of toks) {
    const u = unitOf(tok);
    if (u && /[ಀ-೿]/.test(tok) && /(ಿಂದ|ಇಂದ)$/.test(tok)) return `about a ${u}`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* "Nothing to tell my son"                                           */
/* ------------------------------------------------------------------ */
function isNothingToSay(text) {
  const toks = tokens(prep(text).spaced);
  if (toks.length === 0) return false;
  const negVerb = (t) => /^(ಹೇಳೋದ|ಹೇಳೋಕ|ಏನ)\S*ಿಲ್ಲ/.test(t);
  const allFiller = toks.every((t) => L.NOTHING_TOKENS.has(t) || negVerb(t));
  const hasCore = toks.some((t) => L.NOTHING_CORE.test(t) || negVerb(t));
  return allFiller && hasCore;
}

/** True when the transcript is empty / only punctuation (treated like silence). */
function isEmpty(text) {
  return tokens(prep(text).spaced).length === 0;
}

/** Everything at once — handy for the "What Nenapu understood" panel and for tests. */
function analyze(text, opts = {}) {
  return {
    normalized: normalize(text),
    yesNo: parseYesNo(text, opts),
    redFlags: detectRedFlags(text),
    concerns: detectConcerns(text),
    mood: detectMood(text),
    medicalQuestion: detectMedicalQuestion(text),
    duration: extractDuration(text),
    nothingToSay: isNothingToSay(text),
  };
}

module.exports = {
  normalize, parseYesNo, detectRedFlags, detectConcerns, detectMood, detectMedicalQuestion,
  extractDuration, isNothingToSay, isEmpty, analyze,
};
