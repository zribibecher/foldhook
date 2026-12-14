/**
 * Foldhook - Readability
 * Flesch Reading Ease and Flesch-Kincaid grade with a syllable heuristic (English).
 */

import { toPlainAscii } from './unicode-map.js';

/**
 * @param {string} text
 * @returns {{ words: number, sentences: number, avgSentenceWords: number, longestSentenceWords: number, ease: number, grade: number, label: string }}
 */
export function analyzeReadability(text = '') {
  const plain = toPlainAscii(text || '')
    .replace(/https?:\/\/\S+|www\.\S+/g, ' ')
    .replace(/[#@]\S+/g, ' ');
  const wordList = plain.match(/[A-Za-z][A-Za-z'-]*/g) || [];
  const words = wordList.length;
  if (words === 0) {
    return { words: 0, sentences: 0, avgSentenceWords: 0, longestSentenceWords: 0, ease: 100, grade: 0, label: '—' };
  }

  // Line breaks end sentences too: LinkedIn posts often skip the period on short lines.
  const sentenceList = plain
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => (s.match(/[A-Za-z][A-Za-z'-]*/g) || []).length)
    .filter((n) => n > 0);
  const sentences = Math.max(1, sentenceList.length);
  const syllables = wordList.reduce((sum, w) => sum + countSyllables(w), 0);

  const wps = words / sentences;
  const spw = syllables / words;
  const ease = clamp(Math.round(206.835 - 1.015 * wps - 84.6 * spw), 0, 100);
  const grade = clamp(Math.round((0.39 * wps + 11.8 * spw - 15.59) * 10) / 10, 0, 18);

  return {
    words,
    sentences,
    avgSentenceWords: Math.round(wps * 10) / 10,
    longestSentenceWords: Math.max(...sentenceList, 0),
    ease,
    grade,
    label: ease >= 70 ? 'Easy' : ease >= 50 ? 'Moderate' : ease >= 30 ? 'Hard' : 'Very hard'
  };
}

/** Rough English syllable count, good enough for a reading-level estimate. */
export function countSyllables(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}
