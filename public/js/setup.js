/* Nenapu — add / edit a parent. */
(function () {
  'use strict';
  const { api, h, param, notice } = window.Nenapu;
  const $ = (id) => document.getElementById(id);
  const form = $('parent-form');
  const medList = $('med-list');
  const editId = param('parent');
  let editing = null;
  let medSeq = 0;

  function medRow(m) {
    m = m || {};
    const n = ++medSeq;
    const row = h('div', { class: 'med-row', dataset: { id: m.id || '' } }, [
      h('div', { class: 'field' }, [
        h('label', { for: 'med-name-' + n }, 'Medicine name'),
        h('input', { id: 'med-name-' + n, class: 'med-name', type: 'text', autocomplete: 'off', placeholder: 'BP tablet (Amlodipine)', value: m.name || '' })
      ]),
      h('div', { class: 'field' }, [
        h('label', { for: 'med-slot-' + n }, 'When'),
        h('select', { id: 'med-slot-' + n, class: 'med-slot' }, ['morning', 'afternoon', 'night'].map((s) =>
          h('option', { value: s, selected: (m.slot || 'morning') === s }, s[0].toUpperCase() + s.slice(1))))
      ]),
      h('button', { class: 'btn btn-ghost btn-small', type: 'button', 'aria-label': 'Remove this medicine', onclick: () => { row.remove(); } }, 'Remove')
    ]);
    medList.appendChild(row);
    return row;
  }

  $('add-med').addEventListener('click', () => { medRow().querySelector('.med-name').focus(); });

  function setErr(id, msg) {
    const e = $(id + '-err');
    if (e) e.textContent = msg || '';
    const input = $(id);
    if (input) {
      input.closest('.field').classList.toggle('invalid', !!msg);
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      if (e) input.setAttribute('aria-describedby', id + '-err');
    }
  }

  function collect() {
    const fd = new FormData(form);
    return {
      name: (fd.get('name') || '').trim(),
      relation: fd.get('relation') || 'Amma',
      childName: (fd.get('childName') || '').trim(),
      childRelation: fd.get('childRelation') || 'son',
      town: (fd.get('town') || '').trim(),
      phone: (fd.get('phone') || '').trim(),
      callTime: fd.get('callTime') || '08:30',
      language: 'kn',
      medicines: Array.from(medList.querySelectorAll('.med-row')).map((r) => {
        const m = { name: r.querySelector('.med-name').value.trim(), slot: r.querySelector('.med-slot').value };
        if (r.dataset.id) m.id = r.dataset.id;
        return m;
      }).filter((m) => m.name)
    };
  }

  function validate(p) {
    let first = null;
    const fail = (id, msg) => { setErr(id, msg); if (!first) first = id; };
    ['name', 'childName', 'phone', 'callTime'].forEach((id) => setErr(id, ''));
    $('meds-err').textContent = '';
    if (!p.name) fail('name', 'Enter the parent\'s name.');
    if (!p.childName) fail('childName', 'Enter your name so Nenapu can say who it is calling for.');
    const digits = p.phone.replace(/\D/g, '');
    if (!p.phone) fail('phone', 'Enter their phone number.');
    else if (digits.length < 10 || digits.length > 13) fail('phone', 'Use a 10-digit mobile number, with or without +91.');
    if (!/^\d{2}:\d{2}$/.test(p.callTime)) fail('callTime', 'Pick a time, for example 08:30.');
    const blank = Array.from(medList.querySelectorAll('.med-row')).some((r) => !r.querySelector('.med-name').value.trim());
    if (blank) { $('meds-err').textContent = 'Give every medicine a name, or remove the empty row.'; if (!first) first = 'med-list'; }
    if (first) {
      const target = first === 'med-list' ? medList.querySelector('.med-name') : $(first);
      if (target) target.focus();
    }
    return !first;
  }

  form.addEventListener('input', (e) => {
    const id = e.target.id;
    if (['name', 'childName', 'phone', 'callTime'].includes(id)) setErr(id, '');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const p = collect();
    if (!validate(p)) return;
    const btn = $('save-btn');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const saved = editing ? await api.updateParent(editing.id, p) : await api.createParent(p);
      const id = (saved && saved.id) || (editing && editing.id);
      location.href = 'family.html' + (id ? '?parent=' + encodeURIComponent(id) : '');
    } catch (err) {
      notice($('form-msg'), 'error', 'Could not save: ' + err.message);
      $('form-msg').scrollIntoView({ block: 'nearest' });
      btn.disabled = false;
      btn.textContent = editing ? 'Save changes' : 'Save parent';
    }
  });

  function fill(p) {
    $('name').value = p.name || '';
    $('relation').value = ['Amma', 'Appa', 'Ajji', 'Ajja'].includes(p.relation) ? p.relation : 'Amma';
    if (p.relation && !['Amma', 'Appa', 'Ajji', 'Ajja'].includes(p.relation)) {
      $('relation').appendChild(h('option', { value: p.relation, selected: true }, p.relation));
    }
    $('childName').value = p.childName || '';
    const cr = form.querySelector('input[name="childRelation"][value="' + (p.childRelation === 'daughter' ? 'daughter' : 'son') + '"]');
    if (cr) cr.checked = true;
    $('town').value = p.town || '';
    $('phone').value = p.phone || '';
    $('callTime').value = p.callTime || '08:30';
    medList.replaceChildren();
    (p.medicines || []).forEach(medRow);
  }

  async function boot() {
    if (!editId) { medRow(); return; }
    $('form-title').textContent = 'Edit details';
    $('save-btn').textContent = 'Save changes';
    $('cancel-link').href = 'family.html?parent=' + encodeURIComponent(editId);
    try {
      const parents = await api.parents();
      editing = (parents || []).find((p) => p.id === editId) || null;
      if (!editing) {
        notice($('form-msg'), 'warn', 'That parent was not found. Fill in the form to add a new one.');
        $('form-title').textContent = 'Add a parent';
        $('save-btn').textContent = 'Save parent';
        medRow();
        return;
      }
      $('form-title').textContent = 'Edit ' + (editing.relation || '') + '\'s details';
      fill(editing);
    } catch (e) {
      notice($('form-msg'), 'error', 'Could not load details: ' + e.message);
    }
  }
  boot();
})();
