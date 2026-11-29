'use strict';
/**
 * Nenapu HTTP server.
 *
 * Starts with NO .env and NO keys: understanding falls back to the built-in rule
 * engine, voice to the browser, and key-only features answer 501 "key_not_set".
 * See SPEC.md "HTTP API" for the contract with the frontend in public/.
 */
const fs = require('fs');
const path = require('path');
const express = require('express');

const { openStore } = require('./db');
const { seed } = require('./seed');
const { CallEngine, EngineError, newId } = require('./engine/callEngine');
const llm = require('./providers/llm');
const sarvam = require('./providers/sarvam');
const telephony = require('./providers/telephony');
const KN = require('./locales/kn.json');
const { version } = require('../package.json');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const SLOTS = new Set(['morning', 'afternoon', 'night']);

function modes() {
  return {
    understanding: llm.mode(),
    tts: sarvam.enabled() ? 'sarvam' : 'none',
    stt: sarvam.enabled() ? 'sarvam' : 'browser',
    telephony: telephony.mode(),
  };
}

/** Small helper so route handlers can throw / return promises. */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function httpError(status, code, message) { return new EngineError(status, code, message); }

/** Validate + normalise a Parent from a request body (partial updates merge onto `existing`). */
function cleanParent(body, existing = null) {
  const b = body && typeof body === 'object' ? body : {};
  const str = (v, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
  const p = existing ? { ...existing } : {
    id: newId('p'), name: '', relation: 'Amma', childName: '', childRelation: 'son', town: '', phone: '',
    callTime: '08:30', language: 'kn', medicines: [], createdAt: new Date().toISOString(),
  };
  for (const k of ['name', 'relation', 'childName', 'town', 'phone']) if (str(b[k]) !== undefined) p[k] = str(b[k]);
  if (b.childRelation !== undefined) p.childRelation = b.childRelation === 'daughter' ? 'daughter' : 'son';
  if (b.language !== undefined) p.language = b.language === 'en' ? 'en' : 'kn';
  if (b.callTime !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.callTime))) throw httpError(400, 'invalid', 'callTime must be HH:MM (24h)');
    p.callTime = b.callTime;
  }
  if (b.medicines !== undefined) {
    if (!Array.isArray(b.medicines)) throw httpError(400, 'invalid', 'medicines must be an array');
    p.medicines = b.medicines.slice(0, 20).map((m) => {
      const name = str(m && m.name, 120);
      if (!name) throw httpError(400, 'invalid', 'Each medicine needs a name');
      if (!SLOTS.has(m.slot)) throw httpError(400, 'invalid', 'Medicine slot must be morning, afternoon or night');
      return { id: typeof m.id === 'string' && m.id ? m.id.slice(0, 40) : newId('m'), name, slot: m.slot };
    });
  }
  if (!p.name) throw httpError(400, 'invalid', 'name is required');
  if (!p.relation) p.relation = 'Amma';
  return p;
}

// Bundled default Kannada voice pack, shipped in the repo so a first-time
// visitor hears a real voice with no keys and no recording step.
const DEFAULT_CLIPS_DIR = path.join(__dirname, '..', 'public', 'default-clips');

/** A clip recorded in Voice Studio wins; otherwise fall back to the bundled default. */
function clipInfo(store, id) {
  const base = { id, textKn: KN[id].textKn, textEn: KN[id].textEn };
  const statOk = (f) => { try { const st = fs.statSync(f); return st.size > 0 ? st : null; } catch { return null; } };
  const custom = statOk(path.join(store.clipsDir, `${id}.webm`));
  if (custom) return { ...base, recorded: true, source: 'custom', url: `/clips/${id}.webm?v=${Math.round(custom.mtimeMs)}` };
  const def = statOk(path.join(DEFAULT_CLIPS_DIR, `${id}.webm`));
  if (def) return { ...base, recorded: true, source: 'default', url: `/default-clips/${id}.webm?v=${Math.round(def.mtimeMs)}` };
  return { ...base, recorded: false, source: null, url: null };
}

function requireClipId(id) {
  if (!Object.prototype.hasOwnProperty.call(KN, id)) throw httpError(404, 'not_found', `Unknown clip id "${id}"`);
  return id;
}

function createApp({ store, engine }) {
  const app = express();
  app.disable('x-powered-by');
  const json = express.json({ limit: '256kb' });
  const audio = express.raw({ type: ['audio/*', 'video/webm', 'application/octet-stream'], limit: '10mb' });

  /* ---------- health ---------- */
  app.get('/api/health', (req, res) => res.json({ ok: true, version, modes: modes() }));

  /* ---------- parents ---------- */
  app.get('/api/parents', (req, res) => res.json(store.data.parents));

  app.get('/api/parents/:id', (req, res) => {
    const p = store.data.parents.find((x) => x.id === req.params.id);
    if (!p) throw httpError(404, 'not_found', 'Parent not found');
    res.json(p);
  });

  app.post('/api/parents', json, (req, res) => {
    const p = cleanParent(req.body);
    store.data.parents.push(p);
    store.save();
    res.status(201).json(p);
  });

  app.put('/api/parents/:id', json, (req, res) => {
    const i = store.data.parents.findIndex((x) => x.id === req.params.id);
    if (i < 0) throw httpError(404, 'not_found', 'Parent not found');
    const p = cleanParent({ ...req.body, id: undefined }, store.data.parents[i]);
    store.data.parents[i] = p;
    store.save();
    res.json(p);
  });

  app.delete('/api/parents/:id', (req, res) => {
    const before = store.data.parents.length;
    store.data.parents = store.data.parents.filter((x) => x.id !== req.params.id);
    if (store.data.parents.length === before) throw httpError(404, 'not_found', 'Parent not found');
    store.save();
    res.json({ ok: true });
  });

  /* ---------- calls (the simulated phone call) ---------- */
  app.post('/api/calls', json, (req, res) => {
    const parentId = req.body && req.body.parentId;
    if (!parentId) throw httpError(400, 'invalid', 'parentId is required');
    res.status(201).json(engine.startCall(parentId));
  });

  app.post('/api/calls/:callId/answer', json, wrap(async (req, res) => {
    const b = req.body || {};
    if (b.transcript !== undefined && typeof b.transcript !== 'string') throw httpError(400, 'invalid', 'transcript must be a string');
    res.json(await engine.answer(req.params.callId, {
      transcript: b.transcript ? b.transcript.slice(0, 2000) : b.transcript,
      confidence: b.confidence,
      event: b.event,
    }));
  }));

  app.get('/api/calls/:callId', (req, res) => res.json(engine.getCall(req.params.callId)));

  /* ---------- reports & alerts ---------- */
  app.get('/api/reports', (req, res) => {
    const { parentId } = req.query;
    const limit = Math.max(1, Math.min(200, parseInt(req.query.limit, 10) || 50));
    const list = store.data.reports
      .filter((r) => !parentId || r.parentId === parentId)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
    res.json(list);
  });

  app.get('/api/reports/:id', (req, res) => {
    const r = store.data.reports.find((x) => x.id === req.params.id);
    if (!r) throw httpError(404, 'not_found', 'Report not found');
    res.json(r);
  });

  app.get('/api/alerts', (req, res) => {
    const unacked = req.query.unacked === '1' || req.query.unacked === 'true';
    const { parentId } = req.query;
    const list = store.data.alerts
      .filter((a) => (!unacked || !a.acked) && (!parentId || a.parentId === parentId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json(list);
  });

  app.post('/api/alerts/:id/ack', (req, res) => {
    const a = store.data.alerts.find((x) => x.id === req.params.id);
    if (!a) throw httpError(404, 'not_found', 'Alert not found');
    a.acked = true;
    a.ackedAt = new Date().toISOString();
    store.save();
    res.json(a);
  });

  /* ---------- Voice Studio clips ---------- */
  app.get('/api/clips', (req, res) => res.json(Object.keys(KN).map((id) => clipInfo(store, id))));

  app.post('/api/clips/:id', audio, (req, res) => {
    const id = requireClipId(req.params.id);
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw httpError(400, 'invalid', 'Send the recording as the raw request body with Content-Type audio/webm (or audio/*)');
    }
    const file = path.join(store.clipsDir, `${id}.webm`);
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, req.body);
    fs.renameSync(tmp, file);
    res.status(201).json(clipInfo(store, id));
  });

  app.delete('/api/clips/:id', (req, res) => {
    const id = requireClipId(req.params.id);
    fs.rmSync(path.join(store.clipsDir, `${id}.webm`), { force: true });
    res.json(clipInfo(store, id));
  });

  app.use('/clips', express.static(store.clipsDir, {
    index: false,
    setHeaders: (res) => { res.setHeader('Content-Type', 'audio/webm'); res.setHeader('Cache-Control', 'no-cache'); },
  }));

  /* ---------- optional providers ---------- */
  app.post('/api/tts', json, wrap(async (req, res) => {
    if (!sarvam.enabled()) return res.status(501).json({ error: 'key_not_set', message: 'SARVAM_API_KEY not set' });
    const { text, lang } = req.body || {};
    if (!text || typeof text !== 'string') throw httpError(400, 'invalid', 'text is required');
    try {
      const out = await sarvam.tts(text, lang);
      res.setHeader('Content-Type', out.contentType);
      res.send(out.audio);
    } catch (err) {
      console.warn(`[tts] ${err.message}`);
      res.status(502).json({ error: 'tts_failed', message: 'Sarvam TTS failed — the browser will fall back to its own voice' });
    }
  }));

  app.post('/api/stt', (req, res, next) => {
    // Check the key before reading a 10MB body we can't use.
    if (!sarvam.enabled()) return res.status(501).json({ error: 'key_not_set', message: 'SARVAM_API_KEY not set' });
    next();
  }, audio, wrap(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw httpError(400, 'invalid', 'Send audio as the raw request body');
    try {
      res.json(await sarvam.stt(req.body, req.get('content-type') || 'audio/webm', req.query.lang));
    } catch (err) {
      console.warn(`[stt] ${err.message}`);
      res.status(502).json({ error: 'stt_failed', message: 'Sarvam STT failed — use the browser voice or buttons' });
    }
  }));

  app.post('/api/telephony/call', json, (req, res) => {
    const parent = store.data.parents.find((p) => p.id === (req.body && req.body.parentId)) || null;
    const out = telephony.placeCall(parent);
    res.status(out.status).json(out.body);
  });

  /* ---------- demo ---------- */
  app.post('/api/demo/reset', wrap(async (req, res) => {
    await seed(store);
    res.json({ ok: true, parents: store.data.parents.length, reports: store.data.reports.length });
  }));

  /* ---------- 404 + errors for the API ---------- */
  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', message: `No route ${req.method} ${req.originalUrl}` }));

  /* ---------- frontend ---------- */
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));
  // If the frontend hasn't been built yet, still show something at "/".
  app.get('/', (req, res) => {
    res.type('html').send(`<!doctype html><meta charset="utf-8"><title>Nenapu</title>
<body style="font-family:system-ui,'Noto Sans Kannada',sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem;color:#14532d">
<h1>ನೆನಪು · Nenapu</h1><p>Daily Kannada check-in calls for parents living alone.</p>
<p>The server is running (v${version}). Frontend files are not in <code>public/</code> yet.</p>
<p><a href="/api/health">/api/health</a> · <a href="/api/parents">/api/parents</a> · <a href="/api/reports">/api/reports</a></p></body>`);
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json', message: 'Request body is not valid JSON' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'too_large', message: 'Request body too large' });
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500 && status !== 501) console.error('[error]', err);
    res.status(status).json({ error: err.code || (status === 500 ? 'server_error' : 'error'), message: status === 500 ? 'Something went wrong' : err.message });
  });

  return app;
}

async function main() {
  const store = await openStore({ dataDir: process.env.DATA_DIR || './data' });
  const engine = new CallEngine({ store, llm });
  const app = createApp({ store, engine });
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    const m = modes();
    // Inside Docker the server can't see the host port, so docker-compose passes PUBLIC_URL.
    const openUrl = process.env.PUBLIC_URL || `http://localhost:${port}`;
    console.log(`Nenapu v${version} is running.`);
    console.log(`  >>> Open ${openUrl} in Google Chrome  (live demo: ${openUrl}/demo.html)`);
    console.log(`  data:          ${store.file}`);
    console.log(`  understanding: ${m.understanding === 'rules' ? 'built-in rules (offline)' : `${m.understanding} LLM + rules fallback`}`);
    console.log(`  tts:           ${m.tts === 'sarvam' ? 'Sarvam' : 'none (recorded clips / browser voice)'}`);
    console.log(`  stt:           ${m.stt === 'sarvam' ? 'Sarvam' : 'browser (Web Speech API)'}`);
    console.log(`  telephony:     ${m.telephony === 'twilio' ? 'Twilio configured (real calls disabled in prototype)' : 'not set (simulated call only)'}`);
  });
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use — set PORT to another port.` : err);
    process.exit(1);
  });
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

if (require.main === module) {
  main().catch((err) => { console.error(err); process.exit(1); });
}

module.exports = { createApp, modes, cleanParent };
