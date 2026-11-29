/* Nenapu — Voice Studio: record every prompt once. */
(function () {
  'use strict';
  const { api, h, notice } = window.Nenapu;
  const voice = window.NenapuVoice;
  const $ = (id) => document.getElementById(id);

  const st = { clips: [], active: null, stream: null, player: null };
  const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

  function pickMime() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    const opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    return opts.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  }

  function msg(kind, text) {
    if (!text) { $('studio-msg').hidden = true; return; }
    notice($('studio-msg'), kind, text);
  }

  function progress() {
    const total = st.clips.length;
    const done = st.clips.filter((c) => c.recorded).length;
    $('progress-text').textContent = total ? done + ' of ' + total + ' recorded' : 'No prompts found';
    $('progress-bar').style.width = total ? Math.round((done / total) * 100) + '%' : '0%';
  }

  function stopPlayer() {
    if (st.player) { try { st.player.pause(); } catch (_) { /* */ } st.player = null; }
    voice.stop();
  }

  function renderClip(c) {
    const statusText = (x) => x.source === 'default' ? '✅ Default voice (bundled)' : x.recorded ? '✅ Recorded' : 'Not recorded yet';
    const status = h('span', null, statusText(c));
    const playBtn = h('button', { class: 'btn btn-outline btn-small', type: 'button' }, '▶ Play');
    const recBtn = h('button', { class: 'btn btn-rec btn-small', type: 'button', disabled: !canRecord }, c.recorded ? '● Record again' : '● Record');
    const saveBtn = h('button', { class: 'btn btn-primary btn-small', type: 'button', hidden: true }, 'Save');
    const discardBtn = h('button', { class: 'btn btn-ghost btn-small', type: 'button', hidden: true }, 'Discard');
    const delBtn = h('button', { class: 'btn btn-ghost btn-small', type: 'button', hidden: c.source !== 'custom' }, 'Delete');
    const preview = h('audio', { controls: true, hidden: true, preload: 'none' });
    const rowMsg = h('p', { class: 'small', style: 'margin:0', 'aria-live': 'polite' });

    const li = h('li', { class: 'clip' + (c.recorded ? ' done' : ''), id: 'clip-' + c.id }, [
      h('div', null, [
        h('p', { class: 'kn', lang: 'kn' }, c.textKn || ''),
        h('p', { class: 'en' }, c.textEn || '')
      ]),
      h('div', { class: 'meta' }, [h('code', null, c.id), status]),
      preview,
      h('div', { class: 'btn-row' }, [playBtn, recBtn, saveBtn, discardBtn, delBtn]),
      rowMsg
    ]);

    let recorder = null;
    let chunks = [];
    let blob = null;
    let previewUrl = null;
    let startedAt = 0;
    let tick = null;

    const resetPreview = () => {
      blob = null;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = null;
      preview.hidden = true;
      preview.removeAttribute('src');
      saveBtn.hidden = discardBtn.hidden = true;
    };

    playBtn.addEventListener('click', async () => {
      stopPlayer();
      if (c.recorded && c.url) {
        st.player = new Audio(c.url + (c.url.includes('?') ? '&' : '?') + 't=' + Date.now());
        st.player.play().catch(() => { rowMsg.textContent = 'Could not play the recording.'; });
      } else {
        rowMsg.textContent = 'No recording yet — playing the fallback voice.';
        await voice.speak({ clipId: null, textKn: c.textKn, textEn: c.textEn });
        rowMsg.textContent = '';
      }
    });

    recBtn.addEventListener('click', async () => {
      if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
      if (st.active && st.active !== li) { rowMsg.textContent = 'Finish the other recording first.'; return; }
      stopPlayer();
      resetPreview();
      try {
        if (!st.stream) st.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch (e) {
        msg('error', 'Microphone is blocked. Allow the mic for this site (lock icon in the address bar), then try again.');
        return;
      }
      const mime = pickMime();
      try {
        recorder = new MediaRecorder(st.stream, mime ? { mimeType: mime } : undefined);
      } catch (e) {
        rowMsg.textContent = 'This browser cannot record audio. Try Chrome.';
        return;
      }
      chunks = [];
      recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        clearInterval(tick);
        st.active = null;
        recBtn.classList.remove('recording');
        recBtn.textContent = c.recorded ? '● Record again' : '● Record';
        blob = new Blob(chunks, { type: (recorder.mimeType || mime || 'audio/webm').split(';')[0] });
        if (!blob.size) { rowMsg.textContent = 'Nothing was recorded. Try again.'; return; }
        previewUrl = URL.createObjectURL(blob);
        preview.src = previewUrl;
        preview.hidden = false;
        saveBtn.hidden = discardBtn.hidden = false;
        rowMsg.textContent = 'Listen to the preview, then save it.';
      };
      recorder.start();
      st.active = li;
      startedAt = Date.now();
      recBtn.classList.add('recording');
      recBtn.textContent = '■ Stop';
      rowMsg.replaceChildren(h('span', { class: 'rec-dot', 'aria-hidden': 'true' }), ' Recording… 0s');
      tick = setInterval(() => {
        const s = Math.round((Date.now() - startedAt) / 1000);
        rowMsg.replaceChildren(h('span', { class: 'rec-dot', 'aria-hidden': 'true' }), ' Recording… ' + s + 's');
        if (s >= 30) recorder.stop(); // prompts are short
      }, 500);
    });

    discardBtn.addEventListener('click', () => { resetPreview(); rowMsg.textContent = ''; });

    saveBtn.addEventListener('click', async () => {
      if (!blob) return;
      saveBtn.disabled = true;
      rowMsg.textContent = 'Saving…';
      try {
        // Contract: audio/webm (or audio/*). Chrome/Firefox record webm; Safari records mp4.
        const typed = blob.type === 'audio/webm' ? blob : new Blob([blob], { type: blob.type || 'audio/webm' });
        const saved = await api.saveClip(c.id, typed);
        c.recorded = true;
        c.source = 'custom';
        c.url = (saved && saved.url) || '/clips/' + c.id + '.webm';
        resetPreview();
        li.classList.add('done');
        status.textContent = '✅ Recorded';
        recBtn.textContent = '● Record again';
        delBtn.hidden = false;
        rowMsg.textContent = 'Saved. Calls will use this recording.';
        voice.loadClips(true);
        progress();
      } catch (e) {
        rowMsg.textContent = 'Could not save: ' + e.message;
      } finally {
        saveBtn.disabled = false;
      }
    });

    delBtn.addEventListener('click', async () => {
      delBtn.disabled = true;
      try {
        const after = await api.deleteClip(c.id);
        c.recorded = !!(after && after.recorded);
        c.source = (after && after.source) || null;
        c.url = (after && after.url) || null;
        li.classList.toggle('done', c.recorded);
        status.textContent = statusText(c);
        recBtn.textContent = c.recorded ? '● Record again' : '● Record';
        delBtn.hidden = true;
        rowMsg.textContent = c.source === 'default' ? 'Your recording was deleted. Calls use the default voice again.' : 'Recording deleted.';
        voice.loadClips(true);
        progress();
      } catch (e) {
        rowMsg.textContent = 'Could not delete: ' + e.message;
      } finally {
        delBtn.disabled = false;
      }
    });

    return li;
  }

  async function boot() {
    if (!canRecord) msg('warn', 'This browser cannot record audio. Open Voice Studio in Chrome to record. You can still play the prompts.');
    try {
      st.clips = await api.clips() || [];
    } catch (e) {
      $('progress-text').textContent = 'Could not load prompts';
      msg('error', 'Could not reach the Nenapu server: ' + e.message);
      return;
    }
    const list = $('clips');
    list.replaceChildren();
    st.clips.forEach((c) => list.appendChild(renderClip(c)));
    progress();
  }
  boot();
})();
