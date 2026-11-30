/* Nenapu — voice out (speak) and voice in (listen).
 *
 * speak(line): recorded clip → server TTS (Sarvam) → browser Kannada voice → captions-only reading delay.
 * listen():    Web Speech API, kn-IN. Never runs while speaking.
 */
(function () {
  'use strict';
  const { api } = window.Nenapu;

  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  // Brave exposes webkitSpeechRecognition but has no access to Google's speech
  // servers, so every attempt fails with a 'network' error. Detect it up front.
  const isBrave = !!(navigator.brave && typeof navigator.brave.isBrave === 'function');

  const state = {
    clips: null,          // Map id -> clip
    clipsPromise: null,
    health: null,
    healthPromise: null,
    knVoice: undefined,   // undefined = not looked up yet, null = none
    speaking: false,
    listening: false,
    currentAudio: null,
    currentRec: null,
    noVoiceNoted: false,
    lastMethod: null,
    sttSupported: !!Rec && !isBrave,
    sttBlocked: false
  };

  const listeners = { note: [], method: [] };
  function on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); }
  function emit(evt, arg) { (listeners[evt] || []).forEach((fn) => { try { fn(arg); } catch (e) { console.warn(e); } }); }

  function loadClips(force) {
    if (force) state.clipsPromise = null;
    if (!state.clipsPromise) {
      state.clipsPromise = api.clips().then((list) => {
        state.clips = new Map((list || []).map((c) => [c.id, c]));
        return state.clips;
      }).catch(() => { state.clips = new Map(); return state.clips; });
    }
    return state.clipsPromise;
  }

  function loadHealth() {
    if (!state.healthPromise) {
      state.healthPromise = api.health().then((h) => { state.health = h; return h; })
        .catch(() => { state.health = null; return null; });
    }
    return state.healthPromise;
  }

  /* ---------- Browser voices (load async; Chrome fires voiceschanged) ---------- */
  function findKnVoice() {
    if (!('speechSynthesis' in window)) return Promise.resolve(null);
    if (state.knVoice !== undefined) return Promise.resolve(state.knVoice);
    return new Promise((resolve) => {
      let settled = false;
      const pick = () => {
        const voices = window.speechSynthesis.getVoices() || [];
        const v = voices.find((x) => /^kn([-_]|$)/i.test(x.lang)) || null;
        return { v, any: voices.length > 0 };
      };
      const finish = (v) => {
        if (settled) return;
        settled = true;
        state.knVoice = v;
        resolve(v);
      };
      const first = pick();
      if (first.v || first.any) return finish(first.v);
      const onChange = () => {
        const r = pick();
        if (r.v || r.any) {
          window.speechSynthesis.removeEventListener('voiceschanged', onChange);
          finish(r.v);
        }
      };
      window.speechSynthesis.addEventListener('voiceschanged', onChange);
      setTimeout(() => {
        window.speechSynthesis.removeEventListener('voiceschanged', onChange);
        finish(pick().v);
      }, 1500);
    });
  }

  function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

  function playUrl(url) {
    return new Promise((resolve, reject) => {
      const audio = new Audio(url);
      state.currentAudio = audio;
      let ok = false;
      audio.onplaying = () => { ok = true; };
      audio.onended = () => { state.currentAudio = null; resolve(); };
      audio.onerror = () => { state.currentAudio = null; ok ? resolve() : reject(new Error('audio error')); };
      audio.onpause = () => { if (audio.__stopped) { state.currentAudio = null; resolve(); } };
      const p = audio.play();
      if (p && p.catch) p.catch((e) => { state.currentAudio = null; reject(e); });
    });
  }

  function speakBrowser(text, voice) {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang || 'kn-IN';
      u.rate = 0.9;
      let done = false;
      const finish = () => { if (!done) { done = true; clearTimeout(guard); resolve(); } };
      u.onend = finish;
      u.onerror = finish;
      // Chrome sometimes never fires onend — safety net.
      const guard = setTimeout(finish, 4000 + text.length * 160);
      synth.speak(u);
    });
  }

  function readingDelay(text) {
    return Math.max(1500, (text || '').length * 70);
  }

  let stopToken = 0;

  /** Speak one line {clipId, textKn, textEn}. Resolves when finished. Returns the method used. */
  async function speak(line) {
    const token = stopToken;
    const text = (line && (line.textKn || line.textEn)) || '';
    state.speaking = true;
    try {
      // (a) Recorded clip
      const clips = await loadClips();
      const clip = line && line.clipId ? clips.get(line.clipId) : null;
      if (token !== stopToken) return 'stopped';
      if (clip && clip.recorded && clip.url) {
        try {
          setMethod('clip');
          await playUrl(clip.url);
          return 'clip';
        } catch (e) { console.warn('[voice] clip playback failed, falling back', e); }
      }
      // (b) Server TTS
      const health = await loadHealth();
      if (token !== stopToken) return 'stopped';
      if (health && health.modes && health.modes.tts === 'sarvam' && line.textKn) {
        try {
          const res = await api.tts(line.textKn, 'kn-IN');
          const blob = await res.blob();
          if (token !== stopToken) return 'stopped';
          const url = URL.createObjectURL(blob);
          setMethod('sarvam');
          try { await playUrl(url); } finally { URL.revokeObjectURL(url); }
          return 'sarvam';
        } catch (e) { console.warn('[voice] server TTS failed, falling back', e); }
      }
      // (c) Browser Kannada voice
      const voice = await findKnVoice();
      if (token !== stopToken) return 'stopped';
      if (voice && line.textKn) {
        setMethod('browser');
        await speakBrowser(line.textKn, voice);
        return 'browser';
      }
      // (d) Captions only
      setMethod('captions');
      if (!state.noVoiceNoted) {
        state.noVoiceNoted = true;
        emit('note', 'no-voice');
      }
      await wait(readingDelay(text));
      return 'captions';
    } finally {
      state.speaking = false;
    }
  }

  function setMethod(m) {
    if (state.lastMethod !== m) { state.lastMethod = m; emit('method', m); }
  }

  /** Stop any speaking/listening right now (used on hang up). */
  function stop() {
    stopToken++;
    if (state.currentAudio) { state.currentAudio.__stopped = true; try { state.currentAudio.pause(); } catch (_) { /* */ } }
    if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (_) { /* */ } }
    if (state.currentRec) { try { state.currentRec.abort(); } catch (_) { /* */ } }
  }

  /**
   * listen({timeoutMs, onInterim}) →
   *   {transcript, confidence}        on speech
   *   {event:'silence'}               no speech within timeout
   *   {event:'error', error:'not-allowed'|'network'|'unsupported'|...}
   */
  async function listen(opts) {
    opts = opts || {};
    const timeoutMs = opts.timeoutMs || 8000;
    if (isBrave) return { event: 'error', error: 'brave' };
    if (!Rec || state.sttBlocked) return { event: 'error', error: 'unsupported' };
    // Never listen while speaking (echo). Wait until speech has finished.
    while (state.speaking) await wait(100);
    if ('speechSynthesis' in window && window.speechSynthesis.speaking) await wait(300);

    // Chrome can end a recognition session early with no result and no error.
    // Restart within the same silence window; if it keeps dying instantly, give up.
    const started = Date.now();
    const token = stopToken;
    let quickEnds = 0;
    let networkRetries = 0;
    for (;;) {
      const remaining = timeoutMs - (Date.now() - started);
      if (remaining < 400) return { event: 'silence' };
      const t0 = Date.now();
      const r = await listenOnce(remaining, opts);
      // Google's speech service sometimes fails once; retry twice before giving up.
      if (r.event === 'error' && r.error === 'network' && networkRetries < 2) {
        networkRetries++;
        if (token !== stopToken) return { event: 'aborted' };
        await wait(600);
        continue;
      }
      if (r.event !== 'ended-early') return r;
      if (token !== stopToken) return { event: 'aborted' };
      if (Date.now() - t0 < 1000) quickEnds++;
      if (quickEnds >= 3) {
        state.sttBlocked = true;
        return { event: 'error', error: 'unavailable' };
      }
      await wait(150);
    }
  }

  function listenOnce(timeoutMs, opts) {
    return new Promise((resolve) => {
      const rec = new Rec();
      rec.lang = 'kn-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      rec.continuous = false;
      state.currentRec = rec;
      state.listening = true;

      let finalText = '';
      let finalConf = null;
      let interimText = '';
      let heardAnything = false;
      let errorCode = null;
      let settled = false;
      let timedOut = false;

      const finish = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        state.listening = false;
        state.currentRec = null;
        resolve(result);
      };

      // No speech at all within timeout → silence.
      const timer = setTimeout(() => {
        if (!heardAnything) { timedOut = true; try { rec.abort(); } catch (_) { /* */ } finish({ event: 'silence' }); }
      }, timeoutMs);

      rec.onspeechstart = () => { heardAnything = true; };
      rec.onresult = (e) => {
        heardAnything = true;
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) {
            // Pick the best alternative (highest confidence).
            let best = r[0];
            for (let j = 1; j < r.length; j++) if ((r[j].confidence || 0) > (best.confidence || 0)) best = r[j];
            finalText = (finalText + ' ' + best.transcript).trim();
            finalConf = typeof best.confidence === 'number' ? best.confidence : null;
          } else {
            interim += r[0].transcript;
          }
        }
        interimText = interim;
        if (opts.onInterim) opts.onInterim((finalText + ' ' + interim).trim(), !interim);
      };
      rec.onerror = (e) => {
        errorCode = e.error;
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          state.sttBlocked = true;
          finish({ event: 'error', error: 'not-allowed' });
        } else if (e.error === 'network') {
          finish({ event: 'error', error: 'network' });
        } else if (e.error === 'no-speech') {
          finish({ event: 'silence' });
        } else if (e.error === 'aborted') {
          if (!timedOut) finish({ event: 'aborted' });
        } else if (e.error === 'audio-capture') {
          state.sttBlocked = true;
          finish({ event: 'error', error: 'no-mic' });
        } else if (e.error === 'language-not-supported') {
          state.sttBlocked = true;
          finish({ event: 'error', error: 'unsupported' });
        } else {
          errorCode = null; // unknown error: treat like an early end and retry
        }
      };
      rec.onend = () => {
        const text = finalText || interimText.trim();
        if (text) {
          // Chrome often reports confidence 0 for kn-IN finals; treat 0 as "unknown".
          let conf = finalText ? finalConf : 0.4;
          if (conf === 0) conf = null;
          finish({ transcript: text, confidence: conf });
        } else if (!errorCode && !timedOut) {
          finish({ event: 'ended-early' });
        } else {
          finish({ event: 'silence' });
        }
      };
      try {
        rec.start();
      } catch (e) {
        finish({ event: 'error', error: 'start-failed' });
      }
    });
  }

  window.NenapuVoice = {
    speak, listen, stop, on, loadClips, loadHealth, findKnVoice, readingDelay,
    get sttSupported() { return !!Rec && !isBrave && !state.sttBlocked; },
    get isBrave() { return isBrave; },
    get speaking() { return state.speaking; },
    get listening() { return state.listening; },
    get method() { return state.lastMethod; }
  };
})();
