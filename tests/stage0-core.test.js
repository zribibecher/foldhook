import { describe, it, expect } from 'vitest';
import {
  analyzePostV2, applyFix, applyStyle, autoImprove, detectAiTone, findPlaceholders,
  organizePostStructure, rankHashtags, renumberNumberedList, toggleBullets, trimHashtags
} from '../src/core/index.js';

const BODY = 'I spent three years building tools that nobody needed before I learned how to ask customers what they wanted.\n\nThen everything changed when I started talking to them each week and writing it all down.\n\nWe shipped less and sold more of it in half the time that it had taken us before.\n\n';
const check = (text, id) => analyzePostV2(text).checks.find((c) => c.id === id);

describe('Stage 0 core fixes', () => {
  it('sweep 1: bullets keep numbers like 3.5%', () => {
    expect(toggleBullets('3.5% growth\n12 customers', 'bullet')).toBe('• 3.5% growth\n• 12 customers');
    expect(toggleBullets('1. one\n2. two', 'bullet')).toBe('• one\n• two');
    expect(organizePostStructure('Results:\n3.5% growth\n12 customers')).toContain('• 3.5% growth');
  });

  it('sweep 4: years and countdowns are not renumbered', () => {
    expect(renumberNumberedList('2026. was a year')).toBe('2026. was a year');
    expect(renumberNumberedList('10. Ten\n9. Nine\n8. Eight')).toBe('10. Ten\n9. Nine\n8. Eight');
    expect(renumberNumberedList('3. c\n2. b\n1. a')).toBe('3. c\n2. b\n1. a');
    expect(renumberNumberedList('1. a\n2. b\n4. d')).toBe('1. a\n2. b\n3. d');
  });

  it('sweep 5: auto-format does not split after Dr.', () => {
    const out = autoImprove('Dr. Smith told me something about my work that I never forgot afterwards. It changed everything.');
    expect(out.split('\n')[0]).toBe('Dr. Smith told me something about my work that I never forgot afterwards.');
  });

  it('sweep 6: URL fragments are not hashtags', () => {
    const t = 'See https://x.com/post#results for more\n\n#a #b';
    expect(rankHashtags(t).map((r) => r.tag)).toEqual(['#a', '#b']);
    expect(analyzePostV2(t + ' #c #d').metrics.hashtags).toBe(4);
    expect(trimHashtags('Read https://x.com/post#results now #a #b #c #d')).toBe('Read https://x.com/post#results now #a #b #c');
  });

  it('sweep 8: dash fix leaves an attribution line alone', () => {
    expect(applyFix('dashes-to-commas', 'Great quote.\n— Steve Jobs')).toBe('Great quote.\n— Steve Jobs');
    expect(applyFix('dashes-to-commas', 'It works — mostly.')).toBe('It works, mostly.');
  });

  it('sweep 11: closing question with emoji, quote or Arabic mark', () => {
    for (const end of ['What would you cut first? 👇', 'What would you cut first?"', 'ما هي أول خطوة ستحذفها من عملك؟']) {
      expect(check(BODY + end, 'closing-question').status).toBe('pass');
    }
    expect(check(BODY + 'What would you cut first #a #b', 'closing-question').status).toBe('warn');
  });

  it('sweep 12: curly apostrophes do not hide AI phrases', () => {
    const curly = detectAiTone('I’m excited to share that we are done.');
    const straight = detectAiTone("I'm excited to share that we are done.");
    expect(curly.hits.length).toBe(1);
    expect(curly.hits[0].start).toBe(straight.hits[0].start);
    expect(curly.hits[0].end).toBe(straight.hits[0].end);
  });

  it('audit 7: the editor ✔ bullet is not an emoji', () => {
    const r = analyzePostV2(BODY + '✔ one\n✔ two\n✔ three\n✔ four\n✔ five\n✔ six\n');
    expect(r.metrics.emojis).toBe(0);
    expect(detectAiTone('✔ a\n✔ b\n✔ c\n✔ d').emojiBullets).toBe(0);
    expect(analyzePostV2(BODY + '🚀 a 🚀 b').metrics.emojis).toBe(2);
  });

  it('audit 9: [HIRING] and [sic] are not placeholders', () => {
    expect(check('[HIRING] ' + BODY, 'placeholders')).toBeUndefined();
    expect(check(BODY + 'He wrote “teh” [sic] there.', 'placeholders')).toBeUndefined();
    expect(findPlaceholders('Hi [name], meet [Your result] and [YOUR NAME] [HIRING] [sic]').map((p) => p.text)).toEqual(['[name]', '[Your result]', '[YOUR NAME]']);
  });

  it('audit 12: hashtags do not dilute AI-phrase density', () => {
    const base = "I'm excited to share this. We shipped it.";
    const tagged = base + ' #a #b #c #d #e #f #g #h #i #j';
    expect(detectAiTone(tagged).score).toBe(detectAiTone(base).score);
  });

  it('audit 13: #DevOps is found when the word is used', () => {
    const r = rankHashtags('We love DevOps. DevOps is great. Our DevOps team does DevOps daily.\n\n#DevOps');
    expect(r[0].mentions).toBe(4);
    expect(r[0].reason).toBe('Your post mentions it 4 times');
    expect(rankHashtags('Nothing relevant here.\n\n#DevOps')[0].reason).toBe('Not mentioned in your post');
  });

  it('audit 11: a bold hook alone passes the styled-text check', () => {
    const hook = applyStyle('I spent three years building tools nobody needed', 'sansBold');
    expect(check(hook + '\n\n' + BODY, 'unicode-density').status).toBe('pass');
    const allBold = applyStyle(BODY, 'sansBold');
    expect(check('Plain hook line here\n\n' + allBold, 'unicode-density').status).toBe('fail');
  });
});
