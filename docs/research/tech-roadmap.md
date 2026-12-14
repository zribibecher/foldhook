# Foldhook technical audit and roadmap

Date 2026-12-14, branch feat/v2. Read-only review. Excludes bugs already listed in `docs/stage0-launch.md` (sweep #1-20, audit #6-15, S7, S8) except where noted as cross-reference. Numbers below were measured (build, node timing) unless marked "read".

## 0. Measured

| Item | Result |
|---|---|
| Web build | JS 137.60 kB (48.15 gzip), CSS 39.34 kB (8.52 gzip), html 1.57 kB. Single chunk, 31 modules, 337 ms |
| Extension build | `dist-ext/content.js` 68.24 kB (24.54 gzip), dir total 268 KB |
| `analyzePostV2` time (node, warm, avg of 50) | 246 chars 2.4 ms, 1230 chars 6.1 ms, 2460 chars 18.8 ms. Superlinear: 2x text = 3x time |
| LOC | core 3,000 (JS), studio+ext ~2,900 (TS/TSX), tests 1,076 |

## 1. Architecture

| Finding | Where | Risk | Verdict |
|---|---|---|---|
| Core is cleanly layered: UI and extension import only `core/index.js` barrel. No reverse imports | `studio/Studio.tsx:2`, `extension/content.ts:10`, `core/index.js:1-17` | Low | Keep. Barrel re-exports everything, so the extension bundle pulls organizer + Gemini code (68 kB) it never uses. Tree-shaking is likely partial because of `export *` |
| `linter-v2` wraps v1: `analyzePostV2` calls `analyzePost` (v1) then re-scores | `core/linter-v2.js:16,113,592` | Medium: two scoring models in one pipeline, v1 fields leak into v2 | Fold v1 into v2 internals, stop exporting `analyzePost` publicly |
| God component: Studio.tsx 659 lines holds ~25 `useEffect`/timeouts, 13 `setTimeout` calls total in studio | `Studio.tsx:46-266`, `:115,:183,:198` | Medium: hard to test, ordering bugs (the 2-tab draft overwrite is one) | Extract `useDrafts()` and `useToast()` hooks; move cross-tab sync in |
| State: `useState` in Studio + `store.ts` as plain localStorage module, no subscription. `write()` writes localStorage AND chrome.storage on every save, no `storage` event listener | `store.ts:69-77`, `Studio.tsx:52` | High (data loss, already sweep #3) | Add a `subscribe()` layer in store.ts, `storage` + `chrome.storage.onChanged`, last-write-wins by `updatedAt` per draft id, not whole-array overwrite |
| Whole drafts array serialised on each debounced save (300 ms) | `Studio.tsx:52`, `store.ts:116` | Low now, O(n drafts x size) later | OK until ~100 drafts; then per-draft keys |
| Draft ids: `Math.random()` | `store.ts:96-98` | Low | Use `crypto.randomUUID()` |
| Type safety: core is JS, `checkJs:false`, consumers cast `as Analysis`/`as Score` | `tsconfig.json`, `Studio.tsx:46`, `Modals.tsx:228-230` | Medium: the casts hide shape drift between linter-v2 and the UI (ScorePanel is 485 lines reading the shape) | See below |
| Dead code | `linter.js` exports v1 `analyzePost` only used by v2; `core/library.js` deleted in working tree (confirm no import); `index.js:12` exports `readability` and `screen-reader` that studio uses only via Preview | Low | Run `knip` or `ts-prune` once; no manual list is reliable here |
| Duplicated styling/theme logic: extension rebuilds light/dark tokens and good/ok/bad colours in an inline string | `content.ts:35-45` vs `studio/styles.css` | Low-medium: colours and badge thresholds (85/65) duplicated in `background.js:23`, `content.ts`, `ScorePanel` | Export `READY_SCORE`, tone thresholds from core (ScorePanel already imports `READY_SCORE`); have background and content use them |

**JSDoc vs TS for core:** worth it, JSDoc first. Core is pure functions with a stable result shape (the `Analysis` object). Do not rewrite to .ts (retest cost of 3,000 lines for no user value). Instead: add `@typedef Analysis/Check/Range` in `linter-v2.js`, flip `checkJs:true` with `include` limited to `src/core`, fix errors file by file (start with `linter-v2`, `screen-reader`, `hashtags`, which already have partial `@returns`, e.g. `screen-reader.js:36`). This removes the `as Analysis` casts. Effort M.

## 2. Performance

| Finding | Where | Impact | Fix |
|---|---|---|---|
| Studio runs full `analyzePostV2` on every keystroke, no debounce or deferral | `Studio.tsx:46` (`useMemo` on `[text]`) | 6 ms at 1.2k chars, ~19 ms at 2.5k, near a dropped frame at the 3,000 limit (budget 16 ms). Typing lag on slow devices. Superlinear cost suggests an O(n^2) piece (regex lookbehind `SS` at `linter-v2.js:40` and `plainWithMap` offsets are the suspects: read, not profiled) | Compute analysis from a deferred value (debounce 150-200 ms, or run on `requestIdleCallback`), keep the editor itself instant. Profile first with `--cpu-prof` |
| Modals recompute `analyzePostV2` twice (before and after) on open | `Modals.tsx:228-229` | Minor | Reuse the Studio `analysis` for "before" |
| Extension content script debounces 300 ms (good) but loads on every `linkedin.com/*` page and runs a 1 s `setInterval` forever | `content.ts:479,484`, `manifest.json:29` | Small constant idle cost on every LinkedIn tab | Replace interval with a `MutationObserver` / `focusout`, or start it only while the chip is shown |
| `scroll` listener with `capture:true` on window | `content.ts:481` | `place()` runs on every scroll event in LinkedIn's feed | Throttle with `requestAnimationFrame` |
| Editor mirror re-renders `pieces` each keystroke | `Editor.tsx:47-51` | `focus` array is rebuilt each render (`p.focus ?? []` new array), defeating the `useMemo` | Memoise `focus` upstream |
| Bundle | web 48 kB gz, ext 24.5 kB gz | Fine | No action. Command palette, modals, Gemini code could be lazy-loaded (`import()`) for 10-15% off first load, low priority |
| Glued-hashtag regex backtracking (0.7 s, 22 tags) | stage0 sweep #19 | High | Already tracked |

## 3. Accessibility (WCAG 2.1 AA)

| # | Finding | Evidence | WCAG | Sev |
|---|---|---|---|---|
| A1 | No `:focus-visible` rules anywhere in CSS or TSX (0 hits for `focus-visible`). Only `focus:ring` on 2 modal inputs and `focus-within` on the sidebar search. Buttons rely on browser defaults, which Tailwind preflight/`outline:none` usage may suppress. The editor itself has `outline:none` | `styles.css:294`; grep counts | 2.4.7 | High: verify by tabbing, then add a global `:focus-visible` ring |
| A2 | Status/score changes are not announced in the studio. Only the toast has `role="status"` (`Studio.tsx:526`) and the extension card `aria-live` (`content.ts:177`). The ScorePanel score, verdict and per-check results have no live region | grep `aria-live` | 4.1.3 | Medium: add a polite live region with a debounced verdict ("Score 78, 3 fixes left") |
| A3 | Editor mirror is `aria-hidden` (right) but highlights carry meaning by colour only; check status dots (good/ok/bad) pair colour with text elsewhere (read, verify) | `Editor.tsx:111` | 1.4.1 | Medium |
| A4 | Tab semantics: `role="tablist"` used at `Studio.tsx:388,472`; confirm each has `role="tab"`, `aria-selected`, `aria-controls`, arrow-key handling | read | 4.1.2 | Medium |
| A5 | Modals have `role="dialog" aria-modal` (`Modals.tsx:28-30`) and focus first control (`:15`). Check focus trap, Escape and focus return to opener | read | 2.1.2, 2.4.3 | Medium |
| A6 | Scrim is a clickable `<div>` (`Studio.tsx:506`), mouse only. Acceptable if Escape also closes | read | 2.1.1 | Low |
| A7 | Contrast: `--ss-ink-3` light `#646d80` (about 5:1 on white, passes), dark `#8e8e93` on dark panel (about 5-6:1, passes, not measured). Badge: amber fixed with dark text already (`background.js:26`). Unverified on tinted backgrounds (`text-ink-3` on `bg-panel-2`) | `styles.css:41,74` | 1.4.3 | Low: run axe on both themes |
| A8 | Icon-only buttons are labelled (`Studio.tsx:431,439,597`), `prefers-reduced-motion`, `prefers-contrast` and reduced-transparency are handled (`styles.css:346-356`). Good | | | ok |
| A9 | Editor textarea has no `lang`/`dir`; `<html lang="en">` fixed | `web/index.html:2` | 3.1.1/3.1.2 | Medium (see i18n) |
| A10 | Touch targets use `size-8` (32 px) with an expanded hit area via `.ss-hit` (read) | `Studio.tsx:597` | 2.5.8 (AA in 2.2) | Low |

### Unicode bold and screen readers (`src/core/screen-reader.js`)

| Point | Detail |
|---|---|
| What exists | A preview that simulates the worst case: each styled letter announced by its Unicode name (`screen-reader.js:22-31`, `:38-84`). Covers 8 families + `ℎ` (planck). Header comment admits behaviour varies by reader (`:3-6`). Good honest framing |
| Gaps in coverage | Families missing from `FAMILIES`: sans-serif bold italic digits OK, but **bold italic script, fraktur, double-struck, circled, fullwidth** and **small caps** are not recognised, so the preview under-reports if users or the Studio apply those styles. Check `unicode-map.js` for styles the app produces that are absent here (cross-check list, not done). Italic `h` hole handled; script/other Letterlike holes (`ℬ ℰ ℱ ℋ ℐ ℒ ℳ ℛ ℯ ℊ ℴ`) are not: script upper-case `B E F H I L M R` land in Letterlike Symbols, so `0x1D49C+offset` mislabels or misses them (`:15`, bounds check at `:26`) |
| Combining marks | Only underline `U+0332` and strike `U+0336` handled (`:56`). Marks are matched as the `next` char, so a mark after an unstyled ASCII letter flags that ASCII letter as styled (intended) but a run like `a̲b̲` yields correct output; a stray mark after a space is ignored |
| Verdict is about "words", not accessibility score | `spokenWords` vs `plainWords` returned (`:79-82`). Check whether linter uses this ratio as a score penalty and whether it warns for bold used on full sentences. Evidence-based rule only; do not cite a percentage without a source |
| Product gap | The app only previews. It does not offer a "plain text for screen readers" copy mode or an automatic alt. `toPlainAscii` exists (`unicode-map.js`) and is used for linting; expose a "Copy plain" action and a limit nudge: styled body text > ~N words warns (decide N from `docs/verification.md`, do not invent) |
| Tests | `tests/v2.test.js:84-101` covers basic names; no tests for script/holes/combining-mark edge cases |

## 4. i18n (Arabic RTL, French)

| Area | Finding | Where | Sev |
|---|---|---|---|
| Readability | English-only Flesch with English syllable heuristic. Arabic/French posts get a meaningless grade and are capped at 84 (stage0 audit #8) | `readability.js:3,46` | High (the owner's audience) |
| AI tone | Pattern list is English phrases only. French/Arabic AI-isms never flagged, so score is overly generous (a lint "pass" that is really "not evaluated") | `ai-tone.js`, `linter.js:76` (English curiosity regex) | High |
| Hook/CTA/bait rules | English-only: curiosity patterns, `drop a`, `comment "yes"` etc. (`linter.js:76`, `linter-v2.js:40-52`). Question detection ignores `؟` and French spaced `?` (stage0 #11) | | High |
| Language detection | None. Whole pipeline assumes English. Suggest `detectScript()` (Arabic block `؀-ۿ`, Latin) + a cheap French stop-word check, then **skip or relabel** English-only checks as "Not evaluated for this language" instead of passing | new `core/lang.js` | High, effort M |
| Word counting | `\s+` split (`readability.js`, `screen-reader.js:77`) works for Arabic/French, not for Chinese/Japanese (stage0 #15). Arabic tashkeel/tatweel not stripped, so word forms differ | | Low |
| Unicode bold on non-Latin | Styled-math letters exist only for Latin A-Z/a-z/0-9. Arabic has no bold Unicode. The studio must refuse or no-op rather than silently skip; check `toggleStyle` for Arabic input and surface "Bold isn't available for Arabic letters" | `editing.ts`, `unicode-map.js` | Medium |
| French | Accents: `toPlainAscii` NFKD strip? Verify it keeps `é` (hashtag matching and AI-phrase matching depend on it). `hashtags.js` uses `\p{L}` (good, `:25`). Camel-case splitting is ASCII-only (`:29`) so `#MarketingDigital` works, `#ÉducationNumérique` does not | `hashtags.js:29` | Medium |
| UI strings | Hard-coded English in TSX, no i18n layer. 1 app-wide `lang="en"` | `web/index.html:2` | Medium |
| RTL layout | No `dir` handling. Textarea needs `dir="auto"`; the highlight mirror must share the same `dir` or highlights drift off the text. Preview card should use `dir="auto"` per paragraph. Tailwind physical classes (`left-`, `ml-`) need logical equivalents only for UI chrome, not required to start | `Editor.tsx:111-120`, `Preview.tsx` | High for Arabic users |
| Bidi marks | Text with mixed Arabic + `#hashtag`/numbers: fold/cutoff char counts use UTF-16 vs code points? `linkedinLength` (`linter.js:21`) should be checked against LinkedIn's counting for combining marks/ZWJ; no test for emoji ZWJ sequences | | Medium |

## 5. Extension (MV3)

| Finding | Where | Sev | Fix |
|---|---|---|---|
| Permissions are minimal: `storage`, `sidePanel`, `clipboardWrite`; host match only `https://www.linkedin.com/*`; CSP tight, `connect-src` only Google | `manifest.json:29,34-36` | Good. `clipboardWrite` removal already tracked (S8) |
| Gemini key stored in `chrome.storage.local`, access level locked to `TRUSTED_CONTEXTS` on every worker start | `background.js:6-9` | Good. Note: `setAccessLevel` call is optional-chained, so on a Chrome that lacks it the key is readable by the content script on linkedin.com. Check minimum Chrome version in manifest (`minimum_chrome_version` not set; side panel needs 114+) |
| No `minimum_chrome_version` | `manifest.json` | Medium | Add `"minimum_chrome_version": "116"` (sidePanel `open()` API needs a later version; check docs) |
| Service worker is stateless (good), but has two separate `onMessage` listeners; the second returns `true` only for its own type, the first returns nothing, fine. Message `type` strings still say `scrollstop:` | `background.js:14,34` | Low | Fine; rename with a shared constants module when touching |
| `sidePanel.open()` from a content-script gesture is unreliable; failure handled with a user message | `background.js:31-40`, `content.ts:505-507` | Low | OK |
| LinkedIn DOM fragility: composer found by `[contenteditable="true"][role="textbox"], .ql-editor` (`content.ts:12`) and classified with aria-label regex + height >= 60 px (`:232-237`). One LinkedIn redesign (aria-label rename, Lexical/Quill swap, height) breaks detection silently. Only English `comment|reply|message` words are excluded, so in French/Arabic UIs (`commentaire`, `réponse`, `تعليق`) the comment box is treated as a post editor | `content.ts:12,232-237` | **High** | Use locale-independent signals: composer lives inside `[role=dialog]` or `/feed` share box, not comment forms; exclude by ancestor structure and min height; add a feature flag `window.__fhDetect` telemetry-free self-check; keep a fixture HTML snapshot test |
| Text insertion uses deprecated `document.execCommand('insertText')` | `content.ts:226,537` | Medium | Works today in contenteditable, but deprecated; keep with fallback to `beforeinput`/`InputEvent` dispatch, and test on Lexical editor after a LinkedIn update |
| Reads `ed.innerText` (`:373`): includes mentions/hashtag chips LinkedIn injects, and line break handling differs from the studio; "gauge `innerText` line counts" is sweep #13 | `content.ts:373` | Low (tracked) |
| `place()` on scroll capture (see perf), `setInterval` 1 s (`:484`) | | Low |
| `ui.innerHTML` / `$('.cats').innerHTML = ...` with analysis-derived strings; titles/details are internal, but `li.innerHTML` is used before `textContent` assignment (`:331-333`, `:318`) | `content.ts:318,324-333` | Low-medium: safe only while `a.categories` labels never contain user text. A hashtag or user snippet in a check `value` would be an XSS in a page context (isolated world + shadow root limits blast radius). Use `textContent`/`createElement` throughout |
| Shadow root `mode:'open'` | `content.ts:27` (S7, tracked) | | |
| Store review risk: single purpose, no remote code, no analytics. Content script on linkedin.com needs a privacy-policy link in the listing (`privacy.html` exists) | | Low | OK |

## 6. Test gaps

130-140 tests, all in `tests/` for `src/core` + one for store import. No coverage for anything below.

| Untested | Why risky | Effort |
|---|---|---|
| `src/studio/editing.ts` (toggle styles, bullets, renumber, caret/selection maths) | Selection offsets with surrogate pairs (styled letters are 2 UTF-16 units) are the classic off-by-N bug | S: pure functions, test in node |
| `store.ts` beyond `importDrafts`: `loadSettings` migrations, `saveSettings` key routing (session vs local vs chrome), quota failure path, cross-tab merge (when added) | Key leaks and silent data loss | S-M (jsdom or stub Storage) |
| `organizer.js` Gemini path (`formulateWithAI`, `listGeminiModels` `:282,:359`): error mapping, non-JSON response, key never in URL (currently header `x-goog-api-key`, good) | Network and prompt-injection surface; only `missingFacts`/prompt covered | S with `fetch` mock |
| `content.ts`: editor detection, `isPostEditor`, insertion, message passing | Highest breakage risk (LinkedIn changes) and zero coverage | M: jsdom with saved fixture HTML of the composer, comment box, message box, in en/fr/ar |
| Preact components (Studio, ScorePanel, Modals, CommandPalette) | No render or a11y tests; ScorePanel is 485 lines | M: `@testing-library/preact` smoke + `vitest-axe` for A1-A5 |
| `background.js` badge thresholds | Duplicate of core thresholds | S |
| Non-English text through the full `analyzePostV2` (Arabic, French, mixed, CJK, emoji ZWJ) | Only 1 live check run in this audit: Arabic 13-word post returns "Too short to score"; French 92 with no language caveat | S: table-driven snapshot |
| Property/fuzz tests: `analyzePostV2` never throws, score in 0..100, idempotent `autoImprove`, ranges within text bounds, `toPlainAscii(styled(x)) === x`; timing guard for 3,000-char input (< 50 ms) | Regex backtracking (#19) class of bugs; catches freezes | S-M with `fast-check` |
| Build/CI: no test that the built extension manifest matches `public/manifest.json` and that dist has no `unsafe-inline` | Store rejection | S |
| Test coupling: `core.test.js:410` "360Brew MoE Model Compliance (arXiv...)" describes a model claim as a test name; make sure the assertions test behaviour, not an unverified claim (see `docs/verification.md`) | Credibility | S |

## 7. Roadmap

Effort: S under 0.5 day, M 1-3 days, L over 3 days.

### Now (pre-launch)
Stage 0 bugs are tracked separately; these are additions not in that list.

| Item | Why | Eff | Files |
|---|---|---|---|
| Debounce/defer studio analysis (150-200 ms) and memoise `focus` | 19 ms at 2.5k chars blows the frame budget while typing | S | `Studio.tsx:46`, `Editor.tsx:47` |
| Global `:focus-visible` ring + verify keyboard path through all controls | A1, likely a store/accessibility-review blocker | S | `styles.css` |
| Language guard: detect script/French, mark English-only checks "not evaluated" instead of passing | A silent pass is a lie in Arabic/French (owner's own audience) | M | new `core/lang.js`, `linter-v2.js`, `readability.js`, `ai-tone.js` |
| `dir="auto"` on editor + mirror + preview; `lang` handling | Highlights drift in RTL | S | `Editor.tsx:111-120`, `Preview.tsx` |
| Locale-independent post-editor detection in the content script | French/Arabic LinkedIn UI: comment boxes get the gauge | S-M | `content.ts:232-237` |
| Replace `innerHTML` with DOM construction in content card | Removes a class of injection bugs on linkedin.com | S | `content.ts:318-333` |
| `minimum_chrome_version`, rename-safe message constants | Store/compat hygiene | S | `manifest.json`, `background.js` |
| Screen-reader preview: fix script-letter holes, add missing families, tests | Preview currently mislabels script capitals | S | `screen-reader.js:15,26`, `tests/v2.test.js:84` |
| Tests for `editing.ts`, `store.ts` settings, Gemini mock, timing guard on 3,000 chars | Cheap, cover the data-loss and freeze classes | M | new `tests/editing.test.js`, `tests/store.test.js`, `tests/organizer.test.js` |

### Next (0-3 months)
| Item | Why | Eff | Files |
|---|---|---|---|
| Cross-tab/side-panel sync layer in `store.ts` (events + per-draft merge) | Structural fix for sweep #3; also prepares future sync | M | `store.ts`, `Studio.tsx` |
| JSDoc typedefs + `checkJs` on core; delete `as Analysis` casts | Catches shape drift between linter and 485-line ScorePanel | M | `core/*.js`, `tsconfig.json` |
| Profile and fix superlinear analysis (likely lookbehind regex/offset maps); optionally move analysis to a Web Worker | Headroom for longer text and slow phones | M | `linter-v2.js:40`, `ai-tone.js` |
| French rules pack: readability (Kandel-Moles), AI-tone phrases, hook/CTA patterns, `?` spacing | Real French support rather than "not evaluated" | L | `core/lang.js`, `readability.js`, `ai-tone.js`, `linter.js:76` |
| Arabic basics: `؟` and Arabic-script word counts, tashkeel stripping, "no bold in Arabic" notice, RTL preview | Serves the owner's audience; needs native review | M-L | `linter-v2.js`, `unicode-map.js`, `Preview.tsx` |
| a11y: live region for score, tab pattern keyboard support, modal focus trap and return, axe in CI | A2/A4/A5 | M | `ScorePanel.tsx`, `Studio.tsx`, `Modals.tsx` |
| Content-script fixture tests (en/fr/ar composers, comment, DM) + selector fallbacks | LinkedIn will change its DOM; need a canary | M | `tests/content.test.js`, `content.ts` |
| Split Studio.tsx: `useDrafts`, `useToast`, `useShortcuts` hooks; merge v1 linter into v2 and retire `analyzePost` export | Testability | M | `Studio.tsx`, `linter.js`, `linter-v2.js` |
| UI string extraction (simple key map, EN first) | Precondition for French/Arabic UI | M | studio + extension strings |
| "Copy plain text for screen readers" action | Real fix for the Unicode bold problem rather than just a preview | S | `Studio.tsx`, `toPlainAscii` |

### Later (3-12 months)
| Item | Why | Eff | Files |
|---|---|---|---|
| Shared score thresholds/design tokens between studio, content script and background | One source of truth | S-M | core + build config |
| Web Worker for analysis + lazy-loaded modals/Gemini | Keeps the main thread free, smaller first load | M | `vite.config`, `Studio.tsx` |
| Firefox/Edge builds (sidePanel is Chromium-only: need sidebar_action fallback) | Reach | L | `manifest.json`, `background.js` |
| Optional sync (export/import is manual today) via user's own storage or file handle | Draft loss protection beyond one browser | L | `store.ts` |
| Full i18n of UI and linter packs (fr, ar, es, de), community-reviewed | Product breadth | L | all |
| Evidence loop: log the source for each rule in `docs/verification.md`, add a re-verification date; CI check that every rule id maps to a doc entry | Rule credibility is the product's edge; rules age | M | `docs/verification.md`, `linter-v2.js` |
| Replace `execCommand` insertion with beforeinput/clipboard-event path once Chrome removes it | Future-proofing | M | `content.ts:226,537` |
| E2E (Playwright with the extension loaded against a static LinkedIn-like page) | Release confidence | L | new `e2e/` |

## 8. Caveats
- Items marked "read" were not exercised. A1 (focus ring) and A7 (contrast) need a real browser/axe run. The superlinear-cost cause is hypothesised, not profiled.
- Screen-reader holes claim (script capitals): derived from Unicode layout knowledge plus the code at `screen-reader.js:15,26`; add a test to confirm before fixing.
- The one-off Arabic/French runs used a single sample each, enough to show the missing caveat, not to characterise accuracy.
