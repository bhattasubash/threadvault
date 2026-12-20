import {
  FREE_LIMITS,
  addFolder,
  addPrompt,
  buildOptimizerPrompt,
  bulkUpdateChats,
  computeTidyRank,
  createInitialState,
  deleteFolder,
  detectPlatform,
  exportToJson,
  exportToMarkdown,
  exportToPrintableHtml,
  exportVaultBackup,
  extractVariables,
  fillTemplate,
  filterChats,
  importVaultBackup,
  searchVault,
  updateChatNote,
  upsertChat,
  validateWhopKeyWithEndpoint
} from '../lib/core.mjs';

const STORAGE_KEY = 'tidy_state';
const LEGACY_STORAGE_KEY = 'threadvault_state';
const THEME_KEY = 'tidy_theme';
const DEFAULT_WHOP_VERIFY_URL = 'https://threadvault.iamsubash2064.workers.dev/api/verify';

let state = createInitialState();
let selectedFolderId = 'all';
let selectedPlatform = 'all';
let selectedChatIds = new Set();
let searchQuery = '';
let pendingVariablePrompt = null;
let editingChatId = null;

const el = {
  planStatus: document.getElementById('planStatus'),
  openUpgradeBtn: document.getElementById('openUpgradeBtn'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  openVaultBtn: document.getElementById('openVaultBtn'),
  mascotAvatar: document.getElementById('mascotAvatar'),
  mascotRank: document.getElementById('mascotRank'),
  mascotPts: document.getElementById('mascotPts'),
  pixelMeter: document.getElementById('pixelMeter'),
  tidyPercentBadge: document.getElementById('tidyPercentBadge'),
  globalSearch: document.getElementById('globalSearch'),
  activePlatform: document.getElementById('activePlatform'),
  activeTitle: document.getElementById('activeTitle'),
  saveCurrentChatBtn: document.getElementById('saveCurrentChatBtn'),
  exportMdBtn: document.getElementById('exportMdBtn'),
  exportPdfBtn: document.getElementById('exportPdfBtn'),
  folderList: document.getElementById('folderList'),
  chatList: document.getElementById('chatList'),
  chatCount: document.getElementById('chatCount'),
  bulkControls: document.getElementById('bulkControls'),
  bulkMoveSelect: document.getElementById('bulkMoveSelect'),
  bulkExportBtn: document.getElementById('bulkExportBtn'),
  bulkDeleteBtn: document.getElementById('bulkDeleteBtn'),
  promptList: document.getElementById('promptList'),
  pinList: document.getElementById('pinList'),
  highlightList: document.getElementById('highlightList'),
  globalNoteInput: document.getElementById('globalNoteInput'),
  noteSavedStatus: document.getElementById('noteSavedStatus'),
  optimizerInput: document.getElementById('optimizerInput'),
  panelToast: document.getElementById('panelToast')
};

let toastTimer = null;
function showToast(msg) {
  el.panelToast.textContent = msg;
  el.panelToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.panelToast.hidden = true;
  }, 2400);
}

function celebrateMascot() {
  el.mascotAvatar.classList.add('is-happy');
  setTimeout(() => el.mascotAvatar.classList.remove('is-happy'), 420);
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

async function initTheme() {
  const res = await chrome.storage.local.get(THEME_KEY);
  applyTheme(res[THEME_KEY]);
}

el.themeToggleBtn.addEventListener('click', async () => {
  const current = document.documentElement.getAttribute('data-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const next = current ? (current === 'dark' ? 'light' : 'dark') : (prefersDark ? 'light' : 'dark');
  applyTheme(next);
  await chrome.storage.local.set({ [THEME_KEY]: next });
});

async function loadState() {
  const res = await chrome.storage.local.get([STORAGE_KEY, LEGACY_STORAGE_KEY]);
  if (res[STORAGE_KEY]) {
    state = res[STORAGE_KEY];
    return;
  }
  if (res[LEGACY_STORAGE_KEY]) {
    state = res[LEGACY_STORAGE_KEY];
    await chrome.storage.local.set({ [STORAGE_KEY]: state });
    return;
  }
  state = createInitialState();
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

async function persistState(next, celebrate = false) {
  state = next;
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  if (celebrate) celebrateMascot();
  render();
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function updateActiveTabBanner() {
  const tab = await getActiveTab();
  const platform = detectPlatform(tab?.url);
  el.activePlatform.textContent = platform === 'other' ? 'TAB' : platform.toUpperCase();
  el.activeTitle.textContent = tab?.title || 'Open ChatGPT, Claude, or Gemini';
  const supported = platform !== 'other';
  el.saveCurrentChatBtn.disabled = !supported;
  el.exportMdBtn.disabled = !supported;
  el.exportPdfBtn.disabled = !supported;
}

async function extractFromActiveTab() {
  const tab = await getActiveTab();
  if (!tab?.id) return null;
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'TV_EXTRACT_CHAT' });
    return res?.ok ? res.chat : null;
  } catch {
    return null;
  }
}

async function sendPromptToActiveTab(text) {
  const tab = await getActiveTab();
  if (!tab?.id) {
    showToast('Open ChatGPT, Claude, or Gemini first.');
    return false;
  }
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'TV_INSERT_PROMPT', text });
    if (res?.ok) {
      celebrateMascot();
      showToast('Inserted.');
      return true;
    }
  } catch {
    // handled below
  }
  showToast('Refresh the AI tab and retry.');
  return false;
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openPrintableWindow(html) {
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function requirePro(featureName) {
  if (state.pro?.active) return true;
  showToast(`${featureName} requires Pro.`);
  document.getElementById('upgradeDialog').showModal();
  return false;
}

function createEmptyCard(text) {
  const card = document.createElement('div');
  card.className = 'card empty-card';
  const img = document.createElement('img');
  img.src = '../icons/icon-48.png';
  img.alt = '';
  const span = document.createElement('span');
  span.textContent = text;
  card.appendChild(img);
  card.appendChild(span);
  return card;
}

// Light-dismiss fallback for <dialog closedby="any">
for (const dlg of document.querySelectorAll('dialog')) {
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dlg.addEventListener('click', (event) => {
      if (event.target !== dlg) return;
      const rect = dlg.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dlg.close();
    });
  }
}

document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.getAttribute('data-close-dialog'))?.close();
  });
});

// Segmented Tabs
document.querySelectorAll('.tab').forEach((tabBtn) => {
  tabBtn.addEventListener('click', () => {
    const target = tabBtn.getAttribute('data-tab');
    document.querySelectorAll('.tab').forEach((t) => {
      const active = t === tabBtn;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.panel').forEach((panel) => {
      const show = panel.id === `panel-${target}`;
      panel.hidden = !show;
      panel.classList.toggle('active', show);
    });
  });
});

function renderMascot() {
  const rank = computeTidyRank(state);
  el.mascotRank.textContent = `Lv.${rank.level} · ${rank.title}`;
  el.mascotPts.textContent = `${rank.points} pts`;
  el.tidyPercentBadge.textContent = `${rank.tidyPercent}% tidy`;

  const blocks = el.pixelMeter.querySelectorAll('.pixel-block');
  blocks.forEach((b, idx) => {
    b.classList.toggle('filled', idx < rank.filledBlocks);
    b.classList.toggle('cyan', idx === rank.filledBlocks - 1);
  });
}

function renderFolders(filteredChats) {
  el.folderList.replaceChildren();

  const makeChip = (id, label, color, allowDelete) => {
    const chip = document.createElement('div');
    chip.className = `folder-chip${selectedFolderId === id ? ' active' : ''}`;

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'folder-chip-btn';

    if (color) {
      const dot = document.createElement('span');
      dot.className = 'folder-dot';
      dot.style.background = color;
      selectBtn.appendChild(dot);
    }

    const txt = document.createElement('span');
    txt.textContent = label;
    selectBtn.appendChild(txt);

    selectBtn.addEventListener('click', () => {
      selectedFolderId = id;
      render();
    });
    chip.appendChild(selectBtn);

    if (allowDelete) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'folder-del';
      del.textContent = '✕';
      del.ariaLabel = `Delete ${label}`;
      del.addEventListener('click', async () => {
        if (selectedFolderId === id) selectedFolderId = 'all';
        await persistState(deleteFolder(state, id));
      });
      chip.appendChild(del);
    }
    return chip;
  };

  el.folderList.appendChild(makeChip('all', `All (${state.chats.length})`, null, false));
  el.folderList.appendChild(makeChip('uncategorized', 'Inbox', '#9299a6', false));

  for (const f of state.folders) {
    const prefix = f.parentId ? '↳ ' : '';
    el.folderList.appendChild(makeChip(f.id, `${prefix}${f.name}`, f.color, true));
  }

  el.bulkMoveSelect.replaceChildren();
  const moveOpt = document.createElement('option');
  moveOpt.value = '';
  moveOpt.textContent = 'Move…';
  el.bulkMoveSelect.appendChild(moveOpt);
  for (const f of state.folders) {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.textContent = f.name;
    el.bulkMoveSelect.appendChild(opt);
  }

  const parentSelect = document.getElementById('folderParentSelect');
  parentSelect.replaceChildren();
  const topOpt = document.createElement('option');
  topOpt.value = '';
  topOpt.textContent = 'Top level';
  parentSelect.appendChild(topOpt);
  for (const f of state.folders) {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.textContent = f.name;
    parentSelect.appendChild(opt);
  }

  el.chatCount.textContent = `(${filteredChats.length})`;
}

function renderChats(chats) {
  el.chatList.replaceChildren();
  el.bulkControls.hidden = selectedChatIds.size === 0;

  if (chats.length === 0) {
    el.chatList.appendChild(createEmptyCard('No chats yet'));
    return;
  }

  for (const chat of chats) {
    const card = document.createElement('div');
    card.className = 'card';

    const head = document.createElement('div');
    head.className = 'card-head';

    const wrap = document.createElement('div');
    wrap.className = 'card-title-wrap';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = selectedChatIds.has(chat.id);
    cb.ariaLabel = `Select ${chat.title}`;
    cb.addEventListener('change', () => {
      if (cb.checked) selectedChatIds.add(chat.id);
      else selectedChatIds.delete(chat.id);
      el.bulkControls.hidden = selectedChatIds.size === 0;
    });

    const link = document.createElement('a');
    link.className = 'card-title';
    link.href = chat.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = chat.title;

    wrap.appendChild(cb);
    wrap.appendChild(link);

    const pill = document.createElement('span');
    pill.className = 'platform-pill';
    pill.textContent = chat.platform;

    head.appendChild(wrap);
    head.appendChild(pill);
    card.appendChild(head);

    if (chat.note) {
      const noteEl = document.createElement('div');
      noteEl.className = 'card-body';
      noteEl.textContent = chat.note;
      card.appendChild(noteEl);
    }

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const folderSelect = document.createElement('select');
    folderSelect.ariaLabel = 'Folder';
    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = 'Inbox';
    folderSelect.appendChild(noneOpt);
    for (const f of state.folders) {
      const o = document.createElement('option');
      o.value = f.id;
      o.textContent = f.name;
      if (chat.folderId === f.id) o.selected = true;
      folderSelect.appendChild(o);
    }
    folderSelect.addEventListener('change', async () => {
      await persistState(upsertChat(state, { ...chat, folderId: folderSelect.value || null }), true);
    });

    const noteBtn = document.createElement('button');
    noteBtn.type = 'button';
    noteBtn.className = 'btn btn-secondary btn-xs';
    noteBtn.textContent = chat.note ? 'Note' : '+ Note';
    noteBtn.addEventListener('click', () => {
      editingChatId = chat.id;
      document.getElementById('chatNoteTargetTitle').textContent = chat.title;
      document.getElementById('chatNoteInput').value = chat.note || '';
      document.getElementById('chatNoteDialog').showModal();
    });

    const mdBtn = document.createElement('button');
    mdBtn.type = 'button';
    mdBtn.className = 'btn btn-secondary btn-xs';
    mdBtn.textContent = 'MD';
    mdBtn.addEventListener('click', () => {
      triggerDownload(`${chat.title.slice(0, 32) || 'chat'}.md`, exportToMarkdown([chat]), 'text/markdown');
    });

    const jsonBtn = document.createElement('button');
    jsonBtn.type = 'button';
    jsonBtn.className = 'btn btn-secondary btn-xs';
    jsonBtn.textContent = 'JSON';
    jsonBtn.addEventListener('click', () => {
      if (!requirePro('JSON Export')) return;
      triggerDownload(`${chat.title.slice(0, 32) || 'chat'}.json`, exportToJson([chat]), 'application/json');
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-ghost btn-xs';
    delBtn.textContent = 'Del';
    delBtn.addEventListener('click', async () => {
      selectedChatIds.delete(chat.id);
      await persistState(bulkUpdateChats(state, [chat.id], { action: 'delete' }));
    });

    actions.appendChild(folderSelect);
    actions.appendChild(noteBtn);
    actions.appendChild(mdBtn);
    actions.appendChild(jsonBtn);
    actions.appendChild(delBtn);
    card.appendChild(actions);

    el.chatList.appendChild(card);
  }
}

function renderPrompts(prompts) {
  el.promptList.replaceChildren();
  if (prompts.length === 0) {
    el.promptList.appendChild(createEmptyCard('No prompts yet'));
    return;
  }

  for (const p of prompts) {
    const card = document.createElement('div');
    card.className = 'card';

    const head = document.createElement('div');
    head.className = 'card-head';

    const title = document.createElement('strong');
    title.className = 'card-title';
    title.textContent = p.title;

    const cat = document.createElement('span');
    cat.className = 'platform-pill';
    cat.textContent = p.category || 'General';

    head.appendChild(title);
    head.appendChild(cat);
    card.appendChild(head);

    const body = document.createElement('div');
    body.className = 'card-body';
    body.textContent = p.body;
    card.appendChild(body);

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const useBtn = document.createElement('button');
    useBtn.type = 'button';
    useBtn.className = 'btn btn-primary btn-xs';
    useBtn.textContent = 'Insert';
    useBtn.addEventListener('click', () => handleInsertPrompt(p));

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-secondary btn-xs';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', async () => {
      await navigator.clipboard.writeText(p.body);
      showToast('Copied.');
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-ghost btn-xs';
    delBtn.textContent = 'Del';
    delBtn.addEventListener('click', async () => {
      await persistState({ ...state, prompts: state.prompts.filter((x) => x.id !== p.id) });
    });

    actions.appendChild(useBtn);
    actions.appendChild(copyBtn);
    actions.appendChild(delBtn);
    card.appendChild(actions);

    el.promptList.appendChild(card);
  }
}

function handleInsertPrompt(prompt) {
  const vars = extractVariables(prompt.body);
  if (vars.length === 0) {
    sendPromptToActiveTab(prompt.body);
    return;
  }

  pendingVariablePrompt = prompt;
  const container = document.getElementById('varsFields');
  container.replaceChildren();
  for (const name of vars) {
    const label = document.createElement('label');
    label.className = 'field';
    const span = document.createElement('span');
    span.textContent = name;
    const input = document.createElement('input');
    input.type = 'text';
    input.dataset.varName = name;
    input.required = true;
    input.placeholder = name;
    label.appendChild(span);
    label.appendChild(input);
    container.appendChild(label);
  }
  document.getElementById('varsDialog').showModal();
}

function renderPinsAndHighlights(pins, highlights) {
  el.pinList.replaceChildren();
  if (pins.length === 0) {
    el.pinList.appendChild(createEmptyCard('No pins yet'));
  } else {
    for (const pin of pins) {
      const card = document.createElement('div');
      card.className = 'card';
      const head = document.createElement('div');
      head.className = 'card-head';
      const title = document.createElement('strong');
      title.className = 'card-title';
      title.textContent = pin.chatTitle;
      const plat = document.createElement('span');
      plat.className = 'platform-pill';
      plat.textContent = pin.platform;
      head.appendChild(title);
      head.appendChild(plat);

      const body = document.createElement('div');
      body.className = 'card-body';
      body.textContent = pin.text;

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      const jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'btn btn-secondary btn-xs';
      jumpBtn.textContent = 'Jump';
      jumpBtn.addEventListener('click', async () => {
        const tab = await getActiveTab();
        if (tab?.id && tab.url === pin.chatUrl) {
          await chrome.tabs.sendMessage(tab.id, { type: 'TV_SCROLL_TO_PIN', text: pin.text });
        } else if (pin.chatUrl) {
          await chrome.tabs.create({ url: pin.chatUrl });
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-xs';
      delBtn.textContent = 'Del';
      delBtn.addEventListener('click', async () => {
        await persistState({ ...state, pins: state.pins.filter((p) => p.id !== pin.id) });
      });

      actions.appendChild(jumpBtn);
      actions.appendChild(delBtn);
      card.appendChild(head);
      card.appendChild(body);
      card.appendChild(actions);
      el.pinList.appendChild(card);
    }
  }

  el.highlightList.replaceChildren();
  if (highlights.length === 0) {
    el.highlightList.appendChild(createEmptyCard('No highlights yet'));
  } else {
    for (const hl of highlights) {
      const card = document.createElement('div');
      card.className = 'card';
      const head = document.createElement('div');
      head.className = 'card-head';
      const title = document.createElement('strong');
      title.className = 'card-title';
      title.textContent = hl.chatTitle || 'Highlight';
      const tag = document.createElement('span');
      tag.className = 'platform-pill';
      tag.textContent = hl.color || 'yellow';
      head.appendChild(title);
      head.appendChild(tag);

      const body = document.createElement('div');
      body.className = 'card-body';
      body.textContent = hl.text;

      const actions = document.createElement('div');
      actions.className = 'card-actions';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-xs';
      delBtn.textContent = 'Del';
      delBtn.addEventListener('click', async () => {
        await persistState({ ...state, highlights: state.highlights.filter((h) => h.id !== hl.id) });
      });
      actions.appendChild(delBtn);

      card.appendChild(head);
      card.appendChild(body);
      card.appendChild(actions);
      el.highlightList.appendChild(card);
    }
  }
}

function render() {
  const isPro = Boolean(state.pro?.active);
  el.planStatus.textContent = isPro
    ? 'Pro Plan Active'
    : `Free · ${state.folders.length}/${FREE_LIMITS.folders} folders · ${state.prompts.length}/${FREE_LIMITS.prompts} prompts`;
  el.openUpgradeBtn.textContent = isPro ? 'Pro Active' : 'Upgrade';

  renderMascot();

  const hits = searchVault(state, searchQuery);
  const visibleChats = filterChats(state.chats, {
    folderId: selectedFolderId,
    folders: state.folders,
    platform: selectedPlatform,
    query: searchQuery
  });

  renderFolders(visibleChats);
  renderChats(visibleChats);
  renderPrompts(hits.prompts);
  renderPinsAndHighlights(hits.pins, hits.highlights);
  el.globalNoteInput.value = state.notes?.global || '';

  const workerInput = document.getElementById('whopWorkerUrlInput');
  if (workerInput && !workerInput.value) {
    workerInput.value = state.pro?.verifyEndpoint || DEFAULT_WHOP_VERIFY_URL;
  }
}

// Actions
el.globalSearch.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  render();
});

el.saveCurrentChatBtn.addEventListener('click', async () => {
  if (!state.pro?.active && state.chats.length >= FREE_LIMITS.chats) {
    requirePro(`Saving >${FREE_LIMITS.chats} chats`);
    return;
  }
  const chat = await extractFromActiveTab();
  if (!chat) {
    showToast('Refresh the AI chat tab.');
    return;
  }
  const targetFolder = selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized' ? selectedFolderId : null;
  await persistState(upsertChat(state, { ...chat, folderId: targetFolder }), true);
  showToast(`Saved (${chat.messages.length} msgs)`);
});

el.exportMdBtn.addEventListener('click', async () => {
  const chat = await extractFromActiveTab();
  if (!chat) {
    showToast('Open an AI chat tab.');
    return;
  }
  triggerDownload(`${chat.title.slice(0, 32) || 'chat'}.md`, exportToMarkdown([chat]), 'text/markdown');
  showToast('Exported MD.');
});

el.exportPdfBtn.addEventListener('click', async () => {
  if (!requirePro('PDF Export')) return;
  const chat = await extractFromActiveTab();
  if (!chat) {
    showToast('Open an AI chat tab.');
    return;
  }
  openPrintableWindow(exportToPrintableHtml([chat]));
});

document.getElementById('newFolderBtn').addEventListener('click', () => {
  document.getElementById('folderDialog').showModal();
});

document.getElementById('newPromptBtn').addEventListener('click', () => {
  document.getElementById('promptDialog').showModal();
});

el.openUpgradeBtn.addEventListener('click', () => {
  document.getElementById('upgradeDialog').showModal();
});

el.openVaultBtn.addEventListener('click', () => {
  document.getElementById('vaultDialog').showModal();
});

document.getElementById('folderForm').addEventListener('submit', async () => {
  const name = document.getElementById('folderNameInput').value;
  const parentId = document.getElementById('folderParentSelect').value || null;
  const color = document.getElementById('folderColorInput').value;
  const res = addFolder(state, { name, parentId, color });
  if (!res.ok) {
    requirePro(res.reason === 'PRO_ONLY_SUBFOLDERS' ? 'Subfolders' : 'Extra folders');
    return;
  }
  document.getElementById('folderNameInput').value = '';
  await persistState(res.state, true);
});

document.getElementById('promptForm').addEventListener('submit', async () => {
  const title = document.getElementById('promptTitleInput').value;
  const category = document.getElementById('promptCatInput').value || 'General';
  const body = document.getElementById('promptBodyInput').value;
  const res = addPrompt(state, { title, category, body });
  if (!res.ok) {
    requirePro('Extra prompts');
    return;
  }
  document.getElementById('promptTitleInput').value = '';
  document.getElementById('promptBodyInput').value = '';
  await persistState(res.state, true);
});

document.getElementById('varsForm').addEventListener('submit', async () => {
  if (!pendingVariablePrompt) return;
  const values = {};
  document.querySelectorAll('#varsFields input[data-var-name]').forEach((inp) => {
    values[inp.dataset.varName] = inp.value;
  });
  const finalPrompt = fillTemplate(pendingVariablePrompt.body, values);
  pendingVariablePrompt = null;
  await sendPromptToActiveTab(finalPrompt);
});

document.getElementById('upgradeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const key = document.getElementById('licenseKeyInput').value;
  const workerUrl = document.getElementById('whopWorkerUrlInput').value.trim() || DEFAULT_WHOP_VERIFY_URL;
  const res = await validateWhopKeyWithEndpoint(state, key, workerUrl);
  if (!res.ok) {
    showToast(res.reason === 'NO_WHOP_ENDPOINT' ? 'Add Worker URL or TIDY-PRO-2026-DEMO' : `Failed: ${res.reason}`);
    return;
  }
  const nextState = {
    ...res.state,
    pro: { ...res.state.pro, verifyEndpoint: workerUrl }
  };
  document.getElementById('upgradeDialog').close();
  await persistState(nextState, true);
  showToast('TIDY Pro active.');
});

document.getElementById('chatNoteForm').addEventListener('submit', async () => {
  if (!editingChatId) return;
  const noteText = document.getElementById('chatNoteInput').value;
  const targetId = editingChatId;
  editingChatId = null;
  await persistState(updateChatNote(state, targetId, noteText), true);
});

document.querySelectorAll('#platformFilterRow .filter-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    selectedPlatform = pill.dataset.platform || 'all';
    document.querySelectorAll('#platformFilterRow .filter-pill').forEach((p) => {
      p.classList.toggle('active', p === pill);
    });
    render();
  });
});

document.getElementById('runOptimizerBtn').addEventListener('click', async () => {
  const draft = el.optimizerInput.value.trim();
  if (!draft) {
    showToast('Paste a draft first.');
    return;
  }
  await sendPromptToActiveTab(buildOptimizerPrompt(draft));
});

el.bulkMoveSelect.addEventListener('change', async () => {
  const folderId = el.bulkMoveSelect.value;
  if (!folderId || selectedChatIds.size === 0) return;
  await persistState(bulkUpdateChats(state, Array.from(selectedChatIds), { action: 'move', folderId }), true);
  selectedChatIds.clear();
});

el.bulkExportBtn.addEventListener('click', () => {
  if (!requirePro('Bulk Export')) return;
  const chosen = state.chats.filter((c) => selectedChatIds.has(c.id));
  if (chosen.length === 0) return;
  triggerDownload('tidy-bulk-export.md', exportToMarkdown(chosen), 'text/markdown');
});

el.bulkDeleteBtn.addEventListener('click', async () => {
  const ids = Array.from(selectedChatIds);
  selectedChatIds.clear();
  await persistState(bulkUpdateChats(state, ids, { action: 'delete' }));
});

document.getElementById('backupVaultBtn').addEventListener('click', () => {
  triggerDownload(`tidy-backup-${new Date().toISOString().slice(0, 10)}.json`, exportVaultBackup(state), 'application/json');
  showToast('Backup saved.');
});

document.getElementById('restoreVaultBtn').addEventListener('click', () => {
  document.getElementById('restoreVaultInput').click();
});

document.getElementById('restoreVaultInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const res = importVaultBackup(text);
  e.target.value = '';
  if (!res.ok) {
    showToast('Invalid JSON.');
    return;
  }
  document.getElementById('vaultDialog').close();
  await persistState(res.state, true);
  showToast('Restored.');
});

let noteDebounce = null;
el.globalNoteInput.addEventListener('input', () => {
  el.noteSavedStatus.textContent = 'Saving…';
  clearTimeout(noteDebounce);
  noteDebounce = setTimeout(async () => {
    await persistState({
      ...state,
      notes: { ...(state.notes || {}), global: el.globalNoteInput.value }
    });
    el.noteSavedStatus.textContent = 'Saved';
  }, 400);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEY]?.newValue) {
    state = changes[STORAGE_KEY].newValue;
    render();
  }
});

chrome.tabs.onActivated.addListener(() => updateActiveTabBanner());
chrome.tabs.onUpdated.addListener((_tabId, info) => {
  if (info.status === 'complete' || info.title) updateActiveTabBanner();
});

(async () => {
  await initTheme();
  await loadState();
  render();
  await updateActiveTabBanner();
})();
