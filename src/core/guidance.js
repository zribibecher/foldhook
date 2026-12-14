/**
 * Foldhook - Fix guidance
 * Turns a linter check into something a writer can act on without reading a paragraph:
 *  action   – one imperative line: what to change
 *  steps    – 2–3 short "how" steps
 *  meter    – where the post sits against the target (for numeric checks)
 *  preview  – the exact text, split into segments, with the problem part marked
 *  quickFix – a safe one-click change the studio can apply (undoable)
 * Pattern follows writing assistants (one action per card, problem text highlighted,
 * explanation on demand) and NN/g's "precise, constructive, low interaction cost" advice.
 */

import { toPlainAscii } from './unicode-map.js';
import { trimHashtags } from './hashtags.js';
import { NOT_SENTENCE_END } from './organizer.js';

const plural = (n, word, many = word + 's') => `${n} ${n === 1 ? word : many}`;
const fmt = (n) => n.toLocaleString('en-US');

/**
 * Adds action, steps, meter, preview and quickFix to a check, in place.
 * @param {any} c the check
 * @param {any} x context numbers computed by the linter
 */
export function guideCheck(c, x) {
  const pass = c.status === 'pass';
  const g = GUIDES[c.id];
  if (!g) return c;
  Object.assign(c, { steps: [], ...g(x, pass, c) });
  if (pass) {
    c.steps = [];
    delete c.quickFix;
    delete c.preview;
  }
  return c;
}

const GUIDES = {
  'hook-length': (x) => {
    const words = x.firstLine.split(/(\s+)/);
    let count = 0;
    let keep = '';
    let rest = '';
    for (const w of words) {
      if (w.trim()) count++;
      if (count <= 12) keep += w;
      else rest += w;
    }
    return {
      action: x.hookCut ? 'Cut your first line to 12 words (fixing the cut-off hook fixes this too)' : 'Cut your first line to 12 words or fewer',
      steps: ['Keep the one claim, number or surprise that makes people stop.', 'Move the setup to line 2.'],
      meter: { value: x.hookWords, target: 12, unit: 'words', mode: 'max' },
      preview: rest.trim() ? { segments: [{ text: keep }, { text: rest, mark: 'cut' }], legend: ['First 12 words', 'Past 12 words'] } : undefined
    };
  },

  'hook-fold': (x) => ({
    action: 'Make your first line fit before “…see more”',
    steps: ['Put the payoff first: the result, number or surprise.', `Trim about ${plural(Math.max(1, x.firstLen - x.foldChars), 'character')} from line 1.`, 'Move the backstory to line 2.'],
    meter: { value: x.firstLen, target: x.foldChars, unit: 'characters', mode: 'max' },
    preview: x.hookCut
      ? { segments: [{ text: x.foldVisible }, { text: x.firstLine.slice(x.foldVisible.length), mark: 'cut' }], legend: ['Seen on phones', 'Hidden behind “…see more”'] }
      : undefined
  }),

  'hook-space': () => ({
    action: 'Add a blank line after your first line',
    steps: ['Put the cursor at the end of line 1.', 'Press Enter once more.'],
    quickFix: { id: 'add-hook-gap', label: 'Add the blank line' }
  }),

  paragraphs: (x) => ({
    action: `Split ${x.dense === 1 ? 'the long paragraph' : `${x.dense} long paragraphs`} into 1–2 sentence chunks`,
    steps: ['Press Enter after every sentence or two.', 'On a phone, keep each paragraph to about 3 lines.'],
    quickFix: { id: 'split-paragraphs', label: x.dense === 1 ? 'Split it for me' : 'Split them for me' }
  }),

  grade: (x) => ({
    action: 'Use shorter sentences and everyday words',
    steps: [
      x.avgSentenceWords > 14 ? `Your sentences average ${x.avgSentenceWords} words. Split at “and”, “but” or “which” to get under 14.` : 'Split any sentence that runs over two lines on a phone.',
      x.complexWords.length ? 'Swap the long words below for short ones.' : 'Swap long words for the word you would say out loud.'
    ],
    meter: { value: x.grade, target: 9, unit: 'grade', mode: 'max' }
  }),

  'long-sentence': (x) => ({
    action: 'Split your longest sentence in two',
    steps: ['Find the “and”, “but” or “which” in the middle.', 'End the sentence there and start a new one.'],
    meter: { value: x.longestSentenceWords, target: 30, unit: 'words', mode: 'max' },
    preview: x.longest ? { segments: [{ text: x.longest, mark: 'warn' }], legend: [null, 'Longest sentence'] } : undefined
  }),

  'ai-tone': (x) => x.aiHits === 0 ? ({
    // No stock phrases: the signal comes from punctuation (em dashes, emoji bullets).
    action: x.emDashes >= 3 && x.emojiBullets >= 4 ? 'Cut the em dashes and emoji bullets' : x.emDashes >= 3 ? 'Swap most em dashes (—) for commas or periods' : 'Swap emoji bullets for “-” or numbers',
    steps: [
      ...(x.emDashes >= 3 ? ['Keep two em dashes at most. A comma or period usually reads better.'] : []),
      ...(x.emojiBullets >= 4 ? ['Use “-” or numbers instead of emoji at the start of lines.'] : [])
    ],
    quickFix: x.emDashes ? { id: 'dashes-to-commas', label: 'Replace dashes with commas' } : undefined
  }) : ({
    action: `Rewrite ${x.aiHits === 1 ? 'the AI-sounding phrase' : `${x.aiHits} AI-sounding phrases`} in your own words`,
    steps: ['Click a phrase to find it in your post.', 'Replace it with what you actually did, saw or learned, or delete it.']
  }),

  'em-dash': (x) => ({
    action: 'Swap most em dashes (—) for commas or periods',
    steps: ['Keep two at most.', 'Where a dash joins two thoughts, a period usually reads better.'],
    meter: { value: x.emDashes, target: 2, unit: 'em dashes', mode: 'max' },
    quickFix: { id: 'dashes-to-commas', label: 'Replace with commas' }
  }),

  'comment-bait': () => ({
    action: 'Delete the bait and ask a real question instead',
    steps: ['Click the phrase to find it, then delete it.', 'End with a question people can answer from experience, like “What would you cut first?”']
  }),

  'closing-question': (x) => ({
    action: x.endsWithQuestion ? 'Make your closing question one people can answer' : 'End with a specific question',
    steps: ['Ask something only experience can answer.', 'Use 4 or more words. Avoid yes/no and “Thoughts?”.', 'Example: “What is the first step you would cut?”']
  }),

  saveable: () => ({
    action: 'Add something worth saving',
    steps: ['Turn your main point into 3 or more numbered steps.', 'Or add a short “mistakes to avoid” list or a checklist.']
  }),

  length: (x) => ({
    action: x.over
      ? `Cut ${fmt(x.liLength - x.maxChars)} characters to fit LinkedIn’s limit`
      : x.visible < x.min ? `Add about ${fmt(x.min - x.visible)} characters` : `Trim about ${fmt(x.visible - x.max)} characters`,
    steps: x.visible < x.min && !x.over
      ? ['Add a concrete example or a number.', 'Say what you would do differently next time.', 'Add one line on who this helps.']
      : ['Cut any sentence that repeats a point.', 'Cut setup that the reader doesn’t need.'],
    meter: { value: x.visible, min: x.min, max: x.max, unit: 'characters', mode: 'range' }
  }),

  links: () => ({
    action: 'Take the link out of the post',
    steps: ['Click the link to find it, then delete it.', 'Post it as the first comment instead, or drop it.']
  }),

  hashtags: (x) => ({
    action: x.brokenTags ? 'Retype your hashtags in plain text' : 'Keep 3 hashtags at most',
    steps: x.brokenTags
      ? ['Styled hashtags don’t work as hashtags.', 'Type them again without bold or italic.']
      : x.tagsOnTopic >= 3
        ? ['Ranked by how often your post mentions each one.', 'Keep the top 3, delete the rest.']
        : x.tagsOnTopic > 0
          ? [`Only ${x.tagsOnTopic} of them name${x.tagsOnTopic === 1 ? 's' : ''} a word from your post. Keep ${x.tagsOnTopic === 1 ? 'it' : 'both'}.`, 'Add others only if they fit your topic, or leave them out.']
          : ['None of them name a word from your post.', 'Keep the 1–3 closest to your topic, or none.'],
    meter: x.brokenTags ? undefined : { value: x.tagCount, target: 3, unit: 'hashtags', mode: 'max' },
    quickFix: x.brokenTags ? { id: 'plain-hashtags', label: 'Make them plain' } : { id: 'trim-hashtags', label: x.tagsOnTopic ? 'Keep the top 3' : 'Keep the first 3' }
  }),

  'unicode-density': (x) => ({
    action: 'Style only a key phrase, not whole sentences',
    steps: ['Keep bold on your hook or one key phrase.', 'Make everything else plain text.'],
    meter: { value: x.density, target: 15, unit: '% styled', mode: 'max' },
    quickFix: { id: 'unstyle-body', label: 'Keep styling on line 1 only' }
  }),

  emoji: (x) => ({
    action: `Remove about ${plural(Math.max(1, x.emojis - 5), 'emoji', 'emoji')}`,
    steps: ['Keep only emoji that add meaning.', 'Swap emoji bullets for “-” or numbers.'],
    meter: { value: x.emojis, target: 5, unit: 'emoji', mode: 'max' }
  }),

  repetition: (x, pass, c) => ({
    action: c.ranges.length ? 'Delete the repeated sentences' : 'Say each point once',
    steps: c.ranges.length
      ? ['Each highlighted sentence already appears earlier in the post.', 'Delete the repeats, or rewrite them to add something new.']
      : ['The post uses the same few words over and over.', 'Cut the repeats and say what you mean once, in plain words.']
  }),

  placeholders: () => ({
    action: 'Fill in every [bracket] with your own words',
    steps: ['Press Tab in the editor to jump to the next [bracket].', 'Type over it.'],
    quickFix: { id: 'next-placeholder', label: 'Go to the next one' }
  })
};

// ── One-click fixes ─────────────────────────────────────────────────────

/** Fix ids that change the text (the studio handles the others, like opening the hooks list). */
export const TEXT_FIXES = ['add-hook-gap', 'split-paragraphs', 'trim-hashtags', 'plain-hashtags', 'dashes-to-commas', 'unstyle-body'];

/**
 * Applies a one-click fix and returns the new text. Never rewrites words, only layout,
 * punctuation and styling. Returns the input unchanged when there is nothing to do.
 * @param {string} id
 * @param {string} text
 */
export function applyFix(id, text) {
  switch (id) {
    case 'add-hook-gap': {
      const m = text.match(/^\s*[^\n]*\n/);
      if (!m) return text;
      return text.slice(0, m[0].length) + '\n' + text.slice(m[0].length).replace(/^\n+/, '');
    }
    case 'split-paragraphs':
      return text
        .split('\n')
        .map((line) => {
          const body = line.trim();
          const sentences = body.split(new RegExp(String.raw`(?<=[.!?]["'”’)\]]*)${NOT_SENTENCE_END}\s+(?=[A-Z0-9"“])`));
          if (sentences.length <= 3 && Array.from(body).length <= 280) return line;
          const chunks = [];
          let cur = [];
          for (const s of sentences) {
            cur.push(s);
            if (cur.length >= 2 || cur.join(' ').length >= 140) {
              chunks.push(cur.join(' '));
              cur = [];
            }
          }
          if (cur.length) chunks.push(cur.join(' '));
          return chunks.join('\n\n');
        })
        .join('\n');
    case 'trim-hashtags':
      return trimHashtags(text);
    case 'plain-hashtags':
      return text.replace(/#[^\s#]+/g, (t) => toPlainAscii(t));
    case 'dashes-to-commas':
      // Only a dash inside a line with words on both sides; "quote.\n— Steve Jobs" is an attribution and stays.
      return text.replace(/(?<=\S)(?<!\d)[ \t]*—[ \t]*(?=\S)(?!\d)/g, (m, off, s) => (/[.!?]/.test(s[off - 1]) ? ' ' : ', '));
    case 'unstyle-body': {
      const i = text.search(/\S/);
      if (i === -1) return text;
      const end = text.indexOf('\n', i);
      return end === -1 ? text : text.slice(0, end) + toPlainAscii(text.slice(end));
    }
    default:
      return text;
  }
}
