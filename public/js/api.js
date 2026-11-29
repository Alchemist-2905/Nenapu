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

  window.Nenapu = { api, h, txt, param, fmtDate, timeAgo, confirmDialog, notice, statusPill, reportCard, STATUS_LABEL, SLOT_LABEL, KN_RE };
})();
