<div align="center">

# Foldhook

[![CI](https://github.com/zribibecher/foldhook/actions/workflows/ci.yml/badge.svg)](https://github.com/zribibecher/foldhook/actions/workflows/ci.yml)
![Version](https://img.shields.io/badge/version-1.1.0-blue)
![Core](https://img.shields.io/badge/core-zero%20dependencies-8a2be2)
![License](https://img.shields.io/badge/license-MIT-green)

**A free, open-source LinkedIn writing studio. Format your post, see where
"…see more" cuts it, and get a health score before you publish.**

No login. No subscription. Your drafts stay in your browser.

[**Open the studio**](https://zribibecher.github.io/foldhook/) · [Chrome extension](#chrome-extension) · [How the score works](#how-the-score-works) · [Core API](#core-api)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/studio-dark.png">
  <img alt="Foldhook studio: drafts on the left, the post editor in the middle, a post health score of 97 out of 100 on the right" src=".github/assets/studio-light.png" width="100%">
</picture>

</div>

## Why

LinkedIn's editor has no bold or italic, collapses blank lines on mobile, and
hides everything after the third line (roughly 140 characters on phones, 225 on
desktop) behind "…see more". Paid tools fix this for $20 to $200 a month. Foldhook does
it for free, in the open, and without an account.

## Check before you post

<img alt="An AI-sounding draft scores 64. 'In today's fast-paced world', 'delve' and 'game-changer' are highlighted in blue, 'Comment YES below' in red, with a ranked to-do list beside them" src=".github/assets/check-ai-tone.png" width="100%">

Every draft gets a **post health score** out of 100, split across six
categories: hook, readability, authenticity, engagement, reach and
accessibility. Problems are highlighted in the text itself, and the to-do list
is ranked by how many points each fix is worth. Click an item to jump to it.

- **AI-tone detector.** Flags stock phrases like "In today's fast-paced world",
  "delve", "game-changer" and "It's not just X, it's Y", plus em-dash overload.
- **Engagement bait.** "Comment YES below", "CFBR", "agree or disagree?".
- **Reading grade** and sentence length, so the post reads in one pass.
- **Length sweet spot** of 1,200 to 2,500 characters, counted the way LinkedIn
  counts them.
- **Saveable structure**, links, hashtags and unfilled `[placeholders]`.
- **Screen-reader preview.** Hear how styled Unicode is read aloud before you
  post it.

## See the fold

<img align="right" alt="Mobile preview of the post with a dashed line where 'see more' cuts it after 82 characters" src=".github/assets/preview-fold.png" width="38%">

The **Preview** tab renders the post as it will appear in the feed, on mobile
or desktop, and draws a line exactly where LinkedIn cuts it off.

The cutoff is also shown in the editor's status bar ("Fold at 82"), so you can
keep the hook above it while you write, without switching tabs.

What's above the fold is the only part most people read. If those two lines
don't earn the tap, the rest of the post doesn't matter.

<br clear="right">

## Write

- **Unicode styles.** Bold, italic and underline from the toolbar or ⌘B / ⌘I.
  Click again to remove. Pasted Markdown converts bold, italic and `code` too.
- **Lists** with bullets or numbers that renumber themselves when you delete a
  line.
- **Paste from anywhere.** Formatting from Google Docs, Notion, Word and
  Markdown is converted on paste.
- **Auto-format.** Isolates the hook, splits dense text into short paragraphs
  and cleans up lists. Your words stay yours.
- **Blank lines that survive mobile.** Copy adds invisible spacers so paragraph
  breaks still show on iOS and Android.

## Organize

- **Drafts library.** Autosaved, searchable and pinnable. Export or import as
  JSON.
- **Placeholders.** Press Tab to jump between `[brackets]` in a draft.
- **⌘K command palette** for every action. Light theme by default, dark
  optional.
- **AI rewrite, optional.** Bring your own Gemini key. It targets the problems
  the checker found, shows the score before and after, and warns if a number,
  link or @mention went missing. Off unless you add a key.

## Chrome extension

The extension opens the same studio in Chrome's **side panel**, and on
linkedin.com it adds:

- a **floating format toolbar** when you select text in the post or comment
  editor,
- a **live score pill** under the editor (click it to open the studio),
- an **Insert** button in the side panel that drops your draft into the open
  composer.

To load it from source:

```bash
npm run build:ext
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load
unpacked** and pick `dist-ext/`.

Permissions: `storage`, `sidePanel`, `clipboardWrite`, and a content script on
`www.linkedin.com` only.

## How the score works

Each rule and its source is listed in
[`docs/verification.md`](docs/verification.md). Only the engagement-bait rule
is backed by LinkedIn itself. The rest come from large third-party studies or
are marked as rules of thumb. Treat the score as guidance and test on your own
audience.

A warning costs half an item's points, a failed item costs all of them.

**About styled text.** Screen readers may spell out Unicode-styled letters one
by one, and search may not index them. Style only key phrases. The
accessibility score warns you once more than 15% of the post is styled.

## Quickstart

```bash
git clone https://github.com/zribibecher/foldhook.git
cd foldhook
npm install
npm run dev        # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm test` | Core unit tests (Vitest) |
| `npm run typecheck` | TypeScript check for the UI |
| `npm run build` | Web studio to `dist/` |
| `npm run build:ext` | Chrome extension to `dist-ext/` |

## Architecture

```text
src/
├── core/            Zero-dependency engine (plain JS, runs anywhere)
│   ├── unicode-map.js   Styles, bullets, renumbering
│   ├── parser.js        Markdown / HTML paste conversion
│   ├── spacer.js        Mobile blank-line preserver
│   ├── linter.js        Cutoff + base metrics
│   ├── linter-v2.js     Six-category health score with highlight ranges
│   ├── ai-tone.js       AI-phrase detector
│   ├── readability.js   Flesch reading ease + grade
│   ├── screen-reader.js Spoken-output approximation
│   ├── placeholders.js  Finds unfilled [brackets]
│   └── organizer.js     Auto-format + optional Gemini rewrite
├── studio/          Shared UI (Preact + TypeScript + Tailwind v4)
├── web/             Web entry (GitHub Pages)
└── extension/       MV3 side panel, background worker, linkedin.com content script
```

`src/core/` stays dependency-free. The web app and the extension mount the
same `Studio` component.

## Core API

```javascript
import { applyStyle, toggleBullets, analyzePostV2, detectAiTone } from './src/core/index.js';

applyStyle('Hello World', 'sansBold');          // "𝗛𝗲𝗹𝗹𝗼 𝗪𝗼𝗿𝗹𝗱"
toggleBullets('Item 1\nItem 2', 'bullet');     // "• Item 1\n• Item 2"

const report = analyzePostV2(post);
report.score;                                   // 0–100
report.categories;                              // [{ id: 'hook', score }, …]
report.checks.filter(c => c.status !== 'pass'); // what to fix, with text ranges

detectAiTone(post).hits;                        // [{ label: 'delve', start, end }, …]
```

## Privacy

Drafts and settings are stored in your browser (localStorage, plus
`chrome.storage` in the extension). The only network request Foldhook makes is
the optional AI rewrite, sent to Google with your own key.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). New linter rules need a public
source, and UI text must call unofficial findings heuristics.

## License

[MIT](LICENSE)
