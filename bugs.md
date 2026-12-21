# TIDY — Verified Bugs, Improvements & Fix Prompts

All findings below were audited directly against source files in `C:\Users\SUBASH\Desktop\Tiddy` and live HTTP checks on `2026-12-21T11:24+05:30`.

---

## Summary Verification Table

| # | Reported Issue | Verified Status | Exact Evidence in Code / Live |
|---|---------------|-----------------|-------------------------------|
| 1 | ChatGPT guest mode extracts 0 msgs & injects 0 Pins | **CONFIRMED TRUE** | `content/adapters.js#L6-L32` omits `#mobile-composer-prompt` / `[data-message-role]` |
| 2 | Gemini stacks/stretches Pin buttons & duplicates messages | **CONFIRMED TRUE** | `content/adapters.js#L78-L96` matches nested `user-query` + `.user-query-container` and `model-response` + `response-container` without collapsing ancestors; `content/content.css` appends `.tv-pin-btn` inside flex rows |
| 3 | Exported messages include `"Pin"` UI text & SR prefixes | **CONFIRMED TRUE** | `content/content.js#L205` appends `<button class="tv-pin-btn">Pin</button>` inside `msg.el`; `adapters.js#L19,28,55,88` reads raw `innerText` without cloning/stripping `.tv-pin-btn` / `.cdk-visually-hidden` / `.sr-only` |
| 4 | Pin clicked after streaming saves truncated text | **CONFIRMED TRUE** | `content/content.js#L201-L204` closes over stale `msg.text` from the 400ms scan instead of reading clean text on click |
| 5 | Live Whop `/api/verify` fails + URL drift (`threadvault` vs `tidy`) | **CONFIRMED TRUE + EXTRA** | `threadvault.iamsubash2064.workers.dev` now returns **404**; `https://tidy.iamsubash2064.workers.dev/` is **200**, yet `/api/verify` returns **500** `Server WHOP_API_KEY secret is not configured yet`; 10 repo files (`wrangler.jsonc`, `sidepanel.js`, `sidepanel.html`, `site/*`, `README.md`) still point to `threadvault.*` |
| 6 | Claude lacks ancestor dedup & login matches hCaptcha textarea | **CONFIRMED TRUE** | `content/adapters.js#L47-L61` has no ancestor check; `findComposer` (`#L123`) falls back to `div[contenteditable="true"], textarea` which matches hidden `h-captcha-response-*` textareas |
| 7 | Re-saving existing chat on `All` resets folder to Inbox & 15-chat cap blocks updates | **CONFIRMED TRUE** | `sidepanel/sidepanel.js#L691-L702` checks `chats.length >= 15` before checking existing URL, and passes `folderId: null` when `selectedFolderId === 'all'`, overwriting `existing.folderId` in `lib/core.mjs#L190` |
| 8 | Medium UX polish items (Advanced Worker URL, active-tab check before `varsDialog`, Highlight `Jump`, Pin cross-tab scroll, `\u200B`, menu outside click/keys, `0/15 chats` counter) | **CONFIRMED TRUE** | Verified in `sidepanel/sidepanel.js#L531-L660`, `sidepanel.js#L588-L645`, `adapters.js#L168`, `content.js#L219-L355` |

> **Note on Cloudflare Whop Secret (`WHOP_API_KEY`):** Automated CLI check showed `npx wrangler whoami` is unauthenticated (`You are not authenticated`), and `POST https://tidy.iamsubash2064.workers.dev/api/verify` returned HTTP `500` (`Server WHOP_API_KEY secret is not configured yet`). Either the secret was saved on the removed `threadvault` worker or has not yet been deployed to the **`tidy`** worker.

---

## Step-by-Step Fix Prompts (Copy & Paste One by One)

Each prompt below is self-contained for a fresh agent chat.

### Prompt 1 — Fix Bug #5 (Cloudflare Worker URL Sync + Whop `WHOP_API_KEY`)
```text
Read context.md, memory.md, and bugs.md first.

Goal: Align the entire TIDY repo to the live Cloudflare Worker (`https://tidy.iamsubash2064.workers.dev`) and fix live Whop license verification.

Context & Verified Facts:
- `https://threadvault.iamsubash2064.workers.dev` returns HTTP 404.
- `https://tidy.iamsubash2064.workers.dev/` returns HTTP 200, but `POST /api/verify` currently returns HTTP 500 `Server WHOP_API_KEY secret is not configured yet`.
- Files still referencing `threadvault.iamsubash2064.workers.dev` or `"name": "threadvault"`: `wrangler.jsonc`, `sidepanel/sidepanel.js`, `sidepanel/sidepanel.html`, `site/index.html`, `site/privacy.html`, `site/terms.html`, `site/sitemap.xml`, `site/robots.txt`, `site/llms.txt`, `README.md`.
- Also check `manifest.json` host_permissions so `https://tidy.iamsubash2064.workers.dev/*` is permitted (keep `threadvault.*` too only if needed for backwards compatibility, or replace cleanly).

Tasks:
1. Update all `threadvault.iamsubash2064.workers.dev` URLs in those files and `"name": "tidy"` in `wrangler.jsonc` to `https://tidy.iamsubash2064.workers.dev`.
2. In `sidepanel/sidepanel.html` & `sidepanel/sidepanel.js`, collapse the Worker URL input in `#upgradeDialog` behind an `<details>` "Advanced settings" disclosure so first-time users only see the License Key field.
3. Ask me to confirm `WHOP_API_KEY` is added to the `tidy` Worker in Cloudflare Dashboard (Workers & Pages -> `tidy` -> Settings -> Variables and Secrets) or run `npx wrangler login` + `npx wrangler secret put WHOP_API_KEY` + `npx wrangler deploy`.
4. Verify `POST https://tidy.iamsubash2064.workers.dev/api/verify` returns HTTP 400 `"Invalid or expired license key"` (not 500) on a probe key, rebuild `dist/tidy-cws.zip` and `site/downloads/tidy-extension.zip`, run `node --test tests/core.test.mjs`, and push to `origin main`.
```

---

### Prompt 2 — Fix Bugs #1, #2 & #6 (Adapters: Deduplication, ChatGPT Guest Mode, Claude hCaptcha Guard)
```text
Read context.md, memory.md, and bugs.md first.

Goal: Fix message extraction, deduplication, and composer targeting in `content/adapters.js` across ChatGPT (signed-in + logged-out guest mode), Claude (dedup + login hCaptcha guard), and Gemini (nested query/response dedup).

Exact Bugs Verified in `content/adapters.js`:
1. ChatGPT guest mode (`chatgpt.com/uc/...`):
   - Turns render in `<li data-message-role="user|assistant">` inside `<ol data-conversation-transcript="">`, and composer is `textarea#mobile-composer-prompt` / `[data-mobile-composer-prompt=""]`.
   - Update `chatgpt.composerSelectors` and `chatgpt.extractMessages()` to support guest turns alongside `[data-message-author-role]` and `article[data-testid^="conversation-turn"]`.
2. Gemini & Claude nested duplicates:
   - Gemini (`adapters.js#L78-L96`): `<user-query>` wraps `.user-query-container`, and `<model-response>` wraps `response-container`, causing `.closest(...)` not to collapse nested matches (6 duplicate messages + 4 stacked Pin buttons on a 1-turn chat).
   - Claude (`adapters.js#L47-L61`): `[data-testid="assistant-message"]` wraps `.font-claude-response` / `.font-claude-message`, producing 3 copies of 1 reply.
   - Fix by filtering out any matched node contained inside another matched node (`!nodes.some((other) => other !== el && other.contains(el))`) and normalizing each turn to its outermost turn container cleanly across all 3 adapters.
3. Claude login hCaptcha textarea (`adapters.js#L123`):
   - `findComposer()` falls back to `document.querySelector('div[contenteditable="true"], textarea')`, which matches hidden `h-captcha-response-*` textareas on `claude.ai/login`.
   - Exclude hidden/offscreen inputs and captcha fields (`:not([name*="captcha"]):not([id*="captcha"]):not([aria-hidden="true"])`, checking `el.getBoundingClientRect().width > 0 && height > 0`).
4. Also avoid inserting `\u200B` in the `insertTextIntoComposer` `<p>` fallback (`adapters.js#L168`) — use `<br>` or empty `<p>` cleanly.

Verification:
- Write/run Playwright DOM fixture + live tests covering ChatGPT guest markup, Gemini nested `<user-query>`/`<model-response>`, Claude nested `[data-testid="assistant-message"]`, and `claude.ai/login` hidden hCaptcha exclusion.
- Rebuild `dist/tidy-cws.zip` and `site/downloads/tidy-extension.zip` cleanly (12 files only, no raw PNGs), run `node --test tests/core.test.mjs`, update `memory.md` and `bugs.md`.
```

---

### Prompt 3 — Fix Bugs #3 & #4 (Clean Text Extraction Without `"Pin"` / SR Labels + Dynamic Pin Text + Safe Pin Positioning)
```text
Read context.md, memory.md, and bugs.md first.

Goal: Prevent `"Pin"` UI text and hidden accessibility labels from leaking into exports/pins, stop mid-stream Pin truncation, and anchor `.tv-pin-btn` safely without layout stretching.

Exact Bugs Verified in `content/adapters.js`, `content/content.js`, and `content/content.css`:
1. `content/content.js#L205` appends `<button class="tv-pin-btn">Pin</button>` directly inside `msg.el`, and `adapters.js` reads raw `node.innerText`, so every exported/extracted turn ends with `\n\nPin` and includes Gemini `.cdk-visually-hidden` (`"You said"` / `"Gemini said"`) labels.
2. `content/content.js#L201-L204` captures `msg.text` in the `MutationObserver` closure at 400ms, saving truncated mid-stream AI answers when clicked later.
3. On Gemini flex message containers, `.tv-pin-btn` as a raw flex child stretches vertically/horizontally.

Tasks:
1. Extract a shared `readCleanMessageText(el)` helper (in `adapters.js` and reused by `content.js`) that clones `el` (or walks safely), removes `.tv-pin-btn`, `.cdk-visually-hidden`, `.sr-only`, `[aria-hidden="true"]`, and trims whitespace.
2. In `attachPinButtons()` (`content/content.js`), read `readCleanMessageText(msg.el)` dynamically inside the click handler (never capturing stale `msg.text`).
3. Ensure `msg.el` has `position: relative` (or inject into a non-flex wrapper / `position: absolute` top-right badge container) and `.tv-pin-btn` has `flex-shrink: 0; align-self: flex-start; width: auto; height: auto;` in `content/content.css` so it never stretches inside flex containers.

Verification:
- Verify via Playwright fixture/live Gemini that clicking Pin after updating text saves the complete latest text with zero trailing `"Pin"` or `"Gemini said"` prefix, only 1 crisp button per turn, and clean Markdown/PDF exports.
- Run `node --test tests/core.test.mjs`, rebuild both ZIPs, update `memory.md` and `bugs.md`.
```

---

### Prompt 4 — Fix Bug #7 (Safe Chat Re-Save Folder Preservation & Update-in-Place at 15/15 Free Cap)
```text
Read context.md, memory.md, and bugs.md first.

Goal: Fix re-saving an already saved chat in `sidepanel/sidepanel.js` and `lib/core.mjs` so updating an existing chat preserves its folder when viewing `All` and succeeds even when Free users are at `15/15` chats.

Exact Bugs Verified:
1. `sidepanel/sidepanel.js#L691-L694` blocks `saveCurrentChatBtn` if `!state.pro?.active && state.chats.length >= FREE_LIMITS.chats` BEFORE extracting or checking whether `tab.url` is already saved in `state.chats`.
2. `sidepanel/sidepanel.js#L700-L701` computes `targetFolder = selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized' ? selectedFolderId : null` and passes `folderId: targetFolder` unconditionally, causing `upsertChat()` (`lib/core.mjs#L190`) to reset an already-filed chat's `folderId` back to `null` (`Inbox`) whenever clicked from `All`.

Tasks:
1. Add unit tests in `tests/core.test.mjs` covering:
   - Updating an existing chat URL at `15/15` Free chats succeeds and updates `messages`/`title`/`updatedAt`.
   - Updating an existing chat when `folderId` is `undefined` keeps its previous `folderId`.
2. In `sidepanel/sidepanel.js`:
   - Extract active tab / check `existing = state.chats.find((c) => c.url === chat.url)` first.
   - Only enforce `FREE_LIMITS.chats` (and show `requirePro`) when `!existing && !state.pro?.active && state.chats.length >= FREE_LIMITS.chats`.
   - When `selectedFolderId === 'all'`, pass `folderId: existing ? undefined : null` (only assign `selectedFolderId` if user is specifically inside a folder or explicitly picked `uncategorized`).

Verification:
- Run `node --test tests/core.test.mjs` and Playwright E2E test at `15/15` chats verifying update-in-place and folder retention.
- Rebuild both ZIPs, update `memory.md` and `bugs.md`.
```

---

### Prompt 5 — Medium UX & Navigation Polish (Slash Menu, Highlights Jump, Variable Check, Limit Clarity)
```text
Read context.md, memory.md, and bugs.md first.

Goal: Complete the remaining medium-priority UX polish items so first-time users hit zero rough edges.

Tasks:
1. `content/content.js`:
   - Close `.tv-slash-menu` and `.tv-sel-popover` on outside `mousedown` or window `blur` (not just `Escape`).
   - Add `ArrowDown`, `ArrowUp`, `Enter` keyboard selection to `.tv-slash-menu` while typing `/`.
2. `sidepanel/sidepanel.js` & `sidepanel/sidepanel.html`:
   - In `handleInsertPrompt()`, check if the active tab is a supported AI tab before opening `varsDialog` (or offer a one-click `Copy filled prompt` button inside `varsDialog` when not on an AI tab).
   - Add a `Jump` / `Open` button to Highlight cards (matching Pin cards).
   - When clicking `Jump` on a Pin or Highlight while on a different tab, store a temporary scroll target (keyed by tabId or URL via background/session storage or `chrome.tabs.onUpdated`) so once the target tab finishes loading, `content.js` scrolls and flashes the pinned message automatically.
   - Update `#planStatus` in `render()` to also show saved chats count on Free plan (`Free · X/3 folders · Y/15 chats · Z/10 prompts`).

Verification:
- Run `node --test tests/core.test.mjs` and Playwright E2E test covering keyboard `/` navigation, outside click dismissal, Highlight Jump, cross-tab Pin scroll, and `#planStatus` count.
- Rebuild `dist/tidy-cws.zip` and `site/downloads/tidy-extension.zip`, deploy `site/` + `whop-worker/` if changed, push to `origin main`, and update `memory.md` & `bugs.md`.
```
