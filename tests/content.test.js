import { describe, it, expect, vi, afterEach } from 'vitest';
import { isPostEditor, findComposer, insertDraft, uiParent, writingArea } from '../src/extension/composer.ts';
import { preserveLineBreaks } from '../src/core/index.js';

/** Stand-in for a LinkedIn editor element (the tests run without a DOM). */
const editor = ({ attrs = {}, height = 27, inside = '' } = {}) => ({
  tagName: 'DIV',
  dataset: {},
  getAttribute: (n) => attrs[n] ?? null,
  closest: (sel) => (inside && sel.includes(inside) ? {} : null),
  getBoundingClientRect: () => ({ height })
});
const composer = (over = {}) => editor({ ...over, attrs: { componentkey: 'ShareBox_textEditor', 'aria-placeholder': 'Share your thoughts ...' } });
/** Stand-in for a document or shadow root. */
const page = (editors, others = []) => ({ querySelectorAll: (sel) => (sel === '*' ? others : editors) });

describe('finding the post composer', () => {
  it('accepts the empty composer, which is one line (27px) tall', () => {
    expect(isPostEditor(composer())).toBe(true);
  });
  it('still accepts an older, tall composer', () => {
    expect(isPostEditor(editor({ height: 120 }))).toBe(true);
  });
  it('rejects hidden composers, small fields, comments and messages', () => {
    expect(isPostEditor(editor({ attrs: { componentkey: 'ShareBox_textEditor' }, height: 0 }))).toBe(false);
    expect(isPostEditor(editor())).toBe(false);
    expect(isPostEditor(editor({ attrs: { 'aria-placeholder': 'Add a comment…' }, height: 90 }))).toBe(false);
    expect(isPostEditor(editor({ inside: '.msg-form', height: 90 }))).toBe(false);
  });
  it('skips a comment box and finds the composer in the page, a shadow root or an iframe', () => {
    const c = composer();
    const comment = editor({ attrs: { 'aria-label': 'Add a comment' }, height: 90 });
    expect(findComposer(page([comment, c]))).toBe(c);
    expect(findComposer(page([comment], [{ tagName: 'DIV', shadowRoot: page([c]) }]))).toBe(c);
    expect(findComposer(page([], [{ tagName: 'IFRAME', shadowRoot: null, contentDocument: page([c]) }]))).toBe(c);
    expect(findComposer(page([comment], [{ tagName: 'IFRAME', shadowRoot: null, contentDocument: null }]))).toBeNull();
  });
});

describe('placing the gauge and toolbar', () => {
  afterEach(() => vi.unstubAllGlobals());
  const html = { tagName: 'HTML' };

  it('goes inside an open modal, otherwise on the page', () => {
    const modal = { tagName: 'DIALOG' };
    const ownerDocument = { documentElement: html };
    expect(uiParent({ ownerDocument, closest: (s) => (s === ':modal' ? modal : null) })).toBe(modal);
    expect(uiParent({ ownerDocument, closest: () => null })).toBe(html);
  });
  it('pins the gauge to the writing area, not to the one-line editor', () => {
    vi.stubGlobal('getComputedStyle', (el) => ({ overflowY: el.overflowY }));
    const box = (overflowY, height, parentElement = null, modal = false) => ({ overflowY, parentElement, matches: () => modal, getBoundingClientRect: () => ({ height }) });
    const modal = box('auto', 625, null, true);
    const area = box('auto', 407, box('visible', 552, modal));
    // As on linkedin.com: a scroller that hugs the text, inside the real one. One line, a few lines, a long post.
    for (const height of [27, 81, 810]) {
      expect(writingArea({ ...composer({ height }), parentElement: box('auto', height, area) })).toBe(area);
    }
    const alone = { ...composer(), parentElement: modal };
    expect(writingArea(alone)).toBe(alone);
    const older = { ...editor({ height: 120 }), parentElement: area };
    expect(writingArea(older)).toBe(older);
  });
});

/** Behaves like LinkedIn's editor: one paragraph per line, truly empty lines dropped. */
const fakeIO = ({ start = '', paste = 'takes', type = 'works', delay = 0 } = {}) => {
  let paras = start ? start.split('\n') : [];
  let queue = [];
  const add = (text) => paras.push(...text.split(/\n+/).filter(Boolean));
  const io = {
    calls: { paste: 0, type: 0 },
    paras: () => paras,
    read: () => paras.join('\n\n'),
    caretToEnd() {},
    paste(text) {
      io.calls.paste++;
      if (paste === 'ignored') return false;
      if (paste === 'swallowed') return true;
      const doIt = () => add(paste === 'truncates' ? text.slice(0, 12) : text);
      delay ? queue.push([delay, doIt]) : doIt();
      return paste !== 'takes silently';
    },
    type(text) {
      io.calls.type++;
      if (type === 'works') add(text);
    },
    async wait(ms) {
      queue = queue.filter((q) => (q[0] -= ms) > 0 || (q[1](), false));
    }
  };
  return io;
};
const DRAFT = preserveLineBreaks('𝗧𝗶𝗲𝗿𝟭 bold line\n\nSecond line\nThird line');

describe('inserting the draft', () => {
  it('keeps bold, line breaks and blank lines', async () => {
    const io = fakeIO();
    expect(await insertDraft(io, DRAFT)).toEqual({ ok: true });
    expect(io.paras()).toEqual(['𝗧𝗶𝗲𝗿𝟭 bold line', '\u200B', 'Second line', 'Third line']);
  });
  it('adds after existing text with a blank line between', async () => {
    const io = fakeIO({ start: 'Existing text' });
    expect(await insertDraft(io, DRAFT)).toEqual({ ok: true });
    expect(io.paras().slice(0, 3)).toEqual(['Existing text', '\u200B', '𝗧𝗶𝗲𝗿𝟭 bold line']);
  });
  it('does not insert the same draft again', async () => {
    const io = fakeIO();
    await insertDraft(io, DRAFT);
    expect(await insertDraft(io, DRAFT)).toEqual({ ok: true, already: true });
    expect(io.calls).toEqual({ paste: 1, type: 0 });
  });
  it('a short draft that is only part of an existing line still goes in', async () => {
    const io = fakeIO({ start: 'Hello there' });
    expect(await insertDraft(io, 'Hello')).toEqual({ ok: true });
    expect(io.paras().at(-1)).toBe('Hello');
  });
  it('types the draft once when the paste is ignored', async () => {
    const io = fakeIO({ paste: 'ignored' });
    expect(await insertDraft(io, DRAFT)).toEqual({ ok: true });
    expect(io.calls).toEqual({ paste: 1, type: 1 });
  });
  it('never types on top of a paste that landed late or without being announced', async () => {
    for (const opts of [{ delay: 400 }, { paste: 'takes silently' }, { paste: 'takes silently', delay: 200 }]) {
      const io = fakeIO(opts);
      expect(await insertDraft(io, DRAFT)).toEqual({ ok: true });
      expect(io.calls.type).toBe(0);
    }
  });
  it('reports failure when the text did not land', async () => {
    const swallowed = fakeIO({ paste: 'swallowed' });
    expect((await insertDraft(swallowed, DRAFT)).ok).toBe(false);
    expect(swallowed.calls.type).toBe(0);
    expect((await insertDraft(fakeIO({ paste: 'ignored', type: 'broken' }), DRAFT)).ok).toBe(false);
  });
  it('reports a partial insert and does not add more', async () => {
    const io = fakeIO({ paste: 'truncates' });
    const res = await insertDraft(io, DRAFT);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/cleanly/);
    expect(io.calls.type).toBe(0);
  });
});
