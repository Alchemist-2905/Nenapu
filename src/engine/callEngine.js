'use strict';
/**
 * Nenapu call engine — the server-side state machine for one check-in call.
 *
 * Flow (see SPEC.md "Call flow"):
 *   greeting → med_morning? → med_afternoon? → med_night? → food → wellbeing
 *     → [followup_since → concern_noted | glad] → message_child → closing
 *
 * Every parent utterance is first checked for RED FLAGS (→ urgent alert at once,
 * then redflag + closing), then for a MEDICAL QUESTION (→ deflect to the doctor,
 * never advise), and only then interpreted as the answer to the current step.
 *
 * Failure handling: silence / unclear answers share one 3-strike counter per
 * question; no_answer / declined → retry later, twice in a day → missed;
 * hang-up → partial "incomplete" report.
 *
 * A Turn is { step, clipId, textKn, textEn, expect, done, say:[{clipId,textKn,textEn}] }.
 * `say` is the ordered list of lines to speak; the last line is the question
 * (unless expect === 'none'). `done:true` → hang up after speaking.
 */
const crypto = require('crypto');
const nlu = require('./nlu');
const { buildReport, istDate } = require('./report');
const KN = require('../locales/kn.json');
const EN = require('../locales/en.json');

const MED_SLOTS = ['morning', 'afternoon', 'night'];
const YESNO_STEPS = new Set(['med_morning', 'med_afternoon', 'med_night', 'food']);
const MAX_STRIKES = 3;
const LOW_CONFIDENCE = 0.45;
const MAX_STORED_CALLS = 300;

class EngineError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

function newId(prefix) { return `${prefix}_${crypto.randomBytes(6).toString('hex')}`; }

/** Kannada lines are written for a son; switch the few child words for a daughter. */
function forDaughter(textKn) {
  return textKn.replace(/ಮಗನ/g, 'ಮಗಳ');
}

class CallEngine {
  /**
   * @param {object} opts
   * @param {import('../db').Store} opts.store   JSON store (store.data, store.save())
   * @param {object|null} [opts.llm]  { enabled():bool, extractWellbeing(text, ctx) → Promise<obj|null> }
   * @param {() => Date} [opts.now]  clock (injectable for seeding/tests)
   */
  constructor({ store, llm = null, now = () => new Date() }) {
    this.store = store;
    this.llm = llm;
    this.now = now;
  }

  get db() { return this.store.data; }

  /* ---------------------------------------------------------------- */
  /* Public API                                                       */
  /* ---------------------------------------------------------------- */

  /** Start a call: returns { callId, turn } (greeting + first question). */
  startCall(parentId) {
    const parent = this.db.parents.find((p) => p.id === parentId);
    if (!parent) throw new EngineError(404, 'not_found', 'Parent not found');

    const meds = (parent.medicines || []).map((m) => ({ id: m.id, name: m.name, slot: m.slot, taken: null }));
    const queue = MED_SLOTS.filter((s) => meds.some((m) => m.slot === s)).map((s) => `med_${s}`);
    queue.push('food', 'wellbeing', 'message_child');

    const call = {
      id: newId('c'),
      parentId,
      startedAt: this.now().toISOString(),
      endedAt: null,
      status: 'active',          // active | done
      outcome: null,             // completed | urgent | incomplete | missed | no_answer
      endedReason: null,         // hangup | no_response | redflag | no_answer | null
      step: null,
      queue,
      strikes: 0,                // per-question strike counter (silence + unclear)
      flags: {},                 // per-step one-shot flags (e.g. medical question already deflected)
      data: {
        medicines: meds, ate: null, mood: null, concerns: [], redFlags: [],
        messageForChild: null, wellbeingNote: null,
      },
      transcript: [],
      usedLLM: false,
      reportId: null,
      alertIds: [],
      lastTurn: null,
    };
    this.db.calls[call.id] = call;
    this._pruneCalls();

    const turn = this._askNext(call, ['greeting']);
    this._save();
    return { callId: call.id, turn };
  }

  getCall(callId) {
    const call = this.db.calls[callId];
    if (!call) throw new EngineError(404, 'not_found', 'Call not found');
    return call;
  }

  /**
   * Handle one parent answer or client event.
   * @param {string} callId
   * @param {{transcript?:string, confidence?:number|null, event?:string}} input
   * @returns {Promise<{turn, understood, alert, report}>}
   */
  async answer(callId, input = {}) {
    const call = this.getCall(callId);
    if (call.status === 'done') throw new EngineError(409, 'call_finished', 'This call has already ended');

    const ctx = { alerts: [], understood: {} };
    const event = input.event || null;
    const text = typeof input.transcript === 'string' ? input.transcript.trim() : '';
    const confidence = typeof input.confidence === 'number' && isFinite(input.confidence) ? input.confidence : null;

    let turn;
    if (event === 'continue') {
      turn = call.lastTurn;
    } else if (event === 'hangup') {
      turn = this._hangup(call, ctx);
    } else if (event === 'no_answer' || event === 'declined') {
      turn = this._noAnswer(call, ctx, event);
    } else if (event === 'silence' || (!event && nlu.isEmpty(text))) {
      ctx.understood = { event: 'silence' };
      turn = this._strike(call, ctx, 'silence');
    } else if (event) {
      throw new EngineError(400, 'bad_event', `Unknown event "${event}"`);
    } else {
      this._log(call, 'parent', text, confidence);
      turn = await this._handleUtterance(call, ctx, text, confidence);
    }

    this._save();
    const report = call.reportId ? this.db.reports.find((r) => r.id === call.reportId) || null : null;
    const alert = ctx.alerts.find((a) => a.level === 'urgent') || ctx.alerts[0] || null;
    return { turn, understood: ctx.understood, alert, report: turn.done ? report : null };
  }

  /* ---------------------------------------------------------------- */
  /* Utterance handling                                               */
  /* ---------------------------------------------------------------- */

  async _handleUtterance(call, ctx, text, confidence) {
    const step = call.step;
    const lowConf = confidence !== null && confidence < LOW_CONFIDENCE;
    const u = ctx.understood;
    u.step = step;
    u.confidence = confidence;

    // 1. RED FLAGS — on every utterance, at any step.
    const redFlags = nlu.detectRedFlags(text);
    if (redFlags.length) return this._redFlag(call, ctx, redFlags, text);

    // 2. Medical question → deflect, record, continue.
    const prefix = [];
    if (nlu.detectMedicalQuestion(text)) {
      u.medicalQuestion = true;
      this._addConcern(call, { key: `mq_${call.data.concerns.length}`, kind: 'medical_question', text: `Asked: "${text}"`, since: null });
      prefix.push('medical_question');
    }

    // 3. Non-urgent concerns can come up at any step ("ತಗೊಂಡೆ, ಆದ್ರೆ ಮಂಡಿ ನೋವು").
    const concerns = nlu.detectConcerns(text);
    const duration = nlu.extractDuration(text);
    if (concerns.length && step !== 'followup_since') {
      for (const c of concerns) this._addConcern(call, { ...c, since: duration });
      u.concerns = concerns.map((c) => c.text);
      if (duration) u.duration = duration;
    }

    // 4. The answer to the current question.
    if (YESNO_STEPS.has(step)) {
      const yn = nlu.parseYesNo(text, { topic: step === 'food' ? 'food' : 'med' });
      u.yesNo = yn;
      if (yn.value === null) {
        if (prefix.length && !call.flags[`mq_${step}`]) {
          call.flags[`mq_${step}`] = true;
          return this._ask(call, step, prefix); // deflected; ask the same question again (not a strike)
        }
        return this._strike(call, ctx, 'unclear', prefix);
      }
      if (step === 'food') {
        call.data.ate = yn.value;
      } else {
        const slot = step.replace('med_', '');
        for (const m of call.data.medicines) if (m.slot === slot) m.taken = yn.value;
        if (!yn.value) prefix.push('med_remind');
      }
      return this._askNext(call, prefix);
    }

    if (step === 'wellbeing') return this._wellbeing(call, ctx, text, lowConf, prefix, concerns);

    if (step === 'followup_since') {
      u.duration = duration;
      if (!duration && lowConf) return this._strike(call, ctx, 'unclear', prefix);
      for (const c of call.data.concerns) {
        if (c.kind !== 'medical_question' && !c.since) c.since = duration || null;
      }
      return this._askNext(call, [...prefix, 'concern_noted']);
    }

    if (step === 'message_child') {
      if (nlu.isNothingToSay(text)) {
        u.messageForChild = null;
        return this._askNext(call, prefix);
      }
      // A bare "ಹೌದು" (yes, I want to say something) → invite them to say it, once.
      const yn = nlu.parseYesNo(text);
      const short = nlu.normalize(text).split(' ').length <= 2;
      if (yn.value === true && short && !call.flags.messageAsked) {
        call.flags.messageAsked = true;
        return this._ask(call, 'message_child', [...prefix, 'message_child_ask'], { skipQuestion: true });
      }
      if (yn.value === false && short) return this._askNext(call, prefix);
      if (lowConf) return this._strike(call, ctx, 'unclear', prefix);
      call.data.messageForChild = text;
      u.messageForChild = text;
      return this._askNext(call, prefix);
    }

    // Shouldn't happen (no active question) — just close politely.
    return this._finish(call, ctx, [...prefix, 'closing'], { outcome: 'completed' });
  }

  /** The open "how are you?" answer: mood + concerns (+ optional LLM enrichment). */
  async _wellbeing(call, ctx, text, lowConf, prefix, ruleConcerns) {
    const u = ctx.understood;
    let mood = nlu.detectMood(text);
    const yn = nlu.parseYesNo(text);
    let extracted = ruleConcerns.length > 0 || mood !== null;

    // Optional LLM enrichment: never blocks for more than the provider timeout, never throws.
    if (this.llm && this.llm.enabled()) {
      const parent = this._parent(call);
      const res = await this.llm.extractWellbeing(text, { relation: parent && parent.relation });
      if (res) {
        call.usedLLM = true;
        u.llm = res;
        if (res.redFlags.length) {
          return this._redFlag(call, ctx, res.redFlags.map((r) => ({ kind: r.kind || 'other', text: r.text })), text);
        }
        for (const c of res.concerns) {
          const dup = call.data.concerns.some((x) => (x.kind === c.kind && c.kind !== 'other') || x.text.toLowerCase() === c.text.toLowerCase());
          if (!dup) {
            this._addConcern(call, { key: `llm_${c.kind}_${c.text}`, kind: c.kind, text: c.text, since: c.since || null });
            extracted = true;
          }
        }
        if (res.mood && (!mood || res.mood === 'low')) { mood = res.mood; extracted = true; }
        if (res.medicalQuestion && !prefix.includes('medical_question')) {
          this._addConcern(call, { key: `mq_${call.data.concerns.length}`, kind: 'medical_question', text: `Asked: "${text}"`, since: null });
          prefix.push('medical_question');
        }
      }
    }

    if (!extracted) {
      if (nlu.isNothingToSay(text) || yn.value === false) {
        mood = 'good'; // "ಇಲ್ಲ" / "ಏನಿಲ್ಲ" to "any trouble?" = no trouble
      } else if (prefix.includes('medical_question') && !call.flags.mq_wellbeing) {
        call.flags.mq_wellbeing = true;
        return this._ask(call, 'wellbeing', prefix);
      } else if (yn.value === true) {
        // "ಹೌದು" to "any trouble?" — something is wrong but unspecified
        this._addConcern(call, { key: 'unspecified', kind: 'other', text: 'Said there is some trouble (not specific)', since: null });
      } else if (lowConf) {
        return this._strike(call, ctx, 'unclear', prefix);
      } else if (!prefix.includes('medical_question')) {
        // Understood words but nothing we recognise — keep it verbatim for the family.
        call.data.wellbeingNote = text;
        u.note = text;
      }
    }

    if (mood === 'low' && !call.data.concerns.some((c) => c.kind === 'mood')) {
      this._addConcern(call, { key: 'mood_low', kind: 'mood', text: 'Feeling low', since: null });
    }
    call.data.mood = mood;
    u.mood = mood;

    const health = call.data.concerns.filter((c) => c.kind !== 'medical_question');
    if (health.length) {
      if (health.some((c) => !c.since)) {
        call.queue.unshift('followup_since');
        return this._askNext(call, prefix);
      }
      return this._askNext(call, [...prefix, 'concern_noted']);
    }
    if (call.data.wellbeingNote) return this._askNext(call, [...prefix, 'ack']);
    if (prefix.includes('medical_question')) return this._askNext(call, prefix);
    return this._askNext(call, [...prefix, 'glad']);
  }

  /* ---------------------------------------------------------------- */
  /* Red flag, strikes, hang-up, no answer                            */
  /* ---------------------------------------------------------------- */

  _redFlag(call, ctx, redFlags, text) {
    const parent = this._parent(call);
    const rel = (parent && parent.relation) || 'Amma';
    for (const rf of redFlags) {
      if (!call.data.redFlags.some((x) => x.kind === rf.kind)) call.data.redFlags.push({ kind: rf.kind, text: rf.text, said: text });
    }
    ctx.understood.redFlags = redFlags.map((r) => r.text);
    // URGENT alert is created right now, before the call ends.
    const labels = redFlags.map((r) => r.text.toLowerCase()).join(', ');
    this._alert(call, ctx, 'urgent', `URGENT: ${rel} mentioned ${labels}`,
      `During today's check-in call ${rel} said: "${text}". Please call ${rel} right away. If it's serious, call 108.`);
    return this._finish(call, ctx, ['redflag', 'closing'], { outcome: 'urgent', endedReason: 'redflag' });
  }

  /** Silence or an unclear answer. 1st → gentle re-ask, 2nd → simplify, 3rd → end call. */
  _strike(call, ctx, kind, prefix = []) {
    call.strikes += 1;
    ctx.understood.strike = call.strikes;
    ctx.understood.reason = kind;
    if (call.strikes >= MAX_STRIKES) {
      const rel = this._rel(call);
      this._alert(call, ctx, 'warning', `${rel} stopped responding during the call`,
        `Nenapu asked "${(KN[call.step] || {}).textEn || call.step}" three times without a clear answer. Maybe give ${rel} a call.`);
      return this._finish(call, ctx, [...prefix, 'no_response_end'], { outcome: 'incomplete', endedReason: 'no_response' });
    }
    const yesno = YESNO_STEPS.has(call.step);
    let clip;
    if (call.strikes === 2 && yesno) clip = 'yesno_simplify';
    else clip = kind === 'silence' ? 'silence_1' : 'repeat_louder';
    return this._ask(call, call.step, [...prefix, clip], { showButtons: call.strikes >= 2 && yesno });
  }

  _hangup(call, ctx) {
    ctx.understood = { event: 'hangup' };
    const rel = this._rel(call);
    const missed = call.data.medicines.filter((m) => m.taken === false);
    // Red flags already raised their urgent alert; only missed meds need a new one.
    if (!call.data.redFlags.length && missed.length) {
      const slots = [...new Set(missed.map((m) => m.slot))].join(' & ');
      this._alert(call, ctx, 'warning', `${rel} hung up midway — missed ${slots} tablets`,
        `The call ended early. Before that, ${rel} said the ${slots} tablets were not taken.`);
    }
    return this._finish(call, ctx, [], { outcome: 'incomplete', endedReason: 'hangup' });
  }

  _noAnswer(call, ctx, event) {
    // Only meaningful before the parent has spoken; afterwards it's a hang-up.
    if (call.transcript.some((t) => t.speaker === 'parent')) return this._hangup(call, ctx);
    ctx.understood = { event };
    const today = istDate(this.now());
    const earlier = Object.values(this.db.calls).filter((c) => c.id !== call.id && c.parentId === call.parentId
      && c.outcome === 'no_answer' && istDate(c.startedAt) === today);
    if (earlier.length >= 1) {
      const rel = this._rel(call);
      this._alert(call, ctx, 'warning', `${rel} didn't pick up twice today`,
        `Nenapu called ${rel} twice today and there was no answer. Please check on ${rel}.`);
      return this._finish(call, ctx, [], { outcome: 'missed', endedReason: event, turnStep: 'missed' });
    }
    // First miss: no report yet, try again later.
    call.retryAt = new Date(this.now().getTime() + 15 * 60 * 1000).toISOString();
    return this._finish(call, ctx, ['retry_later'], { outcome: 'no_answer', endedReason: event, noReport: true });
  }

  /* ---------------------------------------------------------------- */
  /* Turn building                                                    */
  /* ---------------------------------------------------------------- */

  /** Move to the next question in the queue, or close the call if none left. */
  _askNext(call, prefix = []) {
    const next = call.queue.shift();
    if (!next) return this._finish(call, null, [...prefix, 'closing'], { outcome: 'completed' });
    call.strikes = 0;
    return this._ask(call, next, prefix);
  }

  /** Ask `step` (prefix lines first). */
  _ask(call, step, prefix = [], opts = {}) {
    call.step = step;
    const ids = opts.skipQuestion ? prefix : [...prefix, step];
    const turn = this._turn(call, step, ids, YESNO_STEPS.has(step) ? 'yesno' : 'open', false);
    if (opts.showButtons) turn.showButtons = true;
    return turn;
  }

  _finish(call, ctx, sayIds, { outcome, endedReason = null, noReport = false, turnStep = null }) {
    call.status = 'done';
    call.outcome = outcome;
    call.endedReason = call.endedReason || endedReason;
    call.endedAt = this.now().toISOString();
    call.queue = [];
    const turn = this._turn(call, turnStep || sayIds[sayIds.length - 1] || 'hangup', sayIds, 'none', true);

    if (!noReport) {
      const parent = this._parent(call) || { id: call.parentId, relation: 'Amma', name: '' };
      const failure = outcome === 'missed' ? 'missed' : outcome === 'incomplete' ? 'incomplete' : null;
      const report = buildReport({ call, parent, id: newId('r'), now: this.now(), failure });
      this.db.reports.push(report);
      call.reportId = report.id;
      for (const a of this.db.alerts) if (a.callId === call.id && !a.reportId) a.reportId = report.id;
    }
    return turn;
  }

  _turn(call, step, ids, expect, done) {
    const say = ids.map((id) => this._line(call, id));
    for (const l of say) this._log(call, 'nenapu', l.textKn, null, l.clipId);
    const last = say[say.length - 1] || { clipId: null, textKn: '', textEn: '' };
    const turn = { step, clipId: last.clipId, textKn: last.textKn, textEn: last.textEn, expect, done, say };
    call.lastTurn = turn;
    return turn;
  }

  /** One spoken line, personalised: Kannada for son/daughter, English caption with the child's name. */
  _line(call, clipId) {
    const kn = KN[clipId];
    if (!kn) throw new Error(`Unknown clip id ${clipId}`);
    const parent = this._parent(call) || {};
    const daughter = parent.childRelation === 'daughter';
    const child = parent.childName || (daughter ? 'your daughter' : 'your son');
    const textEn = (EN[clipId] || kn.textEn).replace(/\{child\}/g, child).replace(/\{parent\}/g, parent.relation || '');
    let textKn = daughter ? forDaughter(kn.textKn) : kn.textKn;
    if (parent.language === 'en') textKn = textEn;
    return { clipId, textKn, textEn };
  }

  /* ---------------------------------------------------------------- */
  /* Helpers                                                          */
  /* ---------------------------------------------------------------- */

  _addConcern(call, c) {
    const list = call.data.concerns;
    const existing = list.find((x) => x.key === c.key);
    if (existing) { if (!existing.since && c.since) existing.since = c.since; return; }
    list.push({ key: c.key, kind: c.kind, text: c.text, since: c.since || null });
  }

  _alert(call, ctx, level, title, detail) {
    const alert = {
      id: newId('a'), parentId: call.parentId, reportId: null, callId: call.id,
      level, title, detail, createdAt: this.now().toISOString(), acked: false,
    };
    this.db.alerts.push(alert);
    call.alertIds.push(alert.id);
    if (ctx) ctx.alerts.push(alert);
    this._save(); // persist urgent alerts immediately
    return alert;
  }

  _log(call, speaker, text, confidence = null, clipId = null) {
    const entry = { speaker, text, at: this.now().toISOString() };
    if (clipId) entry.clipId = clipId;
    if (confidence !== null && confidence !== undefined) entry.confidence = confidence;
    call.transcript.push(entry);
  }

  _parent(call) { return this.db.parents.find((p) => p.id === call.parentId) || null; }
  _rel(call) { const p = this._parent(call); return (p && p.relation) || 'Amma'; }

  _pruneCalls() {
    const ids = Object.keys(this.db.calls);
    if (ids.length <= MAX_STORED_CALLS) return;
    ids.sort((a, b) => this.db.calls[a].startedAt.localeCompare(this.db.calls[b].startedAt));
    for (const id of ids.slice(0, ids.length - MAX_STORED_CALLS)) delete this.db.calls[id];
  }

  _save() { this.store.save(); }
}

module.exports = { CallEngine, EngineError, newId };
