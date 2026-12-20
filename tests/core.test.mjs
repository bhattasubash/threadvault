import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_LIMITS,
  createInitialState,
  detectPlatform,
  extractVariables,
  fillTemplate,
  buildOptimizerPrompt,
  addFolder,
  deleteFolder,
  upsertChat,
  bulkUpdateChats,
  searchVault,
  exportToMarkdown,
  exportToJson,
  exportToPrintableHtml,
  activateProLicense,
  updateChatNote,
  filterChats,
  exportVaultBackup,
  importVaultBackup,
  validateWhopKeyWithEndpoint,
  computeTidyRank
} from '../lib/core.mjs';

test('detectPlatform identifies ChatGPT, Claude, Gemini, and unknown URLs', () => {
  assert.equal(detectPlatform('https://chatgpt.com/c/123'), 'chatgpt');
  assert.equal(detectPlatform('https://chat.openai.com/c/abc'), 'chatgpt');
  assert.equal(detectPlatform('https://claude.ai/chat/xyz'), 'claude');
  assert.equal(detectPlatform('https://gemini.google.com/app/456'), 'gemini');
  assert.equal(detectPlatform('https://example.com'), 'other');
});

test('extractVariables and fillTemplate handle dynamic {{variables}} cleanly', () => {
  const tpl = 'Act as {{role}}. Rewrite {{topic}} for {{role}} in {{tone}} tone.';
  assert.deepEqual(extractVariables(tpl), ['role', 'topic', 'tone']);
  assert.equal(
    fillTemplate(tpl, { role: 'PM', topic: 'our roadmap', tone: 'concise' }),
    'Act as PM. Rewrite our roadmap for PM in concise tone.'
  );
  assert.deepEqual(extractVariables('No variables here'), []);
});

test('buildOptimizerPrompt wraps draft without needing any external AI API', () => {
  const out = buildOptimizerPrompt('write me a landing page');
  assert.match(out, /write me a landing page/);
  assert.match(out, /Role|Context|Output/i);
});

test('folder management enforces free tier limits and safe recursive delete', () => {
  let state = createInitialState();
  // Default state starts with 2 folders; FREE_LIMITS.folders is 3
  const res1 = addFolder(state, { name: 'Marketing', parentId: null, color: '#10b981' });
  assert.equal(res1.ok, true);
  state = res1.state;
  assert.equal(state.folders.length, 3);

  // 4th folder blocked on Free plan
  const res2 = addFolder(state, { name: 'Blocked', parentId: null });
  assert.equal(res2.ok, false);
  assert.equal(res2.reason, 'FREE_LIMIT_REACHED');

  // Pro unlocks nested subfolders
  state = activateProLicense(state, 'TIDY-PRO-2026-DEMO').state;
  const sub = addFolder(state, { name: 'SEO Prompts', parentId: state.folders[2].id });
  assert.equal(sub.ok, true);
  state = sub.state;

  state = upsertChat(state, {
    url: 'https://claude.ai/chat/1',
    title: 'SEO Audit',
    folderId: sub.folder.id,
    messages: [{ role: 'user', text: 'Help with SEO' }]
  });

  // Deleting parent removes child folder too and moves chat to uncategorized (null)
  state = deleteFolder(state, state.folders[2].id);
  assert.equal(state.folders.length, 2);
  assert.equal(state.chats[0].folderId, null);
});

test('bulkUpdateChats moves and deletes selected chats cleanly', () => {
  let state = createInitialState();
  state = upsertChat(state, { url: 'https://chatgpt.com/c/1', title: 'One' });
  state = upsertChat(state, { url: 'https://gemini.google.com/app/2', title: 'Two' });
  const ids = state.chats.map((c) => c.id);

  state = bulkUpdateChats(state, [ids[0]], { action: 'move', folderId: 'root-work' });
  assert.equal(state.chats.find((c) => c.id === ids[0]).folderId, 'root-work');

  state = bulkUpdateChats(state, [ids[1]], { action: 'delete' });
  assert.equal(state.chats.length, 1);
});

test('searchVault matches across chats, prompts, pins, and highlights', () => {
  let state = createInitialState();
  state = upsertChat(state, {
    url: 'https://chatgpt.com/c/abc',
    title: 'Stripe Webhook Fix',
    note: 'Remember idempotency key'
  });
  state.pins.push({
    id: 'p1',
    chatUrl: 'https://chatgpt.com/c/abc',
    chatTitle: 'Stripe Webhook Fix',
    platform: 'chatgpt',
    text: 'Always verify Stripe-Signature header',
    createdAt: Date.now()
  });

  const hits = searchVault(state, 'stripe');
  assert.equal(hits.chats.length, 1);
  assert.equal(hits.pins.length, 1);
});

test('exporters produce valid Markdown, JSON, and XSS-safe Printable HTML', () => {
  const chat = {
    title: 'Test <script>alert(1)</script> Chat',
    url: 'https://claude.ai/chat/1',
    platform: 'claude',
    messages: [
      { role: 'user', text: 'Hi <img src=x onerror=alert(1)>' },
      { role: 'assistant', text: 'Hello **world**!' }
    ]
  };

  const md = exportToMarkdown([chat]);
  assert.match(md, /# Test <script>alert\(1\)<\/script> Chat/);
  assert.match(md, /\*\*User:\*\*/);
  assert.match(md, /\*\*Assistant:\*\*/);

  const parsed = JSON.parse(exportToJson([chat]));
  assert.equal(parsed.chats.length, 1);

  const html = exportToPrintableHtml([chat]);
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /<img\b/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('FREE_LIMITS exposes expected pricing/limit thresholds', () => {
  assert.equal(FREE_LIMITS.folders, 3);
  assert.equal(FREE_LIMITS.prompts, 10);
  assert.equal(FREE_LIMITS.chats, 15);
});

test('updateChatNote and filterChats filter by platform, folder, and query', () => {
  let state = createInitialState();
  state = upsertChat(state, { url: 'https://chatgpt.com/c/1', title: 'React Bug', folderId: 'root-work' });
  state = upsertChat(state, { url: 'https://claude.ai/chat/2', title: 'Pricing Copy', folderId: 'root-research' });
  const chatId = state.chats.find((c) => c.platform === 'claude').id;
  state = updateChatNote(state, chatId, 'Check Whop tiers');

  assert.equal(state.chats.find((c) => c.id === chatId).note, 'Check Whop tiers');
  const claudeOnly = filterChats(state.chats, { folderId: 'all', folders: state.folders, platform: 'claude', query: 'whop' });
  assert.equal(claudeOnly.length, 1);
  assert.equal(claudeOnly[0].title, 'Pricing Copy');
});

test('exportVaultBackup and importVaultBackup safely roundtrip and reject invalid JSON', () => {
  let state = createInitialState();
  state = upsertChat(state, { url: 'https://gemini.google.com/app/9', title: 'Gemini Idea' });
  const raw = exportVaultBackup(state);

  const bad = importVaultBackup('not json');
  assert.equal(bad.ok, false);

  const restored = importVaultBackup(raw);
  assert.equal(restored.ok, true);
  assert.equal(restored.state.chats.length, 1);
  assert.equal(restored.state.chats[0].title, 'Gemini Idea');
});

test('validateWhopKeyWithEndpoint supports demo key and remote Whop worker response', async () => {
  let state = createInitialState();
  const demo = await validateWhopKeyWithEndpoint(state, 'TIDY-PRO-2026-DEMO', '');
  assert.equal(demo.ok, true);
  assert.equal(demo.state.pro.active, true);

  const mockFetch = async () => ({
    ok: true,
    json: async () => ({ valid: true, status: 'active', product: 'TIDY Pro' })
  });
  const live = await validateWhopKeyWithEndpoint(state, 'whop_key_12345', 'https://verify.example.workers.dev', mockFetch);
  assert.equal(live.ok, true);
  assert.equal(live.state.pro.provider, 'whop');
});

test('computeTidyRank calculates mascot level, pixel blocks, and organized ratio', () => {
  let state = createInitialState();
  const base = computeTidyRank(state);
  assert.equal(base.level, 1);
  assert.equal(base.title, 'Fresh Desk');
  assert.equal(base.filledBlocks >= 1 && base.filledBlocks <= 8, true);

  state = upsertChat(state, { url: 'https://chatgpt.com/c/1', title: 'Organized', folderId: 'root-work' });
  state = upsertChat(state, { url: 'https://claude.ai/chat/2', title: 'Inbox', folderId: null });
  state.pins.push({ id: 'p1', text: 'Pin 1' });

  const next = computeTidyRank(state);
  assert.equal(next.organizedChats, 1);
  assert.equal(next.totalChats, 2);
  assert.equal(next.tidyPercent, 50);
  assert.equal(next.level >= 2, true);
});
