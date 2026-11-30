/* Nenapu — Demo Stage: Amma's phone (iframe) + live call panel + son's dashboard (iframe).
 * The call iframe posts events here only when embedded; see emit() in call.js. */
(function () {
  'use strict';
  const { api, h, txt, confirmDialog, notice, understoodChips, statusPill } = window.Nenapu;
  const $ = (id) => document.getElementById(id);

  const callFrame = $('pane-call');
  const famFrame = $('pane-family');
  const el = {
    state: $('live-state'), alert: $('live-alert'),
    tScroll: $('t-scroll'), tEmpty: $('t-empty'), tlines: $('tlines'),
    uScroll: $('u-scroll'), uEmpty: $('u-empty'), ugroups: $('ugroups'),
    msg: $('stage-msg'), fullDash: $('btn-fulldash')
  };

  const st = { parentId: null, parent: null, interim: null, urgentShown: false };
  const who = () => (st.parent && st.parent.relation) || 'Amma';
  const child = () => (st.parent && st.parent.childName) || 'the family';

  const STATE_TEXT = {
    loading: 'Loading…', ringing: 'Ringing', answered: 'Connected', speaking: 'Nenapu is speaking',
    listening: 'Listening', thinking: 'Understanding…', waiting: 'Waiting for a tap or typed answer',
    idle: 'On the call', ended: 'Call ended'
  };
  const STEP_TEXT = {
    med_morning: 'Morning tablets', med_afternoon: 'Afternoon tablets', med_night: 'Night tablets',
    food: 'Food', wellbeing: 'How are you today', followup_since: 'How long', message_child: 'Message for the family',
    incoming: 'Incoming call', hangup: 'Hang up', greeting: 'Greeting', closing: 'Closing'
  };

  function setState(s) {
    el.state.dataset.state = s;
    el.state.textContent = STATE_TEXT[s] || s;
  }

  // A live feed: newest line is always in view (also after the alert banner shrinks the panes).
  function stickToBottom(scroller, fn) {
    fn();
    scroller.scrollTop = scroller.scrollHeight;
  }
  function pinBoth() {
    requestAnimationFrame(() => { el.tScroll.scrollTop = el.tScroll.scrollHeight; el.uScroll.scrollTop = el.uScroll.scrollHeight; });
  }

  /* ---------- Transcript ---------- */
  function addLine(kind, node) {
    el.tEmpty.hidden = true;
    stickToBottom(el.tScroll, () => {
      if (st.interim && kind !== 'interim') { st.interim.remove(); st.interim = null; }
      el.tlines.appendChild(node);
    });
  }
  function sayLine(p) {
    addLine('nenapu', h('li', { class: 'tline nenapu' }, [
      h('span', { class: 'spk' }, 'Nenapu'),
      p.textKn ? h('span', { class: 'kn', lang: 'kn' }, p.textKn) : null,
      p.textEn ? h('span', { class: 'en' }, p.textEn) : null
    ]));
  }
  function heardInterim(p) {
    if (!p || !p.text) return;
    el.tEmpty.hidden = true;
    stickToBottom(el.tScroll, () => {
      if (!st.interim) {
        st.interim = h('li', { class: 'tline parent interim' }, [h('span', { class: 'spk' }, who() + ' (hearing…)'), h('span', { class: 'kn' })]);
        el.tlines.appendChild(st.interim);
      }
      const body = st.interim.querySelector('.kn');
      body.replaceChildren(txt(p.text));
    });
  }
  function heardFinal(p) {
    if (!p) return;
    if (p.silence) {
      addLine('system', h('li', { class: 'tline system' }, 'No answer heard (silence)'));
      return;
    }
    addLine('parent', h('li', { class: 'tline parent' }, [h('span', { class: 'spk' }, who()), h('span', { class: 'kn' }, txt(p.text || ''))]));
  }

  /* ---------- Understood chips ---------- */
  function addUnderstood(p) {
    const chips = understoodChips(p && p.understood);
    if (!chips.length) return;
    el.uEmpty.hidden = true;
    const row = h('div', { class: 'chips' }, chips.map((c) => h('div', { class: 'chip ' + (c.cls || '') }, txt(c.text))));
    const label = STEP_TEXT[p.step] || p.step || '';
    stickToBottom(el.uScroll, () => {
      el.ugroups.appendChild(h('div', { class: 'ugroup' }, [
        label ? h('span', { class: 'ustep' }, [label, p.heard ? h('span', { lang: 'kn', style: 'font-weight:400' }, ' · “' + p.heard + '”') : null]) : null,
        row
      ]));
    });
  }

  // "URGENT: Amma mentioned chest pain" → "Amma mentioned chest pain" (the dashboard shows the full alert).
  const shortTitle = (t) => String(t || '').replace(/^\s*(urgent|warning)\s*:\s*/i, '');

  function showAlert(a) {
    if (!a) return;
    if (a.level === 'urgent') {
      st.urgentShown = true;
      el.alert.replaceChildren(h('div', { class: 'live-banner urgent', role: 'alert' }, [
        h('strong', null, '🚨 Urgent alert sent to ' + child()),
        h('span', null, txt(shortTitle(a.title) || 'Urgent'))
      ]));
    } else if (!st.urgentShown) {
      el.alert.replaceChildren(h('div', { class: 'live-banner warning', role: 'status' }, [
        h('strong', null, 'Alert sent to ' + child()),
        h('span', null, txt(shortTitle(a.title) || 'Warning'))
      ]));
    }
    pinBoth();
    // Nudge the dashboard so its banner appears without waiting for the next 3s poll.
    try { famFrame.contentDocument.dispatchEvent(new Event('visibilitychange')); } catch (_) { /* */ }
  }

  function done(p) {
    setState('ended');
    const bits = [p && p.title ? p.title : 'Call ended', p && p.duration ? p.duration : null].filter(Boolean).join(' · ');
    const li = h('li', { class: 'tline system' }, [bits, p && p.report ? ' ' : null, p && p.report ? statusPill(p.report.status) : null]);
    addLine('system', li);
    if (p && p.report && p.report.summaryEn) addLine('system', h('li', { class: 'tline system' }, txt(p.report.summaryEn)));
    try { famFrame.contentWindow.location.reload(); } catch (_) { /* */ }
  }

  function clearPanel() {
    st.interim = null;
    st.urgentShown = false;
    el.tlines.replaceChildren();
    el.ugroups.replaceChildren();
    el.alert.replaceChildren();
    el.tEmpty.hidden = false;
    el.uEmpty.hidden = false;
    setState('loading');
  }

  /* ---------- Messages from the call iframe ---------- */
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    if (e.source !== callFrame.contentWindow) return;
    const d = e.data;
    if (!d || d.source !== 'nenapu-call' || typeof d.type !== 'string') return;
    const p = d.payload;
    switch (d.type) {
      case 'reset': clearPanel(); break;
      case 'state':
        if (p && p.parent) st.parent = p.parent;
        if (p && p.state) setState(p.state);
        break;
      case 'say': sayLine(p || {}); break;
      case 'heard-interim': heardInterim(p); break;
      case 'heard': heardFinal(p); break;
      case 'understood': addUnderstood(p || {}); break;
      case 'alert': showAlert(p); break;
      case 'done': done(p); break;
      default: break;
    }
  });

  /* ---------- Frames + quick triggers ---------- */
  async function pickParent() {
    try {
      const wanted = new URLSearchParams(location.search).get('parent');
      const parents = (await api.parents()) || [];
      const p = parents.find((x) => x.id === wanted) || parents[0];
      st.parentId = p ? p.id : null;
    } catch (e) { st.parentId = null; /* panes show their own friendly error */ }
  }
  function q() { return st.parentId ? 'parent=' + encodeURIComponent(st.parentId) + '&' : ''; }
  function loadCall() { clearPanel(); callFrame.src = 'call.html?' + q() + 'embed=1'; }
  function loadFamily() { famFrame.src = 'family.html?' + q() + 'embed=1'; }
  function syncLinks() { el.fullDash.href = 'family.html' + (st.parentId ? '?parent=' + encodeURIComponent(st.parentId) : ''); }

  $('btn-newcall').addEventListener('click', () => { el.msg.hidden = true; loadCall(); });

  $('btn-reset').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Reset demo data?',
      body: 'This replaces all parents, reports and alerts with the original demo data and starts a new call. Recorded voice clips are kept.',
      okText: 'Reset demo data', danger: true
    });
    if (!ok) return;
    try {
      await api.resetDemo();
      await pickParent();
      syncLinks();
      loadCall();
      loadFamily();
      notice(el.msg, 'info', 'Demo data reset. A new call is ringing.');
      setTimeout(() => { el.msg.hidden = true; }, 4000);
    } catch (e) {
      notice(el.msg, 'error', 'Could not reset demo data: ' + e.message);
    }
  });

  (async function boot() {
    await pickParent();
    syncLinks();
    loadCall();
    loadFamily();
  })();
})();
