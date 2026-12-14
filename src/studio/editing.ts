/**
 * Textarea editing helpers. Edits go through execCommand('insertText') where supported so
 * the browser's native undo/redo keeps working; setRangeText is the fallback.
 */
import { toggleStyle, toggleBullets, toPlainAscii, renumberNumberedList, findPlaceholders } from '../core/index.js';

export type StyleName = 'sansBold' | 'serifBold' | 'italic' | 'sansBoldItalic' | 'monospace' | 'underline' | 'strike';
export type BulletName = 'bullet' | 'arrow' | 'check' | 'number';

export function replaceRange(el: HTMLTextAreaElement, start: number, end: number, text: string, select = true) {
  el.focus();
  el.setSelectionRange(start, end);
  const ok = typeof document.execCommand === 'function' && document.execCommand('insertText', false, text);
  if (!ok) {
    el.setRangeText(text, start, end, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (select) el.setSelectionRange(start, start + text.length);
}

/** Expands an empty selection to the word under the caret. */
function wordAt(value: string, pos: number): [number, number] {
  let s = pos;
  let e = pos;
  while (s > 0 && !/\s/.test(value[s - 1])) s--;
  while (e < value.length && !/\s/.test(value[e])) e++;
  return [s, e];
}

export function applyStyleToSelection(el: HTMLTextAreaElement, style: StyleName) {
  let { selectionStart: s, selectionEnd: e, value } = el;
  if (s === e) [s, e] = wordAt(value, s);
  if (s === e) return false;
  replaceRange(el, s, e, toggleStyle(value.slice(s, e), style));
  return true;
}

/** Selection grown to whole lines. */
function lineRange(el: HTMLTextAreaElement): [number, number] {
  const { selectionStart, selectionEnd, value } = el;
  const s = value.lastIndexOf('\n', selectionStart - 1) + 1;
  let e = value.indexOf('\n', selectionEnd === selectionStart ? selectionEnd : selectionEnd - 1);
  if (e === -1) e = value.length;
  return [s, e];
}

export function applyBulletsToSelection(el: HTMLTextAreaElement, type: BulletName) {
  const [s, e] = lineRange(el);
  replaceRange(el, s, e, toggleBullets(el.value.slice(s, e), type));
}

export function plainSelectionOrAll(el: HTMLTextAreaElement) {
  const { selectionStart: s, selectionEnd: e, value } = el;
  if (s !== e) replaceRange(el, s, e, toPlainAscii(value.slice(s, e)));
  else replaceRange(el, 0, value.length, toPlainAscii(value), false);
}

export function replaceAll(el: HTMLTextAreaElement, text: string) {
  replaceRange(el, 0, el.value.length, text, false);
  el.setSelectionRange(0, 0);
  el.scrollTop = 0;
}

export function insertAtCursor(el: HTMLTextAreaElement, text: string) {
  replaceRange(el, el.selectionStart, el.selectionEnd, text, false);
}

/** Keeps numbered lists in order after edits. Returns new text or null if unchanged. */
export function renumbered(value: string) {
  const next = renumberNumberedList(value);
  return next === value ? null : next;
}

/** Selects the next [placeholder] after the caret (wrapping). Returns false if none. */
export function selectNextPlaceholder(el: HTMLTextAreaElement, backwards = false) {
  const list = findPlaceholders(el.value);
  if (!list.length) return false;
  const pos = backwards ? el.selectionStart : el.selectionEnd;
  const target = backwards
    ? [...list].reverse().find((p) => p.end < pos) ?? list[list.length - 1]
    : list.find((p) => p.start >= pos) ?? list[0];
  el.focus();
  el.setSelectionRange(target.start, target.end);
  return true;
}

/**
 * Google Docs wraps a paste in `<b style="font-weight:normal" id="docs-internal-guid-…">`, which
 * means "not bold". The converter treats every <b>/<strong> as bold, so the whole paste came out
 * bold. Rename those wrappers to <span> (matching close tags too) before converting. Linear scan.
 */
export function fixDocsHtml(html: string) {
  const stack: boolean[] = [];
  return html.replace(/<(\/?)(b|strong)\b([^>]*)>/gi, (m, close: string, _tag: string, rest: string) => {
    if (close) return stack.pop() ? '</span>' : m;
    const normal = /font-weight:\s*(normal|[1-5]00)\b/i.test(rest);
    stack.push(normal);
    return normal ? `<span${rest}>` : m;
  });
}

/** AI replies sometimes carry Markdown bold. LinkedIn shows `**` literally, so drop the markers. */
export function stripMarkdownBold(text: string) {
  return text.replace(/\*\*/g, '');
}

/** True for a line made only of #hashtags. No nested quantifiers, so it can't backtrack. */
export function isHashtagOnlyLine(line: string) {
  return /^\s*#\S+(\s+#\S+)*\s*$/.test(line);
}
