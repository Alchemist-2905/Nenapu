'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const nlu = require('../src/engine/nlu');

test('normalize: lowercase, NFC, strips punctuation incl. Kannada danda and zero-width joiners', () => {
  assert.equal(nlu.normalize('  ಹೌದು!!  ತಗೊಂಡೆ। '), 'ಹೌದು ತಗೊಂಡೆ');
  assert.equal(nlu.normalize("I CAN'T, sleep..."), 'i cant sleep');
  assert.equal(nlu.normalize('ಹೌ‌ದು'), 'ಹೌದು');
});

test('yes/no: plain Kannada, dialect, Kanglish, English, Hindi', () => {
  const yes = ['ಹೌದು', 'ಹೂಂ', 'ಹ್ಞೂಂ', 'ಹ್ಞಾ', 'ಆಯ್ತು', 'ತಗೊಂಡೆ', 'ತಗೊಂಡಿದ್ದೀನಿ', 'ಹೌದ್ರಿ ತಗೊಂಡೀನಿ', 'ಮಾಡಿದೆ', 'ತಿಂದೆ',
    'ಆಗಿದೆ', 'sari', 'haudu', 'hoon', 'aaytu', 'tagonde', 'yes', 'yeah', 'ok', 'okay', 'done', 'haan', 'ji', 'ಎಲ್ಲಾ ತಗೊಂಡೆ'];
  for (const t of yes) assert.equal(nlu.parseYesNo(t).value, true, `expected YES for "${t}"`);
  const no = ['ಇಲ್ಲ', 'ಇಲ್ಲರಿ', 'ಮರೆತೆ', 'ಮರೆತು ಹೋಯ್ತು', 'ಆಗಿಲ್ಲ', 'ತಗೊಂಡಿಲ್ಲ', 'illa', 'marete', 'no', 'not yet', 'nahi', 'nahin',
    'tagondilla', 'I forgot', 'not taken'];
  for (const t of no) assert.equal(nlu.parseYesNo(t).value, false, `expected NO for "${t}"`);
});

test('yes/no negation traps', () => {
  // ತಗೊಂಡಿಲ್ಲ contains the "took" stem ತಗೊಂಡ — NO must win
  assert.equal(nlu.parseYesNo('ತಗೊಂಡಿಲ್ಲ').value, false);
  assert.equal(nlu.parseYesNo('ಇನ್ನೂ ತಗೊಂಡಿಲ್ಲ').value, false);
  // "no… I did take it" — the later, stronger verb wins, with reduced confidence
  const r = nlu.parseYesNo('ಇಲ್ಲ, ತಗೊಂಡೆ');
  assert.equal(r.value, true);
  assert.ok(r.confidence < 0.9);
  assert.equal(nlu.parseYesNo('ಹೌದು… ಇಲ್ಲ ಮರೆತೆ').value, false);
  // ಇಲ್ಲಿ = "here", not "no"
  assert.equal(nlu.parseYesNo('ಇಲ್ಲಿ ಇದ್ದೀನಿ').value, null);
  // ಪರವಾಗಿಲ್ಲ / no problem are not a "no"
  assert.equal(nlu.parseYesNo('ಪರವಾಗಿಲ್ಲ').value, null);
  assert.equal(nlu.parseYesNo('no problem, took it').value, true);
  // topic-aware: at the medicine question, the medicine verb wins over "ಊಟ ಆಗಿಲ್ಲ"
  assert.equal(nlu.parseYesNo('ಮಾತ್ರೆ ತಗೊಂಡೆ, ಊಟ ಆಗಿಲ್ಲ', { topic: 'med' }).value, true);
  assert.equal(nlu.parseYesNo('ಮಾತ್ರೆ ತಗೊಂಡೆ, ಊಟ ಆಗಿಲ್ಲ', { topic: 'food' }).value, false);
  // gibberish → null
  assert.equal(nlu.parseYesNo('ಟಿವಿ ನೋಡ್ತಿದ್ದೆ').value, null);
});

test('red flags: Kannada, dialect, romanised and English', () => {
  const cases = [
    ['ಎದಿ ನೋವು ಆಗಾಕ ಹತ್ತೈತಿ', 'chest_pain'],
    ['ಎದೆ ನೋವು ಬರ್ತಿದೆ', 'chest_pain'],
    ['ಎದೆನೋವು', 'chest_pain'],
    ['chest pain since morning', 'chest_pain'],
    ['ede novu', 'chest_pain'],
    ['ಉಸಿರು ಕಟ್ಟುತ್ತೆ', 'breathing'],
    ["I can't breathe properly", 'breathing'],
    ['ಬಾತ್‌ರೂಮ್‌ನಲ್ಲಿ ಬಿದ್ದುಬಿಟ್ಟೆ', 'fall'],
    ['ನಿನ್ನೆ ಬಿದ್ದೆ', 'fall'],
    ['I fell down yesterday', 'fall'],
    ['ತಲೆ ಸುತ್ತು ಬರ್ತಿದೆ', 'dizziness'],
    ['ತಲೆ ತಿರುಗ್ತಿದೆ', 'dizziness'],
    ['feeling very dizzy', 'dizziness'],
    ['ಪ್ರಜ್ಞೆ ತಪ್ಪಿತ್ತು', 'fainting'],
    ['I fainted', 'fainting'],
    ['ಮೂಗಲ್ಲಿ ರಕ್ತ ಬರ್ತಿದೆ', 'bleeding'],
    ['ಕೈ ಕಾಲು ಜೋಮು ಹಿಡಿದಿದೆ', 'stroke'],
    ['ಬಾಯಿ ಸೊಟ್ಟ ಆಗಿದೆ', 'stroke'],
    ['speech is slurred', 'stroke'],
    ['ಏಳೋಕೆ ಆಗ್ತಿಲ್ಲ', 'cannot_get_up'],
    ['I cannot get up', 'cannot_get_up'],
  ];
  for (const [text, kind] of cases) {
    const kinds = nlu.detectRedFlags(text).map((r) => r.kind);
    assert.ok(kinds.includes(kind), `expected ${kind} in "${text}", got [${kinds}]`);
  }
});

test('red flags: negated or harmless phrases do not trigger', () => {
  for (const t of ['ಎದೆ ನೋವು ಇಲ್ಲ', 'no chest pain', "I don't have chest pain", 'ಏನೂ ತೊಂದರೆ ಇಲ್ಲ', 'BP ಮಾತ್ರೆ ತಗೊಂಡೆ',
    'ರಕ್ತದೊತ್ತಡ ಸರಿ ಇದೆ', 'I fell asleep early', 'ಮಳೆ ಬಿದ್ದಿದೆ', 'ಚೆನ್ನಾಗಿದ್ದೀನಿ']) {
    assert.deepEqual(nlu.detectRedFlags(t), [], `no red flag expected for "${t}"`);
  }
});

test('concerns with kind, and mixed-language duration', () => {
  const text = 'two days inda knee pain jaasti aagide';
  const c = nlu.detectConcerns(text);
  assert.equal(c.length, 1);
  assert.equal(c[0].kind, 'pain');
  assert.equal(c[0].text, 'Knee pain');
  assert.equal(nlu.extractDuration(text), '2 days');
  assert.equal(nlu.detectRedFlags(text).length, 0);

  const kinds = (t) => nlu.detectConcerns(t).map((x) => x.kind);
  assert.deepEqual(kinds('ಮಂಡಿ ನೋವು'), ['pain']);
  assert.deepEqual(kinds('ನಿದ್ದೆ ಬರ್ತಿಲ್ಲ'), ['sleep']);
  assert.deepEqual(kinds('ಒಬ್ಬಳೇ ಇದ್ದೀನಿ, ಬೇಜಾರು'), ['mood']);
  assert.deepEqual(kinds('ಜ್ವರ ಬಂದಿದೆ'), ['other']);
  assert.deepEqual(kinds('ಸ್ವಲ್ಪ ಸುಸ್ತು'), ['other']);
  assert.deepEqual(kinds('ಮಂಡಿ ನೋವು ಇಲ್ಲ'), [], 'negated concern');
  assert.deepEqual(kinds('ಏನೂ ತೊಂದರೆ ಇಲ್ಲ'), [], 'no problem is not a concern');
  assert.deepEqual(kinds('no problem'), []);
  assert.deepEqual(kinds('BP tablet ತಗೊಂಡೆ'), [], 'medicine name is not a BP concern');
  // chest pain is a red flag, not a generic "pain" concern
  assert.deepEqual(kinds('ಎದೆ ನೋವು'), []);
});

test('durations: number words, digits, units, relative', () => {
  const cases = [
    ['ಮೂರು ದಿನ', '3 days'], ['ಮೂರು ದಿನದಿಂದ', '3 days'], ['3 days', '3 days'], ['3days', '3 days'],
    ['ಎರಡು ವಾರ', '2 weeks'], ['ಒಂದು ತಿಂಗಳು', '1 month'], ['ಒಂದ್ ವಾರದಿಂದ', '1 week'], ['ಹತ್ತು ದಿನ', '10 days'],
    ['ಎರಡು ಮೂರು ದಿನ', '2-3 days'], ['ಒಂದೆರಡು ದಿನ', '1-2 days'], ['a week', '1 week'], ['5 ದಿನ', '5 days'],
    ['ನಿನ್ನೆಯಿಂದ', 'since yesterday'], ['ಮೊನ್ನೆಯಿಂದ', 'since day before yesterday'], ['ಇವತ್ತಿಂದ', 'since today'],
    ['since yesterday', 'since yesterday'], ['ತುಂಬಾ ದಿನದಿಂದ', 'many days'],
  ];
  for (const [t, want] of cases) assert.equal(nlu.extractDuration(t), want, `duration of "${t}"`);
  assert.equal(nlu.extractDuration('ಭಾನುವಾರ ಬರ್ತೀಯಾ'), null, 'ಭಾನುವಾರ (Sunday) is not a week');
  assert.equal(nlu.extractDuration('ಗೊತ್ತಿಲ್ಲ'), null);
});

test('mood', () => {
  assert.equal(nlu.detectMood('ಚೆನ್ನಾಗಿದ್ದೀನಿ'), 'good');
  assert.equal(nlu.detectMood('ಆರಾಮಾಗಿದ್ದೀನಿ'), 'good');
  assert.equal(nlu.detectMood('ಏನೂ ತೊಂದರೆ ಇಲ್ಲ'), 'good');
  assert.equal(nlu.detectMood("I'm fine"), 'good');
  assert.equal(nlu.detectMood('ಪರವಾಗಿಲ್ಲ'), 'okay');
  assert.equal(nlu.detectMood('ಬೇಜಾರು ಆಗ್ತಿದೆ'), 'low');
  assert.equal(nlu.detectMood('ಚೆನ್ನಾಗಿಲ್ಲ'), 'low');
  assert.equal(nlu.detectMood('ಆರಾಮ್ ಇಲ್ಲ'), 'low');
  assert.equal(nlu.detectMood('not good'), 'low');
  assert.equal(nlu.detectMood('ಟಿವಿ ನೋಡ್ತಿದ್ದೆ'), null);
});

test('medical questions are detected (to deflect, never answer)', () => {
  for (const t of ['ಯಾವ ಮಾತ್ರೆ ತಗೋಬೇಕು?', 'ಎಷ್ಟು ಮಾತ್ರೆ ತಗೋಬೇಕು', 'ಎರಡು ಮಾತ್ರೆ ತಗೋಬೇಕಾ', 'which tablet should I take',
    'should I take the sugar tablet', 'can I stop the BP tablet', 'yaava maatre tagobeku']) {
    assert.equal(nlu.detectMedicalQuestion(t), true, `"${t}"`);
  }
  for (const t of ['ತಗೊಂಡೆ', 'BP tablet ತಗೊಂಡೆ', 'ಚೆನ್ನಾಗಿದ್ದೀನಿ']) assert.equal(nlu.detectMedicalQuestion(t), false, `"${t}"`);
});

test('nothing to say (message for child)', () => {
  for (const t of ['ಇಲ್ಲ', 'ಏನಿಲ್ಲ', 'ಏನೂ ಇಲ್ಲ', 'ಇಲ್ಲ ಏನಿಲ್ಲ', 'ಏನೂ ಬೇಡ', 'nothing', 'no', 'illa', 'no thanks', 'ಏನೂ ಹೇಳೋದಿಲ್ಲ']) {
    assert.equal(nlu.isNothingToSay(t), true, `"${t}"`);
  }
  for (const t of ['ಭಾನುವಾರ ಬರ್ತೀಯಾ ಅಂತ ಕೇಳು', 'ಊಟ ಸರಿಯಾಗಿ ಮಾಡು ಅಂತ ಹೇಳು', 'tell him to call', 'ಹೌದು']) {
    assert.equal(nlu.isNothingToSay(t), false, `"${t}"`);
  }
});

test('QA: glued Kannada negatives do not raise red flags; real ones still do', () => {
  for (const t of ['ಎದೆ ನೋವಿಲ್ಲ', 'ತಲೆ ಸುತ್ತಿಲ್ಲ', 'ಉಸಿರು ಕಟ್ಟಿಲ್ಲ', 'ಬಿದ್ದಿಲ್ಲ', 'ನಾನು ಬಿದ್ದಿಲ್ಲ', 'ಬಿದ್ದಿರಲಿಲ್ಲ', 'ಜಾರಿ ಬಿದ್ದಿಲ್ಲ',
    'ತಲೆ ಸುತ್ತು ಬರ್ತಿಲ್ಲ', 'ಉಸಿರಾಡೋಕೆ ಕಷ್ಟ ಇಲ್ಲ']) {
    assert.deepEqual(nlu.detectRedFlags(t), [], `no red flag expected for "${t}"`);
  }
  const kind = (t) => nlu.detectRedFlags(t).map((r) => r.kind);
  assert.deepEqual(kind('ಬಾತ್‌ರೂಮ್‌ನಲ್ಲಿ ಜಾರಿ ಬಿದ್ದೆ'), ['fall']);
  assert.deepEqual(kind('ಬಿದ್ದಿದ್ದೆ'), ['fall']);
  assert.deepEqual(kind('ಉಸಿರಾಡಕ್ಕೆ ಕಷ್ಟ'), ['breathing']);
  assert.deepEqual(kind('ಉಸಿರಾಡೋಕೆ ತೊಂದರೆ'), ['breathing']);
  assert.deepEqual(kind('ಉಸಿರಾಡೋಕೆ ಕಷ್ಟ ಆಗ್ತಿದೆ'), ['breathing']);
  assert.deepEqual(kind('ಎದೆ ನೋವು ಇಲ್ಲಿ ಜಾಸ್ತಿ'), ['chest_pain'], 'ಇಲ್ಲಿ = here, not a negation');
  assert.deepEqual(kind('ಎದೆ ನೋವು ಹೋಗಿಲ್ಲ'), ['chest_pain'], "pain hasn't gone = still pain");
  assert.deepEqual(nlu.detectConcerns('ಮಂಡಿ ನೋವಿಲ್ಲ'), []);
  assert.deepEqual(nlu.detectConcerns('ಜ್ವರವಿಲ್ಲ'), []);
});

test('QA: everyday elder phrasings', () => {
  assert.equal(nlu.parseYesNo('ಹ್ಞೂಂ ಕಣೋ').value, true);
  assert.equal(nlu.parseYesNo('ತಗೊಂಡಿಲ್ಲಪ್ಪ', { topic: 'med' }).value, false);
  assert.equal(nlu.parseYesNo('BP tablet tagonde', { topic: 'med' }).value, true);
  assert.equal(nlu.parseYesNo('illa marethe', { topic: 'med' }).value, false);
  assert.equal(nlu.detectMood('ಏನೂ ತೊಂದರೆ ಇಲ್ಲ, ಆರಾಮಾಗಿದ್ದೀನಿ'), 'good');
  assert.deepEqual(nlu.detectConcerns('ಇವತ್ತು ಸ್ವಲ್ಪ ಸುಸ್ತು').map((c) => c.key), ['tired']);
});
