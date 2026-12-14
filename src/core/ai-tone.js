/**
 * Foldhook - AI Tone Detector
 * Flags phrasing that readers (and, reportedly, LinkedIn's feed) associate with generic
 * AI-written posts. Heuristic only: it finds patterns, it does not prove authorship.
 */

import { toPlainAscii } from './unicode-map.js';

/** Phrase patterns. `kind` groups them in the UI. */
export const AI_TONE_PATTERNS = [
  // Stock openers
  { kind: 'opener', label: "In today's fast-paced world", re: /\bin today'?s (?:fast[- ]paced|ever[- ]changing|rapidly evolving|digital) (?:world|landscape|age|era)\b/gi },
  { kind: 'opener', label: 'Thrilled / excited to announce', re: /\b(?:i'?m|we'?re|i am|we are) (?:thrilled|excited|delighted|honou?red|humbled) to (?:announce|share)\b/gi },
  { kind: 'opener', label: 'Let that sink in', re: /\blet that sink in\b/gi },
  { kind: 'opener', label: "Here's the thing", re: /\bhere'?s the thing\b/gi },
  { kind: 'opener', label: 'Buckle up', re: /\bbuckle up\b/gi },
  // Excess LLM vocabulary (Kobak et al., Science Advances 2025; Juzek & Ward, COLING 2025)
  { kind: 'research', label: 'delve', re: /\bdelv(?:e|es|ed|ing)\b/gi },
  { kind: 'research', label: 'underscore(s)', re: /\bunderscor(?:e|es|ed|ing)\b/gi },
  { kind: 'research', label: 'showcasing', re: /\bshowcas(?:e|es|ed|ing)\b/gi },
  { kind: 'research', label: 'meticulous(ly)', re: /\bmeticulous(?:ly)?\b/gi },
  { kind: 'research', label: 'intricate', re: /\bintricat(?:e|ely|ies)\b/gi },
  { kind: 'research', label: 'commendable', re: /\bcommendabl[ey]\b/gi },
  // LinkedIn clichés (editorial list)
  { kind: 'vocabulary', label: 'game-changer', re: /\bgame[- ]chang(?:er|ers|ing)\b/gi },
  { kind: 'vocabulary', label: 'unlock / unleash the power', re: /\b(?:unlock|unleash|harness)(?:es|ed|ing)? the (?:full )?(?:power|potential)\b/gi },
  { kind: 'vocabulary', label: 'navigate the landscape', re: /\bnavigat(?:e|ing) the (?:complex |ever[- ]changing )?(?:landscape|complexities|world)\b/gi },
  { kind: 'vocabulary', label: 'tapestry', re: /\btapestry\b/gi },
  { kind: 'vocabulary', label: 'testament to', re: /\b(?:a |is a )?testament to\b/gi },
  { kind: 'vocabulary', label: 'realm', re: /\bin the realm of\b/gi },
  { kind: 'vocabulary', label: 'embark on a journey', re: /\bembark(?:ed|ing)? on (?:a|this|my|our) (?:journey|adventure)\b/gi },
  { kind: 'vocabulary', label: 'elevate', re: /\belevat(?:e|es|ing) (?:your|our|the)\b/gi },
  { kind: 'vocabulary', label: 'seamless(ly)', re: /\bseamless(?:ly)?\b/gi },
  { kind: 'vocabulary', label: 'cutting-edge', re: /\bcutting[- ]edge\b/gi },
  { kind: 'vocabulary', label: 'revolutionize', re: /\brevolutioni[sz](?:e|es|ed|ing)\b/gi },
  { kind: 'vocabulary', label: 'pivotal', re: /\bpivotal\b/gi },
  { kind: 'vocabulary', label: 'foster', re: /\bfoster(?:s|ed|ing)? (?:a |an )?(?:culture|growth|innovation|collaboration|community)\b/gi },
  { kind: 'vocabulary', label: 'synergy', re: /\bsynerg(?:y|ies|istic)\b/gi },
  { kind: 'vocabulary', label: 'ever-evolving', re: /\bever[- ]evolving\b/gi },
  { kind: 'vocabulary', label: 'deep dive', re: /\bdeep[- ]dive\b/gi },
  // Rhetorical templates
  { kind: 'structure', label: "It's not just X, it's Y", re: /\b(?:it'?s|this is|that'?s) not (?:just|only|merely) (?:about )?[^.!?\n]{2,60}?[,;—–-]\s*(?:it'?s|but)\b/gi },
  { kind: 'structure', label: 'The result? / The best part?', re: /\bthe (?:result|best part|secret|answer|kicker|truth)\?/gi },
  { kind: 'structure', label: 'In conclusion / Ultimately,', re: /(?:^|\n)\s*(?:in conclusion|in summary|ultimately|at the end of the day),/gi },
  { kind: 'structure', label: 'Remember:', re: /(?:^|\n)\s*remember:/gi },
];

/** Plainer replacements shown next to each flagged phrase. */
export const AI_SWAPS = {
  "In today's fast-paced world": 'Delete it. Start with the fact or story itself.',
  'Thrilled / excited to announce': 'Say what happened: "We shipped X." / "I got the job at Y."',
  'Let that sink in': 'Delete it. If the point is strong, it lands without help.',
  "Here's the thing": 'Delete it and state the thing.',
  'Buckle up': 'Delete it.',
  'delve': 'dig into, look at',
  'underscore(s)': 'shows, proves',
  'showcasing': 'showing, sharing',
  'meticulous(ly)': 'careful(ly)',
  'intricate': 'complex, detailed',
  'commendable': 'good, impressive',
  'game-changer': 'say what actually changed, with a number',
  'unlock / unleash the power': 'use, get more from',
  'navigate the landscape': 'deal with, work through',
  'tapestry': 'mix, set',
  'testament to': 'proof of, shows',
  'realm': 'in / for',
  'embark on a journey': 'start, begin',
  'elevate': 'improve',
  'seamless(ly)': 'smooth(ly), easy / easily',
  'cutting-edge': 'new, latest (or name the tech)',
  'revolutionize': 'change, speed up',
  'pivotal': 'key, important',
  'foster': 'build, grow',
  'synergy': 'teamwork, overlap',
  'ever-evolving': 'changing',
  'deep dive': 'close look, breakdown',
  "It's not just X, it's Y": 'Say Y directly.',
  'The result? / The best part?': 'State the result as a plain sentence.',
  'In conclusion / Ultimately,': 'Delete it. End on your last point or your question.',
  'Remember:': 'Delete it and keep the line.'
};

/**
 * Detects AI-sounding phrasing.
 * @param {string} text
 * @returns {{ score: number, level: 'low'|'medium'|'high', hits: Array<{label:string, kind:string, start:number, end:number, match:string}>, emDashes: number, emojiBullets: number }}
 */
export function detectAiTone(text = '') {
  if (!text || !text.trim()) {
    return { score: 0, level: 'low', hits: [], emDashes: 0, emojiBullets: 0 };
  }

  // Match on plain ASCII so bold/italic Unicode doesn't hide phrases, keeping a map
  // from plain offsets back to original UTF-16 offsets for highlighting.
  const { plain, toOriginal } = plainWithMap(text);

  const hits = [];
  for (const p of AI_TONE_PATTERNS) {
    p.re.lastIndex = 0;
    let m;
    while ((m = p.re.exec(plain)) !== null) {
      const lead = m[0].match(/^\s*/)[0].length; // drop leading newline/space from anchored patterns
      const ps = m.index + lead;
      const pe = m.index + m[0].length;
      hits.push({ label: p.label, kind: p.kind, swap: AI_SWAPS[p.label] || '', start: toOriginal(ps), end: toOriginal(pe), match: plain.slice(ps, pe) });
      if (m[0].length === 0) p.re.lastIndex++;
    }
  }
  hits.sort((a, b) => a.start - b.start);

  // Hashtags are not prose: they would dilute the phrase density.
  const words = plain.split(/\s+/).filter((w) => w && !w.startsWith('#')).length || 1;
  const emDashes = (plain.match(/—/g) || []).length;
  const emojiBullets = (plain.match(/^\s*(?!✔)[\p{Extended_Pictographic}]️?\s+/gmu) || []).length;

  // Weighted per 100 words so long posts aren't punished for length alone.
  let raw = hits.length * 18;
  if (emDashes >= 3) raw += Math.min(30, (emDashes / words) * 100 * 12);
  if (emojiBullets >= 4) raw += 12;
  const score = Math.min(100, Math.round(raw * Math.min(1.6, Math.max(0.7, 120 / words))));

  const level = score >= 50 ? 'high' : score >= 20 ? 'medium' : 'low';
  return { score, level, hits, emDashes, emojiBullets };
}

/** Plain-ASCII copy of `text` plus a function mapping plain offsets to original offsets. */
/**
 * Plain-ASCII copy of styled text, plus a map from plain indices back to the original.
 * Lets text checks see "𝗖𝗼𝗺𝗺𝗲𝗻𝘁 YES" as "Comment YES" and still highlight the right span.
 */
export function plainWithMap(text) {
  let plain = '';
  const origin = [];
  let oi = 0;
  for (const ch of text) {
    if (ch !== '\u0332' && ch !== '\u0336') {
      // Curly apostrophes and quotes (phones, Docs) match as straight ones; same length, so offsets hold.
      const p = toPlainAscii(ch).replace(/[\u2018\u2019\u02BC]/g, "'").replace(/[\u201C\u201D]/g, '"');
      for (let u = 0; u < p.length; u++) origin.push(oi);
      plain += p;
    }
    oi += ch.length;
  }
  origin.push(text.length);
  return { plain, toOriginal: (i) => origin[Math.min(i, origin.length - 1)] };
}
