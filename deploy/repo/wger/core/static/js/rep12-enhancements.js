/*
 * REP12 enhancements — overlay on top of wger React bundle.
 * Adds features that would otherwise require editing the minified main.js.
 *
 * Current:
 *  - Bottom-sheet with exercise description on the routine builder page.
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

  function onRoutineBuilder() {
    return ROUTINE_EDIT_RE.exec(location.pathname);
  }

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

  function scanSlots() {
    document.querySelectorAll('[data-rfd-draggable-id]').forEach(decorateSlot);
  }

  // ---------- Boot ----------
  async function boot() {
    const m = onRoutineBuilder();
    if (!m) return;
    routineId = m[1];

    await loadStructure();

    scanSlots();
    const obs = new MutationObserver(muts => {
      // cheap debounce: only scan if there is at least one added node or attribute change on rfd nodes
      for (const m of muts) {
        if (m.type === 'childList' && (m.addedNodes.length || m.removedNodes.length)) {
          scanSlots();
          return;
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });

    // Re-load structure after slot add/remove — the user may add slots mid-session.
    // Simple heuristic: reload every 10s if visible.
    setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      await loadStructure();
      scanSlots();
    }, 10000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
