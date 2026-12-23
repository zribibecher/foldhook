import { describe, it, expect } from 'vitest';
import { findFold, analyzePost, MOBILE_TEXT_WIDTH as PHONE, DESKTOP_TEXT_WIDTH as DESKTOP } from '../src/core/index.js';

const PROSE = 'I spent three years building a product that nobody wanted to buy and it taught me more about listening to customers than any book ever could because every single call ended the same way with a polite no and a promise to think about it again next quarter which never came. '.repeat(2);
const shown = (text, width) => findFold(text, width).visibleLines;

describe('feed fold: 3 lines as displayed', () => {
  for (const [name, width] of [['phone', PHONE], ['desktop', DESKTOP]]) {
    it(`${name}: short lines are cut after the third`, () => {
      expect(shown('One\nTwo\nThree\nFour\nFive\nSix', width)).toEqual(['One', 'Two', 'Three']);
      expect(findFold('One\nTwo\nThree', width).isCutoff).toBe(false);
    });
    it(`${name}: blank lines count`, () => {
      expect(shown('One\n\nTwo\n\nThree', width)).toEqual(['One', '', 'Two']);
      expect(shown('One\nTwo\n\nThree', width)).toEqual(['One', 'Two']);
    });
    it(`${name}: cutoffIndex splits the text without losing any of it`, () => {
      for (const text of [PROSE, 'One\r\n\r\nTwo\r\n\r\nThree', '\n\nOne\nTwo\nThree\nFour', '🚀 '.repeat(200), 'x'.repeat(900), `See https://example.com/${'a/'.repeat(300)}`, '春'.repeat(300)]) {
        const { cutoffIndex, isCutoff } = findFold(text, width);
        expect(isCutoff).toBe(true);
        expect(cutoffIndex).toBeGreaterThan(0);
        expect(cutoffIndex).toBeLessThan(text.length);
        expect(text.slice(0, cutoffIndex).isWellFormed()).toBe(true);
      }
    });
    it(`${name}: empty and blank text is not cut`, () => {
      for (const text of ['', '\n\n\n\n\n', 'One\n\n\n\n\n']) expect(findFold(text, width)).toEqual({ isCutoff: false, cutoffIndex: -1, visibleLines: [] });
    });
  }

  it('a long line wraps, so it uses more lines on a phone than on desktop', () => {
    const text = 'This opening line is long enough to wrap on a phone but not on a desktop\nSecond\nThird';
    expect(findFold(text, PHONE).isCutoff).toBe(true);
    expect(findFold(text, DESKTOP).isCutoff).toBe(false);
  });

  it('plain prose falls near the published ranges (141-160 phone, 224-235 desktop)', () => {
    const phone = analyzePost(PROSE).cutoff.mobile.visibleSnippet.length;
    const desktop = analyzePost(PROSE).cutoff.desktop.visibleSnippet.length;
    expect(phone).toBeGreaterThanOrEqual(135);
    expect(phone).toBeLessThanOrEqual(168);
    expect(desktop).toBeGreaterThanOrEqual(218);
    expect(desktop).toBeLessThanOrEqual(241);
  });

  it('treats an invisible spacer line like a blank line', () => {
    expect(findFold('One\nTwo\n\u200B\nThree', PHONE).visibleLines).toEqual(['One', 'Two']);
    expect(findFold('One\nTwo\nThree\n\u200B', PHONE).isCutoff).toBe(false);
  });
});
