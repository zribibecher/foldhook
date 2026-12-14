<div align="center">

# Foldhook
### The free, open-source LinkedIn writing studio

[![CI](https://img.shields.io/github/actions/workflow/status/zribibecher/scrollstop/deploy.yml?branch=main&label=tests%20%2B%20deploy&style=for-the-badge)](https://github.com/zribibecher/scrollstop/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)
[![Core: Zero Dependencies](https://img.shields.io/badge/Core-Zero--Dependency-purple?style=for-the-badge)](src/core/)

**Format, preview and score your LinkedIn post before you hit publish.**
No login. No subscription. Your drafts stay in your browser.

[Live demo](https://zribibecher.github.io/scrollstop/) • [Features](#features) • [Chrome extension](#chrome-extension) • [Core API](#core-api) • [Contributing](#contributing)

</div>

---

## Why

LinkedIn's editor has no bold or italic, collapses blank lines on mobile, and hides everything after ~140 characters on phones (~210 on desktop) behind "…see more". Paid tools fix this for $20–200 a month. Foldhook does it for free, in the open, and privately.

## Features

### Write
- **Unicode styles**: bold, italic, underline from the toolbar. Click again to toggle off. Pasted Markdown also converts bold italic and `code`.
- **Lists**: bullets and numbered lists that renumber themselves when you delete a line.
- **Paste from anywhere**: Google Docs, Notion, Word and Markdown formatting is converted on paste.
- **Auto-format**: isolates the hook, splits dense text into short paragraphs, cleans lists. Your words stay yours.
- **Blank lines that survive mobile**: copy adds invisible spacers so paragraph breaks render on iOS and Android.

### Check
A **post health score** across six categories: hook, readability, authenticity, engagement, reach and accessibility. Problems are highlighted inline in the editor; click a check to jump to it.
- **AI-tone detector**: flags stock phrases ("In today's fast-paced world", "delve", "game-changer", "It's not just X, it's Y") and em-dash overload.
- **Engagement-bait check**: "comment YES below", "CFBR", "agree or disagree?".
- **Mobile fold**: shows exactly where "…see more" cuts, right in the editor.
- **Reading grade**, sentence length, length sweet spot (1,200–2,500 characters, counted the way LinkedIn counts), saveable structure, links, hashtags.
- **Screen-reader preview**: hear how styled Unicode is announced aloud before you post it.

> Each rule and its source is listed in [`docs/verification.md`](docs/verification.md). Only the engagement-bait rule is backed by LinkedIn itself; the rest come from large third-party studies or are marked as rules of thumb. Treat scores as guidance and test on your own audience.

> ♿ Screen readers may spell out styled letters one by one, and search may not index them. Style only key phrases; the accessibility score warns you past 15%.

### Organize
- **Drafts library**: autosaved, searchable, pinnable. Export/import as JSON.
- **Placeholders**: press Tab to jump between `[brackets]` in a draft; the score flags any left unfilled.
- **⌘K command palette** for every action. Light theme by default, dark optional.
- **AI rewrite (optional)**: bring your own Gemini key. It targets the problems the checker found, shows the score before and after, and warns if a number, link or @mention went missing. Off unless you add one.

## Quickstart

```bash
git clone https://github.com/zribibecher/scrollstop.git
cd scrollstop
npm install
npm run dev        # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm test` | Core unit tests (Vitest) |
| `npm run typecheck` | TypeScript check for the UI |
| `npm run build` | Web studio → `dist/` |
| `npm run build:ext` | Chrome extension → `dist-ext/` |

## Chrome extension

1. `npm run build:ext`
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, pick `dist-ext/`.
3. Click the Foldhook icon to open the studio in the **side panel**.

On linkedin.com the extension also adds:
- a **floating format toolbar** when you select text in the post or comment editor,
- a **live score pill** under the editor (click it to open the studio),
- **Insert** in the side panel, which drops your draft into the open composer.

Permissions: `storage`, `sidePanel`, `clipboardWrite`, and a content script on `www.linkedin.com` only.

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

`src/core/` must stay dependency-free. The web app and the extension mount the same `Studio` component.

## Core API

```javascript
import { applyStyle, toggleBullets, preserveLineBreaks, analyzePostV2, detectAiTone } from './src/core/index.js';

applyStyle('Hello World', 'sansBold');          // "𝗛𝗲𝗹𝗹𝗼 𝗪𝗼𝗿𝗹𝗱"
toggleBullets('Item 1\nItem 2', 'bullet');     // "• Item 1\n• Item 2"

const report = analyzePostV2(post);
report.score;                                   // 0–100
report.categories;                              // [{ id: 'hook', score }, …]
report.checks.filter(c => c.status !== 'pass'); // what to fix, with text ranges

detectAiTone(post).hits;                        // [{ label: 'delve', start, end }, …]
```

## Privacy

Drafts and settings are stored in your browser (localStorage, plus `chrome.storage` in the extension). The only network request Foldhook makes is the optional AI rewrite, sent to Google with your own key.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). Linter rules need a public source, and UI text must call unofficial findings heuristics.

## License

[MIT](LICENSE)
