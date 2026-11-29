'use strict';
/**
 * Builds the per-call Report the family sees (dashboard card + WhatsApp text).
 * Pure: everything it needs is passed in.
 */

const TZ = 'Asia/Kolkata';
const SLOT_ORDER = ['morning', 'afternoon', 'night'];

// Genitive forms for the Kannada greeting line ("Amma's news today")
const RELATION_KN_OF = { Amma: 'ಅಮ್ಮನ', Appa: 'ಅಪ್ಪನ', Ajji: 'ಅಜ್ಜಿಯ', Ajja: 'ಅಜ್ಜನ' };

/** "2026-11-29" in India time — used to group calls by day. */
function istDate(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
}

/** "Sat 29 Nov" in India time. */
function istShortDate(d) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })
      .formatToParts(new Date(d)).map((p) => [p.type, p.value]),
  );
  return `${parts.weekday} ${parts.day} ${parts.month}`;
}

/** "8:32 am" in India time. */
function istTime(d) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d)).toLowerCase();
}

/**
 * Status rules (spec): urgent if any red flag; else incomplete/missed from the
 * failure handling; else concern if any medicine not taken, any concern, or mood low; else ok.
 */
function computeStatus(data, failure) {
  if (data.redFlags && data.redFlags.length) return 'urgent';
  if (failure === 'missed' || failure === 'incomplete') return failure;
  const missedMed = (data.medicines || []).some((m) => m.taken === false);
  if (missedMed || (data.concerns && data.concerns.length) || data.mood === 'low') return 'concern';
  return 'ok';
}

/** "3 days" → "for 3 days"; "since yesterday" stays as is. */
function sincePhrase(since) {
  if (!since) return '';
  if (/^(since|many|a long)/.test(since)) return ` ${since}`;
  return ` for ${since}`;
}

function capital(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

/** Group medicines by slot → [{slot, names[], taken: true|false|null}] */
function medsBySlot(medicines) {
  const out = [];
  for (const slot of SLOT_ORDER) {
    const meds = (medicines || []).filter((m) => m.slot === slot);
    if (!meds.length) continue;
    const vals = meds.map((m) => m.taken);
    const taken = vals.every((v) => v === true) ? true : vals.some((v) => v === false) ? false : null;
    out.push({ slot, names: meds.map((m) => m.name), taken });
  }
  return out;
}

function buildSummaryEn(r, ctx) {
  const parts = [];
  const rel = ctx.relation;
  if (r.status === 'missed') parts.push(`${rel} didn't pick up (2 tries) ⚠️`);
  if (r.status === 'incomplete' || (r.status === 'urgent' && ctx.endedReason === 'hangup')) {
    parts.push(ctx.endedReason === 'hangup' ? 'Call cut midway ⚠️' : 'Stopped responding during the call ⚠️');
  }
  for (const rf of r.redFlags) parts.push(`🚨 Said: ${rf.text.toLowerCase()}`);
  for (const g of medsBySlot(r.medicines)) {
    const n = g.names.length > 1 ? 'tablets' : 'tablet';
    if (g.taken === true) parts.push(`Took ${g.slot} ${n} ✅`);
    else if (g.taken === false) parts.push(`Missed ${g.slot} ${n} ❌`);
  }
  if (r.ate === true) parts.push('Ate ✅');
  else if (r.ate === false) parts.push("Hadn't eaten ❌");
  if (r.mood === 'good') parts.push('Feeling good ✅');
  else if (r.mood === 'okay') parts.push('Feeling okay');
  else if (r.mood === 'low') parts.push('Feeling low ⚠️');
  for (const c of r.concerns) {
    if (c.kind === 'medical_question') parts.push('Asked a medicine question — told to ask the doctor ⚠️');
    else parts.push(`${capital(c.text)}${sincePhrase(c.since)} ⚠️`);
  }
  if (r.messageForChild) parts.push('Left you a message 💬');
  if (!parts.length) parts.push('No answers recorded');
  return parts.join(' · ');
}

function buildWhatsappText(r, ctx) {
  const { parent, relation } = ctx;
  const relKnOf = RELATION_KN_OF[relation] || relation;
  const who = parent.name && parent.name !== relation ? `${relation} (${parent.name})` : relation;
  const lines = [];
  lines.push(`*Nenapu daily update for ${who}* — ${istShortDate(r.date)}, ${istTime(r.date)}`);
  lines.push(`ನಮಸ್ಕಾರ${parent.childName ? ' ' + parent.childName : ''}! 🙏 ${relKnOf} ಇವತ್ತಿನ ವಿಚಾರ:`);
  lines.push('');
  const statusLine = {
    ok: '✅ All well today.',
    concern: '⚠️ A few things to look at.',
    urgent: `🚨 URGENT — please call ${relation} now.`,
    incomplete: ctx.endedReason === 'hangup' ? '⚠️ The call got cut midway.' : `⚠️ ${relation} stopped responding during the call.`,
    missed: `⚠️ ${relation} didn't pick up today (tried twice).`,
  }[r.status];
  lines.push(statusLine);
  for (const rf of r.redFlags) lines.push(`🚨 ${rf.text}${rf.said ? ` — said: "${rf.said}"` : ''}`);
  for (const g of medsBySlot(r.medicines)) {
    const mark = g.taken === true ? '✅ taken' : g.taken === false ? '❌ NOT taken' : '– not asked';
    lines.push(`💊 ${capital(g.slot)} — ${g.names.join(', ')}: ${mark}`);
  }
  if (r.ate !== null) lines.push(`🍚 Food: ${r.ate ? '✅ ate' : "❌ hadn't eaten yet"}`);
  if (r.mood) lines.push(`🙂 Mood: ${r.mood}`);
  for (const c of r.concerns) {
    if (c.kind === 'medical_question') lines.push(`❓ Asked: ${c.text.replace(/^Asked:\s*/, '')} (told to check with the doctor)`);
    else lines.push(`⚠️ ${capital(c.text)}${sincePhrase(c.since)}`);
  }
  if (r.wellbeingNote) lines.push(`📝 ${relation} said: "${r.wellbeingNote}"`);
  if (r.messageForChild) lines.push(`💬 Message from ${relation}: "${r.messageForChild}"`);
  lines.push('');
  lines.push('— Nenapu (ನೆನಪು)');
  return lines.join('\n');
}

/**
 * @param {object} p
 * @param {object} p.call     engine call record
 * @param {object} p.parent   Parent
 * @param {string} p.id       report id
 * @param {Date}   p.now
 * @param {'missed'|'incomplete'|null} p.failure
 */
function buildReport({ call, parent, id, now, failure = null }) {
  const d = call.data;
  const relation = parent.relation || 'Amma';
  const report = {
    id,
    parentId: parent.id,
    callId: call.id,
    date: new Date(now).toISOString(),
    dateLocal: istDate(now),
    status: computeStatus(d, failure),
    medicines: d.medicines.map((m) => ({ name: m.name, slot: m.slot, taken: m.taken })),
    ate: d.ate,
    mood: d.mood,
    concerns: d.concerns.map((c) => ({ text: c.text, kind: c.kind, since: c.since ?? null })),
    redFlags: d.redFlags.map((r) => ({ text: r.text, kind: r.kind, said: r.said || null })),
    messageForChild: d.messageForChild,
    wellbeingNote: d.wellbeingNote || null,
    transcript: call.transcript.slice(),
    endedReason: call.endedReason || null,
    summaryEn: '',
    whatsappText: '',
    usedLLM: !!call.usedLLM,
  };
  const ctx = { parent, relation, endedReason: call.endedReason };
  report.summaryEn = buildSummaryEn(report, ctx);
  report.whatsappText = buildWhatsappText(report, ctx);
  return report;
}

module.exports = { buildReport, computeStatus, istDate, istShortDate, istTime, medsBySlot };
