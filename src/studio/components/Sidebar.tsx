import { useState } from 'preact/hooks';
import { toPlainAscii, countWords } from '../../core/index.js';
import { draftTitle, type Draft } from '../store';
import { IconPlus, IconSearch, IconTrash, IconPin } from '../icons';

interface DraftProps {
  drafts: Draft[];
  activeId: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onPin: (id: string) => void;
}

/** The drafts list: search, new, pin, delete. */
export function Sidebar(p: DraftProps) {
  return (
    <div class="flex h-full min-h-0 flex-col">
      <h2 class="ss-label px-4 pb-2 pt-4">Drafts</h2>
      <div class="ss-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <Drafts {...p} />
      </div>
    </div>
  );
}

function Drafts(p: DraftProps) {
  const [q, setQ] = useState('');
  const list = [...p.drafts]
    .filter((d) => !q || toPlainAscii(d.content).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt);

  return (
    <div class="flex flex-col gap-3">
      <div class="flex gap-2">
        <label class="flex h-8 flex-1 items-center gap-2 rounded-[10px] bg-panel-2 px-2.5 focus-within:ring-2 focus-within:ring-accent/40">
          <IconSearch size={14} class="shrink-0 text-ink-3" />
          <input
            value={q}
            onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)}
            placeholder="Search"
            aria-label="Search drafts"
            class="h-full w-full bg-transparent text-[13px] outline-none placeholder:text-ink-3"
          />
        </label>
        <button type="button" onClick={p.onNew} title="New draft" aria-label="New draft" class="grid size-8 shrink-0 place-items-center rounded-[10px] bg-accent text-accent-ink transition hover:brightness-110">
          <IconPlus size={16} />
        </button>
      </div>
      <ul class="flex flex-col gap-0.5">
        {list.map((d) => {
          const active = d.id === p.activeId;
          const words = countWords(d.content);
          return (
            <li class="group relative">
              <button
                type="button"
                onClick={() => p.onSelect(d.id)}
                aria-current={active ? 'true' : undefined}
                class={`w-full rounded-[10px] px-3 py-2.5 text-left transition-colors ${active ? 'bg-accent/10' : 'hover:bg-panel-2'}`}
              >
                <div class="flex items-center gap-1.5 pr-12">
                  {d.pinned && <IconPin size={11} class="shrink-0 text-accent" />}
                  <span class={`truncate text-[13px] ${active ? 'font-semibold' : 'font-medium'}`}>{draftTitle(d.content)}</span>
                </div>
                <div class="mt-0.5 text-[11px] text-ink-3">
                  {words} words · {relTime(d.updatedAt)}
                </div>
              </button>
              <div class="absolute right-2 top-2 flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                <button type="button" title={d.pinned ? 'Unpin' : 'Pin'} aria-label={d.pinned ? 'Unpin draft' : 'Pin draft'} onClick={() => p.onPin(d.id)} class="ss-hit [--hit-y:6px] grid size-7 place-items-center rounded-[10px] text-ink-3 hover:bg-panel hover:text-ink">
                  <IconPin size={13} />
                </button>
                <button type="button" title="Delete" aria-label="Delete draft" onClick={() => p.onDelete(d.id)} class="ss-hit [--hit-y:6px] grid size-7 place-items-center rounded-[10px] text-ink-3 hover:bg-fail/15 hover:text-fail">
                  <IconTrash size={13} />
                </button>
              </div>
            </li>
          );
        })}
        {list.length === 0 && <li class="px-2 py-8 text-center text-[13px] text-ink-3">No drafts match “{q}”.</li>}
      </ul>
    </div>
  );
}

function relTime(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
