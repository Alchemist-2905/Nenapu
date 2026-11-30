/* Nenapu — fetch wrapper + small shared UI helpers (no framework). */
(function () {
  'use strict';

  // ?embed=1 → page is shown inside the split-screen live demo: hide the site header.
  try { if (new URLSearchParams(location.search).get('embed') === '1') document.documentElement.classList.add('embed'); } catch (_) { /* */ }

  class ApiError extends Error {
    constructor(message, status, body) {
      super(message);
      this.status = status;
      this.body = body;
    }
  }

  async function request(method, path, body, opts) {
    opts = opts || {};
    const init = { method, headers: {} };
    if (body instanceof Blob) {
      init.body = body;
      init.headers['Content-Type'] = opts.contentType || body.type || 'application/octet-stream';
    } else if (body !== undefined) {
      init.body = JSON.stringify(body);
      init.headers['Content-Type'] = 'application/json';
    }
    let res;
    try {
      res = await fetch(path, init);
    } catch (e) {
      throw new ApiError('Could not reach the Nenapu server. Check that it is running, then try again.', 0, null);
    }
    if (opts.raw) {
      if (!res.ok) {
        let data = null;
        try { data = await res.json(); } catch (_) { /* ignore */ }
        throw new ApiError((data && data.message) || ('Request failed (' + res.status + ')'), res.status, data);
      }
      return res;
    }
    let data = null;
    const text = await res.text();
    if (text) {
      try { data = JSON.parse(text); } catch (_) { data = { message: (text.length < 200 && !/^\s*</.test(text)) ? text : null }; }
    }
    if (!res.ok) {
      const msg = (data && (data.message || data.error)) || (res.status === 404 ? 'The Nenapu API was not found (is the server running?).' : 'Request failed (' + res.status + ').');
      throw new ApiError(msg, res.status, data);
    }
    return data;
  }

  const api = {
    ApiError,
    get: (p, o) => request('GET', p, undefined, o),
    post: (p, b, o) => request('POST', p, b === undefined ? {} : b, o),
    put: (p, b, o) => request('PUT', p, b, o),
    del: (p, o) => request('DELETE', p, undefined, o),

    health: () => request('GET', '/api/health'),
    parents: () => request('GET', '/api/parents'),
    createParent: (p) => request('POST', '/api/parents', p),
    updateParent: (id, p) => request('PUT', '/api/parents/' + encodeURIComponent(id), p),
    startCall: (parentId) => request('POST', '/api/calls', { parentId }),
    answer: (callId, payload) => request('POST', '/api/calls/' + encodeURIComponent(callId) + '/answer', payload),
    reports: (parentId, limit) => request('GET', '/api/reports?parentId=' + encodeURIComponent(parentId || '') + '&limit=' + (limit || 7)),
    alerts: () => request('GET', '/api/alerts?unacked=1'),
    ackAlert: (id) => request('POST', '/api/alerts/' + encodeURIComponent(id) + '/ack', {}),
    clips: () => request('GET', '/api/clips'),
    saveClip: (id, blob) => request('POST', '/api/clips/' + encodeURIComponent(id), blob, { contentType: 'audio/webm' }),
    deleteClip: (id) => request('DELETE', '/api/clips/' + encodeURIComponent(id)),
    tts: (text, lang) => request('POST', '/api/tts', { text, lang: lang || 'kn-IN' }, { raw: true }),
    telephonyCall: (parentId) => request('POST', '/api/telephony/call', { parentId }),
    resetDemo: () => request('POST', '/api/demo/reset', {})
  };

  /* ---------- DOM helpers ---------- */
  function h(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.assign(node.dataset, v);
        else node.setAttribute(k, v === true ? '' : v);
      }
    }
    [].concat(children || []).forEach((c) => {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    });
    return node;
  }

  const KN_RE = /[ಀ-೿]/;
  /** Span that gets lang="kn" when the text contains Kannada script. */
  function txt(s, cls) {
    s = s == null ? '' : String(s);
    return h('span', { class: cls || null, lang: KN_RE.test(s) ? 'kn' : null }, s);
  }

  function param(name) {
    return new URLSearchParams(location.search).get(name);
  }

  function fmtDate(iso, withTime) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    const o = { weekday: 'short', day: 'numeric', month: 'short' };
    if (withTime) { o.hour = 'numeric'; o.minute = '2-digit'; }
    return d.toLocaleString('en-IN', o);
  }

  function timeAgo(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const s = Math.round((Date.now() - d.getTime()) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return fmtDate(iso, true);
  }

  /** In-page confirm dialog. Resolves true/false. Never uses window.confirm. */
  function confirmDialog(opts) {
    return new Promise((resolve) => {
      const prev = document.activeElement;
      let done = false;
      const close = (v) => {
        if (done) return;
        done = true;
        back.remove();
        document.removeEventListener('keydown', onKey);
        if (prev && prev.focus) prev.focus();
        resolve(v);
      };
      const onKey = (e) => { if (e.key === 'Escape') close(false); };
      const ok = h('button', { class: 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary'), type: 'button', onclick: () => close(true) }, opts.okText || 'OK');
      const cancel = h('button', { class: 'btn btn-outline', type: 'button', onclick: () => close(false) }, opts.cancelText || 'Cancel');
      const dlg = h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title' }, [
        h('h2', { id: 'dlg-title' }, opts.title || 'Are you sure?'),
        opts.body ? h('p', { class: 'muted' }, opts.body) : null,
        h('div', { class: 'btn-row' }, [ok, cancel])
      ]);
      const back = h('div', { class: 'dialog-backdrop', onclick: (e) => { if (e.target === back) close(false); } }, dlg);
      document.body.appendChild(back);
      document.addEventListener('keydown', onKey);
      cancel.focus();
    });
  }

  function notice(container, kind, message) {
    container.replaceChildren(h('div', { class: 'notice notice-' + kind, role: kind === 'error' ? 'alert' : 'status' }, message));
    container.hidden = false;
  }

  const STATUS_LABEL = { ok: 'All well', concern: 'Needs attention', urgent: 'Urgent', incomplete: 'Call incomplete', missed: 'Missed call' };
  const SLOT_LABEL = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night' };

  function statusPill(status) {
    const s = status || 'ok';
    return h('span', { class: 'pill status-' + s }, STATUS_LABEL[s] || s);
  }

  function yn(v) { return v === true ? '✅' : v === false ? '❌' : '–'; }

  /** Render a Report object as a card. Shared by call end-screen and family dashboard. */
  function reportCard(report, opts) {
    opts = opts || {};
    const rel = opts.relation || 'Amma';
    const facts = h('ul', { class: 'facts' });
    (report.medicines || []).forEach((m) => {
      const state = m.taken === true ? 'taken' : m.taken === false ? 'not taken' : 'not asked';
      facts.appendChild(h('li', null, [h('span', { 'aria-hidden': 'true' }, yn(m.taken)),
        h('span', null, [(SLOT_LABEL[m.slot] || m.slot || '') + ' · ', txt(m.name), h('span', { class: 'sr-only' }, ' — ' + state)])]));
    });
    facts.appendChild(h('li', null, [h('span', { 'aria-hidden': 'true' }, yn(report.ate)),
      h('span', null, report.ate === true ? 'Has eaten today' : report.ate === false ? 'Has not eaten yet' : 'Food: not asked')]));
    if (report.mood) {
      const moodIcon = { good: '😊', okay: '😐', low: '😟' }[report.mood] || '•';
      facts.appendChild(h('li', null, [h('span', { 'aria-hidden': 'true' }, moodIcon), h('span', null, 'Mood: ' + report.mood)]));
    }
    (report.redFlags || []).forEach((f) => {
      facts.appendChild(h('li', null, [h('span', { 'aria-hidden': 'true' }, '🚨'), h('strong', null, ['Red flag: ', txt(f.text || f.kind)])]));
    });
    (report.concerns || []).forEach((c) => {
      const label = c.kind === 'medical_question' ? (/^asked/i.test(c.text || '') ? '' : 'Asked: ') : 'Concern: ';
      facts.appendChild(h('li', null, [h('span', { 'aria-hidden': 'true' }, '⚠️'),
        h('span', null, [label, txt(c.text), c.since ? h('span', { class: 'muted' }, [' · since ', txt(c.since)]) : null])]));
    });

    return h('div', { class: 'report-card' }, [
      h('div', { class: 'report-head' }, [
        opts.title ? h('h2', { style: 'margin:0' }, opts.title) : h('span', { class: 'muted small' }, fmtDate(report.date, true)),
        statusPill(report.status)
      ]),
      report.summaryEn ? h('p', { class: 'report-summary' }, txt(report.summaryEn)) : null,
      facts,
      report.messageForChild ? h('blockquote', { class: 'quote' }, [
        h('span', { class: 'who' }, 'Message from ' + rel),
        h('p', null, txt('“' + report.messageForChild + '”'))
      ]) : null
    ]);
  }

  /* ---------- "What Nenapu understood" chips (shared by call screen + demo stage) ---------- */
  const SLOT = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night' };
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

  /** understood object from /answer → [{text, cls}] readable chips. */
  function understoodChips(u) {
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

  window.Nenapu = { api, h, txt, param, fmtDate, timeAgo, confirmDialog, notice, statusPill, reportCard, STATUS_LABEL, SLOT_LABEL, KN_RE, understoodChips };
})();
