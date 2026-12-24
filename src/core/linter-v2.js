/**
 * Foldhook - Post Health Linter v2 (2026 heuristics)
 * Scores a draft in six categories. Every check can carry text ranges for inline highlights.
 * Sources (see docs/verification.md for detail and confidence):
 * - Engagement bait: LinkedIn newsroom, "How LinkedIn Is Improving the Feed…" (2026) names
 *   "comment to agree" prompts and engagement bait as content it is reducing. Official.
 * - Fold: 3 lines as displayed, on mobile and desktop (community measurements, 2026). See fold.js.
 * - Length: AuthoredUp, 709k posts Jul 2025–Jun 2026, normalized per author: text posts do
 *   best around 1,200–1,500 chars; under 400 chars ~14% below the author's usual reach.
 * - Links: third-party studies, e.g. ~19% lower median reach over 1.3M posts. Not official.
 * - Hashtags: AuthoredUp 8-month study found no reach gain; 6+ can hurt. Not official.
 * - AI vocabulary: Kobak et al., Science Advances 2025 (excess words such as "delves",
 *   "underscores", "showcasing"); LinkedIn-specific clichés are editorial judgment.
 */

import { analyzePost, LINKEDIN_MAX_CHARS, MOBILE_CUTOFF_CHARS, linkedinLength, QUESTION_END } from './linter.js';
import { detectAiTone, plainWithMap } from './ai-tone.js';
import { analyzeReadability, countSyllables } from './readability.js';
import { toPlainAscii } from './unicode-map.js';
import { guideCheck } from './guidance.js';
import { rankHashtags, HASHTAG_KEEP } from './hashtags.js';
import { isRealPlaceholder } from './placeholders.js';
import { detectLanguage, countWords } from './lang.js';
import { cleanLineBreaks, isPreservedBlankLine } from './spacer.js';

export const CATEGORIES = [
  { id: 'hook', label: 'Hook', weight: 22 },
  { id: 'readability', label: 'Readability', weight: 18 },
  { id: 'authenticity', label: 'Authenticity', weight: 18 },
  { id: 'engagement', label: 'Engagement', weight: 16 },
  { id: 'reach', label: 'Reach', weight: 16 },
  { id: 'accessibility', label: 'Accessibility', weight: 10 },
];

/** Visible characters. Best-performing range for text posts in AuthoredUp's 2025–26 data. */
export const LENGTH_SWEET_SPOT = { min: 1200, max: 2500 };

/**
 * Bait is an instruction to the reader, so the verb has to start a sentence or line
 * ("Comment YES below", "Like and share"), optionally after "please" or "don't forget to".
 * Mid-sentence uses ("teams that share and comment on drafts") are ordinary writing.
 */
const SS = String.raw`(?<=(?:^|[\n.!?:;]|\p{Extended_Pictographic})[ \t"“'‘(*_\-]*(?:(?:please|pls|just|so|now|and)[ \t]+|(?:don'?t|do\s+not)[ \t]+forget[ \t]+to[ \t]+|be[ \t]+sure[ \t]+to[ \t]+)?)`;
const Q = `["'“”‘’]`;
/** A one-word reply the reader is told to type: quoted, or a known bait word. */
const REPLY = String.raw`(?:${Q}[^"'“”‘’\s]{1,24}${Q}|yes|me|interested|guide|pdf|template|link|send|dm|info|ready|\p{Extended_Pictographic})`;
const bait = (src, flags = 'giu') => new RegExp(src, flags);
const COMMENT_BAIT = [
  bait(String.raw`${SS}comment\s+${REPLY}(?:\s+(?:below|and\s+i'?ll|and\s+i\s+will|to\s+get|for\s+the|if\s+you)\b)?`),
  // "Comment GUIDE below": an all-caps reply word, so no i flag on the word itself.
  bait(String.raw`${SS}(?:[Cc]omment|[Tt]ype|[Ss]ay|[Dd]rop|[Ww]rite)\s+${Q}?[A-Z]{2,}${Q}?(?=\s*(?:below|in\s+the\s+comments|and\s|if\s|to\s|for\s|[.!👇]|$))`, 'gu'),
  bait(String.raw`${SS}(?:like|repost|share)(?:\s*(?:,|and|&|\+|or)\s*(?:like|repost|share|comment|follow)\b)+`),
  /(?:^|\n)\s*(?:agree|yes\s+or\s+no|who\s+else)\?\s*$/gim,
  bait(String.raw`${SS}(?:type|say|drop|write)\s+${REPLY}\s+(?:below|in\s+the\s+comments)\b`),
  /\bdrop\s+an?\s+(?:[\p{Extended_Pictographic}]|emoji|like|comment)/giu,
  /\b(?:cfbr|comment\s+for\s+(?:better\s+)?reach)\b/gi,
  bait(String.raw`${SS}(?:like|repost|share)\s+(?:this\s+)?if\s+you\b`),
  /\btag\s+(?:someone|a\s+friend|3\s+people)\b/gi,
  /\bfollow\s+(?:me\s+)?for\s+more\b/gi,
  /\bagree\s+or\s+disagree\??/gi,
  /(?:^|\n)\s*thoughts\?\s*$/gim,
];

const SAVE_SIGNALS = /\b(?:step\s*\d|checklist|template|framework|playbook|cheat\s*sheet|guide|lessons?|mistakes?|rules?|tips?)\b/i;
const LINK_RE = /(?:https?:\/\/|\bwww\.)[^\s]+/gi;
const HASHTAG_RE = /#[^\s#]+/g;
const TAG_RE = /(?<!(?:https?:\/\/|www\.)\S*)#[^\s#@.,!?;:()[\]{}]+/g;
/** Template slots like "[Your result]": brackets holding at least one letter. */
const PLACEHOLDER_RE = /\[[^[\]\n]*\p{L}[^[\]\n]*\]/gu;

/**
 * How sure we are about the evidence behind a check. Shown in the UI so users know which
 * advice is LinkedIn's own, which is measured, and which is a rule of thumb.
 */
export const CONFIDENCE = {
  official: 'LinkedIn has said this',
  data: 'Measured in a large study',
  community: 'Community-measured',
  standard: 'Established standard',
  rule: 'Rule of thumb',
};

/** Share of a check's points lost per status. Fail loses all of it, warn half. */
export const STATUS_LOSS = { pass: 0, warn: 0.5, fail: 1 };
/** Highest score a post with any failing check can reach. */
export const FAIL_CAP = 84;
export const READY_SCORE = 85;
/**
 * Below this many words of your own (outside [brackets]) there is nothing to judge: an empty
 * template or a one-liner passes most checks by default (no AI phrases, no links, nothing to fault)
 * and would score as "Ready to post". The score is withheld instead, with the reason in `pending`.
 */
export const MIN_SCORE_WORDS = 20;
/**
 * A template's own scaffolding ("What happened:", "1.", its closing question) counts as words,
 * so while [brackets] remain the post also needs this many words of its own per bracket.
 * Unfilled built-in templates have at most 3.5; a mostly written post has far more.
 */
export const WORDS_PER_BRACKET = 8;
/** A sentence (2+ words) seen this many times counts as filler. */
const REPEAT_LIMIT = 3;
/** Share of different words below which a 40+ word post is repeating itself. Real posts sit around 0.5–0.7. */
const MIN_WORD_VARIETY = 0.3;

const r1 = (n) => Math.round(n * 10) / 10;
const cpLen = (s) => Array.from(s).length;
const clip = (s, n = 60) => (cpLen(s) > n ? Array.from(s).slice(0, n).join('').trimEnd() + '…' : s);
const plural = (n, word, many = word + 's') => `${n} ${n === 1 ? word : many}`;

/**
 * @param {string} text
 */
export function analyzePostV2(text = '') {
  if (!text || !text.trim()) return emptyResult();

  const v1 = analyzePost(text);
  const plain = toPlainAscii(text);
  const lines = text.split(/\r?\n/);
  const nonEmpty = lines.filter((l) => l.trim());
  // The reading grade and the AI-phrase list only work for English. For other languages they are skipped, not passed.
  const lang = detectLanguage(text);
  const readability = analyzeReadability(lang.english ? text : '');
  const aiTone = detectAiTone(lang.english ? text : '');
  const words = v1.metrics.wordCount;
  const checks = [];
  /**
   * Check fields beyond id/category/status/title/detail:
   *  why      – one sentence on why this matters (always shown)
   *  fix      – the specific change to make ('' when passing)
   *  value    – what the post has now      target – what to aim for
   *  items    – concrete offenders: { text, hint?, start?, end? }
   *  evidence – key into CONFIDENCE
   */
  const add = (c) => checks.push({ weight: 10, ranges: [], why: '', fix: '', items: [], evidence: 'rule', ...c });

  // ── Hook ───────────────────────────────────────────────────────
  const firstLine = (nonEmpty[0] || '').trim();
  const firstLineStart = text.indexOf(firstLine);
  const firstLineRange = { start: firstLineStart, end: firstLineStart + firstLine.length, kind: 'hook' };
  const hookWords = countWords(firstLine);
  const fold = v1.cutoff.mobile;
  const hookCut = fold.isCutoff && fold.cutoffIndex < firstLineStart + firstLine.length;
  const firstLen = cpLen(firstLine);
  const foldChars = cpLen(fold.visibleSnippet);
  // A hook that is cut off on mobile is already penalised by hook-fold. Its word count is the same
  // problem seen from another side, so it counts for less and never fails on its own then.
  const hookLenStatus = hookWords <= 12 ? 'pass' : hookWords <= 20 || hookCut ? 'warn' : 'fail';
  add({
    id: 'hook-length', category: 'hook', weight: hookCut ? 10 : 25,
    status: hookLenStatus,
    title: hookWords <= 12 ? `Punchy hook (${hookWords} words)` : `Hook is ${hookWords} words`,
    detail: hookWords <= 12 ? 'Short opening lines read fast in the feed.' : 'Rule of thumb: keep the first line to about 12 words. Move context to line 2.',
    why: 'The first line is all most people read before deciding to scroll. Short lines get taken in at a glance.',
    fix: hookWords > 12 ? `${hookCut ? 'Same problem as the cut-off hook: ' : ''}cut ${plural(hookWords - 12, 'word')}. Keep the one claim, number or surprise that makes people stop, and move the setup to line 2.` : '',
    value: plural(hookWords, 'word'), target: '12 words or fewer',
    items: hookWords > 12 ? [{ text: clip(firstLine, 90), ...firstLineRange }] : [],
    evidence: 'rule',
    ranges: hookWords > 12 ? [firstLineRange] : []
  });

  add({
    id: 'hook-fold', category: 'hook', weight: 45,
    status: hookCut ? 'fail' : 'pass',
    title: hookCut ? 'Hook is cut off on mobile' : 'Hook fits above the mobile fold',
    detail: hookCut ? `Phones show 3 lines, about ${MOBILE_CUTOFF_CHARS} characters of plain text, before "…see more". Your first line doesn't fit.` : 'Readers see the full first line before "…see more".',
    why: 'On phones, LinkedIn hides everything after roughly the first 3 lines behind "…see more". A hook that is cut mid-sentence gives people no reason to tap.',
    fix: hookCut ? `Your first line is ${firstLen} characters and the fold falls at about ${foldChars}. Trim ${Math.max(1, firstLen - foldChars)} characters, or put the payoff first and the setup after.` : '',
    value: `${firstLen} characters`, target: `about ${MOBILE_CUTOFF_CHARS} or fewer`,
    evidence: 'community',
    ranges: hookCut ? [firstLineRange] : []
  });

  if (nonEmpty.length > 1) {
    const secondLine = lines[lines.indexOf(lines.find((l) => l.trim())) + 1] ?? '';
    // Insert puts an invisible spacer on blank lines (see spacer.js), so a preserved blank line counts too.
    const gap = secondLine.trim() === '' || isPreservedBlankLine(secondLine);
    add({
      id: 'hook-space', category: 'hook', weight: 15,
      status: gap ? 'pass' : 'warn',
      title: gap ? 'Hook stands alone' : 'Hook runs into the body',
      detail: gap ? 'A blank line after the hook makes it pop in the feed.' : 'Add a blank line after your first line.',
      why: 'White space isolates the hook so it reads as a headline instead of the start of a paragraph.',
      fix: gap ? '' : 'Press Enter twice after your first line.',
      value: gap ? 'blank line after hook' : 'no blank line', target: 'blank line after hook',
      evidence: 'rule',
      ranges: gap ? [] : [firstLineRange]
    });
  }

  // ── Readability ────────────────────────────────────────────────
  const dense = findDenseParagraphs(text);
  add({
    id: 'paragraphs', category: 'readability', weight: 35,
    status: dense.length === 0 ? 'pass' : dense.length === 1 ? 'warn' : 'fail',
    title: dense.length === 0 ? 'Short, scannable paragraphs' : `${dense.length} dense paragraph${dense.length > 1 ? 's' : ''}`,
    detail: dense.length === 0 ? 'Readers can skim on a phone.' : 'Break paragraphs over 3 sentences or ~280 characters into 1–2 sentence chunks.',
    why: 'A paragraph that looks like a wall of text on a phone gets skipped, and the rest of the post goes with it.',
    fix: dense.length ? 'Press Enter after each sentence or two. On LinkedIn every line break is a new paragraph.' : '',
    value: dense.length ? `${dense.length} over the limit` : 'none over the limit', target: '3 sentences or ~280 characters per paragraph',
    items: dense.map((d) => ({ text: clip(text.slice(d.start, d.end), 70), hint: `${plural(d.sentences, 'sentence')}, ${d.chars} characters`, start: d.start, end: d.end })),
    evidence: 'rule',
    ranges: dense.map((d) => ({ start: d.start, end: d.end, kind: 'dense' }))
  });

  // Words with 3+ syllables drag the reading grade up; list the most frequent ones.
  const wordCounts = new Map();
  for (const w of plain.replace(/https?:\/\/\S+|www\.\S+|[#@]\S+/g, ' ').match(/[A-Za-z][A-Za-z'-]*/g) || []) {
    const k = w.toLowerCase();
    if (countSyllables(k) >= 3) wordCounts.set(k, (wordCounts.get(k) || 0) + 1);
  }
  const complexWords = [...wordCounts.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 6).map(([w]) => w);
  const gradeFixes = [];
  if (readability.avgSentenceWords > 14) gradeFixes.push(`Your sentences average ${readability.avgSentenceWords} words. Aim for 14 or fewer: split at "and", "but" and "which".`);
  if (complexWords.length) gradeFixes.push(`Swap long words for short ones: ${complexWords.join(', ')}.`);
  if (lang.english) add({
    id: 'grade', category: 'readability', weight: 35,
    status: readability.grade <= 9 ? 'pass' : readability.grade <= 12 ? 'warn' : 'fail',
    title: `Reading grade ${readability.grade} (${readability.label})`,
    detail: readability.grade <= 9 ? 'Easy to read at feed speed.' : 'Use shorter words and sentences. Aim for grade 9 or below.',
    why: 'Feed readers skim. Short sentences and everyday words are understood faster, so more people reach your point.',
    fix: readability.grade <= 9 ? '' : gradeFixes.join(' ') || 'Use shorter sentences and simpler words.',
    value: `grade ${readability.grade} · ${readability.avgSentenceWords} words per sentence`, target: 'grade 9 or below',
    items: readability.grade <= 9 ? [] : complexWords.map((w) => ({ text: w, hint: `${countSyllables(w)} syllables` })),
    evidence: 'standard'
  });
  const longest = readability.longestSentenceWords > 30 ? findLongestSentence(text) : null;
  if (readability.longestSentenceWords > 30) {
    add({
      ranges: longest ? [{ start: longest.start, end: longest.end, kind: 'dense' }] : [],
      id: 'long-sentence', category: 'readability', weight: 20, status: 'warn',
      title: `Longest sentence: ${readability.longestSentenceWords} words`,
      detail: 'Split sentences over 30 words.',
      why: 'Very long sentences make readers re-read, and on a phone they run over many lines.',
      fix: `Split your longest sentence (${readability.longestSentenceWords} words) in two. Most posts read best under 20 words per sentence.`,
      value: `${readability.longestSentenceWords} words`, target: '30 words or fewer',
      evidence: 'rule'
    });
  }

  // Filler the other checks can't see: the same sentence over and over, or a handful of words
  // repeated. Without this, a post of one line pasted 50 times passes almost everything.
  const seen = new Map();
  const repeats = [];
  for (const m of text.matchAll(/[^\n.!?]+[.!?]*/g)) {
    const key = toPlainAscii(m[0]).toLowerCase().replace(LINK_RE, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (key.split(' ').length < 2) continue;
    const lead = m[0].match(/^\s*/)[0].length;
    const range = { start: m.index + lead, end: m.index + m[0].trimEnd().length, kind: 'dense' };
    if (seen.has(key)) { seen.get(key).push(range); } else seen.set(key, [range]);
  }
  for (const list of seen.values()) if (list.length >= REPEAT_LIMIT) repeats.push(...list.slice(1));
  const bodyWords = toPlainAscii(text.replace(LINK_RE, ' ').replace(HASHTAG_RE, ' ')).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const variety = bodyWords.length ? new Set(bodyWords).size / bodyWords.length : 1;
  const lowVariety = bodyWords.length >= 40 && variety < MIN_WORD_VARIETY;
  if (repeats.length || lowVariety) {
    const distinct = new Set(bodyWords).size;
    add({
      id: 'repetition', category: 'readability', weight: 30, status: 'fail',
      title: repeats.length ? plural(repeats.length, 'repeated sentence') : `Only ${plural(distinct, 'different word')}`,
      detail: repeats.length
        ? 'The same sentence appears again and again. Say each point once.'
        : `${bodyWords.length} words, but only ${distinct} different ones. The post repeats itself.`,
      why: 'Readers stop when a post says the same thing twice, and repeated text reads as filler or spam.',
      fix: repeats.length ? 'Delete the highlighted repeats and keep each sentence once.' : 'Cut the repeated words and say each point once, in your own words.',
      value: repeats.length ? plural(repeats.length, 'repeat') : `${Math.round(variety * 100)}% different words`,
      target: repeats.length ? 'none' : `at least ${Math.round(MIN_WORD_VARIETY * 100)}%`,
      items: repeats.slice(0, 8).map((r) => ({ text: clip(text.slice(r.start, r.end), 60), hint: 'Repeat: delete', start: r.start, end: r.end })),
      evidence: 'rule',
      ranges: repeats
    });
  }

  // ── Authenticity ───────────────────────────────────────────────
  const aiLabels = [...new Set(aiTone.hits.map((h) => h.label))];
  if (lang.english) add({
    id: 'ai-tone', category: 'authenticity', weight: 70,
    status: aiTone.level === 'low' ? 'pass' : aiTone.level === 'medium' ? 'warn' : 'fail',
    title: aiTone.hits.length === 0 ? (aiTone.level === 'low' ? 'Sounds like a person' : 'Punctuation reads as AI-written') : `${aiTone.hits.length} AI-sounding phrase${aiTone.hits.length > 1 ? 's' : ''}`,
    detail: aiTone.hits.length === 0
      ? (aiTone.level === 'low' ? 'No stock AI phrasing found.' : 'No stock phrases, but heavy em-dash or emoji-bullet use reads as AI-written.')
      : `Readers spot these fast. Research on LLM text finds words like "delves" and "underscores" heavily overused. Rewrite: ${aiLabels.slice(0, 4).join(', ')}.`,
    why: 'Stock phrases make a post read as generic, and readers scroll past text that sounds machine-written. The score weighs how many phrases you use against the post length.',
    fix: aiTone.level === 'low' ? '' : aiTone.hits.length === 0 ? 'Replace most em dashes with commas or periods, and emoji bullets with “-” or numbers.' : `Rewrite or delete each highlighted phrase. Say the specific thing you did, saw or learned instead.${aiTone.level === 'high' ? ' This is the biggest drag on your score.' : ''}`,
    value: `${plural(aiTone.hits.length, 'phrase')} flagged`, target: 'a few at most, spread thin',
    items: aiTone.hits.map((h) => ({ text: h.match.trim(), hint: h.swap ? `Try: ${h.swap}` : '', start: h.start, end: h.end })),
    evidence: 'data',
    ranges: aiTone.hits.map((h) => ({ start: h.start, end: h.end, kind: 'ai', label: h.label }))
  });
  if (aiTone.emDashes >= 3) {
    add({
      id: 'em-dash', category: 'authenticity', weight: 20, status: 'warn',
      title: `${aiTone.emDashes} em dashes`,
      detail: 'Heavy em-dash use reads as AI-written to many people. Use periods or commas.',
      why: 'Em dashes have become a widely noticed sign of AI-written text.',
      fix: `Replace most of your ${aiTone.emDashes} em dashes (—) with a period or comma. Two or fewer reads natural.`,
      value: `${aiTone.emDashes} em dashes`, target: '2 or fewer',
      evidence: 'community',
      ranges: findAll(text, /—/g).map((r) => ({ ...r, kind: 'ai', label: 'em dash' }))
    });
  }

  // ── Engagement ─────────────────────────────────────────────────
  // Match on the plain copy so bold or italic bait (e.g. after Auto-format) is still caught.
  const baitMap = plainWithMap(text);
  const baitRanges = mergeRanges(COMMENT_BAIT.flatMap((re) => findAll(baitMap.plain, re))
    .map((r) => ({ start: baitMap.toOriginal(r.start), end: baitMap.toOriginal(r.end), kind: 'bait' })));
  add({
    id: 'comment-bait', category: 'engagement', weight: 45,
    status: baitRanges.length ? 'fail' : 'pass',
    title: baitRanges.length ? 'Engagement bait detected' : 'No engagement bait',
    detail: baitRanges.length
      ? 'LinkedIn says it is reducing engagement bait like "comment to agree" prompts (LinkedIn newsroom, 2026). Ask a real question instead.'
      : 'Clean call to action.',
    why: 'LinkedIn has said it is reducing the reach of posts that beg for likes, comments or reposts.',
    fix: baitRanges.length ? 'Delete the highlighted prompt. If you want replies, end with a specific question people can answer from their own experience.' : '',
    value: baitRanges.length ? plural(baitRanges.length, 'bait phrase') : 'none', target: 'none',
    items: baitRanges.map((r) => ({ text: clip(text.slice(r.start, r.end).trim(), 60), hint: 'Delete, or turn into a real question', start: r.start, end: r.end })),
    evidence: 'official',
    ranges: baitRanges
  });
  // Without Insert's invisible spacers, which would hide a question followed by a blank line and hashtags.
  const ending = cleanLineBreaks(plain).trim();
  const endsWithQuestion = QUESTION_END.test(ending);
  // "Agree?" or "Thoughts?" ends with a question mark but only invites one-word replies.
  const lastLine = (ending.split(/\r?\n/).filter((l) => l.replace(HASHTAG_RE, '').trim()).pop() || '').replace(HASHTAG_RE, '').trim();
  const realQuestion = endsWithQuestion && countWords(lastLine) >= 4;
  add({
    id: 'closing-question', category: 'engagement', weight: 30,
    status: realQuestion ? 'pass' : 'warn',
    title: realQuestion ? 'Ends with a question' : endsWithQuestion ? 'Closing question is too short' : 'No closing question',
    detail: realQuestion
      ? 'Invites substantive replies.'
      : endsWithQuestion
        ? 'One-word questions like "Agree?" get one-word replies. Ask something readers can answer from experience.'
        : 'End with a specific question readers can answer from experience.',
    why: 'Comments are a strong signal that a post is worth showing to more people, and a specific question is the easiest way to earn real ones.',
    fix: realQuestion ? '' : 'Finish with one question of 4+ words that needs a real answer, like "What is the first step you would cut?" Avoid yes/no and "Thoughts?".',
    value: endsWithQuestion ? `"${clip(lastLine, 40)}"` : 'no question at the end', target: 'a question of 4+ words as the last line',
    evidence: 'rule'
  });
  const listItems = lines.filter((l) => /^\s*(?:\d+[.)]|[𝟬-𝟵]+[.)]|[•➔→✔✅★▪◦-])\s+\S/u.test(l)).length;
  const saveable = listItems >= 3 || SAVE_SIGNALS.test(plain.replace(HASHTAG_RE, ''));
  add({
    id: 'saveable', category: 'engagement', weight: 25,
    status: saveable ? 'pass' : 'warn',
    title: saveable ? 'Worth saving' : 'Nothing to save',
    detail: saveable ? 'Lists, steps and frameworks give readers a reason to save.' : 'Add a list, steps or a framework readers will want to come back to. Creators widely report saves as a strong signal.',
    why: 'Saves tell LinkedIn a post is useful later. Posts with steps, lists or templates earn them far more often than opinions alone.',
    fix: saveable ? '' : 'Turn your main point into 3+ numbered steps, a short checklist or a "mistakes to avoid" list.',
    value: `${plural(listItems, 'list item')}`, target: '3+ list items, or a clear framework',
    evidence: 'community'
  });

  // ── Reach ──────────────────────────────────────────────────────
  const { min, max } = LENGTH_SWEET_SPOT;
  const visible = v1.metrics.charCount;
  const liLength = linkedinLength(text);
  const over = liLength > LINKEDIN_MAX_CHARS;
  const inRange = visible >= min && visible <= max;
  add({
    id: 'length', category: 'reach', weight: 30,
    status: over ? 'fail' : inRange ? 'pass' : 'warn',
    title: over ? `Over the ${LINKEDIN_MAX_CHARS.toLocaleString()} character limit` : `${visible.toLocaleString()} characters`,
    detail: over
      ? `LinkedIn counts this as ${liLength.toLocaleString()} (emoji and styled letters count as 2). Trim it.`
      : inRange
        ? `In the ${min.toLocaleString()}–${max.toLocaleString()} range where text posts perform best (AuthoredUp, 709k posts).`
        : visible < min
          ? `Text posts under ${min.toLocaleString()} characters tend to get less reach; under 400 about 14% below normal (AuthoredUp, 709k posts).`
          : `Long posts still work, but trim if any part is filler.`,
    why: 'In a study of 709k posts, text posts of about 1,200–1,500 characters did best, and posts under 400 characters got about 14% less than the author\'s usual reach.',
    fix: over
      ? `Cut at least ${(liLength - LINKEDIN_MAX_CHARS).toLocaleString()} characters.`
      : inRange ? ''
        : visible < min ? `Add about ${(min - visible).toLocaleString()} characters: a concrete example, a number, or what you would do differently.`
          : `Trim about ${(visible - max).toLocaleString()} characters. Cut anything that repeats a point.`,
    value: `${visible.toLocaleString()} characters`, target: `${min.toLocaleString()}–${max.toLocaleString()}`,
    evidence: 'data'
  });
  const linkRanges = findAll(text, LINK_RE).map((r) => ({ ...r, kind: 'link' }));
  add({
    id: 'links', category: 'reach', weight: 35,
    status: linkRanges.length ? 'warn' : 'pass',
    title: linkRanges.length ? `${linkRanges.length} link${linkRanges.length > 1 ? 's' : ''} in the body` : 'No links in the body',
    detail: linkRanges.length ? 'Third-party studies measure lower reach for posts with links (one: ~19% over 1.3M posts; others more). LinkedIn hasn\'t confirmed a penalty. Moving it to the first comment is common but disputed.' : 'No link to pull readers off LinkedIn.',
    why: 'Third-party studies find posts with links reach fewer people (one: about 19% less across 1.3M posts), likely because links send readers off LinkedIn. LinkedIn has not confirmed this.',
    fix: linkRanges.length ? 'Remove the link from the post and put it in the first comment, or drop it. Moving it is common practice, though its effect is disputed.' : '',
    value: plural(linkRanges.length, 'link'), target: 'none in the body',
    items: linkRanges.map((r) => ({ text: clip(text.slice(r.start, r.end), 50), start: r.start, end: r.end })),
    evidence: 'data',
    ranges: linkRanges
  });
  const tags = v1.seo.hashtags;
  const tagRanges = findAll(text, TAG_RE).map((r) => ({ ...r, kind: 'hashtag' }));
  // Too many tags: rank them, best first, so the list says which to keep and why.
  const tagRank = tags.count > HASHTAG_KEEP && !tags.hasBrokenTags ? rankHashtags(text) : [];
  add({
    id: 'hashtags', category: 'reach', weight: 20,
    status: tags.hasBrokenTags || tags.count >= 6 ? 'fail' : tags.count > 3 ? 'warn' : 'pass',
    title: tags.hasBrokenTags ? 'Styled hashtags won\'t index' : `${tags.count} hashtag${tags.count === 1 ? '' : 's'}`,
    detail: tags.hasBrokenTags ? `Use plain text for ${tags.brokenTags.join(', ')}.` : tags.count > 3 ? 'An 8-month AuthoredUp study found hashtags don\'t lift reach, and 6+ can hurt. Keep 0–3.' : 'Fine. Hashtags are optional and don\'t lift reach much.',
    why: 'An 8-month AuthoredUp study found hashtags do not lift reach, and 6 or more can hurt it. Hashtags in styled Unicode are not recognised as hashtags at all.',
    fix: tags.hasBrokenTags
      ? `Retype ${tags.brokenTags.join(', ')} in plain text, without bold or italic.`
      : tags.count > 3 ? `Remove ${plural(tags.count - 3, 'hashtag')}. Keep at most 3, or none.` : '',
    value: plural(tags.count, 'hashtag'), target: '0–3, in plain text',
    items: tagRank.length
      ? tagRank.map((r) => ({ text: r.tag, start: r.start, end: r.end, keep: r.keep, hint: r.suggestion ? `${r.reason}. Write it ${r.suggestion} so screen readers say it right` : r.reason }))
      : tags.hasBrokenTags ? tagRanges.map((r) => ({ text: text.slice(r.start, r.end), start: r.start, end: r.end })) : [],
    evidence: 'data',
    ranges: tags.count > 3 || tags.hasBrokenTags ? tagRanges : []
  });

  // ── Accessibility ──────────────────────────────────────────────
  const density = v1.seo.unicodeDensity;
  add({
    id: 'unicode-density', category: 'accessibility', weight: 60,
    status: density <= 15 ? 'pass' : density <= 25 ? 'warn' : 'fail',
    title: `${density}% styled text`,
    detail: density <= 15 ? 'Light styling. Screen readers stay usable.' : 'Screen readers spell out styled letters one by one, and search may skip them. Style only key phrases.',
    why: 'Bold and italic on LinkedIn are special Unicode letters. Screen readers spell them out one at a time, and search can skip them.',
    fix: density <= 15 ? '' : `${density}% of your letters are styled. Get under 15% by styling only the hook or one or two key phrases. Plain text everywhere else.`,
    value: `${density}% styled`, target: '15% or less',
    evidence: 'standard'
  });
  const emojis = (text.replace(/^([ \t]*)✔\uFE0F?(?=[ \t])/gm, '$1').match(/\p{Extended_Pictographic}/gu) || []).length;
  add({
    id: 'emoji', category: 'accessibility', weight: 25,
    status: emojis <= 5 ? 'pass' : emojis <= 10 ? 'warn' : 'fail',
    title: `${emojis} emoji`,
    detail: emojis <= 5 ? 'Easy to listen to.' : 'Each emoji is read aloud by name. Keep it to a few.',
    why: 'Screen readers read every emoji out loud by name ("rocket", "fire"), which gets tiring fast.',
    fix: emojis <= 5 ? '' : `Remove ${plural(emojis - 5, 'emoji')}. Replace emoji bullets with plain "-" or numbers.`,
    value: plural(emojis, 'emoji', 'emoji'), target: '5 or fewer',
    evidence: 'standard'
  });

  // ── Unfinished template ────────────────────────────────────────
  const placeholderRanges = findAll(text, PLACEHOLDER_RE).filter((r) => isRealPlaceholder(text.slice(r.start, r.end))).map((r) => ({ ...r, kind: 'placeholder', label: 'unfilled placeholder' }));
  if (placeholderRanges.length) {
    add({
      id: 'placeholders', category: 'authenticity', weight: 30, status: 'fail',
      title: `${placeholderRanges.length} unfilled placeholder${placeholderRanges.length > 1 ? 's' : ''}`,
      detail: 'Replace every [bracket] with your own words before posting. Tab jumps between them.',
      why: 'A leftover [bracket] means the template is not finished, and posting it looks careless.',
      fix: 'Replace every [bracket] with your own words. Press Tab in the editor to jump to the next one.',
      value: plural(placeholderRanges.length, 'placeholder'), target: 'none',
      items: placeholderRanges.map((r) => ({ text: text.slice(r.start, r.end), start: r.start, end: r.end })),
      evidence: 'rule',
      ranges: placeholderRanges
    });
  }

  // ── Guidance: action, steps, meter, highlighted preview, one-click fix ──
  const ctx = {
    firstLine, hookWords, hookCut, firstLen, foldChars,
    foldVisible: hookCut ? text.slice(firstLineStart, Math.max(firstLineStart, fold.cutoffIndex)) : firstLine,
    dense: dense.length,
    grade: readability.grade, avgSentenceWords: readability.avgSentenceWords, longestSentenceWords: readability.longestSentenceWords,
    longest: longest ? text.slice(longest.start, longest.end) : '',
    complexWords,
    aiHits: aiTone.hits.length, emDashes: aiTone.emDashes, emojiBullets: aiTone.emojiBullets,
    endsWithQuestion,
    visible, liLength, maxChars: LINKEDIN_MAX_CHARS, min, max, over,
    tagCount: tags.count, brokenTags: tags.hasBrokenTags, tagsOnTopic: tagRank.filter((r) => r.mentions > 0 && !r.bait && !r.duplicate).length,
    density, emojis
  };
  for (const c of checks) guideCheck(c, ctx);

  // ── Scoring ────────────────────────────────────────────────────
  // Overall = sum over categories of (category score × category weight) / 100. Category weights sum
  // to 100, so a check's share of the overall score is catWeight × checkWeight / sum(check weights in category).
  const totalWeight = CATEGORIES.reduce((s, c) => s + c.weight, 0);
  const categories = CATEGORIES.map((cat) => {
    const own = checks.filter((c) => c.category === cat.id);
    const total = own.reduce((s, c) => s + c.weight, 0) || 1;
    const lost = own.reduce((s, c) => s + c.weight * STATUS_LOSS[c.status], 0);
    let lostPts = 0;
    for (const c of own) {
      const worth = (cat.weight / totalWeight) * 100 * (c.weight / total);
      c.worth = r1(worth);
      c.lost = r1(worth * STATUS_LOSS[c.status]);
      c.earned = r1(worth - worth * STATUS_LOSS[c.status]);
      lostPts += worth * STATUS_LOSS[c.status];
    }
    const maxPts = (cat.weight / totalWeight) * 100;
    return { ...cat, score: Math.round(100 * (1 - lost / total)), max: r1(maxPts), earned: r1(maxPts - lostPts), lost: r1(lostPts), checkIds: own.map((c) => c.id) };
  });
  const weighted = Math.round(categories.reduce((s, c) => s + c.score * c.weight, 0) / totalWeight);
  // A failing check means the post isn't ready, however well the rest scores: keep it below "Ready to post" (85).
  const blockers = checks.filter((c) => c.status === 'fail').map((c) => c.id);
  const score = blockers.length ? Math.min(weighted, FAIL_CAP) : weighted;

  // Not enough of the user's own words to judge: keep the checks, withhold the verdict.
  let own = text;
  for (const r of [...placeholderRanges].reverse()) own = own.slice(0, r.start) + ' ' + own.slice(r.end);
  // Links and hashtags aren't writing: "Great read." plus a long URL is still a two-word post.
  own = own.replace(LINK_RE, ' ').replace(HASHTAG_RE, ' ');
  // Letters, digits and combining marks only (marks keep Hindi and Thai words whole); countWords splits Chinese, Japanese and Thai.
  const ownWords = countWords(toPlainAscii(own).replace(/[^\p{L}\p{N}\p{M}]+/gu, ' '));
  const brackets = placeholderRanges.length;
  const need = Math.max(MIN_SCORE_WORDS, brackets * WORDS_PER_BRACKET);
  const pending = ownWords < need
    ? { reason: brackets ? 'placeholders' : 'short', words: ownWords, need, brackets }
    : null;

  return {
    score,
    grade: pending ? '–' : score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 65 ? 'C' : score >= 50 ? 'D' : 'F',
    verdict: pending
      ? pending.reason === 'placeholders' ? 'Template not filled in' : 'Too short to score'
      : score >= 85 ? 'Ready to post' : score >= 65 ? 'Almost there' : 'Needs work',
    /** Set when the post has too few words of its own to score; `score` should not be shown. */
    pending,
    categories,
    checks,
    /** Set when failing checks hold the score down below what the weights alone would give. */
    cap: { active: weighted > score, limit: FAIL_CAP, uncapped: weighted, blockers },
    metrics: {
      chars: liLength,
      visibleChars: v1.metrics.charCount,
      maxChars: LINKEDIN_MAX_CHARS,
      words,
      lines: v1.metrics.lineCount,
      readingSeconds: v1.metrics.readingTimeSeconds,
      hashtags: tags.count,
      links: linkRanges.length,
      emojis
    },
    cutoff: v1.cutoff,
    readability,
    aiTone,
    /** Language of the post. When `english` is false the reading grade and AI-phrase checks are skipped (`skipped`). */
    language: { name: lang.name, english: lang.english, skipped: lang.english ? [] : ['reading-grade check', 'AI-phrase check'] }
  };
}

/** A line is a visual paragraph on LinkedIn; list markers like "1." are not sentence ends. */
function findDenseParagraphs(text) {
  const out = [];
  let offset = 0;
  for (const raw of text.split(/\r?\n/)) {
    const lead = raw.match(/^\s*(?:(?:\d+[.)]|[𝟬-𝟵]+[.)]|[•➔→✔✅★▪◦-])\s+)?/u)[0].length;
    const body = raw.slice(lead).trimEnd();
    const sentences = body.split(/[.!?]+(?:\s+|$)/).filter((s) => s.trim()).length;
    const chars = Array.from(body).length;
    if (body && (sentences > 3 || chars > 280)) out.push({ start: offset + lead, end: offset + lead + body.length, sentences, chars });
    offset += raw.length + 1;
  }
  return out;
}

/** The sentence with the most words, as a UTF-16 range into the text. */
function findLongestSentence(text) {
  let best = null;
  const re = /[^.!?\n]+[.!?]*/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const lead = m[0].match(/^\s*/)[0].length;
    const words = (toPlainAscii(m[0]).match(/[A-Za-z][A-Za-z'-]*/g) || []).length;
    if (!best || words > best.words) best = { start: m.index + lead, end: m.index + m[0].trimEnd().length, words };
  }
  return best;
}

/** All matches of a global regex as {start, end} UTF-16 ranges. */
function findAll(text, re) {
  const out = [];
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    const lead = m[0].match(/^\s*/)[0].length;
    out.push({ start: m.index + lead, end: m.index + m[0].length });
    if (m[0].length === 0) re.lastIndex++;
  }
  return out;
}

/**
 * Bait patterns are ASCII; styled text would hide them. When the post has styled letters
 * we still match on the original text (ranges must point into it), so styled bait is
 * missed rather than mis-highlighted. Plain posts, the common case, match exactly.
 */
/** Sorts ranges and joins overlapping ones, so two patterns matching one phrase count once. */
function mergeRanges(ranges) {
  const out = [];
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && r.start < last.end) last.end = Math.max(last.end, r.end);
    else out.push({ ...r });
  }
  return out;
}

function emptyResult() {
  return {
    score: 0,
    grade: '–',
    verdict: 'Start writing',
    categories: CATEGORIES.map((c) => ({ ...c, score: 0, max: c.weight, earned: 0, lost: 0, checkIds: [] })),
    checks: [],
    metrics: { chars: 0, visibleChars: 0, maxChars: LINKEDIN_MAX_CHARS, words: 0, lines: 0, readingSeconds: 0, hashtags: 0, links: 0, emojis: 0 },
    cutoff: analyzePost('').cutoff,
    cap: { active: false, limit: FAIL_CAP, uncapped: 0, blockers: [] },
    pending: null,
    readability: analyzeReadability(''),
    aiTone: detectAiTone(''),
    language: { name: 'English', english: true, skipped: [] }
  };
}
