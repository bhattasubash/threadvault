/**
 * TIDY core pure logic (zero external dependencies, zero AI APIs).
 * Shared between the Chrome Side Panel UI and Node test suite.
 */

export const FREE_LIMITS = Object.freeze({
  folders: 3,
  prompts: 10,
  chats: 15
});

const PLATFORM_RULES = [
  { hostMatch: /(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/i, id: 'chatgpt' },
  { hostMatch: /(^|\.)claude\.ai$/i, id: 'claude' },
  { hostMatch: /(^|\.)gemini\.google\.com$/i, id: 'gemini' }
];

const STARTER_PROMPTS = [
  {
    id: 'prompt-review',
    title: 'Senior Code Review',
    category: 'Coding',
    favorite: true,
    body: 'Act as a senior {{language}} engineer. Review the code below for bugs, edge cases, and security issues. Keep feedback concise and actionable:\n\n{{code}}'
  },
  {
    id: 'prompt-eli5',
    title: 'Explain Simply',
    category: 'Learning',
    favorite: true,
    body: 'Explain {{topic}} to a {{audience}} using a real-world analogy and 3 bullet takeaways.'
  },
  {
    id: 'prompt-outreach',
    title: 'Cold DM / Launch Reply',
    category: 'Marketing',
    favorite: false,
    body: 'Write a short, friendly 3-sentence message to {{recipient}} about {{product}} highlighting how it solves {{pain_point}} without sounding salesy.'
  }
];

function makeId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Create the initial vault state for first-run installs.
 */
export function createInitialState() {
  return {
    folders: [
      { id: 'root-work', name: 'Work & Coding', color: '#001AFB', parentId: null },
      { id: 'root-research', name: 'Research', color: '#01F7FF', parentId: null }
    ],
    chats: [],
    prompts: STARTER_PROMPTS.map((p) => ({ ...p })),
    pins: [],
    highlights: [],
    notes: { global: '' },
    pro: { active: false, licenseKey: '' }
  };
}

/**
 * Identify AI chat platform from a conversation URL.
 */
export function detectPlatform(url) {
  if (!url) return 'other';
  try {
    const hostname = new URL(url).hostname;
    const match = PLATFORM_RULES.find((rule) => rule.hostMatch.test(hostname));
    return match ? match.id : 'other';
  } catch {
    return 'other';
  }
}

/**
 * Extract unique {{variable}} names in order of appearance.
 */
export function extractVariables(template) {
  if (!template) return [];
  const seen = new Set();
  const vars = [];
  const regex = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
  let match;
  while ((match = regex.exec(template)) !== null) {
    if (!seen.has(match[1])) {
      seen.add(match[1]);
      vars.push(match[1]);
    }
  }
  return vars;
}

/**
 * Replace {{variable}} placeholders with user-supplied values.
 */
export function fillTemplate(template, values = {}) {
  if (!template) return '';
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (full, key) => {
    const val = values[key];
    return val !== undefined && val !== null && String(val).length > 0 ? String(val) : full;
  });
}

/**
 * Wrap a rough draft prompt in a structured meta-prompt so the user's own
 * ChatGPT/Claude/Gemini tab optimizes it with zero external AI API costs.
 */
export function buildOptimizerPrompt(rawDraft) {
  const cleaned = String(rawDraft || '').trim();
  return [
    'Improve the prompt below so it produces much clearer, higher-signal results.',
    'Keep my original intent, add clear Role, Context, Constraints, and Output Format sections, and ask up to 2 clarifying questions only if essential.',
    '',
    '--- ORIGINAL PROMPT ---',
    cleaned
  ].join('\n');
}

/**
 * Collect folderId and all nested descendant folder IDs.
 */
export function getFolderDescendantIds(folders, folderId) {
  const result = new Set([folderId]);
  let added = true;
  while (added) {
    added = false;
    for (const folder of folders) {
      if (folder.parentId && result.has(folder.parentId) && !result.has(folder.id)) {
        result.add(folder.id);
        added = true;
      }
    }
  }
  return result;
}

/**
 * Add a folder or subfolder while enforcing Free-plan limits.
 */
export function addFolder(state, { name, parentId = null, color = '#001AFB' }) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return { ok: false, reason: 'EMPTY_NAME', state };

  if (!state.pro?.active && state.folders.length >= FREE_LIMITS.folders) {
    return { ok: false, reason: 'FREE_LIMIT_REACHED', state };
  }
  if (!state.pro?.active && parentId) {
    return { ok: false, reason: 'PRO_ONLY_SUBFOLDERS', state };
  }

  const folder = { id: makeId('fld'), name: trimmed, parentId: parentId || null, color };
  return {
    ok: true,
    folder,
    state: { ...state, folders: [...state.folders, folder] }
  };
}

/**
 * Delete a folder and its subfolders while keeping saved chats (moved to uncategorized).
 */
export function deleteFolder(state, folderId) {
  const removed = getFolderDescendantIds(state.folders, folderId);
  return {
    ...state,
    folders: state.folders.filter((f) => !removed.has(f.id)),
    chats: state.chats.map((c) => (removed.has(c.folderId) ? { ...c, folderId: null } : c))
  };
}

/**
 * Save or update a chat entry keyed by normalized URL.
 */
export function upsertChat(state, chatInput) {
  const url = String(chatInput.url || '').trim();
  if (!url) return state;

  const existing = state.chats.find((c) => c.url === url);
  const now = Date.now();

  if (existing) {
    const updated = {
      ...existing,
      title: chatInput.title ?? existing.title,
      platform: chatInput.platform ?? detectPlatform(url),
      folderId: chatInput.folderId !== undefined ? chatInput.folderId : existing.folderId,
      note: chatInput.note !== undefined ? chatInput.note : existing.note,
      messages: Array.isArray(chatInput.messages) ? chatInput.messages : existing.messages || [],
      updatedAt: now
    };
    return {
      ...state,
      chats: state.chats.map((c) => (c.url === url ? updated : c))
    };
  }

  if (!state.pro?.active && state.chats.length >= FREE_LIMITS.chats) {
    return state;
  }

  const created = {
    id: makeId('chat'),
    url,
    title: String(chatInput.title || 'Untitled AI Chat').trim(),
    platform: chatInput.platform || detectPlatform(url),
    folderId: chatInput.folderId ?? null,
    note: chatInput.note || '',
    messages: Array.isArray(chatInput.messages) ? chatInput.messages : [],
    updatedAt: now
  };
  return { ...state, chats: [created, ...state.chats] };
}

/**
 * Apply a bulk move or delete to selected chat IDs.
 */
export function bulkUpdateChats(state, chatIds, { action, folderId = null }) {
  const targetSet = new Set(chatIds);
  if (action === 'delete') {
    return { ...state, chats: state.chats.filter((c) => !targetSet.has(c.id)) };
  }
  if (action === 'move') {
    return {
      ...state,
      chats: state.chats.map((c) => (targetSet.has(c.id) ? { ...c, folderId } : c))
    };
  }
  return state;
}

/**
 * Add or update a prompt template while honoring Free-plan prompt caps.
 */
export function addPrompt(state, { title, body, category = 'General', favorite = false }) {
  const cleanTitle = String(title || '').trim();
  const cleanBody = String(body || '').trim();
  if (!cleanTitle || !cleanBody) return { ok: false, reason: 'INVALID_PROMPT', state };

  if (!state.pro?.active && state.prompts.length >= FREE_LIMITS.prompts) {
    return { ok: false, reason: 'FREE_LIMIT_REACHED', state };
  }

  const prompt = { id: makeId('prm'), title: cleanTitle, body: cleanBody, category, favorite };
  return { ok: true, prompt, state: { ...state, prompts: [prompt, ...state.prompts] } };
}

/**
 * Search across chats, prompts, pinned messages, and highlights.
 */
export function searchVault(state, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) {
    return {
      chats: state.chats,
      prompts: state.prompts,
      pins: state.pins,
      highlights: state.highlights
    };
  }

  const matches = (...fields) => fields.some((f) => String(f || '').toLowerCase().includes(q));

  return {
    chats: state.chats.filter((c) => matches(c.title, c.note, c.platform, c.url)),
    prompts: state.prompts.filter((p) => matches(p.title, p.body, p.category)),
    pins: state.pins.filter((p) => matches(p.text, p.chatTitle, p.platform)),
    highlights: state.highlights.filter((h) => matches(h.text, h.note, h.chatTitle))
  };
}

/**
 * Escape untrusted text before inserting into HTML strings.
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Export one or more chats as clean Markdown.
 */
export function exportToMarkdown(chats) {
  return chats
    .map((chat) => {
      const header = `# ${chat.title || 'AI Conversation'}\n- **Platform:** ${chat.platform || 'unknown'}\n- **URL:** ${chat.url || ''}\n`;
      const messages = (chat.messages || [])
        .map((m) => `### **${m.role === 'user' ? 'User' : 'Assistant'}:**\n${m.text}`)
        .join('\n\n---\n\n');
      return `${header}\n${messages}`;
    })
    .join('\n\n========================================\n\n');
}

/**
 * Export one or more chats as structured JSON.
 */
export function exportToJson(chats) {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      source: 'TIDY',
      chats
    },
    null,
    2
  );
}

/**
 * Build a self-contained, XSS-safe printable HTML document for PDF export.
 */
export function exportToPrintableHtml(chats) {
  const sections = chats
    .map((chat) => {
      const turns = (chat.messages || [])
        .map((m) => {
          const label = m.role === 'user' ? 'User' : 'Assistant';
          const cls = m.role === 'user' ? 'turn user' : 'turn assistant';
          return `<div class="${cls}"><div class="role">${label}</div><div class="body">${escapeHtml(m.text).replace(/\n/g, '<br>')}</div></div>`;
        })
        .join('');

      return `<article class="chat"><h1>${escapeHtml(chat.title || 'AI Conversation')}</h1><p class="meta">${escapeHtml(chat.platform || '')} &middot; ${escapeHtml(chat.url || '')}</p>${turns}</article>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>TIDY Export</title>
<style>
  body { font-family: "Archivo", system-ui, -apple-system, sans-serif; max-width: 780px; margin: 32px auto; padding: 0 20px; color: #101116; line-height: 1.55; }
  h1 { font-size: 20px; margin-bottom: 4px; }
  .meta { font-size: 12px; color: #606675; margin-top: 0; margin-bottom: 20px; word-break: break-all; }
  .chat { page-break-after: always; }
  .chat:last-child { page-break-after: auto; }
  .turn { padding: 12px 14px; border-radius: 10px; margin-bottom: 12px; border: 1px solid #d9dde5; }
  .turn.user { background: #f1f3f7; }
  .role { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #001afb; margin-bottom: 6px; }
  .body { font-size: 14px; white-space: normal; }
  @media print { body { margin: 0; } .print-tip { display: none; } }
  .print-tip { background: #eef2ff; color: #001afb; padding: 10px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 18px; }
</style>
</head>
<body><div class="print-tip">Tip: Press <strong>Ctrl+P</strong> (or <strong>Cmd+P</strong> on Mac) and choose <strong>Save as PDF</strong>.</div>${sections}</body>
</html>`;
}

/**
 * Update a saved chat's per-chat note.
 */
export function updateChatNote(state, chatId, note) {
  return {
    ...state,
    chats: state.chats.map((c) => (c.id === chatId ? { ...c, note: String(note || ''), updatedAt: Date.now() } : c))
  };
}

/**
 * Filter chats by folder (including nested subfolders), platform, and search query.
 */
export function filterChats(chats, { folderId = 'all', folders = [], platform = 'all', query = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const allowedFolders =
    folderId !== 'all' && folderId !== 'uncategorized'
      ? getFolderDescendantIds(folders, folderId)
      : null;

  return chats.filter((c) => {
    if (folderId === 'uncategorized' && c.folderId) return false;
    if (allowedFolders && !allowedFolders.has(c.folderId)) return false;
    if (platform !== 'all' && c.platform !== platform) return false;
    if (!q) return true;
    return [c.title, c.note, c.platform, c.url].some((f) => String(f || '').toLowerCase().includes(q));
  });
}

/**
 * Export entire vault state as portable JSON backup.
 */
export function exportVaultBackup(state) {
  return JSON.stringify(
    {
      schema: 'tidy-backup-v1',
      exportedAt: new Date().toISOString(),
      state
    },
    null,
    2
  );
}

/**
 * Safely parse and validate an imported JSON backup file.
 */
export function importVaultBackup(rawJson) {
  try {
    const parsed = JSON.parse(String(rawJson || ''));
    const candidate = parsed?.state || parsed;
    if (!candidate || !Array.isArray(candidate.folders) || !Array.isArray(candidate.chats) || !Array.isArray(candidate.prompts)) {
      return { ok: false, reason: 'INVALID_BACKUP_SCHEMA' };
    }
    const base = createInitialState();
    return {
      ok: true,
      state: {
        ...base,
        folders: candidate.folders,
        chats: candidate.chats,
        prompts: candidate.prompts,
        pins: Array.isArray(candidate.pins) ? candidate.pins : [],
        highlights: Array.isArray(candidate.highlights) ? candidate.highlights : [],
        notes: candidate.notes && typeof candidate.notes === 'object' ? candidate.notes : { global: '' },
        pro: candidate.pro && typeof candidate.pro === 'object' ? candidate.pro : base.pro
      }
    };
  } catch {
    return { ok: false, reason: 'INVALID_JSON' };
  }
}

/**
 * Validate and activate a Pro license key locally.
 * For production Whop keys, call `validateWhopKeyWithEndpoint` against your Cloudflare Worker.
 */
export function activateProLicense(state, rawKey) {
  const key = String(rawKey || '').trim().toUpperCase();
  const isValidKeyFormat = /^(TIDY|TV)-PRO-[A-Z0-9]{4,}(-[A-Z0-9]{4,})*$/.test(key);
  if (!isValidKeyFormat) {
    return { ok: false, reason: 'INVALID_KEY', state };
  }
  return {
    ok: true,
    state: { ...state, pro: { active: true, licenseKey: key, provider: 'demo' } }
  };
}

/**
 * Validate a Whop membership/license key via your Cloudflare Worker endpoint
 * (keeps WHOP_API_KEY off the client extension), with local demo-key fallback.
 */
export async function validateWhopKeyWithEndpoint(state, rawKey, verifyEndpoint, fetchImpl = globalThis.fetch) {
  const key = String(rawKey || '').trim();
  if (!key) return { ok: false, reason: 'EMPTY_KEY', state };

  if (key.toUpperCase() === 'TIDY-PRO-2026-DEMO' || key.toUpperCase() === 'TV-PRO-2026-DEMO') {
    return activateProLicense(state, key);
  }

  const endpoint = String(verifyEndpoint || '').trim();
  if (!endpoint) {
    return { ok: false, reason: 'NO_WHOP_ENDPOINT', state };
  }

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey: key })
    });
    const data = await res.json();
    if (!res.ok || !data?.valid) {
      return { ok: false, reason: data?.message || 'INVALID_WHOP_KEY', state };
    }
    return {
      ok: true,
      product: data.product || 'TIDY Pro',
      state: {
        ...state,
        pro: {
          active: true,
          licenseKey: key,
          provider: 'whop',
          validUntil: data.validUntil || null,
          verifiedAt: Date.now()
        }
      }
    };
  } catch (err) {
    return { ok: false, reason: err?.message || 'NETWORK_ERROR', state };
  }
}

const RANK_TIERS = [
  { level: 1, title: 'Fresh Desk', min: 0, max: 50 },
  { level: 2, title: 'Tab Tamer', min: 50, max: 120 },
  { level: 3, title: 'Prompt Smith', min: 120, max: 220 },
  { level: 4, title: 'Vault Pro', min: 220, max: 350 },
  { level: 5, title: 'Zero Clutter', min: 350, max: null }
];

/**
 * Compute real organization progress & gamified TIDY mascot rank.
 */
export function computeTidyRank(state) {
  const chats = Array.isArray(state?.chats) ? state.chats : [];
  const prompts = Array.isArray(state?.prompts) ? state.prompts : [];
  const pins = Array.isArray(state?.pins) ? state.pins : [];
  const highlights = Array.isArray(state?.highlights) ? state.highlights : [];

  const totalChats = chats.length;
  const organizedChats = chats.filter((c) => Boolean(c.folderId)).length;
  const tidyPercent = totalChats === 0 ? 100 : Math.round((organizedChats / totalChats) * 100);

  const points =
    organizedChats * 20 +
    (totalChats - organizedChats) * 5 +
    prompts.length * 10 +
    pins.length * 15 +
    highlights.length * 10;

  let tier = RANK_TIERS[0];
  for (const t of RANK_TIERS) {
    if (points >= t.min) tier = t;
  }

  let filledBlocks = 8;
  if (tier.max !== null) {
    const ratio = (points - tier.min) / (tier.max - tier.min);
    filledBlocks = Math.max(1, Math.min(8, Math.round(ratio * 8)));
  }

  return {
    level: tier.level,
    title: tier.title,
    points,
    nextPoints: tier.max,
    filledBlocks,
    organizedChats,
    totalChats,
    tidyPercent
  };
}
