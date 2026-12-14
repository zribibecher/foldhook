/**
 * Foldhook - Screen Reader Preview
 * Approximates how assistive tech announces styled Unicode. Real output varies by screen
 * reader, voice and verbosity settings; many read each styled letter by its Unicode name,
 * some skip the characters entirely. This shows the worst common case.
 */

import { countWords } from './lang.js';

const FAMILIES = [
  { name: 'mathematical sans-serif bold', upper: 0x1D5D4, lower: 0x1D5EE, digit: 0x1D7EC },
  { name: 'mathematical bold', upper: 0x1D400, lower: 0x1D41A, digit: 0x1D7CE },
  { name: 'mathematical sans-serif italic', upper: 0x1D608, lower: 0x1D622 },
  { name: 'mathematical italic', upper: 0x1D434, lower: 0x1D44E },
  { name: 'mathematical sans-serif bold italic', upper: 0x1D63C, lower: 0x1D656 },
  { name: 'mathematical bold italic', upper: 0x1D468, lower: 0x1D482 },
  { name: 'mathematical monospace', upper: 0x1D670, lower: 0x1D68A, digit: 0x1D7F6 },
  { name: 'mathematical script', upper: 0x1D49C, lower: 0x1D4B6 },
];

const DIGIT_NAMES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

/** Unicode name of one styled code point, or null if it isn't a styled letter/digit. */
export function styledCharName(char) {
  const cp = char.codePointAt(0);
  if (cp === 0x210E) return 'planck constant';
  for (const f of FAMILIES) {
    if (cp >= f.upper && cp < f.upper + 26) return `${f.name} capital ${String.fromCharCode(65 + cp - f.upper).toLowerCase()}`;
    if (cp >= f.lower && cp < f.lower + 26) return `${f.name} small ${String.fromCharCode(97 + cp - f.lower)}`;
    if (f.digit && cp >= f.digit && cp < f.digit + 10) return `${f.name} digit ${DIGIT_NAMES[cp - f.digit]}`;
  }
  return null;
}

/**
 * Splits text into segments for the preview. Styled runs carry the announced text.
 * @param {string} text
 * @returns {{ segments: Array<{text:string, styled:boolean, spoken:string}>, styledChars:number, spokenWords:number, plainWords:number }}
 */
export function toScreenReaderSegments(text = '') {
  const segments = [];
  let styledChars = 0;
  let buf = '';
  let bufStyled = false;
  let spoken = [];

  const flush = () => {
    if (!buf) return;
    segments.push({ text: buf, styled: bufStyled, spoken: bufStyled ? spoken.join(', ') : buf });
    buf = '';
    spoken = [];
  };

  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    const mark = next === '̲' ? 'combining low line' : next === '̶' ? 'combining long stroke overlay' : null;
    const name = styledCharName(ch);
    const isStyled = name !== null || mark !== null;
    if (isStyled !== bufStyled) {
      flush();
      bufStyled = isStyled;
    }
    buf += ch;
    if (isStyled) {
      // Combining marks are announced right after the base character they decorate.
      spoken.push(name ?? ch);
      if (mark) {
        spoken.push(mark);
        buf += next;
        i++;
      }
      styledChars++;
    }
  }
  flush();

  const count = (s) => countWords(s);
  return {
    segments,
    styledChars,
    spokenWords: segments.reduce((n, s) => n + count(s.spoken), 0),
    plainWords: count(text)
  };
}
