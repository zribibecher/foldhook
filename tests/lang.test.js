import { describe, it, expect } from 'vitest';
import { analyzePostV2, detectLanguage, countWords } from '../src/core/index.js';

const EN = 'I shipped a small tool last week and learned three things about writing for LinkedIn. First, the hook decides everything. Second, short paragraphs get read. What would you add to this list?';
const FR = "Cette semaine, nous avons lancé un petit outil pour les équipes qui écrivent sur LinkedIn. Il est gratuit et il fonctionne dans votre navigateur. Qu'est-ce que vous en pensez ?";
const AR = 'أطلقت هذا الأسبوع أداة صغيرة تساعد الناس على كتابة منشورات أفضل على لينكد إن. هل جربتم أدوات مشابهة من قبل؟';

describe('language guard', () => {
  it('detects English, French and Arabic', () => {
    expect(detectLanguage(EN).english).toBe(true);
    expect(detectLanguage(FR)).toMatchObject({ english: false, name: 'French' });
    expect(detectLanguage(AR)).toMatchObject({ english: false, name: 'Arabic' });
  });
  it('leaves short or unclear text as English', () => {
    expect(detectLanguage('Hello').english).toBe(true);
    expect(detectLanguage('').english).toBe(true);
  });
  it('ignores hashtags, links and styled letters when detecting', () => {
    expect(detectLanguage(EN + ' #marketingdigital https://exemple.fr/le-post').english).toBe(true);
  });
  it('skips reading grade and AI-phrase checks for non-English posts and says so', () => {
    for (const t of [FR, AR]) {
      const a = analyzePostV2(t);
      const ids = a.checks.map((c) => c.id);
      expect(ids).not.toContain('grade');
      expect(ids).not.toContain('ai-tone');
      expect(a.language.english).toBe(false);
      expect(a.language.skipped.length).toBe(2);
      expect(a.readability.label).toBe('—');
    }
  });
  it('keeps both checks for English posts', () => {
    const a = analyzePostV2(EN);
    const ids = a.checks.map((c) => c.id);
    expect(ids).toContain('grade');
    expect(ids).toContain('ai-tone');
    expect(a.language.skipped).toEqual([]);
  });
});

describe('countWords', () => {
  it('counts space-separated text by whitespace, as before', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('  Hello world, this is a test #LinkedIn 🚀 ')).toBe(8);
    expect(countWords('Bonjour à tous, voici mon post')).toBe(6);
    expect(countWords('مرحبا بكم في منشوري الجديد')).toBe(5);
  });

  it('splits Chinese, Japanese and Thai into words instead of one long token', () => {
    expect(countWords('我今天学到了一个很重要的教训')).toBeGreaterThan(4);
    expect(countWords('今日はとても大切なことを学びました')).toBeGreaterThan(4);
    expect(countWords('วันนี้ฉันได้เรียนรู้บทเรียนที่สำคัญมาก')).toBeGreaterThan(4);
  });

  it('handles mixed scripts', () => {
    expect(countWords('LinkedIn 是一个很好的平台')).toBeGreaterThan(3);
  });
});

describe('hook length for no-space languages', () => {
  it('flags a long Chinese first line instead of always passing it', () => {
    const longHook = '我在过去十年里一直在一家大型科技公司工作，每天都在思考如何让团队更高效地完成复杂的项目，同时还要照顾好每一个成员的成长和发展';
    const hook = analyzePostV2(longHook + '\n\n第二段。').checks.find((c) => c.id === 'hook-length');
    expect(hook.status).not.toBe('pass');
  });
});

describe('minimum length gate for no-space languages', () => {
  it('scores a 20+ word Chinese post instead of saying it is too short', () => {
    const post = '我在过去十年里一直在一家大型科技公司工作，每天都在思考如何让团队更高效地完成复杂的项目。\n\n你是怎么做的呢？';
    expect(analyzePostV2(post).pending).toBeNull();
  });
});
