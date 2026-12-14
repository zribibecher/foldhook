# Foldhook v2: research + spec (written as ScrollStop) (2026-12-07)

## 1. What the research says

**Market**
- Paid leaders: **AuthoredUp** ($19.95/mo: editor, previews, hook/draft library, analytics, no AI), **Taplio** ($39–199/mo: AI + 5M-post database + scheduling + leads), **Supergrow** (~$12–19/mo: AI drafts, voice learning, interviews → posts).
- Free tools are thin: Unicode formatters (jacob-bd, maxontech, danduh, LinkedFormat) and one-off previewers (AuthoredUp, Breakcold, ContentDrips). Store listings show 0–1 ratings: nobody owns "free" yet.
- **No open-source tool combines editor + preview + linter + library.** That's the gap: *"the free, open-source, private AuthoredUp."*

**LinkedIn in 2026** (vendor studies, not official, so the linter keeps calling them heuristics)
- Dwell time and **saves** now outrank likes.
- Substantive comments and replies count; **comment requests / pod bait lose reach** (reported since July 2026).
- Body links hurt. Estimates range from −19% to −60%, and whether a first-comment link escapes is disputed.
- **Generic AI-sounding posts get suppressed** (near-zero dwell).
- Hashtags are a light topic signal now, not a reach driver.
- Documents/carousels lead on dwell and saves. Text posts do best at ~1,200–2,500 characters (AuthoredUp, 709k posts; see docs/verification.md).
- Topic consistency (headline ↔ posts) matters.

**What that means for the product**
1. The current linter rewards things that no longer matter (3 hashtags, hook bonuses) and misses what does (AI tone, saveability, length in words).
2. "Copy from a popup, paste into LinkedIn" loses to tools that sit *inside* the LinkedIn composer.
3. Carousels are the format with the best reach, and the repo already has carousel experiments.

## 2. Positioning
> **Foldhook: the free, open-source LinkedIn writing studio. Format, preview, and score your post before you hit publish. No login, nothing leaves your browser.**

Privacy and free are the wedge against AuthoredUp/Taplio. Open source is the wedge against other free tools (trust + contributors).

## 3. v2 features (ranked by user impact)

### Tier 1: the rewrite (MVP)
| Feature | Why |
|---|---|
| **New studio UI**: split editor / live preview, score ring, ⌘K command palette, keyboard-first, dark + light | First impression; the "futuristic" ask |
| **Linter v2** (2026 rules): AI-cliché detector, comment-bait 2026, word-count sweet spot, readability grade, "saveable" signals (lists, frameworks, numbers), link-in-body, mobile fold | The only free tool that tells you *why* a post will flop |
| **Screen-reader preview**: shows how styled text is read aloud | Honest a11y; nobody else does it |
| **Drafts library** (local, autosave, search, tags) | Retention: people come back to their drafts |
| **Hook & template library** (offline, curated, insertable) | AuthoredUp's most-used paid feature, free |
| **Chrome extension v2**: same studio in the side panel + **inline toolbar inside the LinkedIn composer** | The single biggest adoption lever |

### Tier 2: next
- **Text → carousel PDF** in the browser (themes, 4:5, export).
- **AI assist, bring your own key**: Gemini, OpenAI-compatible (incl. OpenRouter, Groq) and Claude. Hook variants, tighten, "de-AI" rewrite. Off by default.
- Export the preview as a PNG (for sharing drafts with reviewers).
- PWA install + offline.

### Tier 3: later
Firefox add-on, `scrollstop-core` on npm, i18n (FR/AR), post-performance notes (manual), team review links.

**Deliberately out:** scheduling, analytics scraping, lead gen. They need LinkedIn API access or ToS-grey scraping, and they're where paid tools win.

## 4. Design direction: "calm futuristic"
- Near-black graphite base (#0B0D10), one electric accent (cyan-lime) for score and focus, a soft violet secondary for AI.
- Frosted glass panels with hairline borders, a faint grid backdrop, mono numerals for all metrics.
- Score ring + metric chips animate on change (respecting `prefers-reduced-motion`).
- The LinkedIn preview stays pixel-faithful and light, so it reads as "real" against the dark studio.
- Light theme with the same tokens. WCAG AA contrast on all text.

## 5. Architecture
- `src/core/`: keep it zero-dependency and tested. Add `linter-v2.js`, `ai-tone.js`, `readability.js`, `hooks.js` (data), `carousel.js`.
- **UI: TypeScript + Preact** (3 kB, React API so contributors already know it) + Tailwind v4 + Vite.
- Storage: IndexedDB through a tiny wrapper; no backend.
- Extension: build it from the same source with Vite (`build:ext`), which kills the hand-copied `src/extension/core`. MV3 side panel + content script for the composer toolbar.
- Tests: Vitest for core (existing 48 + new rules), Playwright smoke for studio + extension.

## 6. Reality check: what gets users
A better app is necessary but not sufficient. Most of the growth comes from:
1. **Chrome Web Store** listing (one-time $5 fee, screenshots, privacy text).
2. A 20-second demo GIF at the top of the README + a live demo link.
3. Launch: LinkedIn post (your audience is the target user), Product Hunt, r/linkedin, Show HN ("open-source AuthoredUp alternative").
4. SEO landing pages on the GitHub Pages site: "LinkedIn post formatter", "LinkedIn preview", "LinkedIn bold text".
5. Good-first-issue labels so contributors show up.

## 7. Build order
1. Core: linter v2 + AI-tone + readability (tests first)
2. Studio rewrite (Preact/TS): layout, editor, preview, score, palette, drafts, hooks
3. Extension v2 from the same build: side panel + composer toolbar
4. Carousel PDF, then BYO-key AI
5. README/demo/Store listing → launch
