/* Nenapu — family (son/daughter) dashboard. */
(function () {
  'use strict';
  const { api, h, txt, param, fmtDate, timeAgo, confirmDialog, notice, reportCard, STATUS_LABEL } = window.Nenapu;
  const $ = (id) => document.getElementById(id);

  const st = {
    parents: [],
    parent: null,
    reports: [],
    selectedDay: null,
    knownAlerts: new Set(),
    firstPoll: true,
    pollTimer: null
  };

  const rel = () => (st.parent && st.parent.relation) || 'Amma';
  // Days are always counted in India time (IST), matching the reports, wherever the viewer is.
  const TZ = 'Asia/Kolkata';
  const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD

  function pageMsg(kind, msg) {
    const box = $('page-msg');
    if (!msg) { box.hidden = true; box.replaceChildren(); return; }
    notice(box, kind, msg);
  }

  /* ---------- Parents ---------- */
  async function loadParents() {
    st.parents = await api.parents() || [];
    const wanted = param('parent');
    st.parent = st.parents.find((p) => p.id === wanted) || st.parents[0] || null;
    const picker = $('picker');
    picker.replaceChildren();
    st.parents.forEach((p) => picker.appendChild(h('option', { value: p.id, selected: st.parent && p.id === st.parent.id }, p.name + ' (' + (p.relation || '') + (p.town ? ', ' + p.town : '') + ')')));
    $('picker-wrap').hidden = st.parents.length < 2;
    applyParent();
  }

  function applyParent() {
    const p = st.parent;
    if (!p) {
      $('dash-title').textContent = 'Family dashboard';
      $('dash-sub').replaceChildren('No parent added yet. ', h('a', { href: 'setup.html' }, 'Add a parent'), ' to start daily calls.');
      ['btn-simulate', 'btn-edit'].forEach((id) => { $(id).setAttribute('aria-disabled', 'true'); });
      $('btn-realcall').disabled = true;
      return;
    }
    const r = p.relation || 'Amma';
    $('dash-title').textContent = r + ' · ' + p.name;
    $('dash-sub').textContent = [p.town, p.callTime ? 'daily call at ' + p.callTime : null].filter(Boolean).join(' — ') || 'Daily check-ins from the Nenapu call.';
    $('btn-simulate').href = 'call.html?parent=' + encodeURIComponent(p.id);
    $('btn-edit').href = 'setup.html?parent=' + encodeURIComponent(p.id);
    $('btn-edit').textContent = 'Edit ' + r + '\'s details';
    $('btn-realcall').textContent = 'Call ' + r + ' now (real phone)';
    $('btn-realcall').disabled = false;
    $('next-call').textContent = p.callTime ? 'Nenapu calls ' + r + ' every day at ' + p.callTime + '.' : '';
    $('tele-msg').hidden = true;
  }

  $('picker').addEventListener('change', (e) => {
    st.parent = st.parents.find((p) => p.id === e.target.value) || st.parent;
    const url = new URL(location.href);
    url.searchParams.set('parent', st.parent.id);
    history.replaceState(null, '', url);
    st.selectedDay = null;
    applyParent();
    loadReports();
    pollAlerts();
  });

  /* ---------- Reports ---------- */
  async function loadReports() {
    if (!st.parent) {
      $('today').replaceChildren(h('h2', null, 'Latest check-in'), h('p', { class: 'muted' }, 'Nothing yet.'));
      renderWeek();
      return;
    }
    try {
      st.reports = await api.reports(st.parent.id, 7) || [];
      pageMsg(null);
    } catch (e) {
      pageMsg('error', 'Could not load reports: ' + e.message);
      return;
    }
    renderToday();
    renderWeek();
  }

  function renderToday() {
    const box = $('today');
    const r = st.reports[0];
    const wa = $('btn-whatsapp');
    if (!r) {
      box.replaceChildren(h('h2', null, 'Latest check-in'),
        h('p', { class: 'muted' }, 'No calls yet. Simulate today\'s call to see the first report.'));
      wa.disabled = true;
      return;
    }
    const isToday = dayKey(r.date) === dayKey(Date.now());
    box.replaceChildren(
      h('h2', null, isToday ? 'Today' : 'Latest check-in'),
      reportCard(r, { relation: rel() })
    );
    wa.disabled = !r.whatsappText;
  }

  /** One-line insight across the last 7 days: tablets, repeated concerns, urgent days, missed calls. */
  function renderTrend(byDay) {
    const box = $('trend');
    if (!box) return;
    const days = Array.from(byDay.values());
    if (!days.length) { box.replaceChildren(); return; }
    const chips = [];
    const medDays = days.filter((r) => (r.medicines || []).some((m) => m.taken !== null && m.taken !== undefined));
    const allTaken = medDays.filter((r) => (r.medicines || []).every((m) => m.taken !== false)).length;
    if (medDays.length) {
      chips.push(h('span', { class: 'chip' + (allTaken < medDays.length ? ' warn' : '') },
        '💊 All tablets taken ' + allTaken + ' of ' + medDays.length + ' days'));
    }
    const concernDays = new Map();
    days.forEach((r) => {
      const seen = new Set();
      (r.concerns || []).forEach((c) => {
        if (c.kind === 'medical_question') return;
        const name = String(c.text || '').replace(/\s+(for|since)\b.*$/i, '').trim();
        if (!name || seen.has(name.toLowerCase())) return;
        seen.add(name.toLowerCase());
        concernDays.set(name, (concernDays.get(name) || 0) + 1);
      });
    });
    Array.from(concernDays.entries()).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 2)
      .forEach(([name, n]) => chips.push(h('span', { class: 'chip warn' }, '⚠️ ' + name + ' mentioned on ' + n + ' days')));
    const urgent = days.filter((r) => r.status === 'urgent').length;
    if (urgent) chips.push(h('span', { class: 'chip bad' }, '🚨 ' + urgent + ' urgent ' + (urgent === 1 ? 'day' : 'days')));
    const missed = days.filter((r) => r.status === 'missed' || r.status === 'incomplete').length;
    if (missed) chips.push(h('span', { class: 'chip warn' }, '📵 ' + missed + ' missed or incomplete ' + (missed === 1 ? 'call' : 'calls')));
    const moodLow = days.filter((r) => r.mood === 'low').length;
    if (moodLow >= 2) chips.push(h('span', { class: 'chip warn' }, '😔 Felt low on ' + moodLow + ' days'));
    if (chips.length === 1 && allTaken === medDays.length && !concernDays.size) chips.push(h('span', { class: 'chip' }, '🙂 A steady week'));
    box.replaceChildren(...chips);
  }

  function renderWeek() {
    const week = $('week');
    week.replaceChildren();
    const byDay = new Map();
    st.reports.forEach((r) => { const k = dayKey(r.date); if (!byDay.has(k)) byDay.set(k, r); }); // newest first wins
    renderTrend(byDay);
    const now = Date.now();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now - i * 86400000);
      const k = dayKey(d);
      const r = byDay.get(k);
      const dayNum = d.toLocaleDateString('en-IN', { day: 'numeric', timeZone: TZ });
      const label = i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: TZ });
      const btn = h('button', {
        class: 'day-btn' + (r ? '' : ' empty'), type: 'button',
        'aria-pressed': st.selectedDay === k ? 'true' : 'false',
        'aria-label': label + ' ' + dayNum + ': ' + (r ? (STATUS_LABEL[r.status] || r.status) : 'no call'),
        disabled: !r,
        onclick: () => { st.selectedDay = st.selectedDay === k ? null : k; renderWeek(); }
      }, [h('span', { class: 'dot ' + (r ? r.status : '') }), h('span', null, label), h('span', { class: 'small' }, dayNum)]);
      week.appendChild(btn);
    }
    const detail = $('day-detail');
    const sel = st.selectedDay && byDay.get(st.selectedDay);
    if (!sel) {
      detail.replaceChildren(h('p', { class: 'small muted', style: 'margin:8px 0 0' }, st.reports.length ? 'Tap a day to read that call.' : ''));
      return;
    }
    const tr = h('ul', { class: 'transcript', 'aria-label': 'Call transcript' });
    (sel.transcript || []).forEach((t) => {
      tr.appendChild(h('li', { class: t.speaker === 'parent' ? 'parent' : 'nenapu' }, [
        h('span', { class: 'spk' }, t.speaker === 'parent' ? rel() : 'Nenapu'), txt(t.text)
      ]));
    });
    detail.replaceChildren(
      h('div', { style: 'border-top:1px solid var(--line);padding-top:14px;margin-top:6px' }, [
        reportCard(sel, { relation: rel() }),
        h('h3', { style: 'margin-top:14px' }, 'Transcript'),
        (sel.transcript && sel.transcript.length) ? tr : h('p', { class: 'muted small' }, 'No transcript for this day.')
      ])
    );
  }

  $('btn-whatsapp').addEventListener('click', () => {
    const r = st.reports[0];
    if (!r || !r.whatsappText) return;
    window.open('https://wa.me/?text=' + encodeURIComponent(r.whatsappText), '_blank', 'noopener');
  });

  /* ---------- Alerts (poll every 3s) ---------- */
  async function pollAlerts() {
    let alerts;
    try {
      alerts = await api.alerts() || [];
    } catch (e) {
      return; // keep quiet; next poll retries
    }
    let fresh = false;
    alerts.forEach((a) => { if (!st.knownAlerts.has(a.id)) { st.knownAlerts.add(a.id); fresh = true; } });
    renderAlerts(alerts);
    if (fresh && !st.firstPoll) loadReports();
    st.firstPoll = false;
  }

  function renderAlerts(alerts) {
    const box = $('alerts');
    box.replaceChildren();
    const sorted = alerts.slice().sort((a, b) => (a.level === b.level ? (new Date(b.createdAt) - new Date(a.createdAt)) : a.level === 'urgent' ? -1 : 1));
    sorted.forEach((a) => {
      const p = st.parents.find((x) => x.id === a.parentId);
      const r = (p && p.relation) || 'Amma';
      const urgent = a.level === 'urgent';
      const actions = [];
      if (p && p.phone) actions.push(h('a', { class: 'btn', href: 'tel:' + p.phone.replace(/[^\d+]/g, '') }, '📞 Call ' + r));
      actions.push(h('button', { class: 'btn' + (p && p.phone ? ' secondary' : ''), type: 'button', onclick: (e) => ack(a, e.currentTarget) }, 'Mark as seen'));
      box.appendChild(h('section', { class: 'alert-banner ' + (urgent ? 'urgent' : 'warning'), role: urgent ? 'alert' : 'status' }, [
        h('h2', null, (urgent ? '🚨 ' : '⚠️ ') + (a.title || (urgent ? 'Urgent' : 'Warning'))),
        a.detail ? h('p', { style: 'margin:0' }, txt(a.detail)) : null,
        h('span', { class: 'when' }, [(p ? p.name + ' · ' : ''), timeAgo(a.createdAt)]),
        h('div', { class: 'btn-row' }, actions)
      ]));
    });
  }

  async function ack(a, btn) {
    btn.disabled = true;
    try {
      await api.ackAlert(a.id);
      pollAlerts();
    } catch (e) {
      btn.disabled = false;
      pageMsg('error', 'Could not mark the alert as seen: ' + e.message);
    }
  }

  /* ---------- Real phone call (telephony) ---------- */
  $('btn-realcall').addEventListener('click', async () => {
    if (!st.parent) return;
    const btn = $('btn-realcall');
    const box = $('tele-msg');
    btn.disabled = true;
    try {
      const r = await api.telephonyCall(st.parent.id);
      notice(box, 'info', (r && r.message) || 'Calling ' + rel() + ' now.');
    } catch (e) {
      if (e.body && e.body.error === 'key_not_set') {
        box.replaceChildren(h('div', { class: 'notice notice-warn', role: 'status' }, [
          h('strong', null, 'Real phone calls are not switched on yet. '),
          h('span', null, e.body.message || 'Telephony key not set.'),
          ' ',
          h('a', { href: 'call.html?parent=' + encodeURIComponent(st.parent.id) }, 'Simulate the call instead')
        ]));
        box.hidden = false;
      } else {
        notice(box, 'error', 'Could not place the call: ' + e.message);
      }
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- Reset demo ---------- */
  $('btn-reset').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Reset demo data?',
      body: 'This replaces all parents, reports and alerts with the original demo data. Recorded voice clips are kept.',
      okText: 'Reset demo data', danger: true
    });
    if (!ok) return;
    try {
      await api.resetDemo();
      st.knownAlerts.clear();
      st.firstPoll = true;
      st.selectedDay = null;
      await loadParents();
      await loadReports();
      await pollAlerts();
      pageMsg('info', 'Demo data reset.');
    } catch (e) {
      pageMsg('error', 'Could not reset demo data: ' + e.message);
    }
  });

  /* ---------- Boot ---------- */
  async function boot() {
    try {
      await loadParents();
    } catch (e) {
      pageMsg('error', 'Could not reach the Nenapu server: ' + e.message);
      $('today').replaceChildren(h('h2', null, 'Latest check-in'), h('p', { class: 'muted' }, 'Waiting for the server…'));
    }
    await loadReports();
    await pollAlerts();
    st.pollTimer = setInterval(pollAlerts, 3000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollAlerts(); });
  boot();
})();
