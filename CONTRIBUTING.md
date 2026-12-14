# Contributing to Foldhook

Thank you for your interest in contributing to **Foldhook**! Foldhook is an open-source, community-driven tool designed to give creators LinkedIn post formatting, a feed preview and an evidence-backed post checker, free of paywalls and subscription fees.

---

## 🏛️ Architecture Overview

Foldhook is organized into three clean layers:

```text
src/
├── core/        # Zero-dependency engine (plain JS, tested with Vitest)
├── studio/      # Shared UI: Preact + TypeScript + Tailwind v4
├── web/         # Web entry (GitHub Pages)
└── extension/   # MV3 side panel, background worker, linkedin.com content script
```

> ⚠️ **Core Principle**: `src/core/` MUST remain **100% zero-dependency**. It must run seamlessly in Node.js, browsers, web workers, service workers, and Edge runtimes.

---

## 💻 Local Development Setup

1. **Clone the repository**:
   ```bash
   git clone https://github.com/zribibecher/scrollstop.git
   cd scrollstop
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the local development studio**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

4. **Run the test suite**:
   ```bash
   npm test
   ```
   Always ensure `npm test`, `npm run typecheck` and `npm run build:ext` pass before opening a Pull Request.

---

## 🛠️ Common Contribution Guides

### 1. Adding a New Unicode Style
1. Open [`src/core/unicode-map.js`](src/core/unicode-map.js).
2. Add code point offset rules to `UNICODE_RANGES`.
3. Add any unique character exceptions to `UNICODE_RANGES[style].exceptions`.
4. Add unit test assertions in [`tests/core.test.js`](tests/core.test.js) verifying:
   - Forward conversion (`applyStyle`).
   - Bidirectional reverse conversion (`toPlainAscii`).
5. Add the button to `STYLE_BUTTONS` in [`src/studio/components/Editor.tsx`](src/studio/components/Editor.tsx) and a command in [`src/studio/Studio.tsx`](src/studio/Studio.tsx).

### 2. Updating Health Linter Rules
1. Link a source for every rule in your PR (LinkedIn engineering blog, paper, or a public creator study). Label unofficial findings as heuristics in UI text; don't present them as confirmed LinkedIn behavior.
2. Add the check in `analyzePostV2()` in [`src/core/linter-v2.js`](src/core/linter-v2.js), with text ranges if it points at specific words.
3. The score panel renders new checks automatically.
4. Add comprehensive test coverage in [`tests/core.test.js`](tests/core.test.js).

### 3. Enhancing the Web Studio or Chrome Extension
- UI lives in `src/studio/` (Preact + Tailwind v4). Design tokens are in `src/studio/styles.css`.
- Extension code lives in `src/extension/`. Run `npm run build:ext` and load `dist-ext/` as an unpacked extension in `chrome://extensions`.

---

## 📋 Pull Request Guidelines

1. **Create a feature branch**:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. **Keep commits focused and semantic**:
   - `feat:` new feature or capability
   - `fix:` bug fix or correction
   - `docs:` documentation updates
   - `test:` test additions or improvements
   - `refactor:` code reorganization without functional changes
3. **Verify tests and build**:
   ```bash
   npm test
   npm run build
   ```
4. **Submit your Pull Request** with a concise description of what changed and test results.
