/**
 * Hashtag ranking: which tags to keep when a post has too many.
 *
 * LinkedIn dropped hashtag following in late 2024, so a tag's popularity no longer brings in
 * followers of that tag. What a tag still does is label the topic. So the ranking is about fit:
 * a tag whose word appears in the post names its topic; one that never comes up does not.
 * Pure follow/like bait (#followme, #viral) labels nothing. All of this is measured on the text,
 * not looked up anywhere.
 *
 * Multi-word tags in lowercase are read letter-salad by screen readers; when the post spells the
 * words out ("product management"), the CamelCase form is suggested (#ProductManagement).
 */
import { toPlainAscii } from './unicode-map.js';

// Not a tag when it sits inside a URL ("/post#results" is a page fragment).
export const HASHTAG_RE = /(?<!(?:https?:\/\/|www\.)\S*)#[^\s#@.,!?;:()[\]{}]+/g;
export const HASHTAG_KEEP = 3;

/** Tags that only ask for reach and say nothing about the topic. */
const BAIT = new Set([
  'follow', 'followme', 'followforfollow', 'follow4follow', 'f4f', 'like', 'likes', 'like4like', 'likeforlike', 'l4l',
  'viral', 'goviral', 'trending', 'trend', 'fyp', 'foryou', 'foryoupage', 'explore', 'explorepage', 'instagood',
  'photooftheday', 'picoftheday', 'repost', 'share', 'comment', 'engagement', 'boost'
]);

const WORD_RE = /[\p{L}\p{N}]+/gu;

/** "ProductManagement" → ["product", "management"]; "saas" → ["saas"]. */
function tagWords(name) {
  const parts = name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(/[\s_-]+/);
  return parts.map((p) => p.toLowerCase()).filter(Boolean);
}

/** Same word, or a plural / longer form of it ("startup" ↔ "startups", "onboard" ↔ "onboarding"). */
function sameWord(word, tag) {
  if (word === tag) return true;
  if (word === tag + 's' || word === tag + 'es' || tag === word + 's' || tag === word + 'es') return true;
  return tag.length >= 5 && word.startsWith(tag) && word.length - tag.length <= 4;
}

/**
 * Ranks every hashtag in the post, best first.
 * Each entry: { tag, start, end, inline, mentions, bait, duplicate, keep, reason, suggestion }.
 * `inline` tags sit inside a sentence ("we shipped #ux fixes"); a fix turns them into plain words
 * instead of deleting them, so the sentence still reads.
 */
export function rankHashtags(text = '', keep = HASHTAG_KEEP) {
  const tags = [];
  for (const m of text.matchAll(HASHTAG_RE)) {
    const start = m.index;
    const end = start + m[0].length;
    const lineEnd = text.indexOf('\n', end) === -1 ? text.length : text.indexOf('\n', end);
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    // The tags that end a line form a tag block when they stand alone, follow a finished sentence
    // ("next? #a"), or are two or more in a row ("comments #a #b"). Any other tag ("for #design.",
    // "built for #founders") is part of a sentence.
    const line = text.slice(lineStart, lineEnd);
    const block = line.match(/(?<!\S)(?:#[^\s#@.,!?;:()[\]{}]+[ \t]*)+$/);
    const blockStart = block ? lineStart + block.index : Infinity;
    const lead = block ? line.slice(0, block.index).trimEnd() : '';
    const blockCount = block ? (block[0].match(HASHTAG_RE) || []).length : 0;
    const isBlock = start >= blockStart && (lead === '' || !/[\p{L}\p{N},]$/u.test(lead) || blockCount >= 2);
    tags.push({ tag: m[0], start, end, inline: !isBlock, order: tags.length });
  }
  if (!tags.length) return [];

  // The words of the post, without its hashtag lines. Inline tags count as the word they spell.
  let body = '';
  let last = 0;
  for (const t of tags) {
    body += text.slice(last, t.start) + (t.inline ? ' ' + t.tag.slice(1) + ' ' : ' ');
    last = t.end;
  }
  body += text.slice(last);
  const words = (toPlainAscii(body).toLowerCase().match(WORD_RE) || []);

  const seen = new Set();
  const ranked = tags.map((t) => {
    const name = toPlainAscii(t.tag.slice(1));
    const lower = name.toLowerCase();
    const parts = tagWords(name);
    let mentions = 0;
    let suggestion = '';

    if (parts.length > 1) {
      // CamelCase tag: look for the words in a row.
      for (let i = 0; i + parts.length <= words.length; i++) {
        if (parts.every((p, k) => (k === parts.length - 1 ? sameWord(words[i + k], p) : words[i + k] === p))) mentions++;
      }
      // "#DevOps" is also named by the one-word spelling "DevOps" / "devops".
      for (const w of words) if (sameWord(w, lower)) mentions++;
    } else {
      for (let i = 0; i < words.length; i++) {
        if (sameWord(words[i], lower)) { mentions++; continue; }
        // A lowercase tag that glues words together: "product management" → #productmanagement.
        for (const n of [2, 3]) {
          if (i + n > words.length) break;
          const run = words.slice(i, i + n);
          if (run.join('') === lower || run.join('') + 's' === lower) {
            mentions++;
            if (!/[a-z\d][A-Z]/.test(name)) suggestion = '#' + run.map((w) => w[0].toUpperCase() + w.slice(1)).join('');
            break;
          }
        }
      }
    }

    const duplicate = seen.has(lower);
    seen.add(lower);
    const bait = BAIT.has(lower);
    let reason;
    if (duplicate) reason = 'Already used above';
    else if (bait) reason = 'Asks for reach, says nothing about your topic';
    else if (mentions > 1) reason = `Your post mentions it ${mentions} times`;
    else if (mentions === 1) reason = 'Your post mentions it';
    else reason = 'Not mentioned in your post';
    return { ...t, mentions, bait, duplicate, reason, suggestion };
  });

  // Duplicates, then bait, sink to the bottom; then more mentions first; ties keep your order.
  const tier = (r) => (r.duplicate ? 2 : r.bait ? 1 : 0);
  ranked.sort((a, b) => tier(a) - tier(b) || Math.min(b.mentions, 3) - Math.min(a.mentions, 3) || a.order - b.order);
  return ranked.map((r, i) => {
    const { order, ...rest } = r;
    return { ...rest, keep: i < keep && !r.duplicate && !r.bait };
  });
}

/**
 * Keeps the top `keep` hashtags. The rest go: a tag on a hashtag line is deleted, a tag inside a
 * sentence loses only its "#", so no words disappear.
 */
export function trimHashtags(text = '', keep = HASHTAG_KEEP) {
  const ranked = rankHashtags(text, keep);
  const drop = ranked.filter((r) => !r.keep).sort((a, b) => b.start - a.start);
  let out = text;
  for (const r of drop) {
    if (r.inline) {
      out = out.slice(0, r.start) + out.slice(r.start + 1, r.end) + out.slice(r.end);
    } else {
      let s = r.start;
      while (s > 0 && (out[s - 1] === ' ' || out[s - 1] === '\t')) s--;
      out = out.slice(0, s) + out.slice(r.end);
    }
  }
  return out
    .replace(/^[ \t]+(?=#)/gm, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}
