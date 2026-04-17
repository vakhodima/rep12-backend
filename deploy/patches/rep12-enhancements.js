/*
 * REP12 enhancements — overlay on top of wger React bundle.
 * Adds features that would otherwise require editing the minified main.js.
 *
 * Current:
 *  - Bottom-sheet with exercise description on the routine builder page.
 *  - Hide stale "no exercises" warning when slot already has exercises.
 *  - "Новая программа" heading on /routine/add.
 *  - Fix "Также поищите имена на английском" label → shorter copy.
 *  - Visual upgrade for "Округление по умолчанию" text-button.
 *
 * Wger-specific selectors:
 *  - Slot DOM: [data-rfd-draggable-id="<slotId>"]
 *  - Structure API: GET /api/v2/routine/<id>/structure/
 *  - Exercise info API: GET /api/v2/exerciseinfo/<id>/
 */
(function () {
  'use strict';

  const RU_LANG_ID = 5;
  const ROUTINE_EDIT_RE = /\/routine\/(\d+)\/edit(?:\/|$)/;
  const ROUTINE_ADD_RE  = /\/routine\/add(?:\/|$)/;

  function onRoutineBuilder() { return ROUTINE_EDIT_RE.exec(location.pathname); }
  function onRoutineAdd()     { return ROUTINE_ADD_RE.test(location.pathname); }

  // ---------- Extra inline styles ----------
  (function injectStyles() {
    const css = [
      /* #3 hide stale "no exercises" warning in slots that have exercises */
      '[data-r12-decorated="1"] [role="alert"]{display:none!important}',
      /* #5 heading on /routine/add */
      '.r12-page-heading{font-family:Outfit,sans-serif;font-size:1.5rem;font-weight:700;color:#fff;margin:0 0 20px;padding:0}',
      /* #7 rounding button — give it a proper outlined look */
      'button.r12-rounding-btn{border:1px solid rgba(68,229,163,.5)!important;border-radius:6px!important;padding:5px 14px!important;color:#44E5A3!important;text-transform:none!important;font-size:.8125rem!important;letter-spacing:.02em!important}',
      'button.r12-rounding-btn:hover{border-color:#44E5A3!important;background:rgba(68,229,163,.08)!important}',
    ].join('\n');
    const s = document.createElement('style');
    s.id = 'r12-extra-styles';
    s.textContent = css;
    document.head.appendChild(s);
  })();

  // ---------- API helpers ----------
  async function fetchJSON(url) {
    const r = await fetch(url, { credentials: 'include', headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
    return r.json();
  }

  // ---------- State ----------
  const slotToExerciseIds = new Map();   // slotId -> [exerciseId, ...]
  const exerciseInfoCache = new Map();    // exerciseId -> info
  let routineId = null;

  async function loadStructure() {
    if (!routineId) return;
    try {
      const data = await fetchJSON('/api/v2/routine/' + routineId + '/structure/');
      for (const day of data.days || []) {
        for (const slot of day.slots || []) {
          const ids = (slot.entries || []).map(e => e.exercise).filter(Boolean);
          slotToExerciseIds.set(slot.id, ids);
        }
      }
    } catch (e) {
      console.warn('[rep12] structure load failed', e);
    }
  }

  async function loadExercise(id) {
    if (exerciseInfoCache.has(id)) return exerciseInfoCache.get(id);
    const info = await fetchJSON('/api/v2/exerciseinfo/' + id + '/');
    exerciseInfoCache.set(id, info);
    return info;
  }

  function pickTranslation(info) {
    const ts = info.translations || [];
    return ts.find(t => t.language === RU_LANG_ID)
        || ts.find(t => t.language === 2)
        || ts[0]
        || { name: 'Упражнение', description: '' };
  }

  // ---------- Bottom-sheet UI ----------
  let sheetEl = null;
  let overlayEl = null;

  function ensureSheet() {
    if (sheetEl) return;
    overlayEl = document.createElement('div');
    overlayEl.className = 'r12-sheet-overlay';
    overlayEl.addEventListener('click', closeSheet);

    sheetEl = document.createElement('div');
    sheetEl.className = 'r12-sheet';
    sheetEl.setAttribute('role', 'dialog');
    sheetEl.setAttribute('aria-modal', 'true');
    sheetEl.innerHTML = [
      '<div class="r12-sheet-grabber" aria-hidden="true"></div>',
      '<button class="r12-sheet-close" type="button" aria-label="Закрыть">×</button>',
      '<div class="r12-sheet-body"></div>',
    ].join('');

    sheetEl.querySelector('.r12-sheet-close').addEventListener('click', closeSheet);
    document.body.appendChild(overlayEl);
    document.body.appendChild(sheetEl);

    // Swipe-down to close
    let startY = 0, dragging = false, curY = 0;
    const grabber = sheetEl.querySelector('.r12-sheet-grabber');
    const dragTargets = [grabber, sheetEl];
    dragTargets.forEach(t => {
      t.addEventListener('touchstart', e => {
        if (sheetEl.scrollTop > 0 && t === sheetEl) return;
        dragging = true; startY = e.touches[0].clientY; curY = 0;
        sheetEl.style.transition = 'none';
      }, { passive: true });
      t.addEventListener('touchmove', e => {
        if (!dragging) return;
        curY = e.touches[0].clientY - startY;
        if (curY < 0) curY = 0;
        sheetEl.style.transform = 'translateY(' + curY + 'px)';
      }, { passive: true });
      t.addEventListener('touchend', () => {
        if (!dragging) return;
        dragging = false;
        sheetEl.style.transition = '';
        if (curY > 120) closeSheet();
        else sheetEl.style.transform = '';
      });
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && sheetEl.classList.contains('is-open')) closeSheet();
    });
  }

  function closeSheet() {
    if (!sheetEl) return;
    sheetEl.classList.remove('is-open');
    overlayEl.classList.remove('is-open');
    sheetEl.style.transform = '';
    document.body.classList.remove('r12-sheet-lock');
    setTimeout(() => {
      if (!sheetEl.classList.contains('is-open')) {
        const body = sheetEl.querySelector('.r12-sheet-body');
        if (body) body.innerHTML = '';
      }
    }, 300);
  }

  function openSheet(contentEl) {
    ensureSheet();
    const body = sheetEl.querySelector('.r12-sheet-body');
    body.innerHTML = '';
    body.appendChild(contentEl);
    requestAnimationFrame(() => {
      overlayEl.classList.add('is-open');
      sheetEl.classList.add('is-open');
      document.body.classList.add('r12-sheet-lock');
    });
  }

  function renderExerciseContent(info) {
    const t = pickTranslation(info);
    const muscles = (info.muscles || []).map(m => m.name || m.name_en).filter(Boolean);
    const musclesSec = (info.muscles_secondary || []).map(m => m.name || m.name_en).filter(Boolean);
    const equipment = (info.equipment || []).map(e => e.name).filter(Boolean);
    const image = (info.images || []).find(i => i.is_main) || (info.images || [])[0];
    const video = (info.videos || [])[0];

    const root = document.createElement('div');
    root.className = 'r12-ex-card';
    root.innerHTML = [
      '<h3 class="r12-ex-name">' + escapeHTML(t.name || 'Упражнение') + '</h3>',
      image ? '<div class="r12-ex-image"><img src="' + escapeAttr(image.image) + '" alt="' + escapeAttr(t.name || '') + '"/></div>' : '',
      video ? '<div class="r12-ex-video"><video src="' + escapeAttr(video.video) + '" controls playsinline></video></div>' : '',
      '<div class="r12-ex-meta">' + [
        muscles.length ? '<div><span class="r12-ex-meta-label">Основные мышцы:</span> ' + escapeHTML(muscles.join(', ')) + '</div>' : '',
        musclesSec.length ? '<div><span class="r12-ex-meta-label">Дополнительные:</span> ' + escapeHTML(musclesSec.join(', ')) + '</div>' : '',
        equipment.length ? '<div><span class="r12-ex-meta-label">Инвентарь:</span> ' + escapeHTML(equipment.join(', ')) + '</div>' : '',
      ].join('') + '</div>',
      '<div class="r12-ex-description">' + (t.description || '<p><em>Описание отсутствует.</em></p>') + '</div>',
    ].join('');
    return root;
  }

  function renderLoading() {
    const el = document.createElement('div');
    el.className = 'r12-ex-loading';
    el.textContent = 'Загрузка…';
    return el;
  }

  function renderError(msg) {
    const el = document.createElement('div');
    el.className = 'r12-ex-error';
    el.textContent = msg || 'Не удалось загрузить описание.';
    return el;
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;' })[c]);
  }
  function escapeAttr(s) { return escapeHTML(s); }

  async function showExercise(exerciseId) {
    openSheet(renderLoading());
    try {
      const info = await loadExercise(exerciseId);
      openSheet(renderExerciseContent(info));
    } catch (e) {
      console.warn('[rep12] exercise load failed', e);
      openSheet(renderError());
    }
  }

  // ---------- Slot decoration ----------
  function decorateSlot(slotEl) {
    if (slotEl.dataset.r12Decorated === '1') return;
    const slotId = parseInt(slotEl.dataset.rfdDraggableId, 10);
    if (!Number.isFinite(slotId)) return;
    const ids = slotToExerciseIds.get(slotId);
    if (!ids || !ids.length) return;

    slotEl.dataset.r12Decorated = '1';

    // Insert an info button for EACH entry (superset safe).
    // Strategy: find a header-like region (first immediate child) and append a button.
    const header = slotEl.querySelector('[data-rfd-drag-handle-context-id]')?.closest('div') || slotEl;
    if (!header) return;

    const wrap = document.createElement('div');
    wrap.className = 'r12-info-wrap';
    ids.forEach((exId, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'r12-info-btn';
      btn.title = 'Описание упражнения';
      btn.setAttribute('aria-label', 'Описание упражнения');
      btn.innerHTML = '<span class="r12-info-icon">i</span>' + (ids.length > 1 ? '<span class="r12-info-idx">' + (i + 1) + '</span>' : '');
      btn.addEventListener('click', ev => {
        ev.preventDefault();
        ev.stopPropagation();
        showExercise(exId);
      });
      wrap.appendChild(btn);
    });
    // Position the wrap absolutely inside the slot container.
    slotEl.style.position = slotEl.style.position || 'relative';
    slotEl.appendChild(wrap);
  }

  // ---------- #5: heading on /routine/add ----------
  // Insert BEFORE the React root so React's reconciler never touches it.
  function injectRoutineAddHeading() {
    if (document.getElementById('r12-add-heading')) return;
    const reactRoot = document.getElementById('react-page-no-shadow-dom');
    if (!reactRoot) return;
    const h = document.createElement('h2');
    h.id = 'r12-add-heading';
    h.className = 'r12-page-heading';
    h.textContent = 'Новая программа';
    reactRoot.parentElement.insertBefore(h, reactRoot);
  }

  // ---------- #6: fix search label copy ----------
  function fixSearchLabel() {
    document.querySelectorAll('.MuiFormControlLabel-label').forEach(el => {
      if (el.textContent === 'Также поищите имена на английском') {
        el.textContent = 'Искать также по-английски';
      }
    });
  }

  // ---------- #7: style rounding button ----------
  function styleRoundingBtn() {
    document.querySelectorAll('button.MuiButton-text').forEach(btn => {
      if ((btn.textContent || '').toLowerCase().includes('округлен')) {
        if (!btn.classList.contains('r12-rounding-btn')) btn.classList.add('r12-rounding-btn');
        // "Округление по умолчанию" overflows narrow MuiGrid cells — short form.
        const short = 'Округление';
        const label = btn.querySelector('.MuiButton-label') || btn;
        if (label.textContent !== short) label.textContent = short;
      }
    });
  }

  function scanSlots() {
    document.querySelectorAll('[data-rfd-draggable-id]').forEach(decorateSlot);
    hideStaleWarnings();
  }

  function hideStaleWarnings() {
    document.querySelectorAll('[data-rfd-draggable-id]').forEach(slotEl => {
      const slotId = parseInt(slotEl.dataset.rfdDraggableId, 10);
      const hasViaApi = (slotToExerciseIds.get(slotId) || []).length > 0;
      const hasViaInput = [...slotEl.querySelectorAll('[data-testid="exercise-name-autocomplete"]')]
        .some(inp => inp.value && inp.value.trim().length > 0);
      if (!hasViaApi && !hasViaInput) return;
      slotEl.querySelectorAll('[role="alert"]').forEach(alertEl => {
        if ((alertEl.textContent || '').includes('нет упражнений')) {
          alertEl.style.display = 'none';
        }
      });
    });
  }

  // ---------- #4: gym members page translations ----------
  function fixGymMembersPage() {
    if (!/\/gym\/\d+\/members/.test(location.pathname)) return;

    function translateLabels() {
      document.querySelectorAll('h4').forEach(el => {
        if (el.textContent.trim() === 'Members') el.textContent = 'Участники';
      });
      document.querySelectorAll('label').forEach(el => {
        if (el.textContent.trim() === 'Search:') el.textContent = 'Поиск:';
      });
    }

    translateLabels();
    setTimeout(translateLabels, 600);
    setTimeout(translateLabels, 1500);
    const obs = new MutationObserver(translateLabels);
    obs.observe(document.body, { childList: true, subtree: true });
  }

  // ---------- Boot ----------
  async function boot() {
    const m = onRoutineBuilder();

    if (m) {
      routineId = m[1];
      await loadStructure();
      scanSlots();

      const obs = new MutationObserver(muts => {
        for (const mut of muts) {
          if (mut.type === 'childList' && (mut.addedNodes.length || mut.removedNodes.length)) {
            scanSlots();
            fixSearchLabel();
            styleRoundingBtn();
            return;
          }
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });

      // Immediately hide warning when user types/selects exercise in autocomplete
      document.addEventListener('input', ev => {
        const inp = ev.target;
        if (!inp || inp.getAttribute('data-testid') !== 'exercise-name-autocomplete') return;
        if (!inp.value || !inp.value.trim()) return;
        let cur = inp;
        while (cur && !cur.dataset.rfdDraggableId) cur = cur.parentElement;
        if (!cur) return;
        cur.querySelectorAll('[role="alert"]').forEach(alertEl => {
          if ((alertEl.textContent || '').includes('нет упражнений')) alertEl.style.display = 'none';
        });
      }, true);

      setInterval(async () => {
        if (document.visibilityState !== 'visible') return;
        await loadStructure();
        scanSlots();
      }, 10000);

      // Run label/button fixes after initial render
      fixSearchLabel();
      styleRoundingBtn();
    }

    if (onRoutineAdd()) {
      injectRoutineAddHeading();
      const addObs = new MutationObserver(() => injectRoutineAddHeading());
      addObs.observe(document.body, { childList: true, subtree: true });
    }

    // #6: interval re-apply because React re-renders reset textContent
    let fixLabelTick = 0;
    const fixLabelTimer = setInterval(() => {
      fixSearchLabel();
      if (++fixLabelTick >= 60) clearInterval(fixLabelTimer); // 30s
    }, 500);

    fixGymMembersPage();
    injectPushCard();
    injectPwaInstall();
    injectProgressWidget();
    injectLogsCard();
    // Retry — routine card loads after DOMContentLoaded via AJAX/hydration.
    let tries = 0;
    const retry = setInterval(() => {
      injectProgressWidget();
      injectPushCard();
      injectPwaInstall();
      injectLogsCard();
      if ((document.getElementById('r12-progress-card') && document.getElementById('r12-logs-card')) || ++tries >= 15) clearInterval(retry);
    }, 700);
  }

  // ---------- Training-log chat (L2-F1) ----------
  async function injectLogsCard() {
    if (!/\/dashboard(\/|$)/.test(location.pathname)) return;
    if (document.getElementById('r12-logs-card')) return;
    const host = document.querySelector('main .container, main, .container');
    if (!host) return;

    const card = document.createElement('div');
    card.id = 'r12-logs-card';
    card.className = 'r12-logs-card';
    card.innerHTML = '<h3>Журнал тренировок</h3><div class="r12-logs-body">Загружаю…</div>';
    host.insertBefore(card, host.firstChild);
    const body = card.querySelector('.r12-logs-body');

    let items = [];
    try {
      const r = await fetch('/ru/api/v2/log/recent/', { credentials: 'include' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      items = (data.results || []).slice(0, 5);
    } catch (e) {
      body.innerHTML = '<p class="r12-logs-empty">Не удалось загрузить.</p>';
      return;
    }
    if (!items.length) {
      body.innerHTML = '<p class="r12-logs-empty">Пока нет записей. Запишите первый подход через «Начать тренировку».</p>';
      return;
    }

    body.innerHTML = items.map((it, i) => {
      const reps = it.repetitions != null ? it.repetitions : '—';
      const w = it.weight != null ? it.weight + ' кг' : 'свободно';
      const date = it.date ? new Date(it.date).toLocaleDateString('ru-RU', { day:'2-digit', month:'short' }) : '';
      const badge = it.comments ? '<span class="r12-logs-badge">💬 ' + it.comments + '</span>' : '<span class="r12-logs-badge r12-logs-badge-empty">💬</span>';
      return '<button type="button" class="r12-logs-row" data-log-id="' + it.id + '" data-ex-id="' + (it.exercise || '') + '" data-log-reps="' + reps + '" data-log-w="' + escapeAttr(w) + '" data-log-date="' + escapeAttr(date) + '">'
        + '<span class="r12-logs-ex r12-logs-ex-' + i + '">#' + (it.exercise || '?') + '</span>'
        + '<span class="r12-logs-meta">' + date + ' · ' + reps + '×' + w + '</span>'
        + badge
        + '</button>';
    }).join('');

    // Hydrate exercise names async (batch-safe via cache)
    body.querySelectorAll('[data-ex-id]').forEach(async (row) => {
      const exId = row.dataset.exId;
      if (!exId) return;
      try {
        const info = await loadExercise(parseInt(exId, 10));
        const t = pickTranslation(info);
        const lbl = row.querySelector('[class*="r12-logs-ex-"]');
        if (lbl) lbl.textContent = t.name || ('#' + exId);
      } catch {}
    });

    body.querySelectorAll('.r12-logs-row').forEach(btn => {
      btn.addEventListener('click', () => openChatSheet(btn));
    });
  }

  async function openChatSheet(btn) {
    const logId = btn.dataset.logId;
    const exName = btn.querySelector('[class*="r12-logs-ex-"]')?.textContent || 'Запись';
    const meta = btn.dataset.logDate + ' · ' + btn.dataset.logReps + '×' + btn.dataset.logW;

    const root = document.createElement('div');
    root.className = 'r12-chat';
    root.innerHTML = [
      '<div class="r12-chat-head">',
      '  <div class="r12-chat-ex">' + escapeHTML(exName) + '</div>',
      '  <div class="r12-chat-meta">' + escapeHTML(meta) + '</div>',
      '</div>',
      '<div class="r12-chat-list">Загружаю…</div>',
      '<form class="r12-chat-form">',
      '  <textarea class="r12-chat-input" rows="2" placeholder="Напишите комментарий…" maxlength="2000"></textarea>',
      '  <button type="submit" class="r12-chat-send">Отправить</button>',
      '</form>',
    ].join('');
    openSheet(root);

    const list = root.querySelector('.r12-chat-list');
    async function refresh() {
      try {
        const r = await fetch('/ru/api/v2/log/' + logId + '/comments/', { credentials: 'include' });
        const d = await r.json();
        const items = d.results || [];
        if (!items.length) { list.innerHTML = '<div class="r12-chat-empty">Пока нет сообщений. Напишите первое.</div>'; return; }
        list.innerHTML = items.map(c => {
          const when = c.created ? new Date(c.created).toLocaleString('ru-RU', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }) : '';
          return '<div class="r12-chat-msg ' + (c.is_me ? 'r12-chat-msg-me' : 'r12-chat-msg-them') + '">'
            + '<div class="r12-chat-msg-author">' + escapeHTML(c.name || c.username) + '</div>'
            + '<div class="r12-chat-msg-text">' + escapeHTML(c.text) + '</div>'
            + '<div class="r12-chat-msg-time">' + escapeHTML(when) + '</div>'
          + '</div>';
        }).join('');
        list.scrollTop = list.scrollHeight;
      } catch { list.innerHTML = '<div class="r12-chat-empty">Ошибка загрузки.</div>'; }
    }
    refresh();

    root.querySelector('.r12-chat-form').addEventListener('submit', async ev => {
      ev.preventDefault();
      const ta = root.querySelector('.r12-chat-input');
      const text = ta.value.trim();
      if (!text) return;
      const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
      const send = root.querySelector('.r12-chat-send');
      send.disabled = true; send.textContent = '…';
      try {
        const r = await fetch('/ru/api/v2/log/' + logId + '/comment/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf },
          credentials: 'include',
          body: JSON.stringify({ text }),
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        ta.value = ''; await refresh();
      } catch (e) { alert('Не удалось отправить: ' + e.message); }
      finally { send.disabled = false; send.textContent = 'Отправить'; }
    });
  }

  // ---------- Progress widget (L2-F2) ----------
  async function injectProgressWidget() {
    if (!/\/dashboard(\/|$)/.test(location.pathname)) return;
    if (document.getElementById('r12-progress-card')) return;
    const host = document.querySelector('main .container, main, .container');
    if (!host) return;
    const detailsLink = [...document.querySelectorAll('a[href*="/routine/"]')].find(a => /посмотреть детали/i.test(a.textContent));
    const rm = detailsLink && detailsLink.getAttribute('href').match(/\/routine\/(\d+)\/view/);
    if (!rm) return;
    const routineId = rm[1];

    const card = document.createElement('div');
    card.id = 'r12-progress-card';
    card.className = 'r12-progress-card';
    card.innerHTML = '<h3>Прогресс</h3><div class="r12-progress-body">Загружаю…</div>';
    host.insertBefore(card, host.firstChild);
    const body = card.querySelector('.r12-progress-body');

    try {
      const [logsRes, weightRes] = await Promise.all([
        fetch('/api/v2/routine/' + routineId + '/logs/', { credentials: 'include' }).then(r => r.json()).catch(() => []),
        fetch('/api/v2/weightentry/?limit=10&ordering=-date', { credentials: 'include' }).then(r => r.json()).catch(() => ({ results: [] })),
      ]);

      const logs = Array.isArray(logsRes) ? logsRes : (logsRes.results || []);
      const weights = (weightRes && weightRes.results) || [];
      if (!logs.length && !weights.length) {
        body.innerHTML = '<p class="r12-progress-empty">Запишите первую тренировку, чтобы увидеть график прогресса.</p>';
        return;
      }

      // Calculate: total volume (kg), total sets, avg weight (last vs first)
      let totalVol = 0, totalSets = logs.length;
      const byDate = {};
      for (const l of logs) {
        const v = (Number(l.weight) || 0) * (Number(l.repetitions) || 0);
        totalVol += v;
        const d = (l.date || '').slice(0, 10);
        if (d) byDate[d] = (byDate[d] || 0) + v;
      }
      const days = Object.keys(byDate).sort();
      const max = days.length ? Math.max(...days.map(d => byDate[d])) : 0;
      const svgW = 280, svgH = 60, pad = 4;
      let svg = '';
      if (days.length >= 2) {
        const pts = days.map((d, i) => {
          const x = pad + (svgW - pad * 2) * i / (days.length - 1);
          const y = svgH - pad - (svgH - pad * 2) * (byDate[d] / max);
          return x.toFixed(1) + ',' + y.toFixed(1);
        }).join(' ');
        svg = '<svg class="r12-progress-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" preserveAspectRatio="none"><polyline points="' + pts + '" fill="none" stroke="#44E5A3" stroke-width="2"/></svg>';
      }

      const weightLine = weights.length >= 2
        ? 'Вес: <strong>' + weights[0].weight + ' кг</strong> (' + (weights[0].weight - weights[weights.length - 1].weight).toFixed(1) + ' кг за ' + (weights.length) + ' замеров)'
        : weights.length === 1 ? 'Вес: <strong>' + weights[0].weight + ' кг</strong>' : '';

      body.innerHTML = [
        '<div class="r12-progress-row"><div class="r12-progress-metric"><span class="r12-progress-val">' + totalSets + '</span><span class="r12-progress-lbl">подходов</span></div>',
        '<div class="r12-progress-metric"><span class="r12-progress-val">' + Math.round(totalVol) + '</span><span class="r12-progress-lbl">кг общий объём</span></div></div>',
        svg,
        weightLine ? '<div class="r12-progress-weight">' + weightLine + '</div>' : '',
      ].join('');
    } catch (e) {
      body.innerHTML = '<p class="r12-progress-empty">Не удалось загрузить данные.</p>';
      console.warn('[r12 progress]', e);
    }
  }

  // ---------- PWA install prompt (L2-F3) ----------
  let _pwaEvt = null;
  window.addEventListener('beforeinstallprompt', ev => {
    ev.preventDefault();
    _pwaEvt = ev;
    injectPwaInstall();
  });
  function injectPwaInstall() {
    if (!/\/dashboard(\/|$)/.test(location.pathname)) return;
    if (document.getElementById('r12-pwa-card')) return;
    // Already running as installed PWA — skip.
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return;
    if (!_pwaEvt) return;
    const host = document.querySelector('main .container, main, .container');
    if (!host) return;
    const card = document.createElement('div');
    card.id = 'r12-pwa-card';
    card.className = 'r12-push-card';
    card.innerHTML = '<span class="r12-push-dot r12-push-on"></span>'
      + '<span class="r12-push-txt">Установите REP12 как приложение — быстрый запуск с главного экрана</span>'
      + '<button type="button" class="r12-push-btn">Установить</button>'
      + '<button type="button" class="r12-push-btn-ghost r12-pwa-dismiss">Позже</button>';
    host.insertBefore(card, host.firstChild);
    card.querySelector('.r12-push-btn').addEventListener('click', async () => {
      if (!_pwaEvt) return;
      _pwaEvt.prompt();
      const { outcome } = await _pwaEvt.userChoice;
      _pwaEvt = null;
      card.remove();
      if (outcome !== 'accepted') sessionStorage.setItem('r12-pwa-dismissed', '1');
    });
    card.querySelector('.r12-pwa-dismiss').addEventListener('click', () => {
      card.remove(); sessionStorage.setItem('r12-pwa-dismissed', '1');
    });
    if (sessionStorage.getItem('r12-pwa-dismissed') === '1') card.remove();
  }

  // ---------- Push notifications card (dashboard) ----------
  function injectPushCard() {
    if (!/\/dashboard(\/|$)/.test(location.pathname)) return;
    if (document.getElementById('r12-push-card')) return;
    const host = document.querySelector('main .container, main, .container');
    if (!host) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

    const card = document.createElement('div');
    card.id = 'r12-push-card';
    card.className = 'r12-push-card';
    host.insertBefore(card, host.firstChild);

    async function render() {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const perm = typeof Notification !== 'undefined' ? Notification.permission : 'default';
      if (sub && perm === 'granted') {
        card.innerHTML = '<span class="r12-push-dot r12-push-on"></span>'
          + '<span class="r12-push-txt">Уведомления о тренировках включены</span>'
          + '<button type="button" class="r12-push-btn" id="r12-push-test">Послать тест</button>'
          + '<button type="button" class="r12-push-btn-ghost" id="r12-push-off">Выключить</button>';
        card.querySelector('#r12-push-test').addEventListener('click', async () => {
          const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
          const r = await fetch('/ru/api/v2/push/test/', { method: 'POST', headers: { 'X-CSRFToken': csrf }, credentials: 'include' });
          if (!r.ok) alert('Ошибка ' + r.status);
        });
        card.querySelector('#r12-push-off').addEventListener('click', async () => {
          await sub.unsubscribe();
          const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
          await fetch('/ru/api/v2/push/unsubscribe/', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf }, credentials: 'include', body: JSON.stringify({ endpoint: sub.endpoint }) });
          render();
        });
      } else if (perm === 'denied') {
        card.innerHTML = '<span class="r12-push-dot r12-push-off"></span>'
          + '<span class="r12-push-txt">Уведомления заблокированы в настройках браузера</span>';
      } else {
        card.innerHTML = '<span class="r12-push-dot r12-push-off"></span>'
          + '<span class="r12-push-txt">Получать напоминания о тренировках</span>'
          + '<button type="button" class="r12-push-btn" id="r12-push-on">Включить</button>';
        card.querySelector('#r12-push-on').addEventListener('click', async () => {
          if (typeof window.rep12RequestPush === 'function') {
            window.rep12RequestPush();
            setTimeout(render, 1500);
          }
        });
      }
    }
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
