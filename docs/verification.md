# Foldhook v2: verification log (2026-12-07)

Every user-facing claim in the linter and the UI is listed here with its source and status.
**Verified** means a primary or large-sample source supports it. **Changed** means the research contradicted the v2 draft, so the code was fixed. **Heuristic** means it's a rule of thumb and the UI says so.

## Linter rules

| Rule | Status | Source / note |
|---|---|---|
| Engagement bait ("comment YES", "CFBR", "agree?") penalised | Verified | LinkedIn newsroom, *How LinkedIn Is Improving the Feed* (2026). It names "comment to agree" prompts as engagement bait it is reducing. This is the only official source in the set. |
| "See more" fold | **Changed** 2026-12-23: a character/typed-line limit (~140 or 3 mobile, ~210 or 5 desktop) → 3 lines as displayed, on both | [Eloquend](https://eloquend.com/linkedin-see-more) measured the feed Oct–Dec 2026: 3 lines at 14px, text column 526px on desktop (224–235 characters) and screen width minus 24pt on iPhone (141–160). Wrapped and blank lines count; "… more" sits on the last visible line and pushes out whole words. We saw the same rule on seven posts in a live web feed (2026-12-23, one column width of about 535px). `src/core/fold.js` wraps the text at those widths, so expect it to be a word or so off. Not checked: Android, other phone widths, and tall videos on iPhone (reported as 2 lines). One creator reported longer previews (6–7 lines) on some text posts in Oct 2026, possibly a LinkedIn test. Not documented by LinkedIn. |
| 3,000-character limit counted in UTF-16 units | **Changed** (was code points) | LinkedIn's counter counts emoji and styled letters as 2. `linkedinLength()`; test: 1,600 🚀 = 3,200. |
| Length sweet spot | **Changed** 150–300 words → 1,200–2,500 characters | AuthoredUp, 709k posts (Jul 2025–Jun 2026), normalised per author. Best 1,200–1,500; under 400 is ~14% below the author's usual reach. A separate 372k-post set also puts the top band at 1,301–2,500. |
| Links in body cost reach | Verified (third-party) | One study: ~19% lower median reach over 1.3M posts; others report more. LinkedIn hasn't confirmed it, and the UI says so. "Put it in the first comment" is labelled disputed. |
| Hashtags: 0–3 pass, 4–5 warn, 6+ fail | Verified (third-party) | AuthoredUp 8-month study: no reach gain, 6+ can hurt. |
| AI vocabulary ("delves", "underscores", "showcasing", "meticulous", "intricate", "commendable") | Verified | Kobak et al., *Science Advances* 2025 (excess vocabulary in post-LLM text); Juzek & Ward, COLING 2025. Tagged `kind: 'research'`. |
| LinkedIn clichés ("In today's fast-paced world", "game-changer", "It's not just X, it's Y") | Heuristic | Editorial list. Detail text explains them; it doesn't claim a reach penalty. |
| Hook ≤12 words | Heuristic | Weight lowered 35 → 25; the UI calls it a rule of thumb. The fold check (weight 45) is the measured part. |
| Saves as a strong signal | Heuristic | Widely reported by creators, not official. The wording says "creators widely report". |
| Flesch Reading Ease / FK grade | Verified | Standard formulas (206.835 − 1.015·ASL − 84.6·ASW; 0.39·ASL + 11.8·ASW − 15.59). |
| Screen readers spell out styled Unicode | Verified | Styled letters are separate code points with names like "MATHEMATICAL SANS-SERIF BOLD CAPITAL A". |

## Unicode

- Python `unicodedata`: 0 errors across 7 styles × 62 characters (A–Z, a–z, 0–9), including screen-reader names; round-trip back to ASCII OK.
- Reserved-hole case: serif italic `h` → U+210E (PLANCK CONSTANT), handled.
- Tests pin the first code point of each style (17 cases), plus underline U+0332 and strike U+0336.

## Integration facts

| Item | Status |
|---|---|
| Gemini key sent in `x-goog-api-key` header (not URL) | Verified against Google docs |
| LinkedIn composer is Tiptap/ProseMirror (`componentkey="ShareBox_textEditor"`, 27px tall when empty), in the page itself; insert via paste event, fallback `insertText` | Checked on linkedin.com 2026-12-24 |
| `chrome.sidePanel.open()` needs a user gesture | Verified. Forwarding it from the content script is unreliable, so the background now replies `{ok:false}` and the pill says "Click the Foldhook toolbar icon". |

## Test results (2026-12-07, local)

- `npm test`: **88/88 passed** (core 48 + v2 40, including the new verification block)
- `npm run typecheck`: clean
- `npm run build`: OK (JS 100 kB / 36.6 kB gzip, CSS 31 kB)
- `npm run build:ext`: OK
- Browser check at http://localhost:3000:
  - light theme active (`data-theme="light"`, bg #f4f6f8)
  - bold + ⌘Z undo restore the text
  - fold marker at 133 for the sample
  - mobile preview cuts with "…see more"
  - ⌘K palette opens and closes
  - health checks show the new sourced text

## Not verified yet

- Extension on real linkedin.com (toolbar, pill, Insert): needs a manual run in Chrome.
- Compact / mobile layout of the studio: the browser pane closed before this check.
- Dev-only `npm audit` findings (Vite 6 / Vitest 2); production bundle has 0.
