# TIDY — Universal AI Chat Organizer & Exporter

A zero-AI-API, \$0/month-to-run Manifest V3 Chrome Extension for **ChatGPT, Claude, and Gemini**.

## Features Included (MVP)
- **Folders & Subfolders + Bulk Actions:** Organize chats across ChatGPT, Claude, and Gemini into color-coded folders; bulk move, export, or delete.
- **Universal Search:** Instant search across saved chats, prompts, notes, pinned replies, and highlights.
- **Prompt Manager + `{{Variables}}` + `/` Slash Menu + Right-Click Saver:** Save prompts, fill dynamic variables in a modal, insert via `/` inside AI chat boxes, or right-click any text on the web to save it.
- **Zero-API Prompt Optimizer:** Wraps your rough draft in a structured meta-prompt and sends it through your own open AI tab (no external AI API needed).
- **Pins, Highlights & Global Scratchpad:** Click `Pin` under any AI reply or highlight text in any response to save and jump back later.
- **Clean Multi-Format Export & Vault Backup:** Export to Markdown (Free), JSON (Pro), clean Print/PDF (Pro), or full JSON vault backup/restore.

## Load & Test in Chrome (Takes 30 Seconds)
1. Open Chrome and go to `chrome://extensions`.
2. Turn ON **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder: `c:\Users\SUBASH\Desktop\1000$ mrr`.
4. Pin **TIDY** in your toolbar and click its icon to open the Side Panel.
5. Visit `chatgpt.com`, `claude.ai`, or `gemini.google.com`, refresh the tab once, and test **Save Chat**, **Pin**, highlighting text, and typing `/`.
6. To preview Pro features locally, click **Upgrade Pro** and enter the test key `TIDY-PRO-2026-DEMO`.

## Turning On Real Payments with Whop (India-Friendly, \$0/Month Fixed Cost)
1. Your live Whop product is at `https://whop.com/threadvault-iamsubash2064-workers-dev/threadvault-pro/` (\$7.99/mo & \$29/yr).
2. In **Cloudflare Dashboard** -> `threadvault` Worker -> **Settings** -> **Variables and Secrets**, add secret `WHOP_API_KEY` (never put it inside the extension!).
3. `whop-worker/worker.js` + `wrangler.jsonc` serves both `site/` and `POST /api/verify` on `https://threadvault.iamsubash2064.workers.dev/api/verify`.
4. Register on the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) (\$5 one-time fee) and upload `dist/tidy-cws.zip` using `CHROMEWEBSTORE.md`.

## Running Unit Tests
```sh
node --test tests/*.test.mjs
```
