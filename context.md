# TIDY — Project Context for New Agents

Read this file, [`memory.md`](./memory.md), and [`bugs.md`](./bugs.md) before making any changes.

## 1. Product Overview
- **Name:** **TIDY** (previously `ThreadVault` before commit `7a7b768`)
- **What it is:** A local-first Manifest V3 Chrome Extension + static landing page + Cloudflare Worker license verifier that organizes AI chat conversations across **ChatGPT** (`chatgpt.com`, `chat.openai.com`), **Claude** (`claude.ai`), and **Google Gemini** (`gemini.google.com`) with **zero external AI APIs**.
- **Core Features:**
  - Color-coded folders & nested subfolders (Pro), platform filters, per-chat notes, bulk move/export/delete.
  - Reusable prompt templates with dynamic `{{variable}}` placeholders and in-page `/` slash menu insertion.
  - One-click message **Pin** buttons, text-selection popover (`Highlight`, `Insight`, `Pin`), Jump-to-pin, and Global Scratchpad.
  - Zero-API Prompt Optimizer (wraps rough draft and sends through the user's open AI tab).
  - Local exports (Markdown, JSON, Print/PDF) + full JSON Vault Backup & Restore.
  - Gamified Mascot rank widget (`computeTidyRank`, Levels 1–5, 8-segment pixel progress bar, `% tidy` metric) grounded in real `chrome.storage.local` counts (`tidy_state`, migrating `threadvault_state`).
  - Light & Dark Side Panel theme toggle (`tidy_theme` in `chrome.storage.local`).

## 2. Business, Billing & Deployment URLs
- **Workspace Folder:** `C:\Users\SUBASH\Desktop\Tiddy` (renamed from `C:\Users\SUBASH\Desktop\1000$ mrr` on 2026-12-21).
- **GitHub Repo:** `https://github.com/bhattasubash/threadvault.git` (branch `main`).
- **Whop Product & Pricing:** Free tier (`3` folders, `15` chats, `10` prompts, unlimited pins/highlights, MD export, JSON backup) vs **TIDY Pro** (`$7.99/mo` or `$29/yr`) at `https://whop.com/threadvault-iamsubash2064-workers-dev/threadvault-pro/`. Offline demo key: `TIDY-PRO-2026-DEMO`.
- **CRITICAL — Cloudflare Worker URL Drift (observed 2026-12-21):**
  - **Old URL (404):** `https://threadvault.iamsubash2064.workers.dev` currently returns Cloudflare HTTP `404`.
  - **Live URL (200):** `https://tidy.iamsubash2064.workers.dev/` is live and already serves commit `a62452e` (including `#install` and `/downloads/tidy-extension.zip`).
  - **Unfixed references in repo:** `wrangler.jsonc` (`"name": "threadvault"`), `sidepanel/sidepanel.js` (`DEFAULT_WHOP_VERIFY_URL`), `sidepanel/sidepanel.html`, `site/index.html`, `site/privacy.html`, `site/terms.html`, `site/sitemap.xml`, `site/robots.txt`, `site/llms.txt`, and `README.md` still reference `threadvault.iamsubash2064.workers.dev`.
  - **Whop secret on live `tidy` worker:** `POST https://tidy.iamsubash2064.workers.dev/api/verify` currently returns HTTP `500` (`{"valid":false,"message":"Server WHOP_API_KEY secret is not configured yet"}`).

## 3. Brand Guidelines
- **Colors:**
  - Primary Accent: Tidy Cobalt (`#001AFB` light, `#2842FF` dark) with `#FFFFFF` text on primary buttons (high contrast; do NOT put white text on cyan).
  - Secondary Accent (small chips/progress/highlights only): Pixel Cyan (`#01F7FF` dark/glow, `#00B8D4` light meter).
  - Surfaces: Light `#F4F6FA` / `#FFFFFF`, Dark `#0E1017` / `#161923` / `#1E2230`.
- **Typography:** `Archivo` on landing page; `"Archivo", system-ui, ...` in extension Side Panel (`16px` horizontal rail, `8px` spacing grid).
- **Icons:** `icons/icon-16.png`, `icons/icon-48.png`, `icons/icon-128.png` (generated from `icons/TIDY ICON Logo.png`). Do not bundle raw source assets (`TIDY ICON Logo.png`, `Wordmark`, `.html`, `content/*.png`) into extension ZIPs.

## 4. Architecture & Key Files
- `manifest.json` — MV3 manifest (`sidePanel`, `storage`, `activeTab`, `tabs`, `contextMenus`; host permissions for ChatGPT, Claude, Gemini, and Whop worker verify URL).
- `lib/core.mjs` — Pure logic shared by Side Panel and Node unit tests (`FREE_LIMITS`, `upsertChat`, `addFolder`, `bulkUpdateChats`, `searchVault`, `filterChats`, exports, `validateWhopKeyWithEndpoint`, `computeTidyRank`).
- `background/service-worker.js` — MV3 service worker (`TV_GET_STATE`, `TV_SET_STATE`, `TV_FLASH_BADGE`, context menus, `openPanelOnActionClick: true`).
- `content/adapters.js` — Platform detection (`getPlatformId`), composer detection (`findComposer`), text insertion (`insertTextIntoComposer`), and DOM message extraction (`extractMessages`) for ChatGPT, Claude, Gemini.
- `content/content.js` & `content/content.css` — Injects Pin buttons via `MutationObserver` + `requestAnimationFrame`, handles `/` slash prompt menu, `{{variable}}` modal, text-selection popover, and handles `TV_EXTRACT_CHAT`, `TV_INSERT_PROMPT`, `TV_SCROLL_TO_PIN`, `TV_TOAST`.
- `sidepanel/sidepanel.html`, `sidepanel.css`, `sidepanel.js` — Extension Side Panel UI (`16px` rail, mascot rank card, search, active tab dock, `Chats` / `Prompts` / `Pins` tabs, vault backup dialog, upgrade dialog).
- `whop-worker/worker.js` & `wrangler.jsonc` — Combined Cloudflare Worker serving `./site` static assets + `POST /api/verify` (calls `https://api.whop.com/api/v1/memberships/<key>` using `env.WHOP_API_KEY`).
- `site/` — Marketing landing page (`index.html`, `styles.css`, `app.js`, `_headers`, `privacy.html`, `terms.html`, `assets/install/step-1.png`..`step-6.png`, `downloads/tidy-extension.zip`).
- `tests/core.test.mjs` — Node built-in test runner suite (`node --test tests/core.test.mjs`).

## 5. Packaging & Repo Hygiene Rules
1. **Extension ZIPs (`dist/tidy-cws.zip` and `site/downloads/tidy-extension.zip`)** must contain ONLY the 12 clean extension files at ZIP root:
   - `manifest.json`, `icons/icon-16.png`, `icons/icon-48.png`, `icons/icon-128.png`, `lib/core.mjs`, `background/service-worker.js`, `content/adapters.js`, `content/content.css`, `content/content.js`, `sidepanel/sidepanel.css`, `sidepanel/sidepanel.html`, `sidepanel/sidepanel.js`.
2. **Never commit raw user screenshots in `content/*.png`** (ignored via `.gitignore`) or expose secrets/API keys.
3. **Never ship `dist/tidy-cws.zip` or `site/downloads/tidy-extension.zip` stale** — rebuild both whenever extension code changes.
4. **CSP on `site/_headers`:** `default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:`. No inline scripts or `on*=` attributes in `site/` or `sidepanel/`.
