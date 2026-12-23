/**
 * Foldhook - Feed fold
 * LinkedIn cuts a feed post after 3 lines as displayed, on desktop and on phones. It is not a
 * character count: long lines wrap, and a blank line uses up a whole line. So the text is wrapped
 * here at the feed's column width. Sources and limits: docs/verification.md, "See more" fold.
 */

/** Lines shown before "…more". */
export const FOLD_LINES = 3;
/** Text column in px (14px system font). Mobile is a 393pt-wide iPhone minus its 24pt of padding. */
export const MOBILE_TEXT_WIDTH = 369;
export const DESKTOP_TEXT_WIDTH = 526;
/** "… more" sits on the last visible line and pushes words out if it doesn't fit. */
const MARKER_WIDTH = 47.9;
/** Links are set in semibold. */
const LINK_SCALE = 1.043;

// Advance widths at 14px, measured with macOS system font (SF Pro). U+0020 to U+007E.
const ASCII = [
  3.79, 4.2, 6.54, 8.67, 8.67, 12.8, 9.81, 4.01, 5.2, 5.2, 6.45, 8.67, 4.01, 6.45, 4.01, 4.12,
  8.67, 6.34, 8.3, 8.63, 8.86, 8.5, 8.76, 7.82, 8.79, 8.76, 4.01, 4.01, 8.67, 8.67, 8.67, 7.03,
  12.7, 9.28, 9.05, 9.87, 10.02, 8.19, 7.86, 10.3, 10.24, 3.6, 7.38, 9.07, 7.8, 12.09, 10.24, 10.65,
  8.74, 10.65, 9.0, 8.77, 8.72, 10.17, 9.28, 13.4, 9.35, 9.02, 9.11, 5.2, 4.12, 5.2, 8.67, 8.02,
  6.85, 7.57, 8.45, 7.68, 8.45, 7.85, 4.92, 8.38, 8.09, 3.31, 3.3, 7.45, 3.39, 12.03, 8.02, 8.12,
  8.39, 8.38, 5.18, 7.18, 4.94, 8.02, 7.44, 10.69, 7.19, 7.45, 7.4, 5.2, 3.47, 5.2, 8.67
];
const PUNCTUATION = {
  '\u00A0': 3.79, '•': 6.45, '➔': 12.52, '✔': 11.85, '★': 14.07, '→': 12.53, '—': 12.09, '–': 8.02,
  '…': 11.12, '“': 6.28, '”': 6.28, '‘': 4.01, '’': 4.01, '€': 8.67
};
const EMOJI_WIDTH = 20;
const CJK_WIDTH = 13.9;

// Styled letters: first code point of the A-Z a-z block, then width relative to the plain letter.
const STYLED_LETTERS = [
  [0x1D400, 1.07, 1.03], [0x1D434, 0.97, 0.96], [0x1D468, 1.04, 1.09], [0x1D5D4, 0.91, 0.94],
  [0x1D608, 0.84, 0.87], [0x1D63C, 0.88, 0.92]
];
const MONO_LETTERS = 0x1D670;

// Average widths for blocks too varied to list one by one: [first, last, px].
const BLOCKS = [
  [0x0590, 0x05FF, 7.7], [0x0600, 0x06FF, 6.3], // Hebrew, Arabic
  [0x0900, 0x097F, 7.1], [0x0980, 0x0B7F, 7.6], [0x0B80, 0x0DFF, 8.3], // Devanagari, Bengali to Oriya, Tamil on
  [0x2190, 0x21FF, 12], [0x2460, 0x24FF, 13.9], [0x25A0, 0x25FF, 12], [0x2600, 0x27BF, 11.6], [0x2B00, 0x2B4F, 12.9],
  [0x1D4D0, 0x1D4E9, 10.9], [0x1D4EA, 0x1D503, 9.5], // script
  [0x1D504, 0x1D51D, 10.2], [0x1D51E, 0x1D537, 7], [0x1D56C, 0x1D585, 10.6], [0x1D586, 0x1D59F, 7.8], // Fraktur
  [0x1D538, 0x1D551, 9.3], [0x1D552, 0x1D56B, 7.7], // double-struck
  [0x1F110, 0x1F189, 12.8] // squared and circled capitals
];

const ZERO_WIDTH = /[\p{Mn}\p{Me}\p{Cf}\r\uFE0F]/u;
const EMOJI = /\p{Emoji_Presentation}/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303F\uFF00-\uFF60]/u;
/** CJK closing punctuation never starts a line. */
const CJK_CLOSER = /[、。，．！？：；」』）】》〉ー]/u;

function charWidth(char) {
  const cp = char.codePointAt(0);
  if (cp === 9) return ASCII[0];
  if (cp >= 32 && cp < 127) return ASCII[cp - 32];
  if (PUNCTUATION[char]) return PUNCTUATION[char];
  if (ZERO_WIDTH.test(char)) return 0;
  if (cp >= 0x1F1E6 && cp <= 0x1F1FF) return EMOJI_WIDTH / 2; // two make one flag
  if (EMOJI.test(char)) return EMOJI_WIDTH;
  if (CJK.test(char)) return CJK_WIDTH;
  if (cp >= MONO_LETTERS && cp < MONO_LETTERS + 52) return 8;
  for (const [start, upper, lower] of STYLED_LETTERS) {
    if (cp < start || cp >= start + 52) continue;
    const i = cp - start;
    return i < 26 ? ASCII[33 + i] * upper : ASCII[65 + i - 26] * lower;
  }
  if (cp >= 0x1D7CE && cp <= 0x1D7FF) return 7.6; // styled digits
  const base = char.normalize('NFD').codePointAt(0);
  if (base >= 32 && base < 127) return ASCII[base - 32]; // é, ü, ç
  const block = BLOCKS.find(([first, last]) => cp >= first && cp <= last);
  if (block) return block[2];
  return /\p{Lu}/u.test(char) ? 9.7 : 8;
}

/** Splits one typed line into glyphs with their UTF-16 position and width. Joined emoji are one glyph. */
function toGlyphs(line, offset) {
  const links = [...line.matchAll(/https?:\/\/\S+/g)].map((m) => [m.index, m.index + m[0].length]);
  const glyphs = [];
  let index = 0;
  let joined = false;
  for (const char of line) {
    const start = index;
    index += char.length;
    const last = glyphs[glyphs.length - 1];
    const isSkinTone = /\p{Emoji_Modifier}/u.test(char);
    if (last && (joined || isSkinTone || ZERO_WIDTH.test(char))) {
      last.end = offset + index;
      // "1️⃣" and "✔️": a variation selector turns the character before it into an emoji.
      if (char === '\uFE0F') last.width = EMOJI_WIDTH;
      joined = char === '\u200D';
      continue;
    }
    joined = false;
    const scale = links.some(([a, b]) => start >= a && start < b) ? LINK_SCALE : 1;
    glyphs.push({ char, start: offset + start, end: offset + index, width: charWidth(char) * scale });
  }
  return glyphs;
}

const isSpace = (glyph) => glyph.char === ' ' || glyph.char === '\t' || glyph.char === '\u2003';

/** Can a line break fall between these two glyphs? */
function canBreak(before, after) {
  if (isSpace(after)) return false; // spaces hang at the end of the line
  if (isSpace(before)) return true;
  if (/[-–—]/.test(before.char)) return !/[\d\s]/.test(after.char) && !/[-–—]/.test(after.char);
  if (CJK_CLOSER.test(after.char)) return false;
  return CJK.test(before.char) || CJK.test(after.char);
}

const lineWidth = (glyphs) => {
  let end = glyphs.length;
  while (end && isSpace(glyphs[end - 1])) end--;
  return glyphs.slice(0, end).reduce((sum, g) => sum + g.width, 0);
};

/** Wraps text at `width` px and returns up to `maxLines` displayed lines, each a list of glyphs. */
function wrap(text, width, maxLines) {
  const out = [];
  let offset = 0;
  for (const typed of text.split('\n')) {
    let line = [];
    let used = 0;
    let breakAt = 0; // index in `line` where the next displayed line may start
    // Only the first few hundred characters can matter; don't measure a 3,000-character paragraph.
    for (const glyph of toGlyphs(typed.slice(0, maxLines * 400), offset)) {
      if (line.length && canBreak(line[line.length - 1], glyph)) breakAt = line.length;
      if (line.length && !isSpace(glyph) && used + glyph.width > width) {
        const at = breakAt || line.length; // a word longer than the line breaks anywhere
        out.push({ start: line[0].start, glyphs: line.slice(0, at) });
        if (out.length >= maxLines) return out;
        line = line.slice(at);
        used = line.reduce((sum, g) => sum + g.width, 0);
        breakAt = 0;
      }
      line.push(glyph);
      used += glyph.width;
    }
    out.push({ start: line.length ? line[0].start : offset, glyphs: line });
    if (out.length >= maxLines) return out;
    offset += typed.length + 1;
  }
  return out;
}

/** Invisible characters people (and our own spacing tool) use to keep a line empty. */
const INVISIBLE = /[\s\u200B\u2800\u3164\uFEFF]/;
const isBlank = (line) => line.glyphs.every((g) => INVISIBLE.test(g.char));

/** Drops words from the end of a line until "… more" fits next to it. */
function makeRoomForMarker(glyphs, width) {
  let kept = glyphs;
  while (kept.length > 1 && lineWidth(kept) + MARKER_WIDTH > width) {
    let at = kept.length - 1;
    while (at > 0 && !canBreak(kept[at - 1], kept[at])) at--;
    kept = kept.slice(0, at || kept.length - 1);
  }
  return kept;
}

/**
 * Where the feed cuts a post shown in a column `width` px wide.
 * @param {string} text
 * @param {number} width
 * @returns {{ isCutoff: boolean, cutoffIndex: number, visibleLines: string[] }}
 *   cutoffIndex is a UTF-16 index for text.slice(), or -1 when the whole post shows.
 */
export function findFold(text, width) {
  // LinkedIn drops blank lines around a post.
  const lead = text.match(/^(?:[^\S\n]*\n)*/)[0].length;
  let end = text.length;
  while (end > lead && INVISIBLE.test(text[end - 1])) end--;
  const body = text.slice(lead, end);
  const lines = wrap(body, width, FOLD_LINES + 1);
  if (lines.length <= FOLD_LINES) return { isCutoff: false, cutoffIndex: -1, visibleLines: [] };

  const visible = lines.slice(0, FOLD_LINES);
  // A blank line right before the cut is not shown, so "…more" follows the text above it.
  while (visible.length > 1 && isBlank(visible[visible.length - 1])) visible.pop();
  const last = visible[visible.length - 1];
  last.glyphs = makeRoomForMarker(last.glyphs, width);

  const toText = (line) => (line.glyphs.length ? body.slice(line.start, line.glyphs[line.glyphs.length - 1].end).trimEnd() : '');
  const cut = last.glyphs.length ? last.start + toText(last).length : last.start;
  return { isCutoff: true, cutoffIndex: lead + cut, visibleLines: visible.map(toText) };
}
