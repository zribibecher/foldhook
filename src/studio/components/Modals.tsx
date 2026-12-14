import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { analyzePostV2, countWords, formulateWithAI, listGeminiModels, missingFacts } from '../../core/index.js';
import { isExtension, type Settings } from '../store';
import { stripMarkdownBold } from '../editing';
import { IconX, IconSparkles } from '../icons';
import type { Analysis } from './ScorePanel';

type Score = Pick<Analysis, 'score' | 'checks' | 'pending'>;

export function Modal({ open, title, onClose, children, wide, xl, done }: { xl?: boolean; open: boolean; title: string; onClose: () => void; children: ComponentChildren; wide?: boolean; done?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    setTimeout(() => ref.current?.querySelector<HTMLElement>('input, textarea, button')?.focus(), 0);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div class="ss-scrim ss-fade fixed inset-0 z-50 grid place-items-center p-4" onMouseDown={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        class={`ss-surface ss-pop flex max-h-[calc(100vh-2rem)] w-full flex-col ${xl ? 'max-w-3xl' : wide ? 'max-w-2xl' : 'max-w-[440px]'} overflow-hidden rounded-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div class="flex shrink-0 items-center justify-between px-5 pb-2 pt-4">
          <h2 class="ss-title text-[17px] font-semibold">{title}</h2>
          {done ? (
            <button type="button" onClick={onClose} class="h-8 rounded-[10px] bg-accent px-4 text-[13px] font-semibold text-accent-ink transition hover:brightness-110">
              Done
            </button>
          ) : (
            <button type="button" onClick={onClose} aria-label="Close" class="ss-hit [--hit-x:4px] [--hit-y:4px] grid size-8 place-items-center rounded-[10px] bg-panel-2 text-ink-2 transition hover:text-ink">
              <IconX size={14} />
            </button>
          )}
        </div>
        <div class="ss-scroll min-h-0 overflow-y-auto px-5 pb-5 pt-2">{children}</div>
      </div>
    </div>
  );
}

/** iOS-style grouped list: a small heading, rows in one rounded card, a footnote. */
function Group({ title, note, children }: { title: string; note?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="flex flex-col gap-1.5">
      <h3 class="ss-label px-3">{title}</h3>
      <div class="ss-group divide-y divide-line">{children}</div>
      {note && <p class="px-3 text-[12px] leading-relaxed text-ink-3">{note}</p>}
    </section>
  );
}

const field = 'h-10 w-full rounded-[10px] border border-line-2 bg-panel px-3 text-[14px] text-ink outline-none placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent/30';

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ComponentChildren }) {
  return (
    <div class="flex flex-col gap-1">
      <label for={htmlFor} class="text-[12px] font-medium text-ink-2">{label}</label>
      {children}
    </div>
  );
}

/** Gemini connection: paste a key, test it, pick from the models that key can actually use. */
function AiAccount({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const [key, setKey] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const saved = settings.geminiKey;

  useEffect(() => {
    if (saved) listGeminiModels(saved).then(setModels).catch(() => {});
  }, [saved]);

  const connect = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const found: string[] = await listGeminiModels(key);
      const model = found.includes(settings.geminiModel) ? settings.geminiModel : found.find((m) => m.includes('flash')) ?? found[0] ?? settings.geminiModel;
      onChange({ ...settings, geminiKey: key.trim(), geminiModel: model });
      setKey('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const options = models.includes(settings.geminiModel) ? models : [settings.geminiModel, ...models];
  const link = <a class="font-medium text-accent hover:underline" href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a>;

  return (
    <div class="flex flex-col gap-3">
      {saved ? (
        <>
          <div class="flex items-center gap-2.5 rounded-[10px] bg-accent/[0.08] px-3 py-2.5">
            <span class="size-2 shrink-0 rounded-full bg-accent" />
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-semibold">{settings.rememberKey || isExtension() ? 'Gemini key saved' : 'Gemini key connected for this tab'}</div>
              <div class="ss-num text-[12px] text-ink-3">••••{saved.slice(-4)}</div>
            </div>
            <button type="button" onClick={() => { setModels([]); onChange({ ...settings, geminiKey: '' }); localStorage.removeItem('scrollstop_gemini_key'); }} class="text-[12px] font-medium text-fail hover:underline">
              Remove
            </button>
          </div>
          <Field label="Model" htmlFor="ss-model">
            <select id="ss-model" class={field} value={settings.geminiModel} onChange={(e) => onChange({ ...settings, geminiModel: (e.currentTarget as HTMLSelectElement).value })}>
              {options.map((m) => <option value={m}>{m}</option>)}
            </select>
          </Field>
        </>
      ) : (
        <form onSubmit={connect} class="flex flex-col gap-3">
          <p class="text-[12px] leading-relaxed text-ink-2">1. Create a free key in {link}.<br />2. Paste it below and press Connect.</p>
          <Field label="Gemini API key" htmlFor="ss-key">
            <div class="flex gap-2">
              <input id="ss-key" class={field} type={show ? 'text' : 'password'} value={key} onInput={(e) => setKey((e.currentTarget as HTMLInputElement).value)} placeholder="Paste your key" autocomplete="off" spellcheck={false} />
              <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} class="h-10 shrink-0 rounded-[10px] bg-panel-2 px-3 text-[12px] font-medium text-ink-2 hover:text-ink">
                {show ? 'Hide' : 'Show'}
              </button>
            </div>
          </Field>
          {error && <p role="alert" class="rounded-[10px] border border-fail/30 bg-fail/10 px-3 py-2 text-xs text-fail">{error}</p>}
          <button type="submit" disabled={busy || !key.trim()} class="h-10 rounded-[10px] bg-accent text-[13px] font-semibold text-accent-ink transition hover:brightness-110 disabled:opacity-50">
            {busy ? 'Checking key…' : 'Connect'}
          </button>
        </form>
      )}
      {!isExtension() && (
        <label class="flex cursor-pointer items-start gap-2.5 text-[13px]">
          <input type="checkbox" class="mt-0.5 size-4 accent-[var(--ss-accent)]" checked={settings.rememberKey} onChange={(e) => onChange({ ...settings, rememberKey: (e.currentTarget as HTMLInputElement).checked })} />
          <span>
            Remember my key on this device
            <span class="block text-[12px] text-ink-3">Off: the key is forgotten when you close this tab. Leave it off on a shared computer.</span>
          </span>
        </label>
      )}
      <p class="text-[12px] leading-relaxed text-ink-3">Your key is sent only to Google, over HTTPS. It is never included in draft exports.</p>
    </div>
  );
}

export function SettingsModal({ open, onClose, settings, onChange, onExport, onImport, draftCount }: { open: boolean; onClose: () => void; settings: Settings; onChange: (s: Settings) => void; onExport: () => void; onImport: () => void; draftCount: number }) {
  const set = (k: keyof Settings) => (e: Event) => onChange({ ...settings, [k]: (e.currentTarget as HTMLInputElement).value });
  const themes: Array<[Settings['theme'], string]> = [['light', 'Light'], ['dark', 'Dark']];
  return (
    <Modal open={open} title="Settings" onClose={onClose} done>
      <div class="flex flex-col gap-5">
        <Group title="Appearance">
          <div class="p-1.5">
            <div class="grid grid-cols-2 gap-1 rounded-[10px] bg-panel-2 p-0.5" role="radiogroup" aria-label="Theme">
              {themes.map(([value, label]) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={settings.theme === value}
                  onClick={() => onChange({ ...settings, theme: value })}
                  class={`h-8 rounded-lg text-[13px] font-medium transition ${settings.theme === value ? 'bg-bg-2 text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12)]' : 'text-ink-3 hover:text-ink-2'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </Group>

        <Group title="Your profile" note="Used on the preview card only. Never sent anywhere.">
          <div class="flex flex-col gap-3 p-3">
            <div class="flex items-center gap-2.5">
              <div class="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-ink">
                {(settings.displayName.trim() || 'Your Name').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div class="min-w-0 leading-tight">
                <div class="truncate text-sm font-semibold">{settings.displayName.trim() || 'Your Name'}</div>
                <div class="truncate text-xs text-ink-3">{settings.headline.trim() || 'Your headline'}</div>
              </div>
            </div>
            <Field label="Name" htmlFor="ss-name">
              <input id="ss-name" class={field} value={settings.displayName} onInput={set('displayName')} placeholder="Your name" autocomplete="name" />
            </Field>
            <Field label="Headline" htmlFor="ss-headline">
              <input id="ss-headline" class={field} value={settings.headline} onInput={set('headline')} placeholder="What you do" />
            </Field>
          </div>
        </Group>

        <Group title="AI rewrite (optional)">
          <div class="p-3">
            <AiAccount settings={settings} onChange={onChange} />
          </div>
        </Group>

        <Group title="Your data" note="No account, no server. Drafts and settings live in this browser.">
          <button type="button" onClick={onExport} class="flex min-h-11 w-full items-center justify-between px-3 text-left text-[14px] text-accent hover:bg-panel-2">
            Export drafts <span class="ss-num text-[12px] text-ink-3">{draftCount} · JSON</span>
          </button>
          <button type="button" onClick={onImport} class="flex min-h-11 w-full items-center px-3 text-left text-[14px] text-accent hover:bg-panel-2">
            Import drafts
          </button>
        </Group>
      </div>
    </Modal>
  );
}

export function AiModal({ open, onClose, text, settings, onChange, onApply }: { open: boolean; onClose: () => void; text: string; settings: Settings; onChange: (s: Settings) => void; onApply: (t: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) { setResult(''); setError(''); }
  }, [open]);

  const before = useMemo(() => (open ? (analyzePostV2(text) as Score) : null), [open, text]);
  const after = useMemo(() => (result ? (analyzePostV2(result) as Score) : null), [result]);
  const dropped = useMemo(() => (result ? (missingFacts(text, result) as string[]) : []), [text, result]);

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const issues = before && !before.pending ? before.checks.filter((c) => c.status !== 'pass').map((c) => `${c.title}: ${c.detail}`) : [];
      setResult(stripMarkdownBold(await formulateWithAI(text, settings.geminiKey, { model: settings.geminiModel || undefined, issues })));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="AI rewrite" onClose={onClose} wide>
      {!settings.geminiKey ? (
        <div class="flex flex-col gap-3">
          <p class="text-sm text-ink-2">Connect your own Gemini key once. It restructures your draft and keeps your facts.</p>
          <AiAccount settings={settings} onChange={onChange} />
        </div>
      ) : (
        <div class="flex flex-col gap-3">
          {!result && (
            <p class="text-sm text-ink-2">
              Sends your draft ({countWords(text)} words) to Google Gemini <span class="ss-num text-ink-3">({settings.geminiModel})</span>. It targets the {before && !before.pending ? before.checks.filter((c) => c.status !== 'pass').length : 0} problems the checker found and must keep your facts. Review before applying.
            </p>
          )}
          {error && <p class="rounded-[10px] border border-fail/30 bg-fail/10 px-3 py-2 text-xs text-fail">{error}</p>}
          {result && after && before && (
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
              <span>
                Score{' '}
                <span class="ss-num font-semibold">{before.pending ? '—' : before.score}</span> →{' '}
                <span class="ss-num font-semibold" style={{ color: !after.pending && !before.pending && after.score < before.score ? 'var(--ss-fail-text)' : 'var(--ss-pass-text)' }}>{after.pending ? '—' : after.score}</span>
              </span>
              {dropped.length ? (
                <span class="text-fail">Missing from the rewrite: {dropped.join(', ')}</span>
              ) : (
                <span>Every number, link and @mention kept</span>
              )}
            </div>
          )}
          {result && (
            <textarea class="ss-scroll h-72 w-full rounded-[10px] border border-line bg-panel p-3 text-[13px] leading-relaxed outline-none focus:border-accent focus:ring-2 focus:ring-accent/30" value={result} onInput={(e) => setResult((e.currentTarget as HTMLTextAreaElement).value)} aria-label="AI result" />
          )}
          <div class="flex justify-end gap-2">
            {result ? (
              <>
                <button type="button" onClick={run} disabled={busy} class="rounded-[10px] border border-line px-3 py-2 text-xs font-medium hover:bg-panel-2">Try again</button>
                <button type="button" onClick={() => { onApply(result); onClose(); }} class="rounded-[10px] bg-accent px-3 py-2 text-xs font-semibold text-accent-ink">Replace draft</button>
              </>
            ) : (
              <button type="button" onClick={run} disabled={busy || !text.trim()} class="inline-flex items-center gap-1.5 rounded-[10px] bg-ai px-3 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50">
                <IconSparkles size={14} /> {busy ? 'Rewriting…' : 'Rewrite'}
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
