import { useEffect, useMemo, useRef, useState, useCallback } from 'preact/hooks';
import { analyzePostV2, autoImprove, applyFix, parseHtml, parseMarkdown, preserveLineBreaks, toPlainAscii } from '../core/index.js';
import {
  loadDrafts, saveDrafts, loadActiveId, saveActiveId, loadSettings, saveSettings, makeDraft,
  exportDrafts, importDrafts, draftTitle, draftsFromStorageEvent, onSaveError, type Draft, type Settings
} from './store';
import {
  applyStyleToSelection, applyBulletsToSelection, plainSelectionOrAll, replaceAll, replaceRange,
  renumbered, selectNextPlaceholder, insertAtCursor, fixDocsHtml, isHashtagOnlyLine, type StyleName, type BulletName
} from './editing';
import { Editor, type Highlight } from './components/Editor';
import { ScorePanel, ScoreRing, type Analysis, type Check } from './components/ScorePanel';
import { FeedPreview } from './components/Preview';
import { Sidebar } from './components/Sidebar';
import { CommandPalette, type Command } from './components/CommandPalette';
import { SettingsModal, AiModal } from './components/Modals';
import { IconCommand, IconCopy, IconSettings, IconPhone, IconMonitor, IconGauge, IconFile, IconGithub, IconPen } from './icons';

type RightTab = 'health' | 'preview';
type CompactTab = 'write' | 'health' | 'preview' | 'drafts';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';
const ANALYSIS_DEBOUNCE_MS = 150;

export type InsertOutcome = { ok: boolean; msg: string };

export function Studio({ embedded = false, onInsert }: { embedded?: boolean; onInsert?: (text: string) => Promise<InsertOutcome> }) {
  const [drafts, setDrafts] = useState<Draft[]>(loadDrafts);
  const [activeId, setActiveId] = useState<string>(() => loadActiveId(drafts));
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [rightTab, setRightTab] = useState<RightTab>('health');
  const [compactTab, setCompactTab] = useState<CompactTab>('write');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showHighlights, setShowHighlights] = useState(true);
  /** The to-do item open in the Health panel; its part of the post is lit up in the editor. */
  const [openCheck, setOpenCheck] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; key: number; copy?: boolean } | null>(null);
  const [width, setWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1400);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const layout = width >= 1180 ? 'wide' : width >= 860 ? 'medium' : 'compact';
  const draft = drafts.find((d) => d.id === activeId) ?? drafts[0];
  const text = draft?.content ?? '';
  // Scoring runs ~150 ms after the last keystroke, so typing never waits for the linter.
  // A draft switch scores at once. While the score lags, range highlights are hidden: they would point at old offsets.
  const [analyzedText, setAnalyzedText] = useState(text);
  const analyzedDraft = useRef(draft?.id);
  useEffect(() => {
    if (analyzedDraft.current !== draft?.id) {
      analyzedDraft.current = draft?.id;
      setAnalyzedText(text);
      return;
    }
    const t = setTimeout(() => setAnalyzedText(text), ANALYSIS_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text, draft?.id]);
  const scoreIsStale = analyzedText !== text;
  const analysis = useMemo(() => analyzePostV2(analyzedText) as Analysis, [analyzedText]);

  // ── persistence & environment ───────────────────────────────
  const latestDrafts = useRef(drafts);
  latestDrafts.current = drafts;
  useEffect(() => {
    const t = setTimeout(() => saveDrafts(drafts), 300);
    return () => clearTimeout(t);
  }, [drafts]);
  // The debounce above would drop the last keystrokes when the panel closes or the page reloads.
  useEffect(() => {
    const flush = () => saveDrafts(latestDrafts.current);
    const onHide = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);
  // Another tab or side panel saved: adopt its drafts so our next save doesn't overwrite them.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      const next = draftsFromStorageEvent(e);
      if (!next) return;
      latestDrafts.current = next;
      setDrafts(next);
      setActiveId((id) => (next.some((d) => d.id === id) ? id : next[0].id));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  useEffect(() => saveActiveId(activeId), [activeId]);
  useEffect(() => {
    saveSettings(settings);
    document.documentElement.dataset.theme = settings.theme;
  }, [settings]);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const notify = useCallback((msg: string, copy = false) => setToast({ msg, copy, key: Date.now() }), []);
  // A failed save would otherwise lose work silently on reload. Say so, at most every 15 s.
  useEffect(() => {
    let last = 0;
    return onSaveError(() => {
      if (Date.now() - last < 15000) return;
      last = Date.now();
      notify('Couldn’t save: browser storage is full. Export your drafts, then delete a few.');
    });
  }, [notify]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.copy ? 8000 : 2200) /* time to reach the Copy button */;
    return () => clearTimeout(t);
  }, [toast]);

  // ── draft operations ────────────────────────────────────────
  const setContent = (content: string) =>
    setDrafts((ds) => ds.map((d) => (d.id === activeId ? { ...d, content, updatedAt: Date.now() } : d)));

  const onInput = (value: string) => {
    const fixed = renumbered(value);
    if (fixed !== null && inputRef.current) {
      const el = inputRef.current;
      const caret = el.selectionStart + (fixed.length - value.length);
      el.value = fixed;
      el.setSelectionRange(caret, caret);
      setContent(fixed);
    } else {
      setContent(value);
    }
  };

  const newDraft = (content = '') => {
    const d = makeDraft(content);
    setDrafts((ds) => [d, ...ds]);
    setActiveId(d.id);
    if (layout === 'compact') setCompactTab('write');
    setTimeout(() => {
      inputRef.current?.focus();
      if (content && inputRef.current) selectNextPlaceholder(inputRef.current);
    }, 30);
  };

  const deleteDraft = (id: string) => {
    const target = drafts.find((d) => d.id === id);
    if (target?.content.trim() && !confirm(`Delete "${draftTitle(toPlainAscii(target.content))}"? This can't be undone.`)) return;
    setDrafts((ds) => {
      const rest = ds.filter((d) => d.id !== id);
      const next = rest.length ? rest : [makeDraft()];
      if (id === activeId) setActiveId(next[0].id);
      return next;
    });
  };

  const togglePin = (id: string) => setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, pinned: !d.pinned } : d)));

  // ── editor commands ─────────────────────────────────────────
  const withEl = (fn: (el: HTMLTextAreaElement) => void) => () => {
    const el = inputRef.current;
    if (!el) return;
    if (layout === 'compact') setCompactTab('write');
    fn(el);
  };
  const style = (s: StyleName) => withEl((el) => { if (!applyStyleToSelection(el, s)) notify('Select some text first'); })();
  const bullets = (b: BulletName) => withEl((el) => applyBulletsToSelection(el, b))();
  const plain = withEl((el) => plainSelectionOrAll(el));
  const autoFormat = withEl((el) => {
    if (!el.value.trim()) return notify('Nothing to format yet');
    const next = autoImprove(el.value);
    if (next.trim() === el.value.trim()) return notify('Already well formatted. Nothing to change.');
    // Keep the formatted version only if it scores at least as well as the original.
    const before = analyzePostV2(el.value).score;
    const after = analyzePostV2(next).score;
    if (after < before) return notify(`Auto-format would lower your score (${before} → ${after}), so nothing changed.`);
    replaceAll(el, next);
    notify(after > before ? `Auto-formatted: score ${before} → ${after}. Undo with ${MOD}Z` : `Auto-formatted, score unchanged at ${after}. Undo with ${MOD}Z`);
  });

  const copyForLinkedIn = async () => {
    if (!text.trim()) return notify('Nothing to copy yet');
    const out = preserveLineBreaks(text);
    let copied = true;
    try {
      await navigator.clipboard.writeText(out);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = out;
      document.body.appendChild(ta);
      ta.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      ta.remove();
    }
    notify(copied
      ? 'Copied with blank lines preserved. Paste into LinkedIn.'
      : `Copy failed. Select the text and press ${MOD}C.`);
  };

  const insertIntoPage = async () => {
    if (!onInsert) return;
    if (!text.trim()) return notify('Nothing to insert yet');
    const res = await onInsert(preserveLineBreaks(text));
    notify(res.msg, !res.ok);
  };

  const jumpTo = (c: Check) => {
    const el = inputRef.current;
    const r = c.ranges[0];
    if (!el || !r) return;
    if (layout === 'compact') setCompactTab('write');
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(r.start, r.end);
      const before = el.value.slice(0, r.start).split('\n').length;
      const total = el.value.split('\n').length;
      el.scrollTop = Math.max(0, (before / total) * el.scrollHeight - el.clientHeight / 3);
    }, 20);
  };

  /** One-click fixes from the Health panel. Text fixes go through the editor, so ⌘Z undoes them. */
  const runFix = (_c: Check, id: string) => {
    const el = inputRef.current;
    if (!el) return;
    if (id === 'next-placeholder') {
      if (layout === 'compact') setCompactTab('write');
      setTimeout(() => selectNextPlaceholder(el), 20);
      return;
    }
    const next = applyFix(id, el.value);
    if (next === el.value) return notify('Nothing left to change here.');
    const before = analyzePostV2(el.value).score;
    const after = analyzePostV2(next).score;
    replaceRange(el, 0, el.value.length, next, false);
    notify(after !== before ? `Fixed: score ${before} → ${after}. Undo with ${MOD}Z` : `Fixed. Undo with ${MOD}Z`);
  };

  const onPaste = (e: ClipboardEvent) => {
    const el = inputRef.current;
    const html = e.clipboardData?.getData('text/html') || '';
    const plainText = e.clipboardData?.getData('text/plain') || '';
    if (!el) return;
    if (html && /<(b|strong|i|em|u|s|del|code|li|h[1-6])[\s>]/i.test(html)) {
      e.preventDefault();
      insertAtCursor(el, parseHtml(fixDocsHtml(html)));
      notify('Converted rich text formatting');
    } else if (/(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|^\s*[-*]\s+\S|^#{1,6}\s+\S)/m.test(plainText)) {
      e.preventDefault();
      insertAtCursor(el, parseMarkdown(plainText));
      notify('Converted Markdown');
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const el = e.currentTarget as HTMLTextAreaElement;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); style('sansBold'); }
    else if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); style('italic'); }
    else if (mod && e.key === 'Enter') { e.preventDefault(); copyForLinkedIn(); }
    else if (e.key === 'Tab' && !mod) {
      if (selectNextPlaceholder(el, e.shiftKey)) e.preventDefault();
    }
  };

  // Escape closes the Drafts drawer (medium layout), like it closes the other overlays.
  useEffect(() => {
    if (!drawerOpen) return;
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [drawerOpen]);

  // global shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Whole-line and whole-paragraph ranges (long hook, dense paragraph, long sentence) stay out of the
  // editor: they would wash over everything. The Health card's "Show in post" still selects them.
  const highlights: Highlight[] = useMemo(
    () => (scoreIsStale ? [] : analysis.checks.flatMap((c) => (c.status === 'pass' ? [] : c.ranges)).filter((r) => r.kind !== 'hook' && r.kind !== 'dense')),
    [analysis, scoreIsStale]
  );
  // A fixed item leaves the list, so it should not come back open if the problem returns later.
  useEffect(() => {
    if (openCheck && !analysis.checks.some((c) => c.id === openCheck && c.status !== 'pass')) setOpenCheck(null);
  }, [analysis, openCheck]);
  const focus: Highlight[] = useMemo(
    () => (analysis.pending || scoreIsStale ? [] : focusRanges(analysis.checks.find((c) => c.id === openCheck), analysis.checks, text)),
    [analysis, openCheck, text, scoreIsStale]
  );
  const fold = analysis.cutoff.mobile;
  const setTheme = (theme: Settings['theme']) => applyTheme(theme, () => setSettings((s) => ({ ...s, theme })));
  const setDevice = (previewDevice: Settings['previewDevice']) => setSettings((s) => ({ ...s, previewDevice }));
  /** "Fold at N" counts mobile characters, so show the mobile feed preview, folded. */
  const showFold = () => {
    setDevice('mobile');
    setRightTab('preview');
    if (layout === 'compact') setCompactTab('preview');
  };

  const commands: Command[] = [
    { id: 'copy', group: 'Post', label: 'Copy for LinkedIn', hint: `${MOD}↵`, run: copyForLinkedIn },
    ...(onInsert ? [{ id: 'insert', group: 'Post', label: 'Insert into LinkedIn composer', run: insertIntoPage }] : []),
    { id: 'new', group: 'Post', label: 'New draft', run: () => newDraft() },
    { id: 'auto', group: 'Post', label: 'Auto-format post', run: autoFormat },
    { id: 'ai', group: 'Post', label: 'AI rewrite (your Gemini key)', run: () => setAiOpen(true) },
    { id: 'plain', group: 'Post', label: 'Remove all styling', run: withEl((el) => replaceAll(el, toPlainAscii(el.value))) },
    { id: 'b', group: 'Format', label: 'Bold', hint: `${MOD}B`, run: () => style('sansBold') },
    { id: 'i', group: 'Format', label: 'Italic', hint: `${MOD}I`, run: () => style('italic') },
    { id: 'u', group: 'Format', label: 'Underline', run: () => style('underline') },
    { id: 'ul', group: 'Format', label: 'Bullet list', run: () => bullets('bullet') },
    { id: 'ol', group: 'Format', label: 'Numbered list', run: () => bullets('number') },
    { id: 'drafts', group: 'Post', label: 'Show drafts', run: () => openDrafts() },
    { id: 'health', group: 'View', label: 'Show post health', run: () => (layout === 'compact' ? setCompactTab('health') : setRightTab('health')) },
    { id: 'preview', group: 'View', label: 'Show feed preview', run: () => (layout === 'compact' ? setCompactTab('preview') : setRightTab('preview')) },
    { id: 'device', group: 'View', label: `Preview on ${settings.previewDevice === 'mobile' ? 'desktop' : 'mobile'}`, run: () => setDevice(settings.previewDevice === 'mobile' ? 'desktop' : 'mobile') },
    { id: 'hl', group: 'View', label: `${showHighlights ? 'Hide' : 'Show'} inline highlights`, run: () => setShowHighlights((v) => !v) },
    { id: 'theme', group: 'View', label: `Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`, run: () => setTheme(settings.theme === 'dark' ? 'light' : 'dark') },
    { id: 'export', group: 'Data', label: 'Export drafts (JSON)', run: () => exportDrafts(drafts) },
    { id: 'import', group: 'Data', label: 'Import drafts (JSON)', run: () => importRef.current?.click() },
    { id: 'settings', group: 'Data', label: 'Settings', run: () => setSettingsOpen(true) }
  ];

  /** Shows the drafts list wherever it lives in this layout. */
  function openDrafts() {
    if (layout === 'compact') setCompactTab('drafts');
    else if (layout === 'medium') setDrawerOpen(true);
  }

  const onImport = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const imported = await importDrafts(file);
      setDrafts((ds) => [...imported, ...ds]);
      notify(`Imported ${imported.length} draft${imported.length === 1 ? '' : 's'}`);
    } catch (err) {
      notify((err as Error).message);
    }
  };

  // ── pieces ──────────────────────────────────────────────────
  const sidebar = (
    <Sidebar
      drafts={drafts}
      activeId={activeId}
      onSelect={(id) => { setActiveId(id); setDrawerOpen(false); if (layout === 'compact') setCompactTab('write'); }}
      onNew={() => newDraft()}
      onDelete={deleteDraft}
      onPin={togglePin}
    />
  );

  const editor = (
    <div class="flex h-full min-h-0 flex-col">
      <Editor
        value={text}
        onInput={onInput}
        highlights={highlights}
        focus={focus}
        focusKey={openCheck && `${openCheck}:${layout === 'compact' ? compactTab : ''}`}
        inputRef={inputRef}
        onStyle={style}
        onBullets={bullets}
        onPlain={plain}
        onAutoFormat={autoFormat}
        onAi={() => setAiOpen(true)}
        onPaste={onPaste}
        onKeyDown={onKeyDown}
        showHighlights={showHighlights}
      />
      <StatsBar analysis={analysis} onFold={showFold} />
    </div>
  );

  const deviceCut = settings.previewDevice === 'mobile' ? fold : (analysis.cutoff as any).desktop;
  const previewPane = (
    <div class="flex flex-col gap-3">
      <Segmented
        value={settings.previewDevice}
        onChange={(v) => setDevice(v as Settings['previewDevice'])}
        options={[
          { value: 'mobile', label: 'Mobile', icon: <IconPhone size={13} /> },
          { value: 'desktop', label: 'Desktop', icon: <IconMonitor size={13} /> }
        ]}
      />
      {/* Status, in words: what a reader sees before tapping "see more". */}
      <div class="flex items-start gap-2.5 rounded-[10px] bg-panel-2 px-3 py-2.5 text-[12px] leading-relaxed text-ink-2">
        <span class="mt-[5px] size-2 shrink-0 rounded-full" style={{ background: text.trim() ? 'var(--ss-accent)' : 'var(--ss-line-2)' }} />
        <span>
          {!text.trim()
            ? 'Start writing to see the fold.'
            : deviceCut.isCutoff
              ? <>Readers see the first <b class="ss-num font-semibold text-ink">{Array.from(deviceCut.visibleSnippet as string).length}</b> characters, then “…see more”.</>
              : 'The whole post shows. No “see more” cut.'}
        </span>
      </div>
      <div class="rounded-[20px] bg-panel-2 px-3 py-4">
        <FeedPreview text={text} device={settings.previewDevice} settings={settings} isCutoff={deviceCut.isCutoff} cutoffIndex={deviceCut.cutoffIndex} visibleLines={deviceCut.visibleLines} />
      </div>
    </div>
  );

  const rightPanel = (
    <div class="flex h-full min-h-0 flex-col">
      <div class="ss-seg m-3 mb-1 flex" role="tablist" aria-label="Post checks">
        {(
          [
            ['health', 'Health', <IconGauge size={14} />],
            ['preview', 'Preview', <IconPhone size={14} />]
          ] as const
        ).map(([id, label, icon]) => (
          <TabButton active={rightTab === id} onClick={() => setRightTab(id)}>
            {icon} {label}
            {id === 'health' && analysis.checks.length > 0 && !analysis.pending && <ScoreChip score={analysis.score} />}
          </TabButton>
        ))}
      </div>
      <div class="ss-scroll min-h-0 flex-1 overflow-y-auto p-4">
        {rightTab === 'health' && <ScorePanel analysis={analysis} onJump={jumpTo} onFix={runFix} openId={openCheck} onOpenChange={setOpenCheck} />}
        {rightTab === 'preview' && previewPane}
      </div>
    </div>
  );

  return (
    <div class={`ss-backdrop flex h-full flex-col text-ink ${embedded ? 'text-[13px]' : ''}`}>
      {/* Top bar */}
      <header class="flex h-14 shrink-0 items-center gap-2 px-3 min-[360px]:gap-3 sm:px-4">
        <div class="flex items-center gap-2.5">
          <Logo />
          <div class="leading-none">
            <div class="ss-title text-[15px] font-semibold">Foldhook</div>
            {layout !== 'compact' && <div class="mt-0.5 text-[11px] text-ink-3">LinkedIn writing studio</div>}
          </div>
        </div>
        {layout === 'medium' && (
          <button type="button" onClick={openDrafts} class="ml-2 inline-flex h-8 items-center gap-1.5 rounded-[10px] ss-raised px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:text-ink">
            <IconFile size={14} /> Drafts
          </button>
        )}
        <div class="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            class="hidden h-8 items-center gap-2 rounded-[10px] bg-panel-2 px-2.5 text-[12px] text-ink-3 transition-colors hover:text-ink sm:inline-flex"
            aria-label="Open command palette"
          >
            <IconCommand size={13} /> Commands <kbd class="ss-num rounded border border-line px-1 text-[10px]">{MOD}K</kbd>
          </button>
          <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
            <IconSettings size={15} />
          </IconButton>
          {!embedded && layout !== 'compact' && (
            <a href="https://github.com/zribibecher/foldhook" target="_blank" rel="noopener noreferrer" aria-label="Source on GitHub" class="ss-hit [--hit-x:3px] [--hit-y:6px] grid size-8 place-items-center rounded-[10px] text-ink-3 transition hover:bg-panel-2 hover:text-ink">
              <IconGithub size={15} />
            </a>
          )}
          {onInsert && (
            <button
              type="button"
              onClick={insertIntoPage}
              title="Insert into the LinkedIn composer in this tab"
              class="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-accent/40 px-2.5 text-xs font-semibold text-accent transition hover:bg-accent/10"
            >
              Insert
            </button>
          )}
          <button
            type="button"
            onClick={copyForLinkedIn}
            class="ss-hit [--hit-y:6px] inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-accent pl-2.5 pr-3 min-[360px]:ml-1 [&_svg]:stroke-2 text-xs font-semibold text-accent-ink transition hover:brightness-110"
          >
            {/* The narrowest side panel (320px) has no room for the icon. */}
            <IconCopy size={14} class="max-[359px]:hidden" /> {layout === 'compact' ? 'Copy' : 'Copy for LinkedIn'}
          </button>
        </div>
      </header>

      {/* Body */}
      {layout === 'compact' ? (
        <>
          <main class="min-h-0 flex-1">
            <div class={compactTab === 'write' ? 'h-full' : 'hidden'}>{editor}</div>
            {compactTab === 'health' && <div class="ss-scroll h-full overflow-y-auto p-4"><ScorePanel analysis={analysis} onJump={jumpTo} onFix={runFix} openId={openCheck} onOpenChange={setOpenCheck} /></div>}
            {compactTab === 'preview' && (
              <div class="ss-scroll h-full overflow-y-auto p-4">
                {previewPane}
              </div>
            )}
            {compactTab === 'drafts' && <div class="h-full">{sidebar}</div>}
          </main>
          <nav class="ss-bar grid shrink-0 grid-cols-4 pb-[env(safe-area-inset-bottom)]" aria-label="Sections">
            {(
              [
                ['write', 'Write', <IconPen size={20} />],
                ['health', 'Health', <IconGauge size={20} />],
                ['preview', 'Preview', <IconPhone size={20} />],
                ['drafts', 'Drafts', <IconFile size={20} />]
              ] as const
            ).map(([id, label, icon]) => (
              <button type="button" onClick={() => setCompactTab(id)} aria-current={compactTab === id ? 'page' : undefined} class={`flex min-h-12 flex-col items-center justify-center gap-0.5 pt-1.5 pb-1 text-[10px] font-medium transition-colors ${compactTab === id ? 'text-accent' : 'text-ink-3 hover:text-ink-2'}`}>
                {id === 'health' && analysis.checks.length && !analysis.pending ? <span class="ss-num grid h-5 place-items-center text-[15px] font-semibold leading-none">{analysis.score}</span> : icon}
                {label}
              </button>
            ))}
          </nav>
        </>
      ) : (
        <main class="flex min-h-0 flex-1 gap-3 p-3">
          {layout === 'wide' && <aside class="ss-glass w-[300px] shrink-0 overflow-hidden rounded-2xl">{sidebar}</aside>}
          <section class="ss-glass min-w-0 flex-1 overflow-hidden rounded-2xl">{editor}</section>
          {/* The desktop feed card is 550px wide: give it room so its text stays readable. */}
          <aside class="ss-glass shrink-0 overflow-hidden rounded-2xl" style={{ width: layout === 'wide' && rightTab === 'preview' && settings.previewDevice === 'desktop' ? 'min(600px, 42vw)' : 380 }}>{rightPanel}</aside>
        </main>
      )}

      {layout === 'medium' && drawerOpen && (
        <div class="ss-scrim ss-fade fixed inset-0 z-40" onClick={() => setDrawerOpen(false)}>
          <aside class="ss-surface ss-pop absolute inset-y-3 left-3 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-2xl" style={{ transformOrigin: 'left center' }} onClick={(e) => e.stopPropagation()}>
            {sidebar}
          </aside>
        </div>
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={commands} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} onChange={setSettings} draftCount={drafts.length} onExport={() => exportDrafts(drafts)} onImport={() => importRef.current?.click()} />
      <AiModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        text={text}
        settings={settings}
        onChange={setSettings}
        onApply={(t) => inputRef.current && replaceRange(inputRef.current, 0, inputRef.current.value.length, t, false)}
      />
      <input ref={importRef} type="file" accept="application/json,.json" class="hidden" onChange={onImport} />

      {/* Announces the score once typing pauses (the score itself is debounced, so this is not read per keystroke). */}
      <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {analysis.checks.length === 0 || analysis.pending
          ? ''
          : `Post health ${analysis.score} out of 100, ${analysis.verdict}. ${(n => (n === 0 ? 'Nothing left to fix' : `${n} ${n === 1 ? 'fix' : 'fixes'} left`))(analysis.checks.filter((c) => c.status !== 'pass').length)}.`}
      </div>

      {toast && (
        <div key={toast.key} role="status" class="ss-surface ss-pop fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-2xl px-4 py-2.5 text-xs font-medium sm:bottom-6">
          {toast.msg}{' '}
          {toast.copy && (
            <button type="button" onClick={copyForLinkedIn} class="font-semibold text-accent-text hover:underline">
              Copy
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Swaps the theme in one crossfade where the browser supports View Transitions. */
function applyTheme(theme: Settings['theme'], commit: () => void) {
  const swap = () => {
    document.documentElement.dataset.theme = theme;
    commit();
  };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  // A hidden tab can't run a transition (the browser aborts it); just swap.
  if (doc.startViewTransition && !reduce && !document.hidden) doc.startViewTransition(swap).ready.catch(() => {});
  else swap();
}

function StatsBar({ analysis, onFold }: { analysis: Analysis; onFold: () => void }) {
  const m = analysis.metrics;
  const pct = Math.min(100, (m.chars / m.maxChars) * 100);
  const over = m.chars > m.maxChars;
  const sep = <span class="h-3 w-px bg-line-2" aria-hidden="true" />;
  return (
    <div class="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-line px-4 py-2.5 text-[12px] tabular-nums text-ink-3">
      <span class="flex items-center gap-2" title={`${m.chars} of ${m.maxChars} characters`}>
        <span class="h-1 w-14 overflow-hidden rounded-full bg-line-2">
          <span class="block h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: over ? 'var(--ss-fail)' : pct > 85 ? 'var(--ss-warn)' : 'var(--ss-accent)' }} />
        </span>
        <span class={`ss-num ${over ? 'text-fail' : 'text-ink-2'}`}>{m.chars.toLocaleString()}<span class="text-ink-3">/{m.maxChars.toLocaleString()}</span></span>
      </span>
      {sep}
      <span>{m.words} words</span>
      {sep}
      <span title={`Reading level: Flesch–Kincaid grade ${analysis.readability.grade}, about ${Math.max(1, Math.round(analysis.readability.grade))} years of school to follow it. Aim for 9 or below. This is not the post health grade.`}>
        {analysis.readability.label === '—' ? 'Reading level —' : `${analysis.readability.label} read`}
      </span>
      {analysis.cutoff.mobile.isCutoff && (
        <button
          type="button"
          onClick={onFold}
          class="ml-auto rounded-[10px] bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent-text transition-colors hover:bg-accent/20"
          title="Show the post folded on mobile, as readers see it before “…see more”"
        >
          Fold at {Array.from(analysis.cutoff.mobile.visibleSnippet).length}
        </button>
      )}
    </div>
  );
}

/** The fold mark: two lines above the "see more" fold, one faded below. Same shapes as the app icon. */
function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7.5" fill="var(--ss-accent)" />
      <g fill="var(--ss-accent-ink)">
        <rect x="8" y="8" width="16" height="3.2" rx="1.6" />
        <rect x="8" y="13.4" width="11" height="3.2" rx="1.6" />
        <rect x="5.5" y="19.4" width="21" height="1.8" rx="0.9" />
        <rect x="8" y="23" width="13" height="3.2" rx="1.6" fill-opacity="0.42" />
      </g>
    </svg>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: preact.ComponentChildren }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} class="ss-hit grid size-8 place-items-center rounded-[10px] text-ink-3 transition hover:bg-panel-2 hover:text-ink [--hit-x:3px] [--hit-y:6px]">
      {children}
    </button>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: preact.ComponentChildren }) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick}>
      {children}
    </button>
  );
}

function ScoreChip({ score }: { score: number }) {
  const [c, ink] = score >= 85 ? ['var(--ss-pass)', 'var(--ss-pass-text)'] : score >= 65 ? ['var(--ss-warn)', 'var(--ss-warn-text)'] : ['var(--ss-fail)', 'var(--ss-fail-text)'];
  return <span class="ss-num rounded-[5px] px-1 py-px text-[10px] font-semibold" style={{ color: ink, background: `color-mix(in srgb, ${c} 16%, transparent)` }}>{score}</span>;
}

function Segmented({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string; icon?: preact.ComponentChildren }> }) {
  return (
    <div class="ss-seg" role="radiogroup">
      {options.map((o) => (
        <button type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}>
          {o.icon} {o.label}
        </button>
      ))}
    </div>
  );
}

export { ScoreRing };

/**
 * The part of the post an open to-do item is about. Most items carry their own ranges; the rest
 * point at the closest thing: the dashes behind a punctuation-only AI warning, the longest sentence
 * for reading level, every emoji, and the last line where a closing question goes. Items about the
 * whole post (length, something worth saving) have no single spot, so nothing lights up. With too many
 * hashtags, only the ones ranked to cut light up.
 */
function focusRanges(c: Check | undefined, all: Check[], text: string): Highlight[] {
  if (!c || c.status === 'pass') return [];
  let r: Array<{ start: number; end: number }> = c.ranges;
  // Ranked hashtags: the ones to cut are the part to change.
  const cut = c.items.filter((i) => i.keep === false && i.start !== undefined && i.end !== undefined);
  if (cut.length) r = cut.map((i) => ({ start: i.start!, end: i.end! }));
  if (!r.length) {
    if (c.id === 'ai-tone') r = all.find((x) => x.id === 'em-dash')?.ranges ?? [];
    else if (c.id === 'grade') r = all.find((x) => x.id === 'long-sentence')?.ranges ?? [];
    else if (c.id === 'emoji') r = [...text.matchAll(/\p{Extended_Pictographic}/gu)].map((m) => ({ start: m.index!, end: m.index! + m[0].length }));
    else if (c.id === 'closing-question') {
      // Last line with words in it, skipping a trailing hashtag-only line.
      let end = text.length;
      while (end > 0) {
        const start = text.lastIndexOf('\n', end - 1) + 1;
        const line = text.slice(start, end);
        if (line.trim() && !isHashtagOnlyLine(line)) { r = [{ start: start + (line.length - line.trimStart().length), end: start + line.trimEnd().length }]; break; }
        end = start - 1;
      }
    }
  }
  return r.map((x) => ({ start: x.start, end: x.end, kind: 'focus' }));
}
