# ThreadVault — Universal AI Chat Organizer & Exporter

A zero-AI-API, \$0/month-to-run Manifest V3 Chrome Extension for **ChatGPT, Claude, and Gemini**.

## Features Included (MVP)
- **Folders & Subfolders + Bulk Actions:** Organize chats across ChatGPT, Claude, and Gemini into color-coded folders; bulk move, export, or delete.
- **Universal Search:** Instant search across saved chats, prompts, notes, pinned replies, and highlights.
- **Prompt Manager + `{{Variables}}` + `/` Slash Menu + Right-Click Saver:** Save prompts, fill dynamic variables in a modal, insert via `/` inside AI chat boxes, or right-click any text on the web to save it.
- **Zero-API Prompt Optimizer:** Wraps your rough draft in a structured meta-prompt and sends it through your own open AI tab (no external AI API needed).
- **Pins, Highlights & Global Scratchpad:** Click `📌 Pin` under any AI reply or highlight text in any response to save and jump back later.
- **Clean Multi-Format Export:** Export to Markdown (Free), JSON (Pro), or clean Print/PDF (Pro).

## Load & Test in Chrome (Takes 30 Seconds)
1. Open Chrome and go to `chrome://extensions`.
2. Turn ON **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder: `c:\Users\SUBASH\Desktop\1000$ mrr`.
4. Pin **ThreadVault** in your toolbar and click its icon to open the Side Panel.
5. Visit `chatgpt.com`, `claude.ai`, or `gemini.google.com`, refresh the tab once, and test **Save Chat**, **📌 Pin**, highlighting text, and typing `/`.
6. To preview Pro features locally, click **Upgrade Pro** and enter the test key `TV-PRO-2026-DEMO`.

## Turning On Real Payments with Whop (India-Friendly, \$0/Month Fixed Cost)
1. Create a free **Whop** creator account and product with **\$7.99/mo** and **\$29/yr** plans (Whop issues software license keys automatically and supports payouts in India).
2. Deploy `whop-worker/worker.js` to **Cloudflare Workers** (free tier: 100,000 requests/day):
   - Run `wrangler secret put WHOP_API_KEY` (paste your secret Whop API key — never put it inside the extension!).
   - Run `wrangler deploy` to get your `https://<your-worker>.workers.dev` URL.
3. Update `DEFAULT_WHOP_VERIFY_URL` in `sidepanel/sidepanel.js` with your Worker URL, and update the `#whopCheckoutLink` URL in `sidepanel/sidepanel.html` to your Whop checkout page.
4. Register on the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) (\$5 one-time fee) and use `CHROMEWEBSTORE.md` to fill out your store listing.

## Running Unit Tests
```sh
node --test tests/*.test.mjs
```
