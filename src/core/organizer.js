/**
 * Foldhook - Post Structure & Organization Engine
 * Restructures raw drafts into scannable LinkedIn posts (heuristics, not LinkedIn rules):
 * - 1-2 line scroll-stopping hook before the fold
 * - Short, readable paragraphs (1-2 sentences with breathing room)
 * - Section headers on their own line, bolded unless `boldHeaders: false` (Auto-format passes false: screen readers spell styled letters)
 * - Clean bulleted lists & auto-renumbering
 * - Engaging closing & call-to-action
 */

import { applyStyle, toPlainAscii, renumberNumberedList } from './unicode-map.js';
import { AI_TONE_PATTERNS } from './ai-tone.js';

/** Lookbehind source: a "." that ends one of these is an abbreviation or an initial, not a sentence end. */
export const NOT_SENTENCE_END = String.raw`(?<!\b(?:Dr|Mr|Mrs|Ms|Mx|Prof|Sr|Jr|St|Mt|vs|etc|Inc|Ltd|Co|Corp|approx|e\.g|i\.e|[A-Z])\.)`;
const SENTENCE_BREAK_RE = new RegExp(String.raw`(?<=[.!?])${NOT_SENTENCE_END}\s+(?=[A-Z0-9"“])`);

/**
 * Standard rule-based LinkedIn post structural organizer.
 * Preserves the user's exact wording while formatting paragraphs, section titles, and lists.
 * 
 * @param {string} text - Raw draft text
 * @param {object} options - Configuration options
 * @returns {string} Structured LinkedIn post
 */
export function organizePostStructure(text, options = {}) {
  if (!text || typeof text !== 'string') return '';

  const cleanText = text.trim();
  if (!cleanText) return '';

  const lines = cleanText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length === 0) return '';

  const structuredBlocks = [];
  let inList = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check if line is a section header (e.g. ends with ':' or starts with emoji/header keywords)
    const isHeader = isSectionHeader(line);

    // Check if line is a bullet item or part of an unformatted list
    const isBulletItem = isListItem(line, lines[i - 1]);

    if (isHeader) {
      inList = true;
      // Bold the header text (preserving any leading emojis)
      const formattedHeader = options.boldHeaders === false ? line : formatHeader(line);
      structuredBlocks.push({ type: 'header', content: formattedHeader });
    } else if (isBulletItem && inList) {
      // Ensure bullet prefix
      const formattedBullet = formatBulletLine(line);
      structuredBlocks.push({ type: 'bullet', content: formattedBullet });
    } else {
      // If we were in a list and this is no longer a list item, reset list state
      if (inList && isEndOfList(line)) {
        inList = false;
      }

      // Check if long paragraph should be split into 1-2 sentence bites
      const splitSentences = splitIntoShortParagraphs(line);
      for (const para of splitSentences) {
        structuredBlocks.push({ type: 'paragraph', content: para });
      }
    }
  }

  // Assemble into cohesive post with standard LinkedIn spacing
  const outputLines = [];
  for (let i = 0; i < structuredBlocks.length; i++) {
    const current = structuredBlocks[i];
    const prev = structuredBlocks[i - 1];

    if (i === 0) {
      // First block (Hook): output directly
      outputLines.push(current.content);
      continue;
    }

    if (current.type === 'bullet' && prev && prev.type === 'bullet') {
      // Consecutive bullets: single newline between items
      outputLines.push(current.content);
    } else if (current.type === 'bullet' && prev && prev.type === 'header') {
      // Bullet immediately after header: single newline
      outputLines.push(current.content);
    } else {
      // Paragraph or header: double newline (blank line for breathing room)
      outputLines.push('');
      outputLines.push(current.content);
    }
  }

  const rawStructured = outputLines.join('\n');
  return renumberNumberedList(rawStructured);
}

/**
 * Auto-format, made safe: tidies spacing, turns inline lists ("1. a 2. b") into real lines,
 * moves hashtag-only lines to the end, then runs the structural organizer.
 * Never rewrites words. The caller compares scores and keeps whichever version is better.
 * @param {string} text
 */
export function autoImprove(text) {
  if (!text || !text.trim()) return '';
  let t = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  t = t.split('\n').map(expandInlineList).join('\n');

  // Hashtag-only lines belong at the very end.
  const lines = t.split('\n');
  const tagLines = lines.filter((l) => l.trim() && /^(?:\s*#[^\s#]+)+\s*$/.test(l));
  if (tagLines.length && lines.filter((l) => l.trim()).at(-1) !== tagLines.at(-1)) {
    t = lines.filter((l) => !tagLines.includes(l)).join('\n').trim() + '\n\n' + tagLines.map((l) => l.trim()).join(' ');
  }

  // The hook is the first sentence on its own line, so it reads at a glance above the fold.
  const ls = t.split('\n');
  const i = ls.findIndex((l) => l.trim());
  const parts = ls[i].split(SENTENCE_BREAK_RE);
  if (parts.length > 1) ls.splice(i, 1, parts[0], '', parts.slice(1).join(' '));
  t = ls.join('\n');

  return organizePostStructure(t, { boldHeaders: false });
}

/** "Steps: 1. Cut 2. Move 3. Add. Then we…" → intro, one line per item, and the rest as its own paragraph. */
function expandInlineList(line) {
  const first = line.search(/(?:^|\s)1[.)]\s+\S/);
  if (first === -1 || !/\s2[.)]\s+\S/.test(line.slice(first))) return line;
  const intro = line.slice(0, first).trim();
  const parts = line.slice(first).trim().split(/\s+(?=\d{1,2}[.)]\s+\S)/);
  if (parts.length < 2) return line;
  let tail = '';
  const last = parts[parts.length - 1];
  // The last item ends at its first full sentence; anything after is a new paragraph.
  const m = last.match(/^(\d{1,2}[.)]\s+[^.!?]*[.!?])\s+([A-Z].*)$/);
  if (m) {
    parts[parts.length - 1] = m[1];
    tail = m[2];
  }
  const items = parts.map((p) => p.trim().replace(/\.$/, ''));
  // Only the sentence that introduces the list sits right above it; earlier sentences stay a paragraph.
  const sentences = intro.split(/(?<=[.!?])\s+/);
  const lead = sentences.pop() || '';
  const before = sentences.join(' ');
  return [...(before ? [before, ''] : []), ...(lead ? [lead] : []), ...items, ...(tail ? ['', tail] : [])].join('\n');
}

/**
 * Determines if a line represents a section header.
 */
function isSectionHeader(line) {
  // If it has an item description separator like " — " or " - ", it's a list item, not a header
  if (/\s+[—–-]\s+/.test(line)) return false;

  // Ends with a colon and is short enough to read as a title (a long sentence ending in ":" is not)
  if (/:\s*$/i.test(line) && Array.from(line).length <= 100) return true;

  // Common header indicators
  if (/^(Tools|Technologies|Stage \d+|Phase \d+|Key takeaways|Overview|Results|Features):/i.test(line)) {
    return true;
  }

  return false;
}

/**
 * Formats a header line by bolding the title while preserving emojis.
 */
function formatHeader(line) {
  // Extract leading emoji or symbols if present
  const emojiMatch = line.match(/^([\p{Extended_Pictographic}\uFE0F\u200D\s*•➔✔\-]+)(.*)$/u);
  let prefix = '';
  let title = line;

  if (emojiMatch) {
    prefix = emojiMatch[1];
    title = emojiMatch[2].trim();
  }

  // Apply bold to the title portion
  const boldTitle = applyStyle(title, 'sansBold');
  return prefix ? `${prefix.trim()} ${boldTitle}` : boldTitle;
}

/**
 * Determines if a line is a list item.
 */
function isListItem(line, prevLine) {
  // Already starts with bullet symbol
  if (/^[•➔✔★\-*]\s+/u.test(line) || /^\d+️⃣|\d+\.\s+/.test(line)) return true;

  // Has item separator like " — " or " - " (e.g. "🐍 Python — Data cleaning...")
  if (/\s+[—–]\s+/.test(line)) return true;

  // Starts with an emoji followed by text (e.g. "🐍 Python...")
  if (/^[\p{Extended_Pictographic}]\s+\S+/u.test(line) && !/:\s*$/.test(line)) return true;

  // Previous line was a header ending with colon, and this line is short and unpunctuated
  if (prevLine && /:\s*$/.test(prevLine)) return true;

  // Short items without ending period
  if (line.length < 80 && !/[.!?]$/.test(line)) return true;

  return false;
}

/**
 * Checks if a line signifies the end of a bulleted list.
 */
function isEndOfList(line) {
  // A long sentence with concluding tone or ending punctuation
  return line.length > 70 && /[.!?]$/.test(line);
}

/**
 * Formats a line into a clean bullet point.
 */
function formatBulletLine(line) {
  // If already starts with a bullet symbol or a number, keep it as is
  if (/^[•➔✔★]\s+/u.test(line) || /^\d+[.)]\s+/.test(line) || /^\d+️⃣/u.test(line)) return line;

  // If starts with dash or asterisk, replace with bullet
  if (/^[-*]\s+/u.test(line)) {
    return `• ${line.replace(/^[-*]\s+/, '')}`;
  }

  // If starts with emoji like "🐍 Python", prefix with bullet for alignment
  if (/^[\p{Extended_Pictographic}]\s+/u.test(line)) {
    return `• ${line}`;
  }

  // Standard line
  return `• ${line}`;
}

/**
 * Splits a dense prose block into short 1-2 sentence paragraphs for mobile readability.
 */
function splitIntoShortParagraphs(text) {
  // If already short, keep intact
  if (text.length <= 150) return [text];

  // "1." in "Steps: 1. Cut 2. Move" is a list marker, not a sentence end. Swap the dot for a placeholder while splitting.
  const MARK = '\u2024';
  const guarded = text.replace(/(^|\s)(\d{1,2})\.(?=\s)/g, `$1$2${MARK}`);
  // Split after . ! ? (plus closing quotes or brackets) and whitespace. match() would silently drop text such as "41.5%".
  const sentences = guarded.split(new RegExp(String.raw`(?<=[.!?]+["'”’)\]]*)${NOT_SENTENCE_END}\s+`));
  if (!sentences || sentences.length <= 2) return [text];

  const paragraphs = [];
  let current = [];
  let currentLen = 0;

  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;

    current.push(trimmed);
    currentLen += trimmed.length;

    // Split every 1-2 sentences or when reaching ~140 chars
    if (current.length >= 2 || currentLen >= 140) {
      paragraphs.push(current.join(' ').replaceAll(MARK, '.'));
      current = [];
      currentLen = 0;
    }
  }

  if (current.length > 0) {
    paragraphs.push(current.join(' ').replaceAll(MARK, '.'));
  }

  return paragraphs;
}

/** Checks a Gemini key without spending tokens. Resolves to the text models it can use. */
export async function listGeminiModels(apiKey) {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
    headers: { 'x-goog-api-key': apiKey.trim() }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `API error: HTTP ${response.status}`);
  return (data.models || [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((n) => n.startsWith('gemini') && !/(image|tts|audio|live|embedding|robotics|computer-use)/.test(n));
}

/** Words and phrases the linter flags as AI-sounding; the rewrite is told to avoid them. */
const AVOID_PHRASES = AI_TONE_PATTERNS.map((p) => p.label);

/**
 * Builds the Gemini instructions. The rules mirror the linter (docs/verification.md), so a
 * rewrite is judged by the same checks it was written for. No ranking-algorithm claims.
 * @param {string} rawText the draft
 * @param {string[]} [issues] failing or warning checks from analyzePostV2, as "title: detail"
 * @returns {{ system: string, user: string }}
 */
export function buildRewritePrompt(rawText, issues = []) {
  const system = `You edit LinkedIn posts. Improve the structure of the author's draft and keep it theirs.

Rules:
1. Keep every fact, number, name, link, @mention and claim exactly as written. Never invent facts, results, stories or quotes. Never remove a number.
2. Keep the author's voice, person (I/we) and language. Change as few words as needed.
3. First line: one short sentence (under about 120 characters) that makes the point or opens the story. Put a blank line after it. On mobile LinkedIn shows only the first 3 lines (roughly 140 characters, blank lines count) before "see more".
4. Paragraphs of 1 to 2 short sentences, separated by a blank line. Plain words, short sentences.
5. Lists: one item per line, starting with "• " or "1. ". Never combine both.
6. If the draft has no question for readers, you may end with one specific question about their own experience. Never use engagement bait ("comment YES", "agree?", "like if", "repost if", "CFBR", "thoughts?").
7. Hashtags: keep at most 3 of the author's own. Never add new hashtags, links or emoji.
8. Avoid these AI-sounding words and phrases: ${AVOID_PHRASES.join('; ')}.
9. Output plain text only: no Markdown, no asterisks, no headings, no preamble like "Here is your post", no notes after the post.`;

  const fix = issues.filter(Boolean).slice(0, 8);
  const user = `${fix.length ? `The post checker flagged these problems. Fix them where the draft allows:\n${fix.map((i) => `- ${i}`).join('\n')}\n\n` : ''}DRAFT:\n${rawText.trim()}`;
  return { system, user };
}

/**
 * Facts in the original that the rewrite dropped: numbers (with %, $, k, x), links and @mentions.
 * Used to warn before the user replaces their draft.
 * @returns {string[]}
 */
export function missingFacts(before = '', after = '') {
  const plainBefore = toPlainAscii(before);
  const plainAfter = toPlainAscii(after);
  const tokens = plainBefore.match(/(?:https?:\/\/|\bwww\.)\S+|@[\w.-]+|[$€£]?\d[\d,.]*\s?(?:%|k\b|m\b|x\b)?/gi) || [];
  const seen = new Set();
  const out = [];
  for (const raw of tokens) {
    const t = raw.trim().replace(/[.,]+$/, '');
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    if (!plainAfter.toLowerCase().includes(t.toLowerCase())) out.push(t);
  }
  return out;
}

/** Removes Markdown emphasis the model may add anyway, so no literal asterisks reach the post. */
function stripMarkdown(text) {
  return text
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ');
}

/**
 * Asks Gemini to restructure the draft along the linter's rules, keeping the author's facts.
 * @param {string} rawText the draft
 * @param {string} apiKey the user's own Gemini key (sent in a header, never in the URL)
 * @param {{ model?: string, issues?: string[] }} [options]
 * @returns {Promise<string>}
 */
export async function formulateWithAI(rawText, apiKey, options = {}) {
  if (!rawText || !rawText.trim()) throw new Error('Write something first.');
  if (!apiKey || !apiKey.trim()) throw new Error('Add your Gemini key in Settings first. It is free at aistudio.google.com.');

  const model = options.model || 'gemini-3.6-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const { system, user } = buildRewritePrompt(rawText, options.issues);

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey.trim() },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      // Thinking models spend output tokens before answering; leave room so the post isn't cut.
      generationConfig: { temperature: 0.3, maxOutputTokens: 8192 }
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || `Gemini error: HTTP ${response.status}`);
  }

  const data = await response.json();
  if (data.promptFeedback?.blockReason) throw new Error(`Gemini blocked the draft (${data.promptFeedback.blockReason}).`);
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || []).filter((p) => !p.thought && p.text).map((p) => p.text).join('').trim();
  if (!text) {
    const why = candidate?.finishReason && candidate.finishReason !== 'STOP' ? ` (${candidate.finishReason})` : '';
    throw new Error(`Gemini returned no text${why}. Try again.`);
  }
  if (candidate.finishReason === 'MAX_TOKENS') throw new Error('Gemini stopped before finishing. Try again, or shorten the draft.');
  return stripMarkdown(text);
}
