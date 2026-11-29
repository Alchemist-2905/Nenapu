/* Nenapu — simulated phone call (the demo). */
(function () {
  'use strict';
  const { api, h, txt, param, reportCard } = window.Nenapu;
  const voice = window.NenapuVoice;

  const $ = (id) => document.getElementById(id);
  const el = {
    incoming: $('incoming'), incall: $('incall'), ended: $('ended'),
    answer: $('btn-answer'), decline: $('btn-decline'), hangup: $('btn-hangup'),
    incomingMsg: $('incoming-msg'), parentLabel: $('parent-label'),
    timer: $('timer'), avatar: $('avatar'), stateLine: $('state-line'),
    capKn: $('caption-kn'), capEn: $('caption-en'),
    heard: $('heard'), heardText: $('heard-text'), note: $('phone-note'),
    yesno: $('yesno'), typeLink: $('type-link'), typebox: $('typebox'), typeInput: $('type-input'),
    endedTitle: $('ended-title'), endedTime: $('ended-time'), endedCard: $('ended-card'),
    toDash: $('to-dashboard'), callAgain: $('call-again'),
    chips: $('chips'), sideHint: $('side-hint'), urgentFlash: $('urgent-flash'), demoLines: $('demo-lines'), side: $('side')
  };

  const call = {
    parent: null,
    callId: null,
    startedAt: 0,
    timerId: null,
    ringTimer: null,
    ended: false,
    lastReport: null,
    failCounts: {},       // step -> number of failed attempts (silence / repeat)
    lastQuestionStep: null,
    pendingAnswer: null,  // resolver for manual (button/typed) answers
    busy: false
  };

  /* ---------- Small UI helpers ---------- */
  function show(screen) {
    [el.incoming, el.incall, el.ended].forEach((s) => { s.hidden = s !== screen; });
  }
  function setMode(mode) { // 'speaking' | 'listening' | 'idle'
    el.avatar.classList.toggle('speaking', mode === 'speaking');
    el.avatar.classList.toggle('listening', mode === 'listening');
    el.stateLine.textContent = mode === 'speaking' ? 'Nenapu is speaking…'
      : mode === 'listening' ? 'Listening… speak now' : mode === 'waiting' ? 'Tap or type your answer' : '';
  }
  function caption(line) {
    el.capKn.textContent = line.textKn || '';
    el.capEn.textContent = line.textEn || '';
  }
  function setHeard(text, interim) {
    if (!text) { el.heard.hidden = true; return; }
    el.heard.hidden = false;
    el.heard.classList.toggle('interim', !!interim);
    el.heardText.textContent = text;
  }
  function phoneNote(content) {
    if (!content) { el.note.hidden = true; el.note.replaceChildren(); return; }
    el.note.replaceChildren(content);
    el.note.hidden = false;
  }
  function fmtClock(ms) {
    const s = Math.floor(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function startTimer() {
    call.startedAt = Date.now();
    el.timer.textContent = '00:00';
    call.timerId = setInterval(() => { el.timer.textContent = fmtClock(Date.now() - call.startedAt); }, 500);
  }
  function stopTimer() { clearInterval(call.timerId); }

  voice.on('note', (kind) => {
    if (kind === 'no-voice') {
      phoneNote(h('span', null, ['No Kannada voice in this browser — record the prompts in ',
        h('a', { href: 'studio.html' }, 'Voice Studio'), ' for full audio.']));
      setTimeout(() => { if (el.note.textContent.startsWith('No Kannada voice')) phoneNote(null); }, 9000);
    }
  });

  /* ---------- "What Nenapu understood" chips ---------- */
  const SLOT = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night' };
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

  function understoodToChips(u) {
    const out = []; // {text, cls}
    if (!isObj(u)) return out;
    const used = new Set();
    const take = (k) => { used.add(k); return u[k]; };

    // Medicines
    const medLike = (m) => {
      if (!isObj(m)) return;
      const slot = SLOT[m.slot] || m.slot || '';
      const name = m.name ? ' (' + m.name + ')' : '';
      if (m.taken === true) out.push({ text: (slot ? slot + ' tablets' : 'Tablets') + name + ': taken ✅' });
      else if (m.taken === false) out.push({ text: (slot ? slot + ' tablets' : 'Tablets') + name + ': not taken ❌', cls: 'warn' });
    };
    ['medicine', 'med'].forEach((k) => { if (k in u) medLike(take(k)); });
    ['medicines', 'meds'].forEach((k) => { if (Array.isArray(u[k])) take(k).forEach(medLike); });
    if ('taken' in u) {
      const t = take('taken');
      const slot = u.slot ? take('slot') : '';
      if (t === true || t === false) medLike({ slot, taken: t, name: u.medicineName });
    }
    if ('ate' in u) {
      const a = take('ate');
      if (a === true) out.push({ text: 'Food: has eaten ✅' });
      else if (a === false) out.push({ text: 'Food: not eaten ❌', cls: 'warn' });
    }
    if ('mood' in u && u.mood) {
      const m = take('mood');
      out.push({ text: 'Mood: ' + m + ({ good: ' 😊', okay: ' 😐', low: ' 😟' }[m] || ''), cls: m === 'low' ? 'warn' : '' });
    }
    // Red flags first visually
    const flags = [];
    ['redFlag', 'redflag'].forEach((k) => { if (k in u && u[k]) flags.push(take(k)); });
    ['redFlags', 'redflags'].forEach((k) => { if (Array.isArray(u[k])) flags.push.apply(flags, take(k)); });
    flags.forEach((f) => {
      const t = isObj(f) ? (f.text || f.kind) : f === true ? 'detected' : String(f);
      out.unshift({ text: '🚨 Red flag: ' + t, cls: 'bad' });
    });
    // Concerns
    const concerns = [];
    if ('concern' in u && u.concern) concerns.push(take('concern'));
    if (Array.isArray(u.concerns)) concerns.push.apply(concerns, take('concerns'));
    concerns.forEach((c) => {
      if (isObj(c)) {
        const label = c.kind === 'medical_question' ? 'Medical question: ' : 'Concern: ';
        out.push({ text: label + (c.text || c.kind) + (c.since ? ' · ' + c.since : ''), cls: 'warn' });
      } else out.push({ text: 'Concern: ' + c, cls: 'warn' });
    });
    // Duration: merge into a single concern chip when there is exactly one ("Concern: knee pain · 3 days").
    const dur = u.duration || u.since || null;
    used.add('duration'); used.add('since');
    if (dur) {
      const lone = concerns.length === 1 && out.length && /^Concern: /.test(out[out.length - 1].text) && !/ · /.test(out[out.length - 1].text);
      if (lone) out[out.length - 1].text += ' · ' + dur;
      else out.push({ text: 'Since: ' + dur, cls: 'warn' });
    }
    // Yes/no answer to the current question → readable by step.
    const yn = isObj(u.yesNo) ? u.yesNo.value : (typeof u.yesNo === 'boolean' ? u.yesNo : undefined);
    used.add('yesNo');
    if (yn === true || yn === false) {
      const step = u.step || '';
      const m = /^med_(\w+)$/.exec(step);
      if (m) out.push({ text: (SLOT[m[1]] || m[1]) + ' tablets: ' + (yn ? 'taken ✅' : 'not taken ❌'), cls: yn ? '' : 'warn' });
      else if (step === 'food') out.push({ text: 'Food: ' + (yn ? 'has eaten ✅' : 'not eaten ❌'), cls: yn ? '' : 'warn' });
      else out.push({ text: 'Answer: ' + (yn ? 'yes' : 'no'), cls: 'info' });
    }
    if ('strike' in u) {
      const n = take('strike');
      const why = u.reason === 'silence' ? 'No answer heard' : 'Didn\'t catch that clearly';
      used.add('reason');
      out.push({ text: why + ' · try ' + n + ' of 3', cls: n >= 3 ? 'bad' : 'info' });
    }
    if ('note' in u && u.note) out.push({ text: 'Noted as said: “' + take('note') + '”', cls: 'info' });
    if (u.llm) { used.add('llm'); out.push({ text: '✨ Also checked by the AI model', cls: 'info' }); }
    if ('medicalQuestion' in u && u.medicalQuestion) {
      const q = take('medicalQuestion');
      out.push({ text: 'Medical question: ' + (q === true ? 'asked — told to ask the doctor, family informed' : (isObj(q) ? q.text : q)), cls: 'warn' });
    }
    ['messageForChild', 'message'].forEach((k) => {
      if (k in u && u[k]) out.push({ text: '💬 Message: “' + take(k) + '”', cls: 'info' });
    });
    if ('yesno' in u && u.yesno != null && !out.length) {
      const v = take('yesno');
      out.push({ text: 'Answer: ' + (v === true || v === 'yes' ? 'yes' : v === false || v === 'no' ? 'no' : String(v)), cls: 'info' });
    }
    if ('silence' in u && u.silence) { take('silence'); out.push({ text: 'No answer heard (silence)', cls: 'info' }); }
    if ('event' in u && u.event) {
      const ev = take('event');
      if (!('strike' in u)) out.push({ text: ({ silence: 'No answer heard (silence)', hangup: 'Call hung up', declined: 'Call declined', no_answer: 'No answer' }[ev] || 'Event: ' + ev), cls: 'info' });
    }

    // Anything else: show generically (skip noisy/internal keys).
    const skip = new Set(['step', 'intent', 'raw', 'normalized', 'normalised', 'text', 'transcript', 'confidence', 'source', 'usedLLM', 'slot', 'medicineName', 'yesno']);
    Object.keys(u).forEach((k) => {
      if (used.has(k) || skip.has(k)) return;
      const v = u[k];
      if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return;
      const val = isObj(v) || Array.isArray(v) ? JSON.stringify(v) : String(v);
      out.push({ text: k + ': ' + val, cls: 'info' });
    });
    if (!out.length && u.intent) out.push({ text: 'Understood: ' + u.intent, cls: 'info' });
    return out;
  }

  function addUnderstood(u, step, heardText) {
    const chips = understoodToChips(u);
    if (!chips.length) return;
    el.sideHint.hidden = true;
    const group = document.createDocumentFragment();
    chips.forEach((c) => group.appendChild(h('div', { class: 'chip ' + (c.cls || '') }, txt(c.text))));
    const meta = [step ? 'step: ' + step : null, (u && u.source) ? 'via ' + u.source : null].filter(Boolean).join(' · ');
    if (heardText || meta) {
      group.appendChild(h('span', { class: 'chip-step' }, [heardText ? h('span', { lang: 'kn' }, '“' + heardText + '” ') : null, meta]));
    }
    el.chips.appendChild(group);
    el.chips.lastElementChild && el.chips.lastElementChild.scrollIntoView({ block: 'nearest' });
    el.side.classList.add('mobile-show');
  }

  function showAlert(alert) {
    if (!alert) return;
    const name = (call.parent && call.parent.childName) || 'family';
    if (alert.level === 'urgent') {
      el.urgentFlash.replaceChildren(h('div', { class: 'urgent-flash', role: 'alert' }, '🚨 Urgent alert sent to ' + name + (alert.title ? ' — ' + alert.title : '')));
    } else {
      el.urgentFlash.appendChild(h('div', { class: 'chip warn', role: 'status' }, 'Alert sent to ' + name + ': ' + (alert.title || 'warning')));
    }
    el.side.classList.add('mobile-show');
  }

  /* ---------- Answer collection ---------- */
  function manualAnswer(transcript) {
    if (!call.pendingAnswer) return;
    const resolve = call.pendingAnswer;
    call.pendingAnswer = null;
    voice.stop(); // stop recognition if running
    hideFallback();
    setHeard(transcript, false);
    resolve({ transcript, confidence: 1 });
  }

  el.yesno.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-answer]');
    if (b) manualAnswer(b.dataset.answer);
  });
  el.typeLink.addEventListener('click', () => {
    el.typebox.hidden = !el.typebox.hidden;
    if (!el.typebox.hidden) el.typeInput.focus();
  });
  el.typebox.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = el.typeInput.value.trim();
    if (!v || !call.pendingAnswer) return;
    el.typeInput.value = '';
    manualAnswer(v);
  });
  el.demoLines.addEventListener('click', (e) => {
    const li = e.target.closest('li');
    if (!li) return;
    const kn = li.querySelector('.kn');
    if (kn && call.pendingAnswer) manualAnswer(kn.textContent.trim());
  });

  function showFallback(turn) {
    const fails = call.failCounts[turn.step] || 0;
    const lastClip = (turn.say && turn.say.length ? turn.say : [turn]).map((l) => l.clipId);
    const simplified = lastClip.includes('yesno_simplify');
    const needButtons = turn.expect === 'yesno' && (!voice.sttSupported || fails >= 2 || simplified || turn.showButtons === true);
    el.yesno.hidden = !needButtons;
    el.typeLink.hidden = false;
    if (!voice.sttSupported && turn.expect === 'open') el.typebox.hidden = false;
  }
  function hideFallback() {
    el.yesno.hidden = true;
    el.typeLink.hidden = true;
    el.typebox.hidden = true;
  }

  async function collectAnswer(turn) {
    showFallback(turn);
    setHeard('', false);
    const manual = new Promise((resolve) => { call.pendingAnswer = resolve; });

    if (!voice.sttSupported) {
      setMode('waiting');
      const r = await manual;
      hideFallback();
      return r;
    }

    // Listen, but let a tap/typed answer win.
    while (!call.ended) {
      setMode('listening');
      const heard = await Promise.race([
        voice.listen({ timeoutMs: 8000, onInterim: (t, isFinal) => setHeard(t, !isFinal) }),
        manual
      ]);
      if (call.ended) return null;
      if (heard.transcript !== undefined || heard.event === 'silence') {
        call.pendingAnswer = null;
        hideFallback();
        setMode('idle');
        return heard;
      }
      if (heard.event === 'aborted') {
        // Aborted by us (manual answer) — the manual promise holds the answer.
        if (!call.pendingAnswer) return manual;
        continue;
      }
      if (heard.event === 'error') {
        if (heard.error === 'not-allowed') {
          phoneNote(h('span', null, ['Microphone is blocked. Allow the mic for this site (lock icon in the address bar), then reload. ',
            'For now, tap ', h('b', { lang: 'kn' }, 'ಹೌದು'), ' / ', h('b', { lang: 'kn' }, 'ಇಲ್ಲ'), ' or type the answer.']));
        } else if (heard.error === 'no-mic') {
          phoneNote(h('span', null, 'No microphone found on this device. Tap or type the answer instead.'));
        } else if (heard.error === 'network') {
          phoneNote(h('span', null, 'Speech recognition needs an internet connection in Chrome. Tap or type the answer instead.'));
        } else {
          phoneNote(h('span', null, 'Voice input is not available here. Voice works best in Chrome. Tap or type the answer.'));
        }
        if (!voice.sttSupported) {
          showFallback(turn);
          setMode('waiting');
          if (turn.expect !== 'yesno') el.typebox.hidden = false;
          const r = await manual;
          hideFallback();
          return r;
        }
        // Transient (network): offer manual input and wait for it.
        el.typebox.hidden = false;
        if (turn.expect === 'yesno') el.yesno.hidden = false;
        setMode('waiting');
        const r = await manual;
        hideFallback();
        return r;
      }
    }
    return null;
  }

  /* ---------- Call flow ---------- */
  async function speakLines(lines) {
    for (const line of lines) {
      if (call.ended) return;
      caption(line);
      setMode('speaking');
      await voice.speak(line);
    }
    if (!call.ended) setMode('idle');
  }

  function linesOf(turn) {
    if (Array.isArray(turn.say) && turn.say.length) return turn.say;
    return turn.textKn || turn.textEn ? [{ clipId: turn.clipId, textKn: turn.textKn, textEn: turn.textEn }] : [];
  }

  async function runTurn(turn) {
    while (turn && !call.ended) {
      await speakLines(linesOf(turn));
      if (call.ended) return;
      if (turn.done) return finish();

      let payload;
      if (turn.expect === 'none') {
        payload = { event: 'continue' };
      } else {
        // Count failures on the same question (silence / repeat steps).
        call.lastQuestionStep = turn.step;
        const ans = await collectAnswer(turn);
        if (!ans || call.ended) return;
        payload = ans.event === 'silence' ? { event: 'silence' } : { transcript: ans.transcript, confidence: ans.confidence == null ? null : ans.confidence };
        if (payload.event === 'silence') setHeard('(silence)', true);
      }

      let resp;
      try {
        el.stateLine.textContent = 'Thinking…';
        resp = await api.answer(call.callId, payload);
      } catch (e) {
        phoneNote(h('span', null, 'Could not send the answer: ' + e.message + ' Tap or type to try again.'));
        // Stay on the same turn and retry.
        continue;
      }
      if (call.ended) return;
      addUnderstood(resp.understood, turn.step, payload.transcript);
      showAlert(resp.alert);
      if (resp.report) call.lastReport = resp.report;

      const next = resp.turn;
      if (!next) return finish();
      // Re-asked the same step → it was a failed attempt (silence / repeat_louder / simplify).
      if (next.step === turn.step && !next.done) {
        call.failCounts[turn.step] = (call.failCounts[turn.step] || 0) + 1;
      } else if (payload.event === 'silence') {
        call.failCounts[turn.step] = (call.failCounts[turn.step] || 0) + 1;
      }
      turn = next;
    }
  }

  function finish(opts) {
    opts = opts || {};
    if (call.ended && !opts.force) return;
    call.ended = true;
    voice.stop();
    stopTimer();
    clearTimeout(call.ringTimer);
    call.pendingAnswer = null;
    const dur = call.startedAt ? fmtClock(Date.now() - call.startedAt) : null;
    el.endedTitle.textContent = opts.title || 'Call ended';
    el.endedTime.textContent = dur ? 'Duration ' + dur : '';
    const pid = call.parent ? call.parent.id : '';
    el.toDash.href = 'family.html' + (pid ? '?parent=' + encodeURIComponent(pid) : '');
    el.callAgain.href = 'call.html' + (pid ? '?parent=' + encodeURIComponent(pid) : '');
    el.endedCard.replaceChildren();
    if (call.lastReport) {
      el.endedCard.appendChild(reportCard(call.lastReport, { title: 'Today\'s report', relation: call.parent && call.parent.relation }));
      el.endedCard.appendChild(h('p', { class: 'small muted', style: 'margin:12px 0 0' },
        'This summary is now on the family dashboard' + (call.parent && call.parent.childName ? ' for ' + call.parent.childName : '') + '.'));
    } else if (opts.message) {
      el.endedCard.appendChild(h('p', { style: 'margin:0' }, txt(opts.message)));
    } else {
      el.endedCard.appendChild(h('p', { style: 'margin:0' }, 'The call ended before a report was ready.'));
    }
    show(el.ended);
  }

  async function ensureCall() {
    if (call.callId) return;
    const r = await api.startCall(call.parent.id);
    call.callId = r.callId;
    return r.turn;
  }

  el.answer.addEventListener('click', async () => {
    if (call.busy || !call.parent) return;
    call.busy = true;
    clearTimeout(call.ringTimer);
    el.answer.disabled = el.decline.disabled = true;
    try {
      const turn = await ensureCall();
      show(el.incall);
      startTimer();
      // Warm the voice caches inside the user gesture window.
      voice.loadClips(); voice.loadHealth(); voice.findKnVoice();
      await runTurn(turn);
    } catch (e) {
      el.answer.disabled = el.decline.disabled = false;
      showIncomingMsg('Could not start the call: ' + e.message);
      show(el.incoming);
    } finally {
      call.busy = false;
    }
  });

  async function rejectCall(event) {
    if (call.busy || !call.parent) return;
    call.busy = true;
    clearTimeout(call.ringTimer);
    el.answer.disabled = el.decline.disabled = true;
    try {
      await ensureCall();
      const resp = await api.answer(call.callId, { event });
      showAlert(resp.alert);
      addUnderstood(resp.understood, 'incoming', null);
      if (resp.report) call.lastReport = resp.report;
      const lines = resp.turn ? linesOf(resp.turn) : [];
      const msg = lines.map((l) => l.textEn || l.textKn).filter(Boolean).join(' ') || 'Nenapu will try again in 15 minutes.';
      finish({ title: event === 'declined' ? 'Call declined' : 'No answer', message: msg });
    } catch (e) {
      el.answer.disabled = el.decline.disabled = false;
      showIncomingMsg('Could not reach the server: ' + e.message);
    } finally {
      call.busy = false;
    }
  }
  el.decline.addEventListener('click', () => rejectCall('declined'));

  el.hangup.addEventListener('click', async () => {
    if (call.ended) return;
    call.ended = true;
    voice.stop();
    setMode('idle');
    el.stateLine.textContent = 'Hanging up…';
    try {
      const resp = await api.answer(call.callId, { event: 'hangup' });
      if (resp) {
        addUnderstood(resp.understood, 'hangup', null);
        showAlert(resp.alert);
        if (resp.report) call.lastReport = resp.report;
      }
    } catch (e) {
      console.warn('hangup failed', e);
    }
    finish({ force: true, message: 'You hung up. Whatever Nenapu learnt so far is saved as an incomplete report.' });
  });

  function showIncomingMsg(text) {
    el.incomingMsg.textContent = text;
    el.incomingMsg.hidden = false;
  }

  /* ---------- Boot ---------- */
  async function boot() {
    if (!voice.sttSupported) {
      showIncomingMsg('Voice works best in Chrome. Here you can answer with big buttons or by typing.');
    }
    voice.loadClips();
    voice.loadHealth();
    try {
      const parents = await api.parents();
      const wanted = param('parent');
      call.parent = (parents || []).find((p) => p.id === wanted) || (parents || [])[0] || null;
      if (!call.parent) {
        el.answer.disabled = el.decline.disabled = true;
        el.incomingMsg.replaceChildren(h('span', null, ['No parent is set up yet. ', h('a', { href: 'setup.html' }, 'Add a parent'), ' first.']));
        el.incomingMsg.hidden = false;
        return;
      }
      el.parentLabel.textContent = 'Calling ' + call.parent.name + (call.parent.town ? ', ' + call.parent.town : '');
      document.title = 'Nenapu calling ' + call.parent.name;
      // Ring for 45s; if nobody answers, report no_answer like a real phone.
      call.ringTimer = setTimeout(() => rejectCall('no_answer'), 45000);
    } catch (e) {
      el.answer.disabled = el.decline.disabled = true;
      showIncomingMsg('Could not reach the Nenapu server (' + e.message + '). Start it with "docker compose up" and reload.');
    }
  }

  window.addEventListener('beforeunload', () => voice.stop());
  boot();
})();
