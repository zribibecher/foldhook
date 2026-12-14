/**
 * Foldhook content script for linkedin.com
 * - Floating format toolbar when text is selected inside a post/comment editor
 * - Live score gauge pinned to the post editor's corner; click it for the breakdown card
 * - Score mirrored on the toolbar icon badge (via the background worker)
 * - Receives "insert" messages from the side panel
 * UI lives in a shadow root so LinkedIn's CSS can't touch it (and vice versa).
 * LinkedIn's DOM changes often; selectors are deliberately generic.
 */
import { toggleStyle, toPlainAscii, analyzePostV2 } from '../core/index.js';

const EDITOR_SELECTOR = '[contenteditable="true"][role="textbox"], .ql-editor[contenteditable="true"]';
const ACCENT = '#0a66c2';
const MIN_CHARS = 20;
const RING = 2 * Math.PI * 15; // circumference of the chip ring (r=15)
const BIG_RING = 2 * Math.PI * 27; // card ring (r=27)
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');

type Check = { id: string; status: 'pass' | 'warn' | 'fail'; title: string; detail: string; category: string };
type Analysis = { score: number; grade: string; verdict: string; categories: { id: string; label: string; score: number }[]; checks: Check[]; metrics: { chars: number; maxChars: number }; pending: { reason: string } | null };

let lastEditor: HTMLElement | null = null;

const host = document.createElement('div');
host.id = 'scrollstop-root';
host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646;';
const root = host.attachShadow({ mode: 'closed' });
const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  .ui { font: 400 13px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; -webkit-font-smoothing: antialiased; }

  /* Theme tokens. The theme follows LinkedIn's own light/dark background. */
  .ui[data-theme="light"] { --bg: #fff; --fg: #1d1d1f; --fg2: #5f5f66; --line: rgba(0,0,0,.09); --track: rgba(0,0,0,.08); --hover: rgba(0,0,0,.05);
                            --shadow: 0 18px 48px -12px rgba(0,0,0,.28), 0 2px 6px rgba(0,0,0,.08); }
  .ui[data-theme="dark"]  { --bg: #1f1f22; --fg: #f5f5f7; --fg2: #a7a7ad; --line: rgba(255,255,255,.12); --track: rgba(255,255,255,.12); --hover: rgba(255,255,255,.07);
                            --shadow: 0 18px 48px -12px rgba(0,0,0,.7), 0 2px 6px rgba(0,0,0,.35); }
  /* Tone: --tone for strokes and fills, --ink for text (darker on light so it passes contrast). */
  .ui[data-theme="light"] .good { --tone: #1fb57f; --ink: #0d7a52; }
  .ui[data-theme="light"] .ok   { --tone: #f0a20b; --ink: #925d00; }
  .ui[data-theme="light"] .bad  { --tone: #ef4359; --ink: #c4243b; }
  .ui[data-theme="dark"]  .good { --tone: #3fd69e; --ink: #5fe3b2; }
  .ui[data-theme="dark"]  .ok   { --tone: #f5b83d; --ink: #f8c766; }
  .ui[data-theme="dark"]  .bad  { --tone: #ff6b7d; --ink: #ff8c9a; }

  /* ── Selection toolbar (unchanged look: dark glass over the text it acts on) ── */
  .bar { position: fixed; pointer-events: auto; color: #f5f5f7; display: none; gap: 1px; padding: 3px; border-radius: 12px;
         font: 500 12px/1 -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
         background: rgba(28,28,30,.86); backdrop-filter: blur(20px) saturate(180%); -webkit-backdrop-filter: blur(20px) saturate(180%);
         border: .5px solid rgba(255,255,255,.16); box-shadow: 0 12px 32px -10px rgba(0,0,0,.45), 0 1px 2px rgba(0,0,0,.2);
         transform: translate(-50%, -100%); transform-origin: 50% 100%; }
  .bar.on { display: flex; animation: barIn 180ms cubic-bezier(.32,.72,0,1); }
  @keyframes barIn { from { opacity: 0; filter: blur(3px); transform: translate(-50%, -100%) scale(.94); } }
  .bar button { all: unset; cursor: pointer; min-width: 28px; height: 28px; padding: 0 6px; border-radius: 9px; box-sizing: border-box;
                display: grid; place-items: center; font-size: 14px; color: #f5f5f7; transition: background-color 100ms; }
  .bar button:hover { background: rgba(255,255,255,.1); }
  .bar button:active { background: rgba(255,255,255,.16); transform: scale(.94); }
  .bar button:focus-visible { outline: 2px solid #6aa8ff; outline-offset: -2px; }
  .bar .sep { width: 1px; margin: 6px 3px; background: rgba(255,255,255,.16); }

  /* ── Score chip: a ring gauge pinned inside the editor's bottom-right corner ── */
  .chip { all: unset; position: fixed; pointer-events: auto; cursor: pointer; display: none; align-items: center; height: 40px; padding: 3px;
          border-radius: 999px; background: var(--bg); color: var(--fg);
          box-shadow: 0 0 0 1px var(--line), 0 8px 22px -8px color-mix(in srgb, var(--tone) 70%, transparent), 0 2px 6px rgba(0,0,0,.12);
          transition: opacity 160ms, box-shadow 200ms, transform 160ms cubic-bezier(.32,.72,0,1); transform-origin: 100% 50%; }
  .chip.on { display: inline-flex; animation: chipIn 420ms cubic-bezier(.34,1.56,.64,1); }
  @keyframes chipIn { from { opacity: 0; transform: scale(.4); } }
  .chip:hover { transform: translateY(-1px); }
  .chip:active { transform: scale(.96); }
  .chip:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 3px; }
  .chip.dim:not(:hover):not(:focus-visible):not([aria-expanded="true"]) { opacity: .28; }
  .chip.bump .gauge { animation: bump 520ms cubic-bezier(.34,1.56,.64,1); }
  @keyframes bump { 30% { transform: scale(1.18); } }
  .chip.cheer::after { content: ""; position: absolute; right: 3px; top: 3px; width: 34px; height: 34px; border-radius: 50%;
                       border: 2px solid var(--tone); animation: cheer 900ms ease-out forwards; pointer-events: none; }
  @keyframes cheer { from { opacity: .9; transform: scale(1); } to { opacity: 0; transform: scale(2.2); } }

  .gauge { position: relative; width: 34px; height: 34px; flex: none; order: 2; }
  .gauge svg { position: absolute; inset: 0; transform: rotate(-90deg); }
  .gauge .track { stroke: var(--track); }
  .gauge .val { stroke: var(--tone); stroke-linecap: round; transition: stroke-dasharray 600ms cubic-bezier(.32,.72,0,1), stroke 300ms; }
  .gauge b { position: absolute; inset: 0; display: grid; place-items: center; font: 700 13px/1 -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
             font-variant-numeric: tabular-nums; letter-spacing: -.02em; color: var(--ink); }
  /* The verdict slides out of the chip when the score changes or on hover, then tucks back in. */
  .lbl { order: 1; max-width: 0; overflow: hidden; white-space: nowrap; font-weight: 600; font-size: 12.5px; color: var(--ink);
         transition: max-width 320ms cubic-bezier(.32,.72,0,1), padding 320ms cubic-bezier(.32,.72,0,1); }
  .chip.talk .lbl, .chip:hover .lbl, .chip:focus-visible .lbl, .chip[aria-expanded="true"] .lbl { max-width: 160px; padding: 0 8px 0 11px; }

  /* ── Breakdown card ── */
  .card { position: fixed; pointer-events: auto; display: none; width: 312px; max-height: calc(100vh - 16px); overflow: auto;
          background: var(--bg); color: var(--fg); border-radius: 16px; box-shadow: 0 0 0 1px var(--line), var(--shadow); }
  .card.on { display: block; animation: cardIn 260ms cubic-bezier(.32,.72,0,1); }
  @keyframes cardIn { from { opacity: 0; transform: scale(.92) translateY(6px); } }

  .head { display: flex; align-items: center; gap: 14px; padding: 16px 16px 14px; }
  .big { position: relative; width: 64px; height: 64px; flex: none; }
  .big svg { position: absolute; inset: 0; transform: rotate(-90deg); }
  .big .track { stroke: var(--track); }
  .big .val { stroke: var(--tone); stroke-linecap: round; transition: stroke-dasharray 700ms cubic-bezier(.32,.72,0,1), stroke 300ms; }
  .big b { position: absolute; inset: 0; display: grid; place-items: center; font: 700 22px/1 -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
           font-variant-numeric: tabular-nums; letter-spacing: -.03em; color: var(--fg); }
  .eyebrow { font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--fg2); }
  .verdict { margin-top: 2px; font-size: 18px; font-weight: 700; letter-spacing: -.01em; color: var(--ink); }
  .sub { margin-top: 2px; font-size: 12px; color: var(--fg2); font-variant-numeric: tabular-nums; }
  .x { all: unset; cursor: pointer; margin-left: auto; align-self: flex-start; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center;
       color: var(--fg2); font-size: 16px; line-height: 1; }
  .x:hover { background: var(--hover); color: var(--fg); }
  .x:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 1px; }

  .cats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 16px; padding: 12px 16px 14px; border-top: 1px solid var(--line); }
  .cat .row { display: flex; justify-content: space-between; font-size: 12px; color: var(--fg2); }
  .cat .row span:last-child { font-weight: 600; color: var(--fg); font-variant-numeric: tabular-nums; }
  .cat .bar2 { margin-top: 5px; height: 5px; border-radius: 999px; background: var(--track); overflow: hidden; }
  .cat .bar2 i { display: block; height: 100%; border-radius: inherit; background: var(--tone); transition: width 600ms cubic-bezier(.32,.72,0,1); }

  .fix { padding: 12px 16px 6px; border-top: 1px solid var(--line); }
  .fix h3 { margin: 0 0 6px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--fg2); }
  .fix ul { margin: 0; padding: 0; list-style: none; }
  .fix li { display: grid; grid-template-columns: 10px 1fr; gap: 10px; padding: 7px 0; }
  .fix li + li { border-top: 1px solid var(--line); }
  .fix .dot { width: 8px; height: 8px; margin-top: 5px; border-radius: 50%; background: var(--tone); box-shadow: 0 0 0 3px color-mix(in srgb, var(--tone) 22%, transparent); }
  .fix strong { display: block; font-size: 13px; font-weight: 600; }
  .fix p { margin: 2px 0 0; font-size: 12px; color: var(--fg2); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .fix .clear { display: flex; align-items: center; gap: 8px; padding: 6px 0 10px; font-size: 13px; color: var(--fg2); }

  .foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 16px 14px; }
  .foot small { font-size: 12px; color: var(--fg2); font-variant-numeric: tabular-nums; }
  .open { all: unset; cursor: pointer; padding: 8px 14px; border-radius: 999px; background: ${ACCENT}; color: #fff; font-size: 13px; font-weight: 600; }
  .open:hover { background: #004182; }
  .open:active { transform: scale(.97); }
  .open:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
  .ui[data-theme="dark"] .open { background: #71b7fb; color: #0b1b2b; }
  .ui[data-theme="dark"] .open:hover { background: #9ccdfc; }
  .ui[data-theme="dark"] .open:focus-visible, .ui[data-theme="dark"] .chip:focus-visible, .ui[data-theme="dark"] .x:focus-visible { outline-color: #71b7fb; }
  .msg { padding: 0 16px 12px; font-size: 12px; color: var(--fg2); }
  .msg:empty { display: none; }

  @media (prefers-reduced-motion: reduce) {
    .bar.on, .chip.on, .card.on { animation: fade 120ms ease-out; }
    @keyframes fade { from { opacity: 0; } }
    .chip.bump .gauge, .chip.cheer::after { animation: none; }
    .gauge .val, .big .val, .cat .bar2 i, .lbl, .chip { transition: none; }
    .bar button:active, .chip:active, .chip:hover, .open:active { transform: none; }
  }
  @media (prefers-reduced-transparency: reduce) {
    .bar { background: #1c1c1e; backdrop-filter: none; -webkit-backdrop-filter: none; }
  }
`;

/** Builds the UI with createElement only: no HTML string is ever parsed. */
type Attrs = Record<string, string>;
const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string)[]) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};
const SVG_NS = 'http://www.w3.org/2000/svg';
const mkSvg = (tag: string, attrs: Attrs = {}, ...kids: Element[]) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};
const ringSvg = (size: number, c: number, r: number, w: number, dash: number) =>
  mkSvg('svg', { viewBox: `0 0 ${size} ${size}`, width: String(size), height: String(size) },
    mkSvg('circle', { class: 'track', cx: String(c), cy: String(c), r: String(r), fill: 'none', 'stroke-width': String(w) }),
    mkSvg('circle', { class: 'val', cx: String(c), cy: String(c), r: String(r), fill: 'none', 'stroke-width': String(w), 'stroke-dasharray': String(dash), 'stroke-dashoffset': String(dash) }));
const styleBtn = (style: string, label: string, glyph: string) => mk('button', { 'data-style': style, title: label, 'aria-label': label }, glyph);

root.append(
  mk('style', {}, CSS),
  mk('div', { class: 'ui', 'data-theme': 'light' },
    mk('div', { class: 'bar', role: 'toolbar', 'aria-label': 'Foldhook formatting' },
      styleBtn('sansBold', 'Bold', '𝗕'),
      styleBtn('italic', 'Italic', '𝘐'),
      styleBtn('underline', 'Underline', 'U̲'),
      mk('div', { class: 'sep' }),
      styleBtn('plain', 'Remove styling', 'Aa')),
    mk('button', { class: 'chip', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'fh-card' },
      mk('span', { class: 'gauge', 'aria-hidden': 'true' }, ringSvg(34, 17, 15, 3.5, RING), mk('b', {}, '0')),
      mk('span', { class: 'lbl' })),
    mk('section', { class: 'card', id: 'fh-card', role: 'dialog', 'aria-label': 'Post health' },
      mk('div', { class: 'head' },
        mk('div', { class: 'big', 'aria-hidden': 'true' }, ringSvg(64, 32, 27, 6, BIG_RING), mk('b', {}, '0')),
        mk('div', {},
          mk('div', { class: 'eyebrow' }, 'Post health'),
          mk('div', { class: 'verdict', 'aria-live': 'polite' }),
          mk('div', { class: 'sub' })),
        mk('button', { class: 'x', type: 'button', 'aria-label': 'Close' }, '✕')),
      mk('div', { class: 'cats' }),
      mk('div', { class: 'fix' }, mk('h3', {}, 'Fix next'), mk('ul')),
      mk('div', { class: 'foot' }, mk('small'), mk('button', { class: 'open', type: 'button' }, 'Open Foldhook')),
      mk('div', { class: 'msg', role: 'status' })))
);
document.documentElement.appendChild(host);

const ui = root.querySelector<HTMLDivElement>('.ui')!;
const bar = root.querySelector<HTMLDivElement>('.bar')!;
const chip = root.querySelector<HTMLButtonElement>('.chip')!;
const card = root.querySelector<HTMLElement>('.card')!;
const $ = <T extends Element>(sel: string, from: ParentNode = root) => from.querySelector<T>(sel)!;

const editorOf = (node: Node | null): HTMLElement | null => {
  const el = node instanceof HTMLElement ? node : node?.parentElement ?? null;
  return el?.closest<HTMLElement>(EDITOR_SELECTOR) ?? null;
};

// ── Selection toolbar ─────────────────────────────────────────
document.addEventListener('selectionchange', () => {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount || !editorOf(sel.anchorNode)) {
    bar.classList.remove('on');
  } else {
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (rect.width || rect.height) {
      bar.style.left = `${Math.max(90, Math.min(window.innerWidth - 90, rect.left + rect.width / 2))}px`;
      bar.style.top = `${Math.max(44, rect.top - 8)}px`;
      bar.classList.add('on');
    }
  }
  dimIfTextUnderChip();
});

bar.addEventListener('mousedown', (e) => e.preventDefault()); // keep the page selection
bar.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button');
  const style = btn?.dataset.style;
  const sel = window.getSelection();
  if (!style || !sel || sel.isCollapsed) return;
  const text = sel.toString();
  const next = style === 'plain' ? toPlainAscii(text) : toggleStyle(text, style);
  document.execCommand('insertText', false, next);
});

// ── Which editors get a score ─────────────────────────────────
// Comment and reply boxes are scored with post rules otherwise ("No closing question" on a comment),
// and tiny fields have no room for a gauge, so only post-sized composers qualify.
function isPostEditor(ed: HTMLElement) {
  const hint = [ed.getAttribute('aria-label'), ed.getAttribute('aria-placeholder'), ed.dataset.placeholder, ed.closest('form')?.getAttribute('aria-label')]
    .join(' ')
    .toLowerCase();
  // English, French, German, Spanish, Arabic labels for comment, reply and message boxes.
  if (/comment|repl|message|nachricht|kommentar|antwort|mensaje|comentario|réponse|تعليق|رد|رسالة/.test(hint)) return false;
  // Whatever the UI language: comment forms and the messaging overlay are never the post composer.
  if (ed.closest('[class*="comments-comment"], [class*="comment-box"], .msg-form, [class*="msg-overlay"], [class*="msg-convo"]')) return false;
  return ed.getBoundingClientRect().height >= 60;
}

// ── Theme: match LinkedIn's background ───────────────────────
function pageTheme(from: Element): 'light' | 'dark' {
  for (let el: Element | null = from; el; el = el.parentElement) {
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
    if (!m || (m.length === 4 && +m[3] === 0)) continue;
    const [r, g, b] = m.map(Number);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? 'dark' : 'light';
  }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// ── Score state ───────────────────────────────────────────────
const toneOf = (s: number) => (s >= 85 ? 'good' : s >= 65 ? 'ok' : 'bad');
let current: Analysis | null = null;
let shownScore = 0;
let scoreTimer = 0;
let talkTimer = 0;
let numberAnim = 0;
let lastBadge = '';

function setTone(el: Element, s: number) {
  el.classList.remove('good', 'ok', 'bad');
  el.classList.add(toneOf(s));
}

function countTo(to: number) {
  cancelAnimationFrame(numberAnim);
  const nums = [$<HTMLElement>('.gauge b'), $<HTMLElement>('.big b')];
  const from = shownScore;
  shownScore = to;
  if (REDUCED.matches || from === to) {
    nums.forEach((n) => (n.textContent = String(to)));
    return;
  }
  const t0 = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / 500);
    const v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    nums.forEach((n) => (n.textContent = String(v)));
    if (k < 1) numberAnim = requestAnimationFrame(step);
  };
  numberAnim = requestAnimationFrame(step);
}

function badge(score: number | null) {
  const key = score === null ? '' : String(score);
  if (key === lastBadge) return;
  lastBadge = key;
  try {
    chrome.runtime.sendMessage({ type: 'scrollstop:score', score }, () => void chrome.runtime.lastError);
  } catch {
    /* extension reloaded; the page needs a refresh */
  }
}

function render(a: Analysis, isNew: boolean) {
  const prev = current;
  current = a;
  const s = a.score;
  setTone(chip, s);
  setTone(card, s);
  // Round caps add a stroke width to the arc; take it off so 97 doesn't look like a full ring.
  const arc = (el: SVGCircleElement, c: number, w: number) => {
    const len = s >= 100 ? c : Math.max(0.001, (c * s) / 100 - w);
    el.style.strokeDasharray = `${len} ${c}`;
    el.style.strokeDashoffset = String(s >= 100 ? 0 : -w / 2);
  };
  arc($<SVGCircleElement>('.gauge .val'), RING, 3.5);
  arc($<SVGCircleElement>('.big .val'), BIG_RING, 6);
  countTo(s);
  $('.lbl').textContent = a.verdict;
  chip.setAttribute('aria-label', `Post health ${s} out of 100, ${a.verdict}. Show details`);

  $('.verdict').textContent = a.verdict;
  const passed = a.checks.filter((c) => c.status === 'pass').length;
  $('.sub').textContent = `${a.metrics.chars.toLocaleString()} / ${a.metrics.maxChars.toLocaleString()} chars`;
  $('.foot small').textContent = `${passed} of ${a.checks.length} checks pass`;

  $('.cats').replaceChildren(
    ...a.categories.map((c) => {
      const fill = mk('i');
      fill.style.width = `${c.score}%`;
      return mk('div', { class: `cat ${toneOf(c.score)}` },
        mk('div', { class: 'row' }, mk('span', {}, c.label), mk('span', {}, String(c.score))),
        mk('div', { class: 'bar2' }, fill));
    })
  );

  const issues = [...a.checks.filter((c) => c.status === 'fail'), ...a.checks.filter((c) => c.status === 'warn')].slice(0, 3);
  const ul = $<HTMLUListElement>('.fix ul');
  ul.replaceChildren();
  if (!issues.length) {
    const li = mk('li', { class: 'clear good' }, mk('span', { class: 'dot' }), 'Nothing left to fix.');
    li.style.display = 'flex';
    ul.appendChild(li);
  }
  for (const c of issues) {
    ul.appendChild(mk('li', { class: c.status === 'fail' ? 'bad' : 'ok' }, mk('span', { class: 'dot' }), mk('div', {}, mk('strong', {}, c.title), mk('p', {}, c.detail))));
  }

  // Motion: the gauge pops when the score moves, and the verdict slides out for a moment.
  if (isNew || (prev && prev.score !== s)) {
    chip.classList.remove('bump');
    void chip.offsetWidth;
    chip.classList.add('bump');
    chip.classList.add('talk');
    clearTimeout(talkTimer);
    talkTimer = window.setTimeout(() => (chip.classList.remove('talk'), dimIfTextUnderChip()), 2600);
  }
  if (prev && toneOf(prev.score) !== 'good' && toneOf(s) === 'good') {
    chip.classList.remove('cheer');
    void chip.offsetWidth;
    chip.classList.add('cheer');
  }
  badge(s);
}

// ── Show, hide, place ─────────────────────────────────────────
const interacting = () => document.activeElement === host || card.matches(':hover') || chip.matches(':hover');

function hideAll() {
  chip.classList.remove('on', 'talk', 'bump', 'cheer');
  closeCard(false);
  current = null;
  shownScore = 0;
  badge(null);
}

function update() {
  const ed = lastEditor;
  if (!ed || !ed.isConnected || !isPostEditor(ed)) return hideAll();
  const focused = document.activeElement === ed || interacting();
  if (!focused && !card.classList.contains('on')) {
    chip.classList.remove('on');
    return;
  }
  const text = ed.innerText.replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < MIN_CHARS) return hideAll();
  const isNew = !chip.classList.contains('on');
  ui.dataset.theme = pageTheme(ed);
  const analysis = analyzePostV2(text) as Analysis;
  // Too few words of the writer's own to score (or an unfilled template): no gauge yet.
  if (analysis.pending) return hideAll();
  render(analysis, isNew);
  chip.classList.add('on');
  place();
}

/** Position only: cheap enough for scroll, resize and editor growth. */
function place() {
  const ed = lastEditor;
  if (!ed || !chip.classList.contains('on')) return;
  if (!ed.isConnected) return hideAll();
  const r = ed.getBoundingClientRect();
  const bottom = Math.min(r.bottom, window.innerHeight - 8);
  const top = Math.max(r.top, 8);
  if (bottom - top < 44) {
    chip.style.visibility = 'hidden'; // editor scrolled out of view
    return;
  }
  chip.style.visibility = '';
  chip.style.right = `${Math.max(8, window.innerWidth - r.right + 8)}px`;
  chip.style.top = `${bottom - 40 - 8}px`;
  chip.style.left = 'auto';
  if (card.classList.contains('on')) placeCard();
  dimIfTextUnderChip();
}

function placeCard() {
  const c = chip.getBoundingClientRect();
  const h = card.offsetHeight;
  const w = card.offsetWidth;
  const vh = window.innerHeight;
  let top: number, left: number, origin: string;
  if (c.top - h - 10 >= 8) {
    [top, left, origin] = [c.top - h - 10, c.right - w, '100% 100%']; // above the gauge
  } else if (c.bottom + 10 + h <= vh - 8) {
    [top, left, origin] = [c.bottom + 10, c.right - w, '100% 0']; // below
  } else {
    [top, left, origin] = [Math.max(8, Math.min(vh - h - 8, c.bottom - h)), c.left - w - 10, '100% 100%']; // beside, never on top of the gauge
  }
  card.style.transformOrigin = origin;
  card.style.top = `${top}px`;
  card.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, left))}px`;
}

/**
 * Grammarly's most common complaint is its icon covering text. When a line of the post runs under the gauge,
 * tuck the verdict away and fade the gauge (hover or focus brings it back). Only blocks level with the gauge are measured.
 */
function dimIfTextUnderChip() {
  const ed = lastEditor;
  if (!ed || !chip.classList.contains('on')) return;
  const c = chip.getBoundingClientRect();
  const left = chip.classList.contains('talk') ? Math.min(c.left, c.right - 190) : c.left; // the verdict may still be sliding out
  const hits = (q: DOMRect) => q.width > 0 && q.right > left - 6 && q.left < c.right && q.bottom > c.top && q.top < c.bottom;
  const blocks = ed.children.length ? [...ed.children] : [ed];
  let under = false;
  for (const el of blocks) {
    const br = el.getBoundingClientRect();
    if (br.bottom < c.top || br.top > c.bottom) continue;
    const r = document.createRange();
    r.selectNodeContents(el);
    if ([...r.getClientRects()].some(hits)) {
      under = true;
      break;
    }
  }
  if (under) chip.classList.remove('talk');
  chip.classList.toggle('dim', under);
}

function openCard() {
  if (!current) return;
  $('.msg').textContent = '';
  card.classList.add('on');
  chip.setAttribute('aria-expanded', 'true');
  placeCard();
}
function closeCard(refocus: boolean) {
  if (!card.classList.contains('on')) return;
  card.classList.remove('on');
  chip.setAttribute('aria-expanded', 'false');
  if (refocus) lastEditor?.focus();
}

document.addEventListener('focusin', (e) => {
  const ed = editorOf(e.target as Node);
  if (ed) {
    if (ed !== lastEditor) {
      closeCard(false);
      if (lastEditor) grow.unobserve(lastEditor);
      grow.observe(ed); // the editor grows as you type: keep the chip in its corner
    }
    lastEditor = ed;
    update();
  }
});
document.addEventListener('focusout', () => setTimeout(update, 150));
document.addEventListener('input', (e) => {
  if (!editorOf(e.target as Node)) return;
  clearTimeout(scoreTimer);
  scoreTimer = window.setTimeout(update, 300);
});
window.addEventListener('scroll', place, { passive: true, capture: true }); // capture: LinkedIn's composer scrolls inside a modal
window.addEventListener('resize', place, { passive: true });
const grow = new ResizeObserver(() => place());
setInterval(() => lastEditor && !lastEditor.isConnected && chip.classList.contains('on') && hideAll(), 1000);

// Chip and card keep the editor focused on mouse use, so typing can carry on.
chip.addEventListener('mousedown', (e) => e.preventDefault());
card.addEventListener('mousedown', (e) => {
  if (!(e.target as HTMLElement).closest('button')) e.preventDefault();
});
chip.addEventListener('click', () => (card.classList.contains('on') ? closeCard(false) : openCard()));
$('.x').addEventListener('click', () => closeCard(true));
root.addEventListener('keydown', (e) => {
  if ((e as KeyboardEvent).key === 'Escape' && card.classList.contains('on')) {
    e.stopPropagation();
    closeCard(true);
  }
});
document.addEventListener('keydown', (e) => e.key === 'Escape' && card.classList.contains('on') && closeCard(false));
document.addEventListener('mousedown', (e) => {
  if (card.classList.contains('on') && !e.composedPath().includes(host)) closeCard(false);
});

$('.open').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'scrollstop:open-panel' }, (res?: { ok: boolean }) => {
    if (chrome.runtime.lastError || !res?.ok) $('.msg').textContent = 'Click the Foldhook icon in your toolbar to open the studio.';
    else closeCard(false);
  });
});

// ── Insert from side panel ────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== 'scrollstop:insert' || typeof msg.text !== 'string') return;
  // Only the post composer: never a comment, reply or message box that happened to have focus last.
  const target = lastEditor?.isConnected && isPostEditor(lastEditor)
    ? lastEditor
    : [...document.querySelectorAll<HTMLElement>(EDITOR_SELECTOR)].find((ed) => ed.isConnected && isPostEditor(ed));
  if (!target) {
    reply({ ok: false, error: 'Open the LinkedIn post composer first' });
    return;
  }
  target.focus();
  // Place the caret at the end so existing text is kept.
  const range = document.createRange();
  range.selectNodeContents(target);
  range.collapse(false);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);

  // Existing text stays; start the new text on its own paragraph instead of gluing it to the last word.
  const text = target.innerText.trim() ? `\n\n${msg.text}` : msg.text;
  // Paste is what LinkedIn's editor handles best (keeps line breaks); fall back to insertText.
  const dt = new DataTransfer();
  dt.setData('text/plain', text);
  const handled = !target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  if (!handled) document.execCommand('insertText', false, text);
  reply({ ok: true });
});
