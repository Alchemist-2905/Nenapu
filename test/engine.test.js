'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { Store } = require('../src/db');
const { seed, PARENT_ID } = require('../src/seed');
const { CallEngine } = require('../src/engine/callEngine');

/** Fresh seeded store in a temp dir + an engine with a controllable clock. */
async function setup({ llm = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nenapu-test-'));
  const store = new Store(dir);
  store.load();
  let t = Date.parse('2026-11-29T03:00:00Z'); // 08:30 IST
  await seed(store, { now: new Date(t) });
  const engine = new CallEngine({ store, llm, now: () => new Date((t += 1000)) });
  return { store, engine, dir };
}

const ids = (turn) => turn.say.map((l) => l.clipId);
const todaysAlerts = (store) => store.data.alerts.filter((a) => a.createdAt >= '2026-11-29');

test('seed: Lakshmamma with 3 medicines and 6 past reports (one missed night tablet, knee pain)', async () => {
  const { store } = await setup();
  const [p] = store.data.parents;
  assert.equal(p.name, 'Lakshmamma');
  assert.equal(p.town, 'Mandya');
  assert.equal(p.childName, 'Ashish');
  assert.equal(p.medicines.length, 3);
  assert.equal(store.data.reports.length, 6);
  assert.ok(store.data.reports.some((r) => r.medicines.some((m) => m.slot === 'night' && m.taken === false)));
  assert.equal(store.data.reports.filter((r) => r.concerns.some((c) => c.text === 'Knee pain')).length, 2);
  assert.equal(store.data.alerts.length, 0);
});

test('happy path: full call → ok report, no alerts', async () => {
  const { store, engine } = await setup();
  const { callId, turn } = engine.startCall(PARENT_ID);
  assert.deepEqual(ids(turn), ['greeting', 'med_morning']);
  assert.equal(turn.step, 'med_morning');
  assert.equal(turn.expect, 'yesno');
  assert.equal(turn.clipId, 'med_morning');
  assert.match(turn.say[0].textEn, /Ashish/);

  const steps = [turn.step];
  let r = await engine.answer(callId, { transcript: 'ಹೌದು, ತಗೊಂಡೆ', confidence: 0.9 });
  steps.push(r.turn.step);
  assert.deepEqual(ids(r.turn), ['med_night']);
  r = await engine.answer(callId, { transcript: 'ಹೂಂ ತಗೊಂಡಿದ್ದೀನಿ', confidence: 0.9 });
  steps.push(r.turn.step);
  assert.deepEqual(ids(r.turn), ['food']);
  r = await engine.answer(callId, { transcript: 'ಆಯ್ತು, ತಿಂಡಿ ತಿಂದೆ', confidence: 0.9 });
  steps.push(r.turn.step);
  assert.deepEqual(ids(r.turn), ['wellbeing']);
  assert.equal(r.turn.expect, 'open');
  r = await engine.answer(callId, { transcript: 'ಚೆನ್ನಾಗಿದ್ದೀನಿ', confidence: 0.9 });
  steps.push(r.turn.step);
  assert.deepEqual(ids(r.turn), ['glad', 'message_child']);
  r = await engine.answer(callId, { transcript: 'ಇಲ್ಲ, ಏನಿಲ್ಲ', confidence: 0.9 });
  steps.push(r.turn.step);
  assert.deepEqual(ids(r.turn), ['closing']);
  assert.equal(r.turn.done, true);
  assert.equal(r.turn.expect, 'none');
  assert.deepEqual(steps, ['med_morning', 'med_night', 'food', 'wellbeing', 'message_child', 'closing']);

  const rep = r.report;
  assert.equal(rep.status, 'ok');
  assert.ok(rep.medicines.every((m) => m.taken === true));
  assert.equal(rep.ate, true);
  assert.equal(rep.mood, 'good');
  assert.equal(rep.messageForChild, null);
  assert.match(rep.summaryEn, /Took morning tablets ✅/);
  assert.match(rep.whatsappText, /Nenapu daily update for Amma/);
  assert.match(rep.whatsappText, /ನಮಸ್ಕಾರ Ashish/);
  assert.equal(rep.usedLLM, false);
  assert.ok(rep.transcript.length >= 12);
  assert.equal(todaysAlerts(store).length, 0);
  await assert.rejects(engine.answer(callId, { transcript: 'ಹೌದು' }), { status: 409 });
});

test('missed medicine → med_remind, concern status; message saved verbatim', async () => {
  const { engine } = await setup();
  const { callId } = engine.startCall(PARENT_ID);
  let r = await engine.answer(callId, { transcript: 'ಅಯ್ಯೋ ಮರೆತು ಹೋಯ್ತು' });
  assert.deepEqual(ids(r.turn), ['med_remind', 'med_night']);
  await engine.answer(callId, { transcript: 'ತಗೊಂಡೆ' });
  await engine.answer(callId, { transcript: 'ಹೌದು' });
  await engine.answer(callId, { transcript: 'ಪರವಾಗಿಲ್ಲ' });
  r = await engine.answer(callId, { transcript: 'ಭಾನುವಾರ ಬರ್ತೀಯಾ ಅಂತ ಕೇಳು' });
  assert.equal(r.turn.done, true);
  assert.equal(r.report.status, 'concern');
  assert.equal(r.report.medicines.filter((m) => m.slot === 'morning').every((m) => m.taken === false), true);
  assert.equal(r.report.mood, 'okay');
  assert.equal(r.report.messageForChild, 'ಭಾನುವಾರ ಬರ್ತೀಯಾ ಅಂತ ಕೇಳು');
  assert.match(r.report.summaryEn, /Missed morning tablets ❌/);
});

test('dialect red flag "ಎದಿ ನೋವು ಆಗಾಕ ಹತ್ತೈತಿ" → urgent alert immediately, then redflag + closing', async () => {
  const { store, engine } = await setup();
  const { callId } = engine.startCall(PARENT_ID);
  await engine.answer(callId, { transcript: 'ಹೌದು' });
  await engine.answer(callId, { transcript: 'ಹೌದು' });
  await engine.answer(callId, { transcript: 'ಹೌದು' });
  const r = await engine.answer(callId, { transcript: 'ಎದಿ ನೋವು ಆಗಾಕ ಹತ್ತೈತಿ' });
  assert.deepEqual(ids(r.turn), ['redflag', 'closing']);
  assert.equal(r.turn.done, true);
  assert.equal(r.alert.level, 'urgent');
  assert.match(r.alert.title, /chest pain/i);
  assert.equal(r.report.status, 'urgent');
  assert.equal(r.report.redFlags[0].kind, 'chest_pain');
  assert.equal(r.alert.reportId, r.report.id);
  assert.equal(todaysAlerts(store).filter((a) => a.level === 'urgent').length, 1);
});

test('red flag at the very first question skips everything else', async () => {
  const { engine } = await setup();
  const { callId } = engine.startCall(PARENT_ID);
  const r = await engine.answer(callId, { transcript: 'ನಿನ್ನೆ ರಾತ್ರಿ ಬಾತ್‌ರೂಮ್‌ನಲ್ಲಿ ಬಿದ್ದುಬಿಟ್ಟೆ, ಏಳೋಕೆ ಆಗ್ತಿಲ್ಲ' });
  assert.deepEqual(ids(r.turn), ['redflag', 'closing']);
  assert.equal(r.report.status, 'urgent');
  assert.deepEqual(r.report.redFlags.map((x) => x.kind).sort(), ['cannot_get_up', 'fall']);
  assert.equal(r.report.medicines[0].taken, null);
});

test('medical question "ಯಾವ ಮಾತ್ರೆ ತಗೋಬೇಕು?" → deflect to doctor, re-ask, record concern', async () => {
  const { engine } = await setup();
  const { callId } = engine.startCall(PARENT_ID);
  let r = await engine.answer(callId, { transcript: 'ಯಾವ ಮಾತ್ರೆ ತಗೋಬೇಕು?' });
  assert.deepEqual(ids(r.turn), ['medical_question', 'med_morning']);
  assert.equal(r.turn.step, 'med_morning');
  assert.equal(r.understood.medicalQuestion, true);
  r = await engine.answer(callId, { transcript: 'ಸರಿ, ತಗೊಂಡೆ' });
  assert.deepEqual(ids(r.turn), ['med_night']);
  await engine.answer(callId, { transcript: 'ಹೌದು' });
  await engine.answer(callId, { transcript: 'ಹೌದು' });
  r = await engine.answer(callId, { transcript: 'ಚೆನ್ನಾಗಿದ್ದೀನಿ' });
  r = await engine.answer(callId, { transcript: 'ಇಲ್ಲ' });
  assert.equal(r.report.status, 'concern');
  assert.equal(r.report.concerns[0].kind, 'medical_question');
  assert.match(r.report.summaryEn, /ask the doctor/);
});

test('mixed language concern with duration → concern_noted without asking "since when"', async () => {
  const { engine } = await setup();
  const { callId } = engine.startCall(PARENT_ID);
  for (const a of ['yes', 'haan tagonde', 'ok']) await engine.answer(callId, { transcript: a });
  let r = await engine.answer(callId, { transcript: 'two days inda knee pain jaasti aagide' });
  assert.deepEqual(ids(r.turn), ['concern_noted', 'message_child']);
  r = await engine.answer(callId, { transcript: 'nothing' });
  assert.equal(r.report.status, 'concern');
  assert.deepEqual(r.report.concerns, [{ text: 'Knee pain', kind: 'pain', since: '2 days' }]);
  assert.match(r.report.summaryEn, /Knee pain for 2 days ⚠️/);
});

test('concern without duration → followup_since → duration captured', async () => {
  const { engine } = await setup();
  const { callId } = engine.startCall(PARENT_ID);
  for (const a of ['ಹೌದು', 'ಹೌದು', 'ಹೌದು']) await engine.answer(callId, { transcript: a });
  let r = await engine.answer(callId, { transcript: 'ಮಂಡಿ ನೋವು ಜಾಸ್ತಿ ಆಗಿದೆ' });
  assert.deepEqual(ids(r.turn), ['followup_since']);
  assert.equal(r.turn.expect, 'open');
  r = await engine.answer(callId, { transcript: 'ಮೂರು ದಿನದಿಂದ' });
  assert.deepEqual(ids(r.turn), ['concern_noted', 'message_child']);
  r = await engine.answer(callId, { transcript: 'ಇಲ್ಲ' });
  assert.equal(r.report.concerns[0].since, '3 days');
});

test('silence ×3 on one question → silence_1, yesno_simplify (+buttons), no_response_end → incomplete + warning', async () => {
  const { store, engine } = await setup();
  const { callId } = engine.startCall(PARENT_ID);
  let r = await engine.answer(callId, { event: 'silence' });
  assert.deepEqual(ids(r.turn), ['silence_1', 'med_morning']);
  r = await engine.answer(callId, { event: 'silence' });
  assert.deepEqual(ids(r.turn), ['yesno_simplify', 'med_morning']);
  assert.equal(r.turn.showButtons, true);
  r = await engine.answer(callId, { event: 'silence' });
  assert.deepEqual(ids(r.turn), ['no_response_end']);
  assert.equal(r.turn.done, true);
  assert.equal(r.report.status, 'incomplete');
  assert.equal(r.alert.level, 'warning');
  assert.equal(r.alert.title, 'Amma stopped responding during the call');
  assert.equal(todaysAlerts(store).length, 1);
});

test('unclear answers share the 3-strike counter with silence; strikes reset on the next question', async () => {
  const { engine } = await setup();
  const { callId } = engine.startCall(PARENT_ID);
  let r = await engine.answer(callId, { transcript: 'ಟಿವಿ ನೋಡ್ತಿದ್ದೆ', confidence: 0.3 });
  assert.deepEqual(ids(r.turn), ['repeat_louder', 'med_morning']);
  r = await engine.answer(callId, { event: 'silence' });
  assert.deepEqual(ids(r.turn), ['yesno_simplify', 'med_morning']);
  r = await engine.answer(callId, { transcript: 'ಹೌದು' }); // answered → next question, counter reset
  assert.deepEqual(ids(r.turn), ['med_night']);
  r = await engine.answer(callId, { transcript: '' }); // empty transcript = silence
  assert.deepEqual(ids(r.turn), ['silence_1', 'med_night']);
});

test('no_answer twice in a day → retry_later, then missed report + warning alert', async () => {
  const { store, engine } = await setup();
  const first = engine.startCall(PARENT_ID);
  let r = await engine.answer(first.callId, { event: 'no_answer' });
  assert.deepEqual(ids(r.turn), ['retry_later']);
  assert.equal(r.turn.done, true);
  assert.equal(r.report, null);
  assert.equal(r.alert, null);

  const second = engine.startCall(PARENT_ID);
  r = await engine.answer(second.callId, { event: 'declined' });
  assert.equal(r.turn.done, true);
  assert.equal(r.report.status, 'missed');
  assert.equal(r.alert.level, 'warning');
  assert.equal(r.alert.title, "Amma didn't pick up twice today");
  assert.equal(todaysAlerts(store).length, 1);
});

test('hang-up midway → partial incomplete report; alert only because a medicine was missed', async () => {
  const { store, engine } = await setup();
  // without missed meds: no alert
  let c = engine.startCall(PARENT_ID);
  await engine.answer(c.callId, { transcript: 'ಹೌದು ತಗೊಂಡೆ' });
  let r = await engine.answer(c.callId, { event: 'hangup' });
  assert.equal(r.turn.done, true);
  assert.equal(r.report.status, 'incomplete');
  assert.equal(r.report.medicines[0].taken, true);
  assert.equal(r.report.medicines[2].taken, null);
  assert.equal(r.alert, null);

  // with a missed night tablet: warning alert
  c = engine.startCall(PARENT_ID);
  await engine.answer(c.callId, { transcript: 'ಹೌದು' });
  await engine.answer(c.callId, { transcript: 'ಇಲ್ಲ ಮರೆತೆ' });
  r = await engine.answer(c.callId, { event: 'hangup' });
  assert.equal(r.report.status, 'incomplete');
  assert.equal(r.alert.level, 'warning');
  assert.match(r.alert.title, /night/);
  assert.equal(todaysAlerts(store).length, 1);
});

test('daughter: Kannada lines say ಮಗಳಿಗೆ, captions use her name', async () => {
  const { store, engine } = await setup();
  store.data.parents[0].childRelation = 'daughter';
  store.data.parents[0].childName = 'Pooja';
  const { callId, turn } = engine.startCall(PARENT_ID);
  assert.match(turn.say[0].textKn, /ಮಗಳ ಕಡೆಯಿಂದ/);
  assert.match(turn.say[0].textEn, /Pooja/);
  const r = await engine.answer(callId, { transcript: 'ಇಲ್ಲ' });
  assert.match(r.turn.say[0].textKn, /ಮಗಳಿಗೆ/);
});

test('optional LLM enrichment is merged; a failing LLM falls back to rules', async () => {
  const llmOk = { enabled: () => true, extractWellbeing: async () => ({ mood: 'low', concerns: [{ text: 'Misses family', kind: 'mood', since: null }], redFlags: [], medicalQuestion: false }) };
  let { engine } = await setup({ llm: llmOk });
  let { callId } = engine.startCall(PARENT_ID);
  for (const a of ['ಹೌದು', 'ಹೌದು', 'ಹೌದು']) await engine.answer(callId, { transcript: a });
  let r = await engine.answer(callId, { transcript: 'ಮಕ್ಕಳು ಬರ್ತಾನೇ ಇಲ್ಲ' });
  assert.deepEqual(ids(r.turn), ['followup_since']);
  r = await engine.answer(callId, { transcript: 'ಒಂದು ತಿಂಗಳು' });
  r = await engine.answer(callId, { transcript: 'ಇಲ್ಲ' });
  assert.equal(r.report.usedLLM, true);
  assert.equal(r.report.mood, 'low');
  assert.equal(r.report.concerns[0].since, '1 month');

  const llmDown = { enabled: () => true, extractWellbeing: async () => null };
  ({ engine } = await setup({ llm: llmDown }));
  ({ callId } = engine.startCall(PARENT_ID));
  for (const a of ['ಹೌದು', 'ಹೌದು', 'ಹೌದು']) await engine.answer(callId, { transcript: a });
  r = await engine.answer(callId, { transcript: 'ಚೆನ್ನಾಗಿದ್ದೀನಿ' });
  assert.deepEqual(ids(r.turn), ['glad', 'message_child']);
});

test('calls are persisted to db.json and survive a reload', async () => {
  const { store, engine, dir } = await setup();
  const { callId } = engine.startCall(PARENT_ID);
  await engine.answer(callId, { transcript: 'ಹೌದು' });
  const again = new Store(dir);
  again.load();
  assert.equal(again.data.calls[callId].step, 'med_night');
  assert.equal(again.data.parents.length, store.data.parents.length);
});
