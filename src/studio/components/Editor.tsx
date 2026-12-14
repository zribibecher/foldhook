import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { Ref, RefObject } from 'preact';
import { findPlaceholders } from '../../core/index.js';
import { IconListOrdered, IconEraser, IconWand, IconSparkles } from '../icons';
import type { StyleName, BulletName } from '../editing';

export interface Highlight {
  start: number;
  end: number;
  kind: string;
  label?: string;
}

interface Props {
  value: string;
  onInput: (v: string) => void;
  highlights: Highlight[];
  /** The open Health item's part of the post: shown even with highlights off, other marks fade. */
  focus?: Highlight[];
  /** Changes when a different item opens (or the editor comes into view): scroll its text into view. */
  focusKey?: string | null;
  inputRef: Ref<HTMLTextAreaElement>;
  onStyle: (s: StyleName) => void;
  onBullets: (b: BulletName) => void;
  onPlain: () => void;
  onAutoFormat: () => void;
  onAi: () => void;
  onPaste: (e: ClipboardEvent) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  showHighlights: boolean;
}

const STYLE_BUTTONS: Array<{ style: StyleName; label: string; title: string; cls?: string }> = [
  { style: 'sansBold', label: '𝗕', title: 'Bold (⌘B)' },
  { style: 'italic', label: '𝘐', title: 'Italic (⌘I)' },
  { style: 'underline', label: 'U̲', title: 'Underline' }
];

const BULLET_BUTTONS: Array<{ type: BulletName; label: string; title: string }> = [
  { type: 'bullet', label: '•', title: 'Bullets' }
];

export function Editor(p: Props) {
  const mirrorRef = useRef<HTMLDivElement>(null);

  const focus = p.focus ?? [];
  const pieces = useMemo(
    () => buildPieces(p.value, [...(p.showHighlights ? p.highlights : []), ...focus]),
    [p.value, p.highlights, p.showHighlights, focus]
  );

  // Bring the lit-up text into view when an item opens, without taking focus from the panel.
  useEffect(() => {
    const mirror = mirrorRef.current;
    const input = (p.inputRef as RefObject<HTMLTextAreaElement>).current;
    const mark = mirror?.querySelector('.ss-mark-focus');
    if (!mirror || !input || !mark || !mirror.clientHeight) return;
    const top = mark.getBoundingClientRect().top - mirror.getBoundingClientRect().top + mirror.scrollTop;
    const bottom = top + (mark as HTMLElement).offsetHeight;
    if (top >= input.scrollTop && bottom <= input.scrollTop + input.clientHeight) return;
    input.scrollTop = Math.max(0, top - input.clientHeight / 3);
    mirror.scrollTop = input.scrollTop;
  }, [p.focusKey]);

  const syncScroll = (e: Event) => {
    const t = e.currentTarget as HTMLTextAreaElement;
    if (mirrorRef.current) mirrorRef.current.scrollTop = t.scrollTop;
  };

  return (
    <div class="flex h-full min-h-0 flex-col">
      {/* Whole-post helpers. */}
      <div class="flex flex-wrap items-center gap-2 px-3 pb-1 pt-3">
        <div class="flex w-full gap-2 *:flex-1 *:justify-center sm:ml-auto sm:w-auto sm:*:flex-none">
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={p.onAutoFormat} title="Auto-format: hook, short paragraphs, lists" class={`${action} border-transparent bg-accent/10 text-accent-text hover:bg-accent/[0.16]`}>
            <IconWand size={14} /> Auto-format
          </button>
          <button type="button" onClick={p.onAi} title="AI rewrite with your own Gemini key" class={`${action} border-transparent bg-accent text-accent-ink shadow-[0_1px_2px_rgb(23_37_70/0.2),0_6px_14px_-6px_var(--ss-accent)] hover:brightness-110`}>
            <IconSparkles size={14} /> AI rewrite
          </button>
        </div>
      </div>

      {/* Three clusters, each mapped to what it changes: letters, lines, the whole post. */}
      <div role="toolbar" aria-label="Formatting" class="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <div class="ss-cluster" role="group" aria-label="Text style">
          {STYLE_BUTTONS.map((b) => (
            <ToolButton title={b.title} onClick={() => p.onStyle(b.style)}>
              <span class="text-[15px] leading-none">{b.label}</span>
            </ToolButton>
          ))}
        </div>
        <div class="ss-cluster" role="group" aria-label="Lists">
          {BULLET_BUTTONS.map((b) => (
            <ToolButton title={b.title} onClick={() => p.onBullets(b.type)}>
              <span class="text-[13px] leading-none">{b.label}</span>
            </ToolButton>
          ))}
          <ToolButton title="Numbered list" onClick={() => p.onBullets('number')}>
            <IconListOrdered size={15} />
          </ToolButton>
        </div>
        <div class="ss-cluster" role="group" aria-label="Whole post">
          <ToolButton title="Remove styling (selection or all)" onClick={p.onPlain}>
            <IconEraser size={15} />
          </ToolButton>
        </div>
      </div>

      <div class="ss-editor-wrap min-h-0 flex-1">
        <div ref={mirrorRef} class={`ss-editor-mirror ss-scroll ${focus.length ? 'ss-focusing' : ''}`} aria-hidden="true" dir="auto">
          {pieces}
          {'\n '}
        </div>
        <textarea
          ref={p.inputRef}
          class="ss-editor-input ss-scroll"
          value={p.value}
          spellcheck
          dir="auto"
          aria-label="Post editor"
          placeholder={'Write your post, or paste Markdown / Google Docs.\n\n⌘K opens commands.'}
          onInput={(e) => p.onInput((e.currentTarget as HTMLTextAreaElement).value)}
          onScroll={syncScroll}
          onPaste={p.onPaste}
          onKeyDown={p.onKeyDown}
        />
      </div>
    </div>
  );
}

const action = 'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[10px] border pl-2.5 pr-3 text-[12px] font-semibold transition [&_svg]:stroke-2';

function ToolButton({ title, onClick, children }: { title: string; onClick: () => void; children: preact.ComponentChildren }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault() /* keep textarea selection */}
      onClick={onClick}
      class="ss-hit inline-flex h-8 min-w-8 items-center max-sm:h-10 max-sm:min-w-10 justify-center gap-1.5 rounded-[10px] px-1.5 text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink"
    >
      {children}
    </button>
  );
}

/**
 * Splits text into plain runs and <mark>s. Overlapping marks nest (the longer one outside),
 * so a short phrase mark inside a longer one still shows instead of being dropped.
 */
function buildPieces(text: string, highlights: Highlight[]) {
  const seen = new Set<string>();
  const marks: Highlight[] = [
    ...highlights,
    ...findPlaceholders(text).map((ph: { start: number; end: number }) => ({ ...ph, kind: 'placeholder' }))
  ].filter((h) => {
    const key = `${h.start}:${h.end}:${h.kind}`;
    if (h.end <= h.start || h.start < 0 || h.end > text.length || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!marks.length) return [text];

  const cuts = [...new Set([0, text.length, ...marks.flatMap((m) => [m.start, m.end])])].sort((a, b) => a - b);
  const out: preact.ComponentChildren[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]];
    // Longest first, so it ends up outermost.
    const covering = marks.filter((m) => m.start <= a && m.end >= b).sort((x, y) => y.end - y.start - (x.end - x.start));
    let node: preact.ComponentChildren = text.slice(a, b);
    for (const m of [...covering].reverse()) {
      node = <mark class={`ss-mark ss-mark-${m.kind}`} title={m.label}>{node}</mark>;
    }
    out.push(node);
  }
  return out;
}
