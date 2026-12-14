/**
 * Language guard. The readability formula and the AI-phrase list only work for English, so the linter
 * asks this module first and skips them (and says so) for anything else.
 *
 * Deliberately conservative: text counts as English unless another language clearly wins. A wrong
 * "not English" would hide two real checks from an English writer; a missed French post only keeps the old behaviour.
 */
import { toPlainAscii } from './unicode-map.js';

const SCRIPTS = [
  ['Arabic', /\p{Script=Arabic}/u],
  ['Hebrew', /\p{Script=Hebrew}/u],
  ['Cyrillic', /\p{Script=Cyrillic}/u],
  ['Greek', /\p{Script=Greek}/u],
  ['Devanagari', /\p{Script=Devanagari}/u],
  ['Hangul', /\p{Script=Hangul}/u],
  ['Japanese', /\p{Script=Hiragana}|\p{Script=Katakana}/u],
  ['Chinese', /\p{Script=Han}/u]
];

/** Function words that are common in one language and rare in the others. Words shared with English are left out. */
const STOP = {
  French: 'le la les un une des du de au aux et est sont pour dans avec sur pas que qui ne vous nous je mon ma mes ce cette ces mais ou où très plus comme aussi être avons avez fait ont il elle ils elles votre notre leur'.split(' '),
  Spanish: 'el los las una unos unas del y es son para con por que qué no se su sus mi mis pero muy más como también está están hemos tiene tienen lo al yo nuestro'.split(' '),
  German: 'der die das ein eine einen und ist sind für mit von auf nicht ich wir sie ihr mein dein aber sehr mehr wie auch habe haben wird zu im dem den des'.split(' '),
  Portuguese: 'o os as um uma uns umas do da dos das e é são para com por que não se seu sua meu minha mas muito mais como também está estão temos tem no na nos nas ao eu nosso'.split(' '),
  Italian: 'il lo gli le un una uno dei del della delle e è sono per con che non si suo sua mio mia ma molto più come anche abbiamo ha hanno nel nella al io nostro'.split(' ')
};
const EN = 'the and is are was were to of in that it for on with as this be at by from or an have has had not but you your we our my i they their what which will would can about more how when so if just'.split(' ');

const toSet = (a) => new Set(a);
const ENGLISH = toSet(EN);
const OTHERS = Object.entries(STOP).map(([name, list]) => [name, toSet(list)]);

const LINKS_TAGS = /https?:\/\/\S+|www\.\S+|[#@][\p{L}\p{N}_]+/gu;

/**
 * @param {string} text
 * @returns {{ english: boolean, name: string, confident: boolean }}
 *   `english` is true when the English-only checks may run. `name` is the detected language or script.
 */
export function detectLanguage(text = '') {
  const plain = toPlainAscii(String(text)).replace(LINKS_TAGS, ' ');
  const letters = plain.match(/\p{L}/gu) || [];
  if (letters.length < 12) return { english: true, name: 'English', confident: false };

  for (const [name, re] of SCRIPTS) {
    const n = letters.filter((ch) => re.test(ch)).length;
    if (n / letters.length >= 0.3) return { english: false, name, confident: true };
  }

  const words = plain.toLowerCase().match(/\p{L}+(?:['’]\p{L}+)?/gu) || [];
  if (words.length < 6) return { english: true, name: 'English', confident: false };
  // "l'équipe", "d'abord": the part after the apostrophe is the word.
  const tokens = words.map((w) => w.split(/['’]/).pop());
  const rate = (set) => tokens.filter((w) => set.has(w)).length / tokens.length;
  const en = rate(ENGLISH);
  let best = { name: 'English', rate: en };
  for (const [name, set] of OTHERS) {
    const r = rate(set);
    if (r > best.rate) best = { name, rate: r };
  }
  if (best.name !== 'English' && best.rate >= 0.1 && best.rate >= en * 1.5) {
    return { english: false, name: best.name, confident: true };
  }
  return { english: true, name: 'English', confident: en >= 0.1 };
}

/** Scripts written without spaces between words. Splitting these on whitespace counts a whole sentence as one word. */
const NO_SPACE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const segmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;

/**
 * Word count that works across languages. Space-separated text is counted by whitespace (unchanged behaviour);
 * a chunk in Chinese, Japanese, Thai, Lao, Khmer or Burmese is split with the built-in Intl.Segmenter.
 * @param {string} text
 * @returns {number}
 */
export function countWords(text = '') {
  let n = 0;
  for (const token of text.split(/\s+/)) {
    if (!token) continue;
    if (!NO_SPACE_SCRIPT.test(token)) { n++; continue; }
    let k = 0;
    if (segmenter) {
      for (const s of segmenter.segment(token)) if (s.isWordLike) k++;
    } else {
      // No segmenter: count each CJK character as a word (a fair approximation for Chinese and Japanese).
      k = (token.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu) || []).length;
    }
    n += Math.max(1, k);
  }
  return n;
}
