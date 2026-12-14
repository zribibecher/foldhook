# Foldhook roadmap (2026-12-14)

Synthesis of `market-2026-12.md`, `tech-roadmap.md`, `launch-growth.md`. Details and sources live there.

## Where it stands
- Stage 0 "Before" bugs: 12 core + 6 UI/extension fixed (uncommitted). 147 tests, typecheck, both builds pass.
- Market: paid tools start at $19.95/mo (AuthoredUp) to $39+/mo (Taplio). Free Chrome formatters have <200 installs each. Nobody free owns the category.
- Biggest risk: LinkedIn's help page bars extensions that change how the site looks. The on-page score pill and toolbar sit in that zone.

## Positioning (pick one line, use it everywhere)
Free, local-only LinkedIn post checker whose every rule cites its source, and the only one that warns when Unicode styling breaks screen readers.

Three wedges: (1) free alternative to AuthoredUp, (2) evidence-backed linter (`docs/verification.md` is the moat), (3) accessibility-first formatting.

## Now: before launch
| Item | Why | Effort |
|---|---|---|
| Manual check: Copy in built side panel, two-tab drafts, Docs paste | Agents verified with unit tests only | S |
| Debounce analysis in `Studio.tsx` (~150 ms) | 18.8 ms/keystroke at 2.5k chars, grows faster than linear | S |
| Language guard: don't score readability/AI-tone for non-English text, say so | Arabic/French posts scored as English | S |
| `dir="auto"` on editor + mirror | RTL highlight drift | S |
| `:focus-visible` ring, live region for score | WCAG AA basics | S |
| Replace `innerHTML` in `content.ts` | CWS review + safety | S |
| Make web app + side panel the primary path; keep a content-script-free build ready | LinkedIn extension policy | M |
| Fix listing: one title/summary, "LinkedIn Post Formatter & Preview" | Draft vs final disagree; searchable keywords | S |
| Repo hygiene from `stage0-launch.md` §1 (.gitignore, old names, package.json) | Before first public push | S |

## Next: 0–3 months
- Launch sequence: Show HN day 4, Product Hunt day 14, LinkedIn build-in-public posts written in Foldhook (`launch-growth.md` has the day-by-day).
- Screen-reader preview as a headline feature (verify `screen-reader.js` Letterlike-capital hypothesis first).
- JSDoc + `checkJs` on `src/core`; fuzz/timing tests to catch freeze bugs like sweep #19.
- Tests for `editing.ts`, `content.ts`, the Gemini path, non-English end-to-end.
- Split `Studio.tsx` (659 lines).

## Later: 3–12 months
- French/Arabic rule packs (readability, hooks) once real users ask.
- Monetization: donations first; one-time $9–12 local Pro pack after ~1,000 weekly users; subscription only with evidence. Check payment processor from Tunisia (unverified).
- Real payoff is audience + freelance leads, not direct revenue. Expect low $.

## Open questions (unverified, check before acting)
- Subreddit self-promo rules, which directories/newsletters are free.
- Supergrow/EasyGen current prices; any study on dwell/saves/link penalties.
- Full LinkedIn User Agreement text on extensions (only help pages read).
