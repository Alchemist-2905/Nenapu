'use strict';
const { getKey } = require('./keys');
/**
 * Optional Sarvam AI speech (Indian-language TTS + STT). Only used when
 * SARVAM_API_KEY is set; otherwise every call throws KeyNotSetError and the
 * browser falls back to recorded clips / speechSynthesis / Web Speech API.
 */

class KeyNotSetError extends Error {
  constructor(message = 'SARVAM_API_KEY not set') { super(message); this.code = 'key_not_set'; this.status = 501; }
}

const BASE = process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai';
const TIMEOUT_MS = 15000;

function enabled() { return !!getKey('SARVAM_API_KEY'); }
function requireKey() { if (!enabled()) throw new KeyNotSetError(); }
function langCode(lang) { return !lang || lang === 'kn' ? 'kn-IN' : lang === 'en' ? 'en-IN' : lang; }

async function withTimeout(fn) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try { return await fn(controller.signal); } finally { clearTimeout(timer); }
}

/** Text → { audio: Buffer, contentType } */
async function tts(text, lang = 'kn') {
  requireKey();
  const body = { text: String(text).slice(0, 2500), language_code: langCode(lang) };
  if (process.env.SARVAM_TTS_MODEL) body.model = process.env.SARVAM_TTS_MODEL;
  if (process.env.SARVAM_TTS_SPEAKER) body.speaker = process.env.SARVAM_TTS_SPEAKER;
  return withTimeout(async (signal) => {
    const res = await fetch(`${BASE}/text-to-speech`, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'api-subscription-key': getKey('SARVAM_API_KEY') },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Sarvam TTS ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = await res.json();
    const b64 = json.audios && json.audios[0];
    if (!b64) throw new Error('Sarvam TTS returned no audio');
    return { audio: Buffer.from(b64, 'base64'), contentType: 'audio/wav' };
  });
}

/** Audio Buffer → { transcript, confidence } */
async function stt(audio, contentType = 'audio/webm', lang = 'kn') {
  requireKey();
  return withTimeout(async (signal) => {
    const form = new FormData();
    const ext = (contentType.split('/')[1] || 'webm').split(';')[0];
    form.append('file', new Blob([audio], { type: contentType }), `speech.${ext}`);
    form.append('language_code', langCode(lang));
    if (process.env.SARVAM_STT_MODEL) form.append('model', process.env.SARVAM_STT_MODEL);
    const res = await fetch(`${BASE}/speech-to-text`, {
      method: 'POST', signal,
      headers: { 'api-subscription-key': getKey('SARVAM_API_KEY') },
      body: form,
    });
    if (!res.ok) throw new Error(`Sarvam STT ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = await res.json();
    // Sarvam does not return a confidence score; report a neutral-high value.
    return { transcript: json.transcript || '', confidence: json.transcript ? 0.8 : 0 };
  });
}

module.exports = { enabled, tts, stt, KeyNotSetError };
