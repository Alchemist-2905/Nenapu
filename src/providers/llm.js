'use strict';
const { getKey } = require('./keys');
/**
 * Optional LLM enrichment for the open "how are you?" answer.
 *
 *   ANTHROPIC_API_KEY → Anthropic Messages API (model: LLM_MODEL, default claude-sonnet-4-5)
 *   OPENAI_API_KEY    → OpenAI Chat Completions (model: OPENAI_MODEL, default gpt-4o-mini)
 *   neither           → disabled; the rule engine does everything.
 *
 * extractWellbeing() NEVER throws and never waits longer than LLM_TIMEOUT_MS
 * (default 6000): on any error/timeout/invalid JSON it returns null and the
 * call carries on with the rules.
 */

const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS) || 6000;
const KINDS = new Set(['pain', 'sleep', 'mood', 'other']);
const MOODS = new Set(['good', 'okay', 'low']);

function mode() {
  if (getKey('ANTHROPIC_API_KEY')) return 'anthropic';
  if (getKey('OPENAI_API_KEY')) return 'openai';
  return 'rules';
}

const SYSTEM = `You help "Nenapu", a daily phone check-in for elderly parents in Karnataka, India.
You receive ONE answer the parent gave to "How are you today? Any trouble?". It may be Kannada script,
romanised Kannada, English, Hindi, or a regional dialect, and may contain speech-recognition errors.
Extract facts ONLY — never give advice. Reply with STRICT JSON and nothing else:
{"mood":"good"|"okay"|"low"|null,
 "concerns":[{"text":"short English label, e.g. Knee pain","kind":"pain"|"sleep"|"mood"|"other","since":"e.g. 3 days | since yesterday | null"}],
 "redFlags":[{"text":"short English label","kind":"chest_pain"|"breathing"|"fall"|"fainting"|"dizziness"|"bleeding"|"stroke"|"sugar"|"cannot_get_up"|"other"}],
 "medicalQuestion":true|false}
redFlags = emergencies only (chest pain, breathlessness, a fall, fainting, severe dizziness, heavy bleeding,
stroke signs, severe low-sugar symptoms, cannot get up). Negated symptoms ("no chest pain") are NOT present.
"No problem" / "ಏನೂ ತೊಂದರೆ ಇಲ್ಲ" means mood good with no concerns.`;

/** Validate and clean the model's JSON. Returns null if the shape is wrong. */
function validate(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const mood = MOODS.has(obj.mood) ? obj.mood : null;
  if (!Array.isArray(obj.concerns) || !Array.isArray(obj.redFlags)) return null;
  const concerns = obj.concerns
    .filter((c) => c && typeof c.text === 'string' && c.text.trim())
    .slice(0, 6)
    .map((c) => ({
      text: c.text.trim().slice(0, 80),
      kind: KINDS.has(c.kind) ? c.kind : 'other',
      since: typeof c.since === 'string' && c.since.trim() && c.since !== 'null' ? c.since.trim().slice(0, 40) : null,
    }));
  const redFlags = obj.redFlags
    .filter((r) => r && typeof r.text === 'string' && r.text.trim())
    .slice(0, 5)
    .map((r) => ({ text: r.text.trim().slice(0, 80), kind: typeof r.kind === 'string' ? r.kind : 'other' }));
  return { mood, concerns, redFlags, medicalQuestion: obj.medicalQuestion === true };
}

/** Pull the first {...} block out of a model reply (tolerates ```json fences). */
function parseJson(text) {
  if (typeof text !== 'string') return null;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
}

async function callAnthropic(userText, signal) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      'x-api-key': getKey('ANTHROPIC_API_KEY'),
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.LLM_MODEL || 'claude-sonnet-4-5',
      max_tokens: 400,
      system: SYSTEM,
      messages: [{ role: 'user', content: userText }],
    }),
  });
  if (!res.ok) throw new Error(`anthropic ${res.status}`);
  const body = await res.json();
  const text = (body.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  return parseJson(text);
}

async function callOpenAI(userText, signal) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${getKey('OPENAI_API_KEY')}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      temperature: 0,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: userText }],
    }),
  });
  if (!res.ok) throw new Error(`openai ${res.status}`);
  const body = await res.json();
  return parseJson(body.choices && body.choices[0] && body.choices[0].message && body.choices[0].message.content);
}

/**
 * @param {string} text  the parent's answer
 * @param {{relation?: string}} [ctx]
 * @returns {Promise<null|{mood, concerns, redFlags, medicalQuestion}>}
 */
async function extractWellbeing(text, ctx = {}) {
  const m = mode();
  if (m === 'rules' || !text) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const userText = `Parent (${ctx.relation || 'Amma'}) said: """${String(text).slice(0, 1000)}"""`;
    const raw = m === 'anthropic' ? await callAnthropic(userText, controller.signal) : await callOpenAI(userText, controller.signal);
    return validate(raw);
  } catch (err) {
    console.warn(`[llm] ${m} failed, using rules: ${err.name === 'AbortError' ? 'timeout' : err.message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { mode, enabled: () => mode() !== 'rules', extractWellbeing, validate, parseJson };
