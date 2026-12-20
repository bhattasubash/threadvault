import {
  addPrompt,
  createInitialState,
  detectPlatform,
  validateWhopKeyWithEndpoint
} from '../lib/core.mjs';

const STORAGE_KEY = 'tidy_state';
const LEGACY_STORAGE_KEY = 'threadvault_state';
const BADGE_ALARM = 'tv_clear_badge';

async function getState() {
  const result = await chrome.storage.local.get([STORAGE_KEY, LEGACY_STORAGE_KEY]);
  if (result[STORAGE_KEY]) return result[STORAGE_KEY];
  if (result[LEGACY_STORAGE_KEY]) {
    await chrome.storage.local.set({ [STORAGE_KEY]: result[LEGACY_STORAGE_KEY] });
    return result[LEGACY_STORAGE_KEY];
  }
  const initial = createInitialState();
  await chrome.storage.local.set({ [STORAGE_KEY]: initial });
  return initial;
}

async function setState(nextState) {
  await chrome.storage.local.set({ [STORAGE_KEY]: nextState });
  return nextState;
}

async function flashBadge(text = 'OK', color = '#001AFB') {
  try {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
    await chrome.alarms.create(BADGE_ALARM, { delayInMinutes: 0.05 });
  } catch (err) {
    console.warn('Badge flash failed:', err);
  }
}

async function notifyTabToast(tabId, message) {
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'TV_TOAST', message });
  } catch {
    // Tab may not have content script (non-AI page); badge still confirms action
  }
}

// Open the side panel automatically when user clicks the toolbar icon
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.error('setPanelBehavior error:', err));

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === BADGE_ALARM) {
    await chrome.action.setBadgeText({ text: '' });
  }
});

// Re-verify live Whop subscription status silently on browser startup
chrome.runtime.onStartup.addListener(async () => {
  const state = await getState();
  if (state.pro?.active && state.pro?.provider === 'whop' && state.pro?.licenseKey && state.pro?.verifyEndpoint) {
    const check = await validateWhopKeyWithEndpoint(state, state.pro.licenseKey, state.pro.verifyEndpoint);
    if (!check.ok && check.reason !== 'NETWORK_ERROR') {
      await setState({ ...state, pro: { ...state.pro, active: false } });
    }
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  await getState();
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: 'tv-save-prompt',
    title: 'Save selection as TIDY Prompt',
    contexts: ['selection']
  });
  chrome.contextMenus.create({
    id: 'tv-save-highlight',
    title: 'Save quote to TIDY Highlights',
    contexts: ['selection']
  });
  chrome.contextMenus.create({
    id: 'tv-open-panel',
    title: 'Open TIDY Organizer',
    contexts: ['page']
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    if (info.menuItemId === 'tv-open-panel' && tab?.windowId) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      return;
    }

    const selection = String(info.selectionText || '').trim();
    if (!selection) return;

    const state = await getState();
    if (info.menuItemId === 'tv-save-prompt') {
      const title = selection.slice(0, 42) + (selection.length > 42 ? '…' : '');
      const res = addPrompt(state, { title, body: selection, category: 'Web Clip' });
      if (!res.ok) {
        await flashBadge('PRO', '#d97706');
        await notifyTabToast(tab?.id, 'Free prompt limit reached (10). Upgrade in TIDY.');
        return;
      }
      await setState(res.state);
      await flashBadge('+1', '#10b981');
      await notifyTabToast(tab?.id, 'Saved selection to TIDY Prompts.');
    } else if (info.menuItemId === 'tv-save-highlight') {
      const next = {
        ...state,
        highlights: [
          {
            id: `hl-${Date.now().toString(36)}`,
            chatUrl: tab?.url || '',
            chatTitle: tab?.title || 'Saved Web Quote',
            platform: detectPlatform(tab?.url),
            text: selection,
            color: 'yellow',
            note: '',
            createdAt: Date.now()
          },
          ...state.highlights
        ]
      };
      await setState(next);
      await flashBadge('HL', '#001AFB');
      await notifyTabToast(tab?.id, 'Quote saved to TIDY Highlights.');
    }
  } catch (err) {
    console.error('Context menu error:', err);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === 'TV_GET_STATE') {
        const state = await getState();
        sendResponse({ ok: true, state });
        return;
      }
      if (message?.type === 'TV_SET_STATE') {
        const state = await setState(message.state);
        sendResponse({ ok: true, state });
        return;
      }
      if (message?.type === 'TV_FLASH_BADGE') {
        await flashBadge(message.text || 'OK', message.color || '#4f46e5');
        sendResponse({ ok: true });
        return;
      }
      sendResponse({ ok: false, error: 'UNKNOWN_MESSAGE' });
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();
  return true;
});
