# Stage 0: launch checklist

Internal. 2026-12-11. Stage 0 from `docs/premium-plan.md`: fix what makes the score lie, get v2 on GitHub, publish to the Chrome Web Store, launch.

"Re-checked" = re-run against `src/core` on 11 Dec (node repro) or read in the code. "Docs" = taken from the audit/sweep, not re-run.

**Already done:** audit #1–5, S1 mitigation, S2–S6, S9 (previous session). Vite 8 + Vitest 5 upgrade, `npm ci --ignore-scripts` in CI, built-site CSP check, both zips rebuilt (this session). 140 tests pass. `npm audit`: 0 high/critical; 5 moderate remain (see the end).

---

## 1. Before the first commit: repo hygiene

`git add .` would commit files that must not go public: 9 root PNGs, `Icon\r`, `graphify-out/` (local paths), `.claude/`, `store/*.zip`, `store/LISTING.draft.md`.

- [ ] Add to `.gitignore`: `Icon?`, `/*.png`, `graphify-out/`, `.claude/`, `store/*.zip`, `*.draft.md`. Decide on `IMPROVEMENTS.md` and `TESTING.md` (internal, local paths).
- [ ] Old names in tracked files: `CONTRIBUTING.md` (360Brew pitch), `docs/verification.md` (linked from README, "ScrollStop icon"), `docs/v2-spec.md`, `scrollstop-carousel.pdf`, `marketing/carousel.html`. Keep the `scrollstop.v2.*` storage keys (renaming orphans saved drafts).
- [ ] `package.json`: add `homepage`, `repository`, `bugs`; version `2.0.0-dev` vs manifest `2.0.0`.

## 2. Open bugs: fix before launch or after

### Sweep (`docs/sweep-2026-12-11.md`)

| # | Bug | Status | When |
|---|---|---|---|
| 1 | Bullets eat numbers: `3.5% growth` → `• 5% growth` | Re-checked: open | **Before** |
| 2 | Google Docs paste turns everything bold | Code read: open (no `font-weight:normal` override) | **Before** |
| 3 | Two tabs / two side panels overwrite each other's drafts | Code read: open (no `storage` listener) | **Before** (data loss) |
| 4 | `2026. was a year` renumbered to `1.`; countdowns renumbered | Re-checked: open | **Before** |
| 5 | Auto-format puts `Dr.` alone on line 1 | Re-checked: open | **Before** |
| 6 | URL fragments (`/post#results`) counted as hashtags; trim can glue the URL | Re-checked: open | **Before** |
| 7 | AI rewrite leaves literal `**` in the post | Code read: open | **Before** |
| 8 | Dash fix: `Great quote.\n— Steve Jobs` → `Great quote., Steve Jobs` | Re-checked: open | **Before** |
| 9 | `Hello` scored 93 | Re-checked: **fixed** (score withheld under 20 words) | – |
| 10 | HTML paste keeps soft wraps as hard line breaks | Docs | After |
| 11 | `…? 👇`, `…?"`, Arabic `؟` = "no closing question" | Re-checked: open | **Before** |
| 12 | Curly apostrophes (`I’m`) hide AI phrases: 2 hits → 0 | Re-checked: open | **Before** (phones and Docs type curly) |
| 13, 17, 18, 20 | Lows: gauge `innerText` line counts, CRLF ranges, decimal highlight, stale badge | Docs | After |
| 14 | Leading blank lines drop the score | Re-checked: leading `\n` fixed; zero-width-space lines not checked | After |
| 15 | Bold breaks links after `(` or `:` | Re-checked: open | After |
| 16 | Markdown edge cases (`## Learn C#` → `𝗟𝗲𝗮𝗿𝗻 𝗖`, `~2x` → strikethrough) | Re-checked: open | After |
| 19 | Glued hashtags regex backtracks: 22 tags freeze the UI 0.7 s | Code read: open (`Studio.tsx:662`) | **Before** (one-line fix) |

### Audit (`docs/audit-2026-12-11.md`)

| # | Bug | Status | When |
|---|---|---|---|
| 6 | "Fix item 1 to reach Ready" can be false (hook-length tied to the fold) | Docs | **Before** |
| 7 | Editor's own ✔ list counts as emoji: 84 vs 97 with • | Re-checked: open | **Before** |
| 8 | Readability is English-only: Arabic/French posts capped at 84 | Docs | **Before** (your own audience writes Arabic and French) |
| 9 | `[HIRING]`, `[sic]` = unfilled placeholder: 74 | Re-checked: open | **Before** |
| 10 | Adding em dashes raises the score | Docs | After |
| 11 | Bold hook only → styled-text fail, against its own advice: 84 | Re-checked: open | **Before** |
| 12 | Hashtags dilute AI-phrase density: 66 → 71 | Re-checked: open | **Before** (small) |
| 13 | `#DevOps` "Not mentioned in your post" when named 4× | Re-checked: open | **Before** |
| 14 | `e.g.` / `i.e.` end sentences | Docs | After |
| 15 | Chinese "too short", emoji as hook words, rounding | Docs | After |
| S7 | Shadow root on LinkedIn is `mode:'open'` (UI spoofing only) | Code read: open (`content.ts:27`) | **Before** (one line) |
| S8 | `clipboardWrite` likely unneeded, adds an install warning | Code read: open (`manifest.json:34`) | **Before** submission: remove, test Copy in the side panel |

### Extension reliability (sweep §2)

| Item | When |
|---|---|
| `"minimum_chrome_version": "116"` in the manifest (side panel `open()` needs it) | **Before** |
| Re-inject the content script on install/update (`chrome.scripting.executeScript`), so open tabs don't need a reload | After (v2.0.1) |
| Insert always replies `ok`: verify the text landed, else copy to clipboard | After |
| Post-editor check matches English labels only (`/comment\|reply\|message/`). French matches by luck ("commentaire"); German "Kommentar" / "Nachricht" and Arabic don't. **Confirmed in a test harness: Insert writes into a German comment box.** | **Before** (your audience uses Arabic UIs; also exclude comment/messaging containers) |
| Shadow host + 1 s interval on every LinkedIn page | After |

### Found in the final sweep (`docs/final-check-2026-12-11.md`)

| # | Bug | When |
|---|---|---|
| N1 | Countdowns renumber into duplicates as you type: `3. 2. 1.` → `1. 2. 1.` (`unicode-map.js:120`) | **Before** (with sweep #4) |
| N3 | Long runs of spaces/tabs make scoring quadratic: 3,000 → 0.5 s per keystroke (`linter-v2.js:40`) | After |
| N4 | ⌘ shown on Windows in editor hints (`Editor.tsx:34-35`, `:127`) | After |
| N5 | AI rewrite can come back cut off: no `finishReason` check, 2,000-token cap (`organizer.js:345`) | After |
| N6 | "Add hook gap" fix stacks blank lines at the top in one edge case (`guidance.js:197`) | After |
| N7 | Italic won't toggle off on strings like `6D5` | After |
| N8 | `Library.tsx` is unused and untracked: wire in or delete before committing | Before commit |

After any extension fix: run the pre-launch check in `TESTING.md` §5 on the final build.

## 3. Push and deploy (you do this)

The address stays `zribibecher.github.io/scrollstop` for now.

1. [ ] Hygiene (§1) done, then commit.
2. [ ] `git push origin feat/v2`, open a PR to `main`. CI (`ci.yml`) runs tests, typecheck and both builds with `npm ci --ignore-scripts`.
3. [ ] GitHub → Settings → Pages → Source: **GitHub Actions**.
4. [ ] Merge. `deploy.yml` builds and deploys.
5. [ ] Check https://zribibecher.github.io/scrollstop/ and `/privacy.html` load, the console is clean, and Settings shows "Remember my key on this device".

**Shared address, what that means:** every Pages project on your account serves from the same origin, `zribibecher.github.io`, and shares one localStorage. Any other project there can read Foldhook's drafts and a remembered key.
- In place: the Gemini key lives in sessionStorage (gone when the tab closes) unless the user ticks "Remember", which warns about shared computers. The CSP stops other scripts on Foldhook's own pages.
- Not covered: the CSP doesn't protect against code on your *other* project pages. Rule while shared: publish no other Pages project on this account that loads third-party scripts.
- Later option: Foldhook's own domain (custom domain on the repo). New origin, so drafts don't move: users export on the old address and import on the new one. Update the manifest `homepage_url`, the CWS privacy URL, README and `Studio.tsx`. Renaming the repo also breaks the Pages URL (no redirect).

## 4. Chrome Web Store submission (from `store/LISTING.md`)

1. [ ] **Developer account:** pay the one-time $5 fee, finish account setup.
2. [ ] **Privacy URL live:** https://zribibecher.github.io/scrollstop/privacy.html (after step 3.4).
3. [ ] **Fix the listing before pasting it:**
   - "see exactly where …see more cuts" → "estimate where" (the policy calls it an estimate).
   - Host-permission justification says it reads only the post editor and not messages. The privacy page (correctly) says the format bar works in any text box, including comments and messages. Make the listing match.
   - Data usage: tick **Personally identifiable information** too (name and headline are stored locally; the CWS user-data FAQ counts that).
   - Drop the `clipboardWrite` justification if S8 removed it.
4. [ ] **Reshoot screenshots** (1280x800, 1 to 5). The current ones are from 8 Dec: old green UI, and #1 names a competitor in its tip text. Show the Settings shot with the Remember checkbox. Check the promo tiles still match the icon.
5. [ ] **Rebuild the zip right before upload:**
   ```bash
   npm run build:ext && rm -f store/foldhook-2.0.0.zip && (cd dist-ext && zip -q -r -X ../store/foldhook-2.0.0.zip . -x '*.DS_Store') && cp store/foldhook-2.0.0.zip release/foldhook-extension.zip
   ```
6. [ ] Run the extension pre-launch check (`TESTING.md` §5) on that build.
7. [ ] Upload the zip. Fill in the Store listing and Privacy practices tabs from `store/LISTING.md` (single purpose, permissions, remote code: No, data usage, the three certifications, privacy URL).
8. [ ] Visibility Public or Unlisted, submit. Review can take up to a week.
9. [ ] Once approved: store link and badge at the top of the README and on the site.

## 5. Launch posts

1. [ ] **README:** hero screenshot, then a 10–15 s GIF (messy paste → score → fix → fold → copy). Install section: store link once live; until then a GitHub Release v2.0.0 with the zip and "Load unpacked" steps, plus `CHANGELOG.md`.
2. [ ] **GitHub About:** new description, website link, topics (`linkedin`, `chrome-extension`, `manifest-v3`, `post-formatter`, `unicode`, `writing-tool`, `accessibility`, `preact`, `typescript`, `privacy-first`).
3. [ ] **Link previews:** 1280×640 social preview image in the repo settings; `og:image` and `twitter:card` in `src/web/index.html` (none today). LinkedIn and HN posts show these.
4. [ ] **LinkedIn demo post:** a short screen recording of the same flow as the GIF. Link the live demo and the repo.
5. [ ] **Show HN:** "Show HN: Foldhook, a free open-source LinkedIn post checker that runs in your browser". Link the live demo (no signup is the HN rule). Post 12–17 UTC and stay to answer comments. Say the scores are heuristics, not LinkedIn rules.
6. [ ] Then awesome lists, then Product Hunt.

## 6. Gate to Stage 1 ("My voice", free and local)

Don't start Stage 1 until Foldhook has real usage. The bar from the plan (a suggestion, not research): **300+ weekly users in the CWS dashboard, or 100+ GitHub stars.** Below that, the evenings go to Upwork.

---

**Dev-dependency audit, what remains:** 5 moderate, one chain: `css-what` (< 8.1.0) via `css-select` → `node-html-parser` → `vite-prerender-plugin` → `@preact/preset-vite` 2.10.6. Dev-only, and the prerender plugin is loaded but switched off (`prerender.enabled` defaults to false and we don't set it), so the vulnerable parser never runs. npm's "fix" downgrades the preset to 2.9.4, which doesn't support Vite 7/8 and still uses `node-html-parser`. Wait for an upstream release. `npm audit --omit=dev`: 0.
