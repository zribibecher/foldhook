import { useState } from 'preact/hooks';
import { IconCheck, IconAlert, IconX, IconChevron } from '../icons';
import { CONFIDENCE, FAIL_CAP, READY_SCORE, STATUS_LOSS } from '../../core/index.js';

type Status = 'pass' | 'warn' | 'fail';

export interface Check {
  id: string;
  category: string;
  status: Status;
  title: string;
  detail: string;
  ranges: Array<{ start: number; end: number; kind: string }>;
  /** Share of the 100-point overall score this check can earn, and what it earns / loses now. */
  weight: number;
  worth: number;
  earned: number;
  lost: number;
  why: string;
  fix: string;
  value?: string;
  target?: string;
  items: Item[];
  evidence: keyof typeof CONFIDENCE;
  /** One imperative line: what to change. */
  action?: string;
  /** Two or three short "how" steps. */
  steps?: string[];
  meter?: Meter;
  /** The post's own text, with the problem part marked. */
  preview?: { segments: Array<{ text: string; mark?: 'cut' | 'warn' }>; legend: Array<string | null> };
  quickFix?: { id: string; label: string };
}

export interface Meter {
  value: number;
  target?: number;
  min?: number;
  max?: number;
  unit: string;
  mode: 'max' | 'range';
}

export interface Item {
  text: string;
  hint?: string;
  start?: number;
  end?: number;
  /** Ranked items (hashtags): true for the ones to keep, false for the ones to cut. */
  keep?: boolean;
}

export interface CategoryScore {
  id: string;
  label: string;
  score: number;
  weight: number;
  max: number;
  earned: number;
  lost: number;
  checkIds: string[];
}

export interface Analysis {
  score: number;
  grade: string;
  verdict: string;
  categories: CategoryScore[];
  cap: { active: boolean; limit: number; uncapped: number; blockers: string[] };
  /** Too few words of the writer's own (outside [brackets]) to score: the score is not shown. */
  pending: { reason: 'placeholders' | 'short'; words: number; need: number; brackets: number } | null;
  checks: Check[];
  metrics: { chars: number; maxChars: number; words: number; readingSeconds: number; hashtags: number; links: number; emojis: number };
  readability: { grade: number; label: string };
  /** Set when the post is not English: `skipped` lists the English-only checks that did not run. */
  language?: { name: string; english: boolean; skipped: string[] };
  cutoff: { mobile: { isCutoff: boolean; cutoffIndex: number; visibleSnippet: string } };
}

const tone = (score: number) => (score >= 85 ? 'var(--ss-pass)' : score >= 65 ? 'var(--ss-warn)' : 'var(--ss-fail)');

/**
 * Round line caps add half the stroke width at each end, which made 97 look like a full circle.
 * The arc is shortened by one stroke width so the gap matches the missing points, and a notch
 * marks 85, the "Ready to post" line.
 */
export function ScoreRing({ score, size = 112, empty }: { score: number; size?: number; empty?: boolean }) {
  const stroke = 8;
  const r = (size - 12) / 2;
  const c = 2 * Math.PI * r;
  const value = empty ? 0 : Math.max(0, Math.min(100, score));
  const len = value >= 100 ? c : Math.max(0.001, (c * value) / 100 - stroke);
  const color = empty ? 'var(--ss-line-2)' : tone(score);
  const notch = (READY_SCORE / 100) * 2 * Math.PI;
  const cx = size / 2;
  const n1 = [cx + (r - stroke / 2 - 1) * Math.cos(notch), cx + (r - stroke / 2 - 1) * Math.sin(notch)];
  const n2 = [cx + (r + stroke / 2 + 1) * Math.cos(notch), cx + (r + stroke / 2 + 1) * Math.sin(notch)];
  return (
    <div class="relative" style={{ width: size, height: size }} role="img" aria-label={empty ? 'No score yet' : `Post health ${score} out of 100`}>
      <svg width={size} height={size} class="-rotate-90" aria-hidden="true">
        <circle cx={cx} cy={cx} r={r} fill="none" stroke-width={stroke} class="ss-ring-track" />
        {value > 0 && (
          <circle
            cx={cx}
            cy={cx}
            r={r}
            fill="none"
            stroke-width={stroke}
            stroke-linecap="round"
            class="ss-ring-value"
            stroke={color}
            stroke-dasharray={`${len} ${c}`}
            stroke-dashoffset={value >= 100 ? 0 : -stroke / 2}
          />
        )}
        {!empty && <line x1={n1[0]} y1={n1[1]} x2={n2[0]} y2={n2[1]} stroke="var(--ss-panel)" stroke-width="2" />}
      </svg>
      <div class="absolute inset-0 grid place-items-center text-center">
        <div>
          <div class="ss-num text-3xl font-semibold leading-none" style={{ color: empty ? 'var(--ss-ink-3)' : 'var(--ss-ink)' }}>
            {empty ? '—' : score}
            {!empty && <span class="ml-0.5 text-[11px] font-medium text-ink-3">/100</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Points as a short string: "12", "4.5", "<1". */
const pts = (n: number) => (n > 0 && n < 0.5 ? '<1' : String(Math.round(n)));

export function ScorePanel({ analysis, onJump, onFix, openId = null, onOpenChange }: {
  analysis: Analysis;
  onJump: (c: Check) => void;
  onFix?: (c: Check, fixId: string) => void;
  /** The open to-do item, kept by the parent so the editor can light up its part of the post. */
  openId?: string | null;
  onOpenChange?: (id: string | null) => void;
}) {
  // One item open at a time, none at first.
  const [ownOpenId, setOwnOpenId] = useState<string | null>(null);
  const current = onOpenChange ? openId : ownOpenId;
  const setOpenId = onOpenChange ?? setOwnOpenId;
  const [showAll, setShowAll] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [openCat, setOpenCat] = useState<string | null>(null);
  const pending = analysis.pending;
  const empty = analysis.checks.length === 0 || !!pending;

  // One ordered to-do list: red items first (they cap the score), then by points gained.
  // When the AI-tone warning comes only from em dashes, the em-dash item is the same problem: list it once.
  const dashOnlyAi = analysis.checks.some((c) => c.id === 'ai-tone' && c.status !== 'pass' && c.items.length === 0);
  const todo = analysis.checks
    .filter((c) => c.status !== 'pass' && !(dashOnlyAi && c.id === 'em-dash'))
    .sort((a, b) => STATUS_LOSS[b.status] - STATUS_LOSS[a.status] || b.lost - a.lost);
  const done = analysis.checks.filter((c) => c.status === 'pass');
  const visible = showAll ? todo : todo.slice(0, 3);

  // How many of the to-dos, in order, it takes to reach "Ready to post".
  const base = analysis.checks.reduce((s, c) => s + c.earned, 0);
  const fails = todo.filter((c) => c.status === 'fail').length;
  let need = 0;
  for (let k = 1, gain = 0; k <= todo.length; k++) {
    gain += todo[k - 1].lost;
    if (k >= fails && base + gain >= READY_SCORE) { need = k; break; }
  }

  let headline = 'Score updates as you type.';
  if (pending) {
    headline = pending.reason === 'placeholders'
      ? `Replace the [brackets] with your own words to get a score. ${pending.brackets} left.`
      : `Write at least ${pending.need} words to get a score. ${pending.words} so far.`;
  } else if (!empty) {
    if (todo.length === 0) headline = 'Nothing to fix.';
    else if (analysis.score >= READY_SCORE) headline = `${todo.length} optional tweak${todo.length > 1 ? 's' : ''} below.`;
    else if (need === 1) headline = 'Fix item 1 to reach Ready to post.';
    else if (need > 1) headline = `Fix the first ${need} items to reach Ready to post.`;
    else headline = 'Work through the list to raise your score.';
  }

  // From the breakdown: open that item in the to-do list and bring it into view.
  const goToTodo = (c: Check) => {
    setShowAll(true);
    setOpenId(c.id);
    requestAnimationFrame(() => document.getElementById(`todo-${c.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };

  const jump = (c: Check, item?: Item) => {
    if (item && item.start !== undefined && item.end !== undefined) onJump({ ...c, ranges: [{ start: item.start, end: item.end, kind: 'jump' }] });
    else if (c.ranges.length) onJump(c);
  };

  return (
    <div class="flex flex-col gap-5">
      <div class="flex items-center gap-4">
        <ScoreRing score={analysis.score} size={96} empty={empty} />
        <div class="min-w-0">
          <div class="ss-label">Post health</div>
          <div class="ss-title mt-1 text-[20px] font-semibold">{analysis.verdict}</div>
          <div class="mt-1 text-[13px] leading-snug text-ink-2 [text-wrap:pretty]">{headline}</div>
          {analysis.language && !analysis.language.english && (
            <div class="mt-1.5 text-[12px] leading-snug text-ink-3 [text-wrap:pretty]">
              Looks like {analysis.language.name}. The {analysis.language.skipped.join(' and ')} only work for English, so they were skipped and the score leaves them out.
            </div>
          )}
          {pending?.reason === 'placeholders' && onFix && (
            <div class="mt-2.5">
              <FixButton label="Go to the first [bracket]" onClick={() => { const c = analysis.checks.find((x) => x.id === 'placeholders'); if (c) onFix(c, 'next-placeholder'); }} />
            </div>
          )}
        </div>
      </div>

      {/* The to-do list: one action per item, tap to see how, one button to fix. */}
      {!empty && todo.length > 0 && (
        <section class="flex flex-col gap-2" aria-label="To do">
          <h3 class="ss-label px-1">To do</h3>
          <ol class="ss-group">
            {visible.map((c, i) => {
              const isOpen = current === c.id;
              return (
                <li id={`todo-${c.id}`}>
                  <button type="button" onClick={() => setOpenId(isOpen ? null : c.id)} aria-expanded={isOpen} class="flex w-full items-start gap-3 px-3 pb-2 pt-3 text-left">
                    <span class="ss-num mt-px grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold" style={{ color: STATUS_TONE[c.status].text, background: `color-mix(in srgb, ${STATUS_TONE[c.status].line} 14%, transparent)` }}>
                      {i + 1}
                    </span>
                    <span class="min-w-0 flex-1 text-[13.5px] font-semibold leading-snug text-ink [text-wrap:pretty]">{c.action || c.fix || c.title}</span>
                    <span class="ss-num mt-px shrink-0 text-[12px] font-semibold" style={{ color: 'var(--ss-pass-text)' }} title="Points you gain by fixing this">+{pts(c.lost)}</span>
                    <IconChevron size={14} class={`mt-0.5 shrink-0 text-ink-3 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`} />
                  </button>
                  {c.quickFix && onFix && !isOpen && (
                    <div class="px-3 pb-3 pl-11">
                      <FixButton label={c.quickFix.label} onClick={() => onFix(c, c.quickFix!.id)} />
                    </div>
                  )}
                  {isOpen && <CheckDetail c={c} onShow={(item) => jump(c, item)} onFix={onFix && c.quickFix ? () => onFix(c, c.quickFix!.id) : undefined} />}
                  {!isOpen && !(c.quickFix && onFix) && <div class="pb-1" />}
                </li>
              );
            })}
          </ol>
          {todo.length > 3 && (
            <button type="button" onClick={() => setShowAll((v) => !v)} class="self-start px-1 text-[12px] font-medium text-accent-text hover:underline">
              {showAll ? 'Show fewer' : `Show ${todo.length - 3} more`}
            </button>
          )}
        </section>
      )}

      {/* Where the points come from: open, right under the to-dos, so the low categories are easy to spot. */}
      {!empty && (
        <section class="flex flex-col gap-2" aria-label="Score breakdown">
          <div class="flex items-baseline justify-between px-1">
            <h3 class="ss-label">Score breakdown</h3>
            <span class="ss-num text-[12px] font-semibold text-ink">{analysis.score} / 100</span>
          </div>
          <div class="flex flex-col gap-3.5 rounded-[12px] bg-panel p-3.5" style={{ boxShadow: 'var(--ss-shadow-sm)' }}>
            {analysis.categories.map((cat) => {
              const got = cat.max - cat.lost;
              const catTodo = todo.filter((c) => cat.checkIds.includes(c.id));
              const catDone = done.filter((c) => cat.checkIds.includes(c.id));
              const isOpen = openCat === cat.id;
              return (
                <div>
                  <button type="button" onClick={() => setOpenCat(isOpen ? null : cat.id)} aria-expanded={isOpen} class="group w-full text-left">
                    <div class="flex items-baseline justify-between gap-2 text-[13px]">
                      <span class="flex items-center gap-1 font-medium text-ink">
                        <IconChevron size={12} class={`shrink-0 text-ink-3 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`} />
                        {cat.label}
                      </span>
                      <span class="ss-num text-[12.5px]">
                        <span class="font-semibold" style={{ color: cat.lost > 0 ? STATUS_TONE[cat.score >= 85 ? 'pass' : cat.score >= 65 ? 'warn' : 'fail'].text : 'var(--ss-ink)' }}>{pts(got)}</span>
                        <span class="text-ink-3"> / {cat.max}</span>
                      </span>
                    </div>
                    <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line-2">
                      <div class="h-full rounded-full transition-[width,background-color] duration-500" style={{ width: `${cat.score}%`, background: tone(cat.score) }} />
                    </div>
                    <div class="mt-1 flex gap-2.5 pl-4 text-[11.5px] text-ink-3 group-hover:text-ink-2">
                      {catTodo.length > 0 ? <span style={{ color: STATUS_TONE[catTodo.some((c) => c.status === 'fail') ? 'fail' : 'warn'].text }}>{catTodo.length} to do</span> : <span style={{ color: 'var(--ss-pass-text)' }}>All done</span>}
                      {catDone.length > 0 && catTodo.length > 0 && <span>{catDone.length} done</span>}
                    </div>
                  </button>
                  {isOpen && (
                    <ul class="ss-fade mt-2 flex flex-col gap-0.5 border-l-2 border-line-2 pl-3">
                      {catTodo.map((c) => (
                        <li>
                          <button type="button" onClick={() => goToTodo(c)} class="flex w-full items-start gap-2 rounded-[8px] px-1.5 py-1.5 text-left text-[12.5px] leading-snug hover:bg-panel-2" title="Show this in the to-do list">
                            <StatusDot status={c.status} />
                            <span class="min-w-0 flex-1 font-medium text-ink [text-wrap:pretty]">{c.action || c.fix || c.title}</span>
                            <span class="ss-num mt-0.5 shrink-0 text-[11.5px] font-semibold" style={{ color: 'var(--ss-pass-text)' }}>+{pts(c.lost)}</span>
                          </button>
                        </li>
                      ))}
                      {catDone.map((c) => (
                        <li class="flex items-start gap-2 px-1.5 py-1.5 text-[12.5px] leading-snug text-ink-2">
                          <StatusDot status="pass" />
                          <span class="min-w-0 flex-1 [text-wrap:pretty]">{c.title}</span>
                        </li>
                      ))}
                      {catTodo.length + catDone.length === 0 && <li class="px-1.5 py-1.5 text-[12px] text-ink-3">No checks ran for this post.</li>}
                    </ul>
                  )}
                </div>
              );
            })}
            <p class="text-[11.5px] leading-relaxed text-ink-3 [text-wrap:pretty]">
              {analysis.cap.active && <>These add up to {pts(analysis.cap.uncapped)}, but a red item caps the score at {FAIL_CAP}. </>}
              A warning loses half an item's points, a red item loses all of them. Based on 2026 creator studies, not official LinkedIn rules.
            </p>
          </div>
        </section>
      )}

      {/* Done, folded away: proof the rest is fine without taking space. */}
      {!empty && done.length > 0 && (
        <section class="flex flex-col gap-2">
          <button type="button" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone} class="ss-label flex items-center gap-1 px-1 text-left hover:text-ink-2">
            <IconChevron size={12} class={`transition-transform ${showDone ? 'rotate-90' : ''}`} /> Done · {done.length}
          </button>
          {showDone && (
            <ul class="ss-group ss-fade">
              {done.map((c) => (
                <li class="flex items-center gap-2.5 px-3 py-2 text-[13px] text-ink-2">
                  <StatusDot status="pass" /> {c.title}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

const STATUS_TONE: Record<Status, { line: string; text: string }> = {
  pass: { line: 'var(--ss-pass)', text: 'var(--ss-pass-text)' },
  warn: { line: 'var(--ss-warn)', text: 'var(--ss-warn-text)' },
  fail: { line: 'var(--ss-fail)', text: 'var(--ss-fail-text)' }
};

const btnPrimary = 'ss-hit inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-accent px-3 text-[12px] font-semibold text-accent-ink transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.96]';
const btnSecondary = 'ss-hit inline-flex h-8 items-center rounded-[9px] bg-panel-2 px-3 text-[12px] font-medium text-ink-2 transition-[color,transform] duration-150 hover:text-ink active:scale-[0.96]';

function FixButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} class={btnPrimary} title="Applies the change in the editor. Undo with ⌘Z.">
      <IconCheck size={13} class="[stroke-width:2.2]" /> {label}
    </button>
  );
}

/**
 * The "how" under a to-do item: the numbers, your text with the problem marked, short steps,
 * and one button. The why waits behind a link.
 */
function CheckDetail({ c, onShow, onFix }: { c: Check; onShow: (item?: Item) => void; onFix?: () => void }) {
  const [why, setWhy] = useState(false);
  const t = STATUS_TONE[c.status];
  const fact = c.meter ? factLine(c.meter) : '';
  return (
    <div class="ss-fade flex flex-col gap-3 px-3 pb-3.5 pl-11">
      {fact && <p class="ss-num -mt-1 text-[12px]" style={{ color: t.text }}>{fact}</p>}

      {c.preview && <Preview p={c.preview} />}

      {/* The preview already shows the text, so a quote of the same line would repeat it. */}
      {c.items.length > 0 && !c.preview && <Offenders items={c.items} onShow={onShow} />}

      {c.steps && c.steps.length > 0 && (
        <ol class="flex flex-col gap-1.5">
          {c.steps.map((step) => (
            <li class="flex gap-2 text-[12.5px] leading-snug text-ink-2">
              <span class="mt-[7px] size-1 shrink-0 rounded-full bg-ink-3" aria-hidden="true" />
              <span class="[text-wrap:pretty]">{step}</span>
            </li>
          ))}
        </ol>
      )}

      <div class="flex flex-wrap items-center gap-1.5">
        {onFix && c.quickFix ? (
          <FixButton label={c.quickFix.label} onClick={onFix} />
        ) : c.ranges.length > 0 && c.items.length === 0 ? (
          <button type="button" onClick={() => onShow()} class={btnSecondary}>Show in post</button>
        ) : null}
        <button type="button" onClick={() => setWhy((v) => !v)} aria-expanded={why} class="ml-auto flex items-center gap-1 text-[12px] text-ink-3 hover:text-ink-2">
          Why? <IconChevron size={12} class={`transition-transform duration-150 ${why ? 'rotate-90' : ''}`} />
        </button>
      </div>
      {why && (
        <p class="ss-fade -mt-1 text-[12px] leading-relaxed text-ink-2 [text-wrap:pretty]">
          {c.why} <span class="text-ink-3">({CONFIDENCE[c.evidence]}.)</span>
        </p>
      )}
    </div>
  );
}

/** "199 characters, 60 over the limit of 139" in one line instead of a chart. */
function factLine(m: Meter) {
  const n = (v: number) => (Number.isInteger(v) ? v.toLocaleString('en-US') : String(Math.round(v * 10) / 10));
  const u = m.unit === 'grade' ? '' : m.unit.startsWith('%') ? m.unit.slice(1) : ` ${m.unit}`;
  const val = m.unit === 'grade' ? `Grade ${n(m.value)}` : m.unit.startsWith('%') ? `${n(m.value)}%${u}` : `${n(m.value)}${u}`;
  if (m.mode === 'range' && m.min !== undefined && m.max !== undefined) {
    if (m.value < m.min) return `${val} now. Aim for ${n(m.min)}–${n(m.max)}.`;
    if (m.value > m.max) return `${val} now. Aim for ${n(m.min)}–${n(m.max)}.`;
    return '';
  }
  const target = m.target ?? 0;
  if (m.value <= target) return '';
  return m.unit === 'grade' ? `${val} now. Aim for ${target} or lower.` : `${val} now. Aim for ${n(target)}${m.unit.startsWith('%') ? '%' : ''} or fewer.`;
}

/** The post's own words with the problem part tinted, and one caption saying what the tint means. */
function Preview({ p }: { p: NonNullable<Check['preview']> }) {
  const mark = p.segments.find((s) => s.mark)?.mark;
  const style =
    mark === 'cut'
      ? { background: 'color-mix(in srgb, var(--ss-fail) 13%, transparent)', color: 'var(--ss-fail-text)' }
      : { background: 'color-mix(in srgb, var(--ss-warn) 16%, transparent)' };
  return (
    <div>
      <div class="rounded-[9px] bg-panel-2 px-3 py-2.5 text-[13px] leading-[1.6] text-ink" style={{ overflowWrap: 'anywhere' }}>
        {p.segments.map((s) => (s.mark ? <span class="rounded-[3px] [box-decoration-break:clone]" style={style}>{s.text}</span> : <span>{s.text}</span>))}
      </div>
      {mark && p.legend[1] && (
        <p class="mt-1 flex items-center gap-1.5 text-[11px] text-ink-3">
          <span class="size-2.5 rounded-[3px]" style={style} /> {p.legend[1]}
        </p>
      )}
    </div>
  );
}

/** Offending phrases. A "Try:" hint renders as a swap: what you wrote, struck through, then the suggestion. */
function Offenders({ items, onShow }: { items: Item[]; onShow: (item?: Item) => void }) {
  if (items.some((i) => i.keep !== undefined)) return <Ranked items={items} onShow={onShow} />;
  return (
    <ul class="flex flex-col gap-1">
      {items.slice(0, 8).map((item) => {
        const clickable = item.start !== undefined;
        const swap = item.hint?.startsWith('Try: ') ? item.hint.slice(5) : '';
        return (
          <li>
            <button
              type="button"
              disabled={!clickable}
              onClick={() => onShow(item)}
              class="group flex w-full items-start gap-2 rounded-[8px] bg-panel-2 px-2.5 py-2 text-left transition-colors hover:bg-line disabled:cursor-default"
            >
              <span class="min-w-0 flex-1 text-[12.5px] leading-snug">
                {swap ? (
                  <>
                    <span class="font-medium text-fail-text line-through decoration-[1.5px]" style={{ color: 'var(--ss-fail-text)' }}>{item.text}</span>
                    <span class="mx-1.5 text-ink-3" aria-hidden="true">→</span>
                    <span class="font-medium text-ink">{swap}</span>
                  </>
                ) : (
                  <>
                    <span class="break-words font-medium text-ink">“{item.text}”</span>
                    {item.hint && <span class="mt-0.5 block text-[11.5px] text-ink-3">{item.hint}</span>}
                  </>
                )}
              </span>
              {clickable && <span class="shrink-0 text-[11px] font-medium text-accent-text opacity-60 transition-opacity group-hover:opacity-100">Find</span>}
            </button>
          </li>
        );
      })}
      {items.length > 8 && <li class="px-1 text-[11px] text-ink-3">+{items.length - 8} more</li>}
    </ul>
  );
}

/** A ranked list (hashtags), best first: the ones to keep, then the ones to cut, each with its reason. */
function Ranked({ items, onShow }: { items: Item[]; onShow: (item?: Item) => void }) {
  const groups: Array<[string, Item[], boolean]> = [
    ['Keep', items.filter((i) => i.keep), true],
    ['Cut', items.filter((i) => !i.keep), false]
  ];
  let n = 0;
  return (
    <div class="flex flex-col gap-2.5">
      {groups.map(([label, list, keep]) =>
        list.length === 0 ? null : (
          <div class="flex flex-col gap-1">
            <div class="flex items-center gap-1.5 px-0.5 text-[11px] font-semibold" style={{ color: keep ? 'var(--ss-pass-text)' : 'var(--ss-ink-3)' }}>
              {keep ? <IconCheck size={12} class="[stroke-width:2.4]" /> : <IconX size={12} class="[stroke-width:2.4]" />} {label} · {list.length}
            </div>
            <ul class="flex flex-col gap-1">
              {list.map((item) => {
                n++;
                return (
                  <li>
                    <button
                      type="button"
                      disabled={item.start === undefined}
                      onClick={() => onShow(item)}
                      class="group flex w-full items-start gap-2 rounded-[8px] bg-panel-2 px-2.5 py-2 text-left transition-colors hover:bg-line disabled:cursor-default"
                    >
                      <span class="ss-num mt-px w-3.5 shrink-0 text-[11px] text-ink-3">{n}</span>
                      <span class="min-w-0 flex-1 text-[12.5px] leading-snug">
                        <span class={keep ? 'break-words font-semibold text-ink' : 'break-words font-medium text-ink-3 line-through decoration-[1.5px]'}>{item.text}</span>
                        {item.hint && <span class="mt-0.5 block text-[11.5px] text-ink-3 [text-wrap:pretty]">{item.hint}</span>}
                      </span>
                      {item.start !== undefined && <span class="shrink-0 text-[11px] font-medium text-accent-text opacity-60 transition-opacity group-hover:opacity-100">Find</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )
      )}
    </div>
  );
}

function StatusDot({ status }: { status: Status }) {
  const map = {
    pass: { color: 'var(--ss-pass)', Icon: IconCheck, label: 'Pass' },
    warn: { color: 'var(--ss-warn)', Icon: IconAlert, label: 'Warning' },
    fail: { color: 'var(--ss-fail)', Icon: IconX, label: 'Problem' }
  }[status];
  return (
    <span class="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full" style={{ color: map.color, background: `color-mix(in srgb, ${map.color} 14%, transparent)` }}>
      <map.Icon size={12} aria-label={map.label} />
    </span>
  );
}
