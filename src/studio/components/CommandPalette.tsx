import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { IconSearch } from '../icons';

export interface Command {
  id: string;
  label: string;
  group: string;
  hint?: string;
  run: () => void;
}

export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ('');
      setIdx(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const list = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return commands.filter((c) => terms.every((t) => `${c.label} ${c.group}`.toLowerCase().includes(t)));
  }, [q, commands]);

  useEffect(() => setIdx(0), [q]);

  if (!open) return null;

  const run = (c?: Command) => {
    if (!c) return;
    onClose();
    setTimeout(c.run, 0);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(list.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(list[idx]); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  let lastGroup = '';
  return (
    <div class="ss-scrim ss-fade fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Command palette" class="ss-surface w-full max-w-lg overflow-hidden rounded-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <label class="flex items-center gap-3 border-b border-line px-4">
          <IconSearch size={16} class="text-ink-3" />
          <input
            ref={inputRef}
            value={q}
            onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)}
            onKeyDown={onKey}
            placeholder="Type a command…"
            aria-label="Search commands"
            class="ss-palette-input h-12 w-full bg-transparent text-sm outline-none placeholder:text-ink-3"
          />
          <kbd class="ss-num rounded border border-line px-1.5 py-0.5 text-[10px] text-ink-3">esc</kbd>
        </label>
        <ul class="ss-scroll max-h-[50vh] overflow-y-auto p-1.5" role="listbox">
          {list.map((c, i) => {
            const header = c.group !== lastGroup ? ((lastGroup = c.group), c.group) : null;
            return (
              <>
                {header && <li class="ss-label px-3 pb-1 pt-2.5">{header}</li>}
                <li
                  role="option"
                  aria-selected={i === idx}
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => run(c)}
                  class={`flex cursor-pointer items-center justify-between rounded-[10px] px-3 py-2 text-sm ${i === idx ? 'bg-accent/12 text-ink' : 'text-ink-2'}`}
                >
                  <span>{c.label}</span>
                  {c.hint && <kbd class="ss-num text-[11px] text-ink-3">{c.hint}</kbd>}
                </li>
              </>
            );
          })}
          {list.length === 0 && <li class="px-3 py-8 text-center text-sm text-ink-3">No matching command</li>}
        </ul>
      </div>
    </div>
  );
}
