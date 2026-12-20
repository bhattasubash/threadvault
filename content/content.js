(function initThreadVaultContent() {
  if (window.__threadVaultLoaded) return;
  window.__threadVaultLoaded = true;

  const STORAGE_KEY = 'threadvault_state';
  const adapters = window.ThreadVaultAdapters;
  if (!adapters) return;

  let toastTimer = null;
  let slashMenuEl = null;
  let selectionPopoverEl = null;
  let varModalEl = null;

  function extractPromptVars(template) {
    const seen = new Set();
    const vars = [];
    const regex = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
    let m;
    while ((m = regex.exec(template || '')) !== null) {
      if (!seen.has(m[1])) {
        seen.add(m[1]);
        vars.push(m[1]);
      }
    }
    return vars;
  }

  function fillPromptVars(template, values) {
    return (template || '').replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (full, key) => {
      const val = values[key];
      return val !== undefined && val !== null && String(val).length > 0 ? String(val) : full;
    });
  }

  function closeVarModal() {
    if (varModalEl) {
      varModalEl.remove();
      varModalEl = null;
    }
  }

  function openInPageVariableModal(promptObj, composer) {
    const vars = extractPromptVars(promptObj.body);
    if (vars.length === 0) {
      adapters.insertTextIntoComposer(composer, promptObj.body);
      showToast(`Inserted "${promptObj.title}"`);
      return;
    }

    closeVarModal();
    const overlay = document.createElement('div');
    overlay.className = 'tv-var-overlay';

    const modal = document.createElement('form');
    modal.className = 'tv-var-modal';

    const title = document.createElement('h3');
    title.textContent = `Fill variables: ${promptObj.title}`;
    modal.appendChild(title);

    const inputs = [];
    for (const v of vars) {
      const label = document.createElement('label');
      label.className = 'tv-var-field';
      const span = document.createElement('span');
      span.textContent = v;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.required = true;
      inp.placeholder = `Enter ${v}…`;
      inp.dataset.varName = v;
      label.appendChild(span);
      label.appendChild(inp);
      modal.appendChild(label);
      inputs.push(inp);
    }

    const actions = document.createElement('div');
    actions.className = 'tv-var-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'tv-var-btn cancel';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', closeVarModal);

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'tv-var-btn submit';
    submitBtn.textContent = 'Insert Prompt';

    actions.appendChild(cancelBtn);
    actions.appendChild(submitBtn);
    modal.appendChild(actions);

    modal.addEventListener('submit', (e) => {
      e.preventDefault();
      const values = {};
      for (const inp of inputs) {
        values[inp.dataset.varName] = inp.value;
      }
      const filled = fillPromptVars(promptObj.body, values);
      closeVarModal();
      adapters.insertTextIntoComposer(composer, filled);
      showToast(`Inserted "${promptObj.title}"`);
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeVarModal();
    });

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    varModalEl = overlay;
    inputs[0]?.focus();
  }

  function showToast(message) {
    let toast = document.querySelector('.tv-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'tv-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('tv-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('tv-visible'), 2600);
  }

  async function loadVaultState() {
    const res = await chrome.runtime.sendMessage({ type: 'TV_GET_STATE' });
    return res?.state;
  }

  async function saveVaultState(nextState) {
    await chrome.runtime.sendMessage({ type: 'TV_SET_STATE', state: nextState });
  }

  async function pinMessage(text) {
    const adapter = adapters.getActiveAdapter();
    const state = await loadVaultState();
    if (!state) return;

    const pin = {
      id: `pin-${Date.now().toString(36)}`,
      chatUrl: location.href,
      chatTitle: adapter ? adapter.getTitle() : document.title,
      platform: adapters.getPlatformId() || 'other',
      text: text.slice(0, 2000),
      createdAt: Date.now()
    };

    await saveVaultState({ ...state, pins: [pin, ...(state.pins || [])] });
    await chrome.runtime.sendMessage({ type: 'TV_FLASH_BADGE', text: 'PIN', color: '#4f46e5' });
    showToast('Pinned message to ThreadVault!');
  }

  async function saveHighlight(text, color) {
    const adapter = adapters.getActiveAdapter();
    const state = await loadVaultState();
    if (!state) return;

    const entry = {
      id: `hl-${Date.now().toString(36)}`,
      chatUrl: location.href,
      chatTitle: adapter ? adapter.getTitle() : document.title,
      platform: adapters.getPlatformId() || 'other',
      text: text.slice(0, 2000),
      color,
      note: '',
      createdAt: Date.now()
    };

    await saveVaultState({ ...state, highlights: [entry, ...(state.highlights || [])] });
    showToast(`Saved ${color} highlight to ThreadVault!`);
  }

  // Batch pin-button injection with requestAnimationFrame to avoid blocking main thread
  let pendingScan = false;
  async function attachPinButtons() {
    if (pendingScan) return;
    pendingScan = true;
    try {
      const adapter = adapters.getActiveAdapter();
      if (!adapter) return;
      const messages = adapter.extractMessages().filter((m) => !m.el.dataset.tvPinnedReady);
      const BATCH = 15;
      for (let i = 0; i < messages.length; i += BATCH) {
        const chunk = messages.slice(i, i + BATCH);
        await new Promise((resolve) =>
          requestAnimationFrame(() => {
            for (const msg of chunk) {
              if (msg.el.dataset.tvPinnedReady) continue;
              msg.el.dataset.tvPinnedReady = '1';
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'tv-pin-btn';
              btn.textContent = '📌 Pin';
              btn.title = 'Pin this message to ThreadVault';
              btn.addEventListener('click', (e) => {
                e.stopPropagation();
                pinMessage(msg.text);
              });
              msg.el.appendChild(btn);
            }
            resolve();
          })
        );
        if (globalThis.scheduler?.yield) {
          await scheduler.yield();
        }
      }
    } finally {
      pendingScan = false;
    }
  }

  function closeSlashMenu() {
    if (slashMenuEl) {
      slashMenuEl.remove();
      slashMenuEl = null;
    }
  }

  async function openSlashMenu(composer, filterText) {
    const state = await loadVaultState();
    const prompts = (state?.prompts || []).filter((p) => {
      if (!filterText) return true;
      const q = filterText.toLowerCase();
      return p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q);
    });

    closeSlashMenu();
    if (prompts.length === 0) return;

    const rect = composer.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'tv-slash-menu';
    const left = Math.max(12, Math.min(window.innerWidth - 312, rect.left));
    menu.style.left = `${left}px`;

    const spaceAbove = rect.top - 16;
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    if (spaceAbove >= 180 || spaceAbove >= spaceBelow) {
      menu.style.bottom = `${Math.max(16, window.innerHeight - rect.top + 8)}px`;
      menu.style.maxHeight = `${Math.max(120, Math.min(240, spaceAbove))}px`;
    } else {
      menu.style.top = `${Math.min(window.innerHeight - 140, rect.bottom + 8)}px`;
      menu.style.maxHeight = `${Math.max(120, Math.min(240, spaceBelow))}px`;
    }

    const header = document.createElement('div');
    header.className = 'tv-slash-header';
    header.textContent = 'ThreadVault Prompts (click to insert)';
    menu.appendChild(header);

    for (const p of prompts.slice(0, 8)) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'tv-slash-item';

      const title = document.createElement('div');
      title.className = 'tv-slash-title';
      title.textContent = p.title;

      const preview = document.createElement('div');
      preview.className = 'tv-slash-preview';
      preview.textContent = p.body;

      item.appendChild(title);
      item.appendChild(preview);
      item.addEventListener('click', () => {
        closeSlashMenu();
        openInPageVariableModal(p, composer);
      });
      menu.appendChild(item);
    }

    document.body.appendChild(menu);
    slashMenuEl = menu;
  }

  function removeSelectionPopover() {
    if (selectionPopoverEl) {
      selectionPopoverEl.remove();
      selectionPopoverEl = null;
    }
  }

  document.addEventListener('mouseup', () => {
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (text.length < 8 || !sel.rangeCount) {
        removeSelectionPopover();
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || rect.width === 0) return;

      removeSelectionPopover();
      const pop = document.createElement('div');
      pop.className = 'tv-sel-popover';
      pop.style.left = `${Math.max(12, Math.min(window.innerWidth - 220, rect.left))}px`;
      pop.style.top = `${Math.max(12, rect.top - 40)}px`;

      const actions = [
        { label: '🟡 Highlight', run: () => saveHighlight(text, 'yellow') },
        { label: '🔵 Insight', run: () => saveHighlight(text, 'blue') },
        { label: '📌 Pin', run: () => pinMessage(text) }
      ];

      for (const act of actions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tv-sel-btn';
        btn.textContent = act.label;
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          act.run();
          removeSelectionPopover();
        });
        pop.appendChild(btn);
      }

      document.body.appendChild(pop);
      selectionPopoverEl = pop;
    }, 30);
  });

  document.addEventListener('input', (event) => {
    const adapter = adapters.getActiveAdapter();
    if (!adapter) return;
    const composer = adapters.findComposer(adapter);
    if (!composer || (event.target !== composer && !composer.contains(event.target))) {
      closeSlashMenu();
      return;
    }
    const raw = (composer.value !== undefined ? composer.value : composer.innerText || '').trim();
    if (raw.startsWith('/') && raw.length <= 24 && !raw.includes('\n')) {
      openSlashMenu(composer, raw.slice(1));
    } else {
      closeSlashMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSlashMenu();
      removeSelectionPopover();
      closeVarModal();
    }
  });

  // Observe dynamic SPA updates
  let observerTimer = null;
  const observer = new MutationObserver(() => {
    clearTimeout(observerTimer);
    observerTimer = setTimeout(() => attachPinButtons(), 400);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  attachPinButtons();

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    (async () => {
      if (message?.type === 'TV_TOAST') {
        showToast(message.message || 'Saved to ThreadVault');
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === 'TV_EXTRACT_CHAT') {
        const adapter = adapters.getActiveAdapter();
        if (!adapter) {
          sendResponse({ ok: false, error: 'UNSUPPORTED_SITE' });
          return;
        }
        const extracted = adapter.extractMessages().map(({ role, text }) => ({ role, text }));
        sendResponse({
          ok: true,
          chat: {
            title: adapter.getTitle(),
            url: location.href,
            platform: adapter.id,
            messages: extracted
          }
        });
        return;
      }

      if (message?.type === 'TV_INSERT_PROMPT') {
        const adapter = adapters.getActiveAdapter();
        const composer = adapters.findComposer(adapter);
        const inserted = adapters.insertTextIntoComposer(composer, message.text || '');
        if (inserted) showToast('Prompt inserted!');
        sendResponse({ ok: inserted });
        return;
      }

      if (message?.type === 'TV_SCROLL_TO_PIN') {
        const adapter = adapters.getActiveAdapter();
        const needle = String(message.text || '').slice(0, 60).trim();
        if (adapter && needle) {
          const match = adapter.extractMessages().find((m) => m.text.includes(needle));
          if (match?.el) {
            match.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            match.el.classList.add('tv-flash-highlight');
            setTimeout(() => match.el.classList.remove('tv-flash-highlight'), 1800);
            sendResponse({ ok: true });
            return;
          }
        }
        sendResponse({ ok: false });
        return;
      }

      sendResponse({ ok: false, error: 'UNKNOWN_MESSAGE' });
    })();
    return true;
  });

  // Expose storage key check only for debugging if needed
  void STORAGE_KEY;
})();
