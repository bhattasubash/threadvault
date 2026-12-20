# Chrome Web Store Listing — TIDY — AI Chat Folders, Prompts & Exporter

> Last Updated: 2026-12-21

## Store Listing

**Extension Name**
TIDY — AI Chat Folders, Prompts & Exporter

**Short Description**
Keep ChatGPT, Claude, and Gemini threads tidy with folders, prompt variables, pinned replies, and Markdown or PDF exports.

**Detailed Description**
Keep all your AI conversations organized across ChatGPT, Claude, and Gemini in one clean browser side panel.

Key features:
Organize chats into color-coded folders and subfolders with bulk move and delete
Search across saved conversations, prompts, notes, pinned replies, and highlights
Save reusable prompt templates with dynamic {{variable}} placeholders and insert them with a quick / menu
Right-click any text on the web to save it as a prompt or highlight
Pin important AI answers inside long threads and jump right back to them
Export conversations to Markdown, JSON, or clean print-ready PDFs
100% local-first privacy: your chats, folders, and prompts stay on your device

How to use:
1. Click the TIDY icon in your Chrome toolbar to open the side panel.
2. Open any conversation on ChatGPT, Claude, or Gemini and click Save Chat.
3. Organize into folders, type / in the chat box to insert prompts, or click Pin under any reply.

**Category**
Productivity

**Single Purpose**
Organizes AI chat conversations, reusable prompt templates, pinned replies, and conversation exports across ChatGPT, Claude, and Gemini.

**Primary Language**
English

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|---|---|---|---|
| Store Icon | 128×128 PNG | ✅ Ready | `icons/icon-128.png` |
| Screenshot 1 | 1280×800 | ✅ Ready | `assets/cws-screenshot-1.png` |
| Screenshot 2 | 1280×800 | ✅ Ready | `assets/cws-screenshot-2.png` |

---

## Permissions Justification

| Permission | Type | Justification |
|---|---|---|
| `storage` | permissions | Stores the user's folders, saved chat references, prompt templates, pinned replies, highlights, and scratchpad notes locally in the browser. |
| `sidePanel` | permissions | Displays the persistent TIDY workspace beside ChatGPT, Claude, and Gemini tabs. |
| `contextMenus` | permissions | Adds right-click menu actions so users can save selected webpage text as a prompt template or highlight. |
| `tabs` | permissions | Reads the active AI tab's title and URL when the user saves a chat or jumps back to a pinned reply. |
| `alarms` | permissions | Automatically clears temporary confirmation badges on the toolbar icon after saving an item. |
| `https://chatgpt.com/*`, `https://chat.openai.com/*`, `https://claude.ai/*`, `https://gemini.google.com/*` | host_permissions | Allows users to insert saved prompts, pin messages, save highlights, and export conversations on supported AI chat platforms. |

---

## Privacy & Data Use

**Does the extension collect user data?** No — all folders, prompts, pins, highlights, and notes are stored locally on the user's device and are never transmitted to external servers.

- [x] Data is NOT sold to third parties
- [x] Data is NOT used for personalized advertising
- [x] Data is NOT transferred outside the user's browser

---

## Packaging Checklist (Before Upload to Chrome Web Store)

Exclude development-only files when creating the release ZIP:
- Exclude `tests/`, `scripts/`, `whop-worker/`, `site/`, `assets/`, `dist/`, `wrangler.jsonc`, `package.json`, `CHROMEWEBSTORE.md`, `README.md`, `.git/`
- Include only: `manifest.json`, `icons/icon-16.png`, `icons/icon-48.png`, `icons/icon-128.png`, `lib/`, `background/`, `content/`, `sidepanel/`
