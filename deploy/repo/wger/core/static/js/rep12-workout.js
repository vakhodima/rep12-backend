/*
 * REP12 — Active workout fullscreen view.
 *
 * Adds a "Начать тренировку" button on the dashboard routine card and
 * a fullscreen overlay that walks the user through today's sets one at
 * a time: name + image, target, inputs for reps/weight/RIR, log button,
 * rest timer. Stays inside the page — no navigation, no lost state.
 *
 * Wger endpoints used:
 *   GET  /api/v2/routine/<id>/date-sequence-display/
 *   GET  /api/v2/exerciseinfo/<id>/
 *   POST /api/v2/workoutsession/
 *   POST /api/v2/workoutlog/
 *   PATCH /api/v2/workoutsession/<id>/
 *
 * Progress is mirrored to localStorage so an accidental reload resumes.
 */
(function () {
  'use strict';

  const RU_LANG_ID = 5;
  const LS_KEY = 'r12-workout-state';

  // ---------- Tiny helpers ----------
  function csrfToken() {
    const m = document.cookie.match(/csrftoken=([^;]+)/);
    return m ? m[1] : '';
  }
  async function api(method, url, body) {
    const opts = {
      method, credentials: 'include',
      headers: { 'Accept': 'application/json', 'X-CSRFToken': csrfToken() },
    };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const r = await fetch(url, opts);
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      throw new Error('HTTP ' + r.status + ' ' + url + ' ' + t.slice(0, 200));
    }
    return r.status === 204 ? null : r.json();
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;' })[c]);
  }
  function todayISO() { return new Date().toISOString().slice(0, 10); }
  function nowISO() { return new Date().toISOString().replace(/\.\d+Z$/, 'Z'); }

  // ---------- Exercise info cache ----------
  const exCache = new Map();
  async function getExercise(id) {
    if (exCache.has(id)) return exCache.get(id);
    const info = await api('GET', '/api/v2/exerciseinfo/' + id + '/');
    exCache.set(id, info);
    return info;
  }
  function pickTranslation(info) {
    const ts = info.translations || [];
    return ts.find(t => t.language === RU_LANG_ID)
        || ts.find(t => t.language === 2)
        || ts[0]
        || { name: 'Упражнение', description: '' };
  }

  // ---------- Active workout state ----------
  //   plan = array of { slotIdx, setIdx, repeat, slot, set, exerciseInfo }
  //   idx  = current step index
  //   logs = array of created workoutlog ids (for resume)
  //   sessionId = workoutsession.id
  //   routineId = routine.id
  //   iteration = iteration number
  let state = null;

  function saveState() {
    if (!state) return;
    localStorage.setItem(LS_KEY, JSON.stringify({
      routineId: state.routineId, sessionId: state.sessionId,
      iteration: state.iteration, idx: state.idx, logs: state.logs, date: state.date,
    }));
  }
  function loadState() {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); }
    catch { return null; }
  }
  function clearState() { localStorage.removeItem(LS_KEY); }

  // ---------- Build a flat plan from date-sequence ----------
  // Each wger "set" can repeat N times (sets=3 → 3 identical sets of one exercise).
  async function buildPlan(routineId, dayEntry) {
    const steps = [];
    const slots = dayEntry.slots || [];
    for (let si = 0; si < slots.length; si++) {
      const slot = slots[si];
      // Superset support: interleave the slot's sets: [a1 b1 a2 b2 a3 b3].
      const setsPerEntry = slot.sets || [];
      const repeats = Math.max(...setsPerEntry.map(s => Number(s.sets) || 1), 1);
      for (let r = 0; r < repeats; r++) {
        for (let ei = 0; ei < setsPerEntry.length; ei++) {
          const set = setsPerEntry[ei];
          const maxR = Number(set.sets) || 1;
          if (r >= maxR) continue;
          let info = null;
          try { info = await getExercise(set.exercise); } catch {}
          steps.push({
            slotIdx: si, entryIdx: ei, repeat: r,
            slot_entry_id: set.slot_entry_id,
            exercise: set.exercise,
            target: {
              weight: set.weight, weight_unit: set.weight_unit,
              reps: set.repetitions, reps_unit: set.repetitions_unit,
              rir: set.rir, rest: set.rest,
            },
            info,
            slot,
          });
        }
      }
    }
    return steps;
  }

  // ---------- Overlay UI ----------
  let rootEl = null;
  function ensureRoot() {
    if (rootEl) return;
    rootEl = document.createElement('div');
    rootEl.className = 'r12-workout-root';
    rootEl.innerHTML = [
      '<div class="r12-wo-overlay"></div>',
      '<section class="r12-wo-screen" role="dialog" aria-modal="true" aria-label="Тренировка">',
      '  <header class="r12-wo-head">',
      '    <button class="r12-wo-abort" type="button" aria-label="Завершить">×</button>',
      '    <div class="r12-wo-progress"><div class="r12-wo-progress-fill"></div></div>',
      '    <div class="r12-wo-step"></div>',
      '  </header>',
      '  <div class="r12-wo-body"></div>',
      '</section>',
    ].join('');
    document.body.appendChild(rootEl);
    rootEl.querySelector('.r12-wo-abort').addEventListener('click', abortWorkout);
    document.addEventListener('keydown', ev => {
      if (!rootEl.classList.contains('is-open')) return;
      if (ev.key === 'Escape') abortWorkout();
    });
  }

  function show() { ensureRoot(); rootEl.classList.add('is-open'); document.body.classList.add('r12-wo-lock'); }
  function hide() { if (!rootEl) return; rootEl.classList.remove('is-open'); document.body.classList.remove('r12-wo-lock'); }

  function fmtTarget(target) {
    const parts = [];
    if (target.reps != null && target.reps !== '') parts.push(target.reps + ' повт.');
    if (target.weight != null && target.weight !== '') parts.push(target.weight + ' кг');
    if (target.rir != null && target.rir !== '') parts.push('RIR ' + target.rir);
    return parts.join(' · ') || 'Свободный подход';
  }

  function render() {
    if (!state) return;
    const total = state.plan.length;
    const idx = state.idx;
    const done = idx;
    const fill = rootEl.querySelector('.r12-wo-progress-fill');
    fill.style.width = (100 * done / total) + '%';
    rootEl.querySelector('.r12-wo-step').textContent = 'Подход ' + Math.min(idx + 1, total) + ' из ' + total;

    const body = rootEl.querySelector('.r12-wo-body');
    if (idx >= total) { renderFinish(body); return; }

    const step = state.plan[idx];
    const info = step.info;
    const t = info ? pickTranslation(info) : { name: 'Упражнение #' + step.exercise };
    const image = info && (info.images || []).find(i => i.is_main) || (info && (info.images || [])[0]) || null;
    const target = step.target;
    const prevReps = target.reps != null ? target.reps : '';
    const prevWeight = target.weight != null ? target.weight : '';

    body.innerHTML = [
      '<div class="r12-wo-card">',
      '  <h2 class="r12-wo-name">' + esc(t.name) + '</h2>',
      image ? '<div class="r12-wo-image"><img src="' + esc(image.image) + '" alt=""/></div>' : '<div class="r12-wo-image r12-wo-image-empty">Нет изображения</div>',
      '  <div class="r12-wo-target">План: <strong>' + esc(fmtTarget(target)) + '</strong></div>',
      '  <form class="r12-wo-form" novalidate>',
      '    <label class="r12-wo-field"><span>Повторения</span><input name="reps" type="number" inputmode="decimal" min="0" step="0.5" value="' + esc(prevReps) + '" required></label>',
      '    <label class="r12-wo-field"><span>Вес, кг</span><input name="weight" type="number" inputmode="decimal" min="0" step="0.5" value="' + esc(prevWeight) + '"></label>',
      '    <label class="r12-wo-field"><span>RIR</span><input name="rir" type="number" inputmode="numeric" min="0" max="10" step="1"></label>',
      '    <button class="r12-wo-log" type="submit">Записать подход</button>',
      '  </form>',
      '  <div class="r12-wo-nav">',
      idx > 0 ? '<button class="r12-wo-back" type="button">← Назад</button>' : '<span></span>',
      '    <button class="r12-wo-skip" type="button">Пропустить</button>',
      '  </div>',
      '</div>',
    ].join('');

    body.querySelector('.r12-wo-form').addEventListener('submit', async ev => {
      ev.preventDefault();
      const f = ev.target;
      const btn = f.querySelector('.r12-wo-log');
      btn.disabled = true; btn.textContent = 'Сохраняю…';
      try {
        await logSet({
          reps: Number(f.reps.value) || 0,
          weight: f.weight.value ? Number(f.weight.value) : null,
          rir: f.rir.value ? Number(f.rir.value) : null,
        }, step);
        state.idx += 1; saveState();
        // Show rest timer if this wasn't the last set and rest is known
        const nextStep = state.plan[state.idx];
        const restSec = Number(step.target.rest) || 0;
        if (nextStep && restSec > 0) renderRestTimer(restSec);
        else render();
      } catch (e) {
        console.warn('[r12 workout] log failed', e);
        btn.disabled = false; btn.textContent = 'Записать подход';
        alert('Не удалось сохранить подход: ' + e.message);
      }
    });
    body.querySelector('.r12-wo-skip').addEventListener('click', () => {
      state.idx += 1; saveState(); render();
    });
    const backBtn = body.querySelector('.r12-wo-back');
    if (backBtn) backBtn.addEventListener('click', () => {
      state.idx = Math.max(0, state.idx - 1);
      saveState(); render();
    });
  }

  function renderRestTimer(seconds) {
    const body = rootEl.querySelector('.r12-wo-body');
    let remaining = seconds;
    body.innerHTML = [
      '<div class="r12-wo-rest">',
      '  <div class="r12-wo-rest-label">Отдых</div>',
      '  <div class="r12-wo-rest-time"></div>',
      '  <button type="button" class="r12-wo-skip-rest">Пропустить отдых</button>',
      '</div>',
    ].join('');
    const timeEl = body.querySelector('.r12-wo-rest-time');
    function fmt(s) { const m = Math.floor(s/60); const ss = String(s%60).padStart(2,'0'); return m + ':' + ss; }
    timeEl.textContent = fmt(remaining);
    const tick = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) { clearInterval(tick); render(); return; }
      timeEl.textContent = fmt(remaining);
    }, 1000);
    body.querySelector('.r12-wo-skip-rest').addEventListener('click', () => {
      clearInterval(tick);
      render();
    });
  }

  function renderFinish(body) {
    body.innerHTML = [
      '<div class="r12-wo-finish">',
      '  <div class="r12-wo-finish-icon" aria-hidden="true">✓</div>',
      '  <h2>Готово!</h2>',
      '  <p class="r12-wo-finish-sub">Тренировка записана.</p>',
      '  <label class="r12-wo-field"><span>Впечатление</span>',
      '    <select name="impression">',
      '      <option value="2" selected>Нейтрально</option>',
      '      <option value="3">Отлично</option>',
      '      <option value="1">Тяжело</option>',
      '    </select>',
      '  </label>',
      '  <label class="r12-wo-field"><span>Заметка (необязательно)</span><textarea name="notes" rows="3"></textarea></label>',
      '  <button class="r12-wo-log" type="button">Завершить</button>',
      '</div>',
    ].join('');
    body.querySelector('.r12-wo-log').addEventListener('click', async ev => {
      const btn = ev.currentTarget;
      btn.disabled = true; btn.textContent = 'Сохраняю…';
      const impression = body.querySelector('select[name="impression"]').value;
      const notes = body.querySelector('textarea[name="notes"]').value || '';
      try {
        await api('PATCH', '/api/v2/workoutsession/' + state.sessionId + '/', {
          time_end: new Date().toTimeString().slice(0, 5),
          impression, notes,
        });
        clearState();
        hide();
        // soft-reload dashboard to reflect logged state
        if (/\/dashboard/.test(location.pathname)) location.reload();
      } catch (e) {
        console.warn('[r12 workout] session end failed', e);
        btn.disabled = false; btn.textContent = 'Завершить';
        alert('Не удалось закрыть сессию: ' + e.message);
      }
    });
  }

  async function logSet(values, step) {
    const payload = {
      session: state.sessionId,
      routine: state.routineId,
      iteration: state.iteration,
      slot_entry: step.slot_entry_id,
      exercise: step.exercise,
      repetitions: values.reps,
      repetitions_unit: step.target.reps_unit || 1,
      weight: values.weight,
      weight_unit: step.target.weight_unit || 1,
      rir: values.rir,
      date: nowISO(),
    };
    const created = await api('POST', '/api/v2/workoutlog/', payload);
    state.logs.push(created.id);
  }

  async function abortWorkout() {
    if (!state) { hide(); return; }
    const sure = state.idx >= state.plan.length
      ? true
      : confirm('Завершить тренировку? Записанные подходы сохранятся.');
    if (!sure) return;
    try {
      await api('PATCH', '/api/v2/workoutsession/' + state.sessionId + '/', {
        time_end: new Date().toTimeString().slice(0, 5),
      });
    } catch {}
    clearState(); hide();
  }

  async function startWorkout(routineId) {
    show();
    ensureRoot();
    rootEl.querySelector('.r12-wo-body').innerHTML = '<div class="r12-wo-loading">Готовим тренировку…</div>';

    const seq = await api('GET', '/api/v2/routine/' + routineId + '/date-sequence-display/');
    const today = todayISO();
    let entry = seq.find(s => s.date === today && !s.day.is_rest && s.day.id);
    if (!entry) entry = seq.find(s => s.date >= today && !s.day.is_rest && s.day.id);
    if (!entry) entry = seq.find(s => !s.day.is_rest && s.day.id);
    if (!entry) {
      rootEl.querySelector('.r12-wo-body').innerHTML = '<div class="r12-wo-loading">В программе пока нет дней для тренировки.</div>';
      return;
    }

    const plan = await buildPlan(routineId, entry);
    if (!plan.length) {
      rootEl.querySelector('.r12-wo-body').innerHTML = '<div class="r12-wo-loading">В этом дне нет упражнений.</div>';
      return;
    }

    // Reuse today's session if one already exists (uniq constraint on
    // date+user+routine), otherwise create a new one.
    let session;
    try {
      const existing = await api('GET', '/api/v2/workoutsession/?routine=' + routineId + '&date=' + entry.date);
      if (existing && existing.results && existing.results.length) {
        session = existing.results[0];
      }
    } catch {}
    if (!session) {
      session = await api('POST', '/api/v2/workoutsession/', {
        routine: routineId,
        day: entry.day.id,
        date: entry.date,
        time_start: new Date().toTimeString().slice(0, 5),
        impression: '2',
      });
    }

    state = {
      routineId, sessionId: session.id, iteration: entry.iteration,
      date: entry.date, idx: 0, logs: [], plan,
    };
    saveState();
    render();
  }

  // ---------- Dashboard button ----------
  // Cache: routineId -> 'ok' | 'rest' | null (not loaded)
  const todayStatus = new Map();

  async function isTrainingDayToday(routineId) {
    if (todayStatus.has(routineId)) return todayStatus.get(routineId) === 'ok';
    try {
      const seq = await api('GET', '/api/v2/routine/' + routineId + '/date-sequence-display/');
      const today = todayISO();
      const todayEntry = seq.find(s => s.date === today);
      if (!todayEntry) { todayStatus.set(routineId, 'no-day'); return false; }
      if (todayEntry.day.is_rest) { todayStatus.set(routineId, 'rest'); return false; }
      const hasSlots = (todayEntry.slots || []).some(sl => (sl.sets || []).length);
      todayStatus.set(routineId, hasSlots ? 'ok' : 'no-day');
      return hasSlots;
    } catch {
      todayStatus.set(routineId, 'error'); return false;
    }
  }

  async function injectDashboardButton() {
    if (!/\/dashboard(\/|$)/.test(location.pathname)) return;
    if (document.getElementById('r12-wo-start')) return;

    const details = [...document.querySelectorAll('a[href*="/routine/"]')].find(a => /посмотреть детали/i.test(a.textContent));
    if (!details) return;
    const routineMatch = details.getAttribute('href').match(/\/routine\/(\d+)\/view/);
    if (!routineMatch) return;
    const routineId = routineMatch[1];

    const ok = await isTrainingDayToday(routineId);
    if (!ok) {
      // Show a dim badge with status instead of the CTA.
      if (!details.parentElement.querySelector('.r12-wo-rest-note')) {
        const status = todayStatus.get(routineId);
        const note = document.createElement('span');
        note.className = 'r12-wo-rest-note';
        note.textContent = status === 'rest' ? 'Сегодня день отдыха' : 'Сегодня нет тренировки';
        details.parentElement.insertBefore(note, details);
      }
      return;
    }

    const btn = document.createElement('button');
    btn.id = 'r12-wo-start';
    btn.type = 'button';
    btn.className = 'r12-wo-start-btn';
    btn.textContent = 'Начать тренировку';
    btn.addEventListener('click', () => { startWorkout(routineId).catch(e => { console.warn('[r12]', e); alert('Не удалось начать: ' + e.message); }); });
    details.parentElement.insertBefore(btn, details);
  }

  function boot() {
    injectDashboardButton();
    const obs = new MutationObserver(() => injectDashboardButton());
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
