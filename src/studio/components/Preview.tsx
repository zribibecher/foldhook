import { useState, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { toScreenReaderSegments, MOBILE_TEXT_WIDTH, DESKTOP_TEXT_WIDTH } from '../../core/index.js';
import type { Settings } from '../store';

interface FeedProps {
  text: string;
  device: 'mobile' | 'desktop';
  settings: Settings;
  cutoffIndex: number;
  isCutoff: boolean;
  /** The lines above the fold, wrapped as the feed wraps them. */
  visibleLines: string[];
}

const CARD_PADDING = 12;

/** Generic feed card. Mimics feed layout and the "…see more" fold, no third-party branding. */
export function FeedPreview({ text, device, settings, cutoffIndex, isCutoff, visibleLines }: FeedProps) {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => setExpanded(false), [device]);
  const name = settings.displayName.trim() || 'Your Name';
  const headline = settings.headline.trim() || 'Your headline';
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'YN';
  const below = text.slice(cutoffIndex).replace(/^\s+/, '');

  // The card keeps the feed's real width, or lines would wrap elsewhere. A narrow panel zooms it out.
  const cardWidth = (device === 'mobile' ? MOBILE_TEXT_WIDTH : DESKTOP_TEXT_WIDTH) + CARD_PADDING * 2;
  const frame = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(cardWidth);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => el.clientWidth && setRoom(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frame}>
      <article style={{ width: cardWidth, zoom: Math.min(1, room / cardWidth) }} class="mx-auto ss-feed overflow-hidden rounded-lg shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_24px_-12px_rgb(0_0_0/0.18)] ring-1 ring-black/[0.06]">
        <header class="flex items-start gap-2.5 px-3 pt-3">
          <div class="grid size-12 shrink-0 place-items-center rounded-full bg-[#1a5fd0] text-sm font-semibold text-white">{initials}</div>
          <div class="min-w-0 flex-1 leading-tight">
            <div class="truncate text-sm font-semibold">{name}</div>
            <div class="truncate text-xs text-black/60">{headline}</div>
            <div class="mt-0.5 text-xs text-black/50">now · 🌐</div>
          </div>
          <span class="text-xl leading-none text-black/50" aria-hidden="true">···</span>
        </header>
        <div dir="auto" class="px-3 pb-2 pt-2 text-[14px] leading-[1.45]" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {!text && <span class="italic text-black/40">Your post preview appears here.</span>}
          {text && !isCutoff && text}
          {text && isCutoff && (
            <>
              {/* A few px of slack, so a line that just fits doesn't wrap again with this device's font. */}
              <div style={{ marginInlineEnd: -8, tabSize: 1 }}>
                {visibleLines.join('\n')}
                {!expanded && '… '}
                {!expanded && (
                  <button type="button" class="text-black/60 hover:text-[#0a66c2] hover:underline" onClick={() => setExpanded(true)}>
                    more
                  </button>
                )}
              </div>
              {/* The fold, drawn only here in the preview. */}
              <div class="my-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#1a5fd0]" style={{ whiteSpace: 'normal' }}>
                <span class="flex-1 border-t-2 border-dashed border-[#1a5fd0]/50" />
                {expanded ? 'Fold' : 'Fold · the rest is hidden'}
                <span class="flex-1 border-t-2 border-dashed border-[#1a5fd0]/50" />
              </div>
              {expanded && (
                <>
                  {below}{' '}
                  <button type="button" class="text-black/60 hover:underline" onClick={() => setExpanded(false)}>
                    show less
                  </button>
                </>
              )}
            </>
          )}
        </div>
        <footer class="grid grid-cols-4 border-t border-black/10 px-2 py-1 text-xs font-semibold text-black/60">
          {['Like', 'Comment', 'Repost', 'Send'].map((a) => (
            <span class="rounded-[10px] py-2.5 text-center">{a}</span>
          ))}
        </footer>
      </article>
    </div>
  );
}

/** Shows how a screen reader may announce styled Unicode. */
export function ScreenReaderPreview({ text }: { text: string }) {
  const sr = toScreenReaderSegments(text);
  if (!text.trim()) return <p class="rounded-[10px] bg-panel-2 px-3 py-6 text-center text-[13px] text-ink-3">Write something to hear how it reads aloud.</p>;
  const ratio = sr.plainWords ? sr.spokenWords / sr.plainWords : 1;
  const longer = sr.styledChars > 0 && ratio > 1.05;
  return (
    <div class="flex flex-col gap-4">
      <div class="grid grid-cols-2 gap-2">
        <Stat label="Words you wrote" value={sr.plainWords} />
        <Stat label="Words it may say" value={sr.spokenWords} tone={longer ? 'var(--ss-ai)' : undefined} />
      </div>
      <p class="px-1 text-[12px] leading-relaxed text-ink-2">
        {sr.styledChars === 0
          ? 'No styled characters. Screen readers read this normally.'
          : <>{ratio > 1.3 ? `About ${ratio.toFixed(1)}× longer to listen to. ` : ''}Styled letters are shown in blue below. Exact output depends on the reader and its settings; some skip styled letters entirely.</>}
      </p>
      <h3 class="ss-label -mb-2 px-1">What a screen reader may say</h3>
      <div dir="auto" class="ss-scroll max-h-[50vh] overflow-auto rounded-[10px] bg-panel-2 px-3.5 py-3 text-[13px] leading-relaxed" style={{ whiteSpace: 'pre-wrap' }}>
        {sr.segments.map((s: { text: string; styled: boolean; spoken: string }) =>
          s.styled ? (
            <span class="rounded bg-ai/10 px-1 text-ai" title={s.text}>
              ⟨{s.spoken}⟩
            </span>
          ) : (
            <span>{s.text}</span>
          )
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div class="rounded-[10px] bg-panel-2 px-3.5 py-3">
      <div class="ss-num text-[22px] font-semibold leading-none" style={{ color: tone ?? 'var(--ss-ink)' }}>{value}</div>
      <div class="mt-1.5 text-[11px] text-ink-3">{label}</div>
    </div>
  );
}
