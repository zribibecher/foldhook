/**
 * Finding LinkedIn's post composer and putting a draft into it.
 * Checked on linkedin.com 2026-12-24: the composer is a Tiptap (ProseMirror) editor in the page itself,
 * only one line (27px) tall while empty. Older layouts used Quill.
 */
export const EDITOR_SELECTOR = '[contenteditable="true"][role="textbox"], .ql-editor[contenteditable="true"]';

/** LinkedIn's own name for the post composer. */
const isShareBox = (ed: HTMLElement) => /^ShareBox/i.test(ed.getAttribute('componentkey') ?? '');

// Comment and reply boxes are scored with post rules otherwise ("No closing question" on a comment),
// and tiny fields have no room for a gauge, so only post composers qualify.
export function isPostEditor(ed: HTMLElement) {
  const hint = [ed.getAttribute('aria-label'), ed.getAttribute('aria-placeholder'), ed.dataset.placeholder, ed.closest('form')?.getAttribute('aria-label')]
    .join(' ')
    .toLowerCase();
  // English, French, German, Spanish, Arabic labels for comment, reply and message boxes.
  if (/comment|repl|message|nachricht|kommentar|antwort|mensaje|comentario|réponse|تعليق|رد|رسالة/.test(hint)) return false;
  // Whatever the UI language: comment forms and the messaging overlay are never the post composer.
  if (ed.closest('[class*="comments-comment"], [class*="comment-box"], .msg-form, [class*="msg-overlay"], [class*="msg-convo"]')) return false;
  const { height } = ed.getBoundingClientRect();
  // The composer grows with its text, so it starts far below 60px.
  if (isShareBox(ed)) return height > 0;
  return height >= 60;
}

/**
 * Where Foldhook's own UI must sit to be seen and clickable next to this editor. An open modal covers the
 * rest of the page and makes it inert, whatever the z-index, so inside one the UI has to be a child of it.
 */
export const uiParent = (ed: HTMLElement): HTMLElement => ed.closest<HTMLElement>(':modal') ?? ed.ownerDocument.documentElement;

/** The box the gauge is pinned to: the composer's scroll area, since the editor is only as tall as its text. */
export function writingArea(ed: HTMLElement): HTMLElement {
  if (!isShareBox(ed)) return ed;
  const own = ed.getBoundingClientRect().height;
  for (let el = ed.parentElement; el && !el.matches(':modal'); el = el.parentElement) {
    const { height } = el.getBoundingClientRect();
    // LinkedIn also wraps the editor in a scroller that hugs the text: skip it, or the gauge runs off with a long post.
    if (height >= 60 && Math.abs(height - own) >= 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  }
  return ed;
}

/** The post composer in the page, an open shadow root or a same-origin iframe. */
export function findComposer(root: ParentNode): HTMLElement | null {
  const direct = [...root.querySelectorAll<HTMLElement>(EDITOR_SELECTOR)].find(isPostEditor);
  if (direct) return direct;
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    const inner = el.shadowRoot ?? (el.tagName === 'IFRAME' ? (el as HTMLIFrameElement).contentDocument : null);
    const found = inner && findComposer(inner);
    if (found) return found;
  }
  return null;
}

/** Lines with content. Editors disagree on blank lines and spacers, so those don't count. */
const linesOf = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.replace(/[\u200B\u2060\u2800\u3164\uFEFF]/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
const has = (text: string, part: string) => `\n${text}\n`.includes(`\n${part}\n`);

export interface EditorIO {
  read(): string;
  caretToEnd(): void;
  /** Returns true when the editor took the paste. */
  paste(text: string): boolean;
  type(text: string): void;
  wait(ms: number): Promise<void>;
}
export type InsertResult = { ok: true; already?: boolean } | { ok: false; error: string };

/** Adds the draft after any existing text, and only reports ok once the draft is really there. */
export async function insertDraft(io: EditorIO, draft: string): Promise<InsertResult> {
  const want = linesOf(draft);
  if (!want) return { ok: false, error: 'Nothing to insert yet' };
  const before = linesOf(io.read());
  if (has(before, want)) return { ok: true, already: true };

  const landed = () => {
    const now = linesOf(io.read());
    return has(now, want) && (!before || has(now, before));
  };
  const settle = async (ms: number) => {
    for (let t = 0; t < ms && !landed(); t += 50) await io.wait(50);
    return landed();
  };

  io.caretToEnd();
  await io.wait(50); // ProseMirror picks up the new caret on the next selectionchange
  // The spacer keeps a blank line before the draft: ProseMirror drops empty lines from a paste.
  const text = before ? `\n\u200B\n${draft}` : draft;
  const taken = io.paste(text);
  if (await settle(taken ? 1500 : 300)) return { ok: true };
  // Type it only if the paste was ignored and changed nothing, so the draft can't go in twice.
  if (!taken && linesOf(io.read()) === before) {
    io.type(text);
    if (await settle(1000)) return { ok: true };
  }
  return linesOf(io.read()) === before
    ? { ok: false, error: 'LinkedIn didn’t accept the draft. Copy it and paste it in.' }
    : { ok: false, error: 'The draft didn’t go in cleanly. Check the composer, then copy and paste.' };
}

/** The real editor behind insertDraft. */
export function editorIO(target: HTMLElement): EditorIO {
  const doc = target.ownerDocument;
  return {
    read: () => target.innerText,
    caretToEnd() {
      target.focus();
      const range = doc.createRange();
      range.selectNodeContents(target);
      range.collapse(false);
      const sel = doc.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    },
    paste(text) {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      return !target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    },
    type: (text) => void doc.execCommand('insertText', false, text),
    wait: (ms) => new Promise((r) => setTimeout(r, ms))
  };
}
