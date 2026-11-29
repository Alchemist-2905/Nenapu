'use strict';
/**
 * Demo data: Lakshmamma (Amma) in Mandya, her son Ashish in Bangalore, three
 * medicines and six days of past check-in calls so the family dashboard looks
 * lived-in. The past calls are produced by running the REAL call engine with
 * scripted answers and a back-dated clock — so the seed is also a smoke test.
 */
const { CallEngine } = require('./engine/callEngine');

const PARENT_ID = 'p_lakshmamma';

function demoParent(now) {
  return {
    id: PARENT_ID,
    name: 'Lakshmamma',
    relation: 'Amma',
    childName: 'Ashish',
    childRelation: 'son',
    town: 'Mandya',
    phone: '+91 98450 00000',
    callTime: '08:30',
    language: 'kn',
    medicines: [
      { id: 'm_bp', name: 'BP tablet (Amlodipine)', slot: 'morning' },
      { id: 'm_sugar_am', name: 'Sugar tablet (Metformin)', slot: 'morning' },
      { id: 'm_sugar_pm', name: 'Sugar tablet (Metformin)', slot: 'night' },
    ],
    createdAt: new Date(now.getTime() - 8 * 86400000).toISOString(),
  };
}

// Answers in call order: med_morning, med_night, food, wellbeing, [followup_since], message_child
const PAST_DAYS = [
  { daysAgo: 6, answers: ['ಹೌದು, ತಗೊಂಡೆ', 'ಹೂಂ, ತಗೊಂಡಿದ್ದೀನಿ', 'ಹೌದು, ತಿಂಡಿ ಆಯ್ತು', 'ಚೆನ್ನಾಗಿದ್ದೀನಿ', 'ಇಲ್ಲ, ಏನಿಲ್ಲ'] },
  { daysAgo: 5, answers: ['ತಗೊಂಡೆ', 'ಹೌದು', 'ಆಯ್ತು, ಇಡ್ಲಿ ತಿಂದೆ', 'ಆರಾಮಾಗಿದ್ದೀನಿ', 'ಊಟ ಸರಿಯಾಗಿ ಮಾಡು ಅಂತ ಹೇಳು'] },
  { daysAgo: 4, answers: ['ಹೌದು ತಗೊಂಡೆ', 'ಅಯ್ಯೋ, ರಾತ್ರಿ ಮಾತ್ರೆ ಮರೆತು ಹೋಯ್ತು', 'ಹೂಂ ಆಯ್ತು', 'ಪರವಾಗಿಲ್ಲ, ಚೆನ್ನಾಗಿದ್ದೀನಿ', 'ಏನೂ ಇಲ್ಲ'] },
  { daysAgo: 3, answers: ['ತಗೊಂಡೆ', 'ತಗೊಂಡೆ', 'ಆಯ್ತು', 'ಚೆನ್ನಾಗಿದ್ದೀನಿ, ಇವತ್ತು ದೇವಸ್ಥಾನಕ್ಕೆ ಹೋಗಿದ್ದೆ', 'ಇಲ್ಲ'] },
  { daysAgo: 2, answers: ['ಹೌದು', 'ಹೌದು ತಗೊಂಡೆ', 'ಆಯ್ತು', 'ಪರವಾಗಿಲ್ಲ, ಆದ್ರೆ ಸ್ವಲ್ಪ ಮಂಡಿ ನೋವು ಇದೆ', 'ನಿನ್ನೆಯಿಂದ', 'ಇಲ್ಲ ಏನಿಲ್ಲ'] },
  { daysAgo: 1, answers: ['ತಗೊಂಡೆ', 'ತಗೊಂಡೆ', 'ಹೂಂ, ತಿಂದೆ', 'ಮಂಡಿ ನೋವು ಜಾಸ್ತಿ ಆಗಿದೆ, ನಡಿಯೋಕೆ ಕಷ್ಟ', 'ಮೂರು ದಿನದಿಂದ', 'ಭಾನುವಾರ ಬರ್ತೀಯಾ ಅಂತ ಕೇಳು'] },
];

/** 08:3x IST on the given day (IST = UTC+5:30, no DST). */
function morningIST(now, daysAgo, minute) {
  const istNow = new Date(now.getTime() + 5.5 * 3600000);
  const d = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate() - daysAgo, 8, minute, 0);
  return new Date(d - 5.5 * 3600000);
}

async function seed(store, { now = new Date() } = {}) {
  store.reset();
  store.data.parents.push(demoParent(now));

  for (const day of PAST_DAYS) {
    let t = morningIST(now, day.daysAgo, 30 + (day.daysAgo % 4)).getTime();
    const clock = () => new Date(t);
    const engine = new CallEngine({ store, llm: null, now: clock });
    const { callId } = engine.startCall(PARENT_ID);
    for (const a of day.answers) {
      t += 9000 + Math.round(Math.random() * 6000); // parent takes ~10-15s per answer
      const res = await engine.answer(callId, { transcript: a, confidence: 0.82 });
      if (res.turn.done) break;
    }
  }
  store.save();
  return store;
}

module.exports = { seed, PARENT_ID };
