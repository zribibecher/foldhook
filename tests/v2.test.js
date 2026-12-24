import { describe, it, expect } from 'vitest';
import {
  analyzePostV2,
  rankHashtags,
  trimHashtags,
  detectAiTone,
  analyzeReadability,
  countSyllables,
  toScreenReaderSegments,
  styledCharName,
  findPlaceholders,
  applyStyle,
  organizePostStructure,
  parseMarkdown,
  autoImprove,
  toPlainAscii,
  applyFix,
  buildRewritePrompt,
  missingFacts,
  preserveLineBreaks
} from '../src/core/index.js';

const GOOD_POST = `I rewrote our onboarding in one weekend.

Signups were fine. Activation was not: 22% of new users finished setup.

So I watched 15 session recordings and wrote down every place people stopped.

Here is what I changed:

1. Cut the form from 9 fields to 3
2. Moved the "connect your data" step to day two
3. Replaced the empty dashboard with a sample project
4. Sent one plain-text email after 24 hours

Two weeks later activation is at 41%.

The biggest win was number 3. People need to see the product working before they trust it with their own data.

What is the one onboarding step you would cut first?`;

const BAD_POST = "In today's fast-paced world, I'm thrilled to announce we will delve into a game-changer that will revolutionize everything for everyone who has ever tried to build a product. Comment YES below and I'll send it! https://x.com #AI #ML #Tech #Startup #Growth #Data";

describe('AI tone detector', () => {
  it('finds stock AI phrases with ranges into the original text', () => {
    const r = detectAiTone(BAD_POST);
    expect(r.level).toBe('high');
    const labels = r.hits.map((h) => h.label);
    expect(labels).toContain("In today's fast-paced world");
    expect(labels).toContain('delve');
    expect(labels).toContain('game-changer');
    const delve = r.hits.find((h) => h.label === 'delve');
    expect(BAD_POST.slice(delve.start, delve.end)).toBe('delve');
  });

  it('maps ranges correctly through styled Unicode', () => {
    const post = applyStyle('We will delve', 'sansBold') + ' into it.';
    const hit = detectAiTone(post).hits.find((h) => h.label === 'delve');
    expect(post.slice(hit.start, hit.end)).toBe(applyStyle('delve', 'sansBold'));
  });

  it('stays low on plain human writing', () => {
    expect(detectAiTone(GOOD_POST).level).toBe('low');
    expect(detectAiTone('').score).toBe(0);
  });
});

describe('Readability', () => {
  it('counts syllables roughly', () => {
    expect(countSyllables('cat')).toBe(1);
    expect(countSyllables('readable')).toBeGreaterThanOrEqual(2);
  });

  it('treats line breaks as sentence ends and ignores links', () => {
    const r = analyzeReadability('Short line\nAnother short line https://example.com/very-long-path');
    expect(r.sentences).toBe(2);
    expect(r.words).toBe(5);
  });

  it('scores simple text as easy', () => {
    expect(analyzeReadability('The cat sat. The dog ran.').label).toBe('Easy');
  });
});

describe('Screen reader preview', () => {
  it('names styled letters', () => {
    expect(styledCharName('𝗕')).toBe('mathematical sans-serif bold capital b');
    expect(styledCharName('a')).toBeNull();
  });

  it('splits styled and plain runs and inflates spoken word count', () => {
    const r = toScreenReaderSegments(applyStyle('Big', 'sansBold') + ' news');
    expect(r.segments[0].styled).toBe(true);
    expect(r.segments[1].text).toBe(' news');
    expect(r.spokenWords).toBeGreaterThan(r.plainWords);
  });

  it('reads combining underline after its base letter', () => {
    const r = toScreenReaderSegments(applyStyle('ok', 'underline'));
    expect(r.segments[0].spoken).toBe('o, combining low line, k, combining low line');
  });
});

describe('Linter v2', () => {
  it('scores a strong post as ready', () => {
    const r = analyzePostV2(GOOD_POST);
    expect(r.score).toBeGreaterThanOrEqual(85);
    expect(r.grade).toMatch(/[AB]/);
    expect(r.categories).toHaveLength(6);
  });

  it('scores a post the same after Insert adds invisible spacers to blank lines', () => {
    const hookSpace = (t) => analyzePostV2(t).checks.find((c) => c.id === 'hook-space').status;
    for (const mode of ['zwsp', 'braille']) {
      const inserted = preserveLineBreaks(GOOD_POST, { mode });
      expect(inserted).not.toBe(GOOD_POST);
      expect(hookSpace(inserted)).toBe('pass');
      expect(analyzePostV2(inserted).score).toBe(analyzePostV2(GOOD_POST).score);
    }
    // Question, blank line, hashtags: the closing question still counts.
    const tagged = `${GOOD_POST}\n\n#Onboarding #SaaS`;
    expect(analyzePostV2(preserveLineBreaks(tagged)).score).toBe(analyzePostV2(tagged).score);
    expect(hookSpace(GOOD_POST.replace('\n\n', '\n'))).toBe('warn');
  });

  it('fails a baity AI-sounding post across categories', () => {
    const r = analyzePostV2(BAD_POST);
    expect(r.score).toBeLessThan(50);
    const failed = r.checks.filter((c) => c.status === 'fail').map((c) => c.id);
    expect(failed).toEqual(expect.arrayContaining(['ai-tone', 'comment-bait', 'hashtags', 'hook-fold']));
  });

  it('returns highlight ranges for links and bait', () => {
    const r = analyzePostV2(BAD_POST);
    const link = r.checks.find((c) => c.id === 'links').ranges[0];
    expect(BAD_POST.slice(link.start, link.end)).toBe('https://x.com');
    const bait = r.checks.find((c) => c.id === 'comment-bait').ranges[0];
    expect(BAD_POST.slice(bait.start, bait.end).toLowerCase()).toContain('comment yes below');
  });

  it('does not treat numbered lists as dense paragraphs', () => {
    const r = analyzePostV2(GOOD_POST);
    expect(r.checks.find((c) => c.id === 'paragraphs').status).toBe('pass');
  });

  it('flags a hook that does not fit above the mobile fold', () => {
    const longHook = 'word '.repeat(60).trim() + '\n\nBody.';
    const r = analyzePostV2(longHook);
    expect(r.checks.find((c) => c.id === 'hook-fold').status).toBe('fail');
  });

  it('does not double-penalise a hook that is cut off on mobile', () => {
    const r = analyzePostV2('word '.repeat(60).trim() + '\n\nBody.');
    const len = r.checks.find((c) => c.id === 'hook-length');
    expect(r.checks.find((c) => c.id === 'hook-fold').status).toBe('fail');
    expect(len.status).toBe('warn');
    expect(len.weight).toBeLessThan(25);
    expect(r.categories.find((c) => c.id === 'hook').score).toBeGreaterThan(25); // was 18 when both checks failed in full
  });

  it('handles empty input', () => {
    const r = analyzePostV2('');
    expect(r.verdict).toBe('Start writing');
    expect(r.checks).toEqual([]);
  });
});

describe('Placeholders', () => {
  it('finds [placeholders]', () => {
    expect(findPlaceholders('Hi [name], meet [thing].').map((p) => p.text)).toEqual(['[name]', '[thing]']);
  });
});

describe('Verification (2026-12-07): Unicode code points', () => {
  // Expected first code points from the Unicode Mathematical Alphanumeric Symbols block,
  // cross-checked with Python unicodedata.name().
  const cp = (s) => s.codePointAt(0).toString(16).toUpperCase();
  const cases = [
    ['sansBold', 'A', '1D5D4'], ['sansBold', 'a', '1D5EE'], ['sansBold', '0', '1D7EC'],
    ['serifBold', 'A', '1D400'], ['serifBold', 'a', '1D41A'], ['serifBold', '0', '1D7CE'],
    ['italic', 'A', '1D608'], ['italic', 'a', '1D622'],
    ['serifItalic', 'A', '1D434'], ['serifItalic', 'h', '210E'],
    ['sansBoldItalic', 'A', '1D63C'], ['sansBoldItalic', 'a', '1D656'],
    ['serifBoldItalic', 'A', '1D468'], ['serifBoldItalic', 'a', '1D482'],
    ['monospace', 'A', '1D670'], ['monospace', 'a', '1D68A'], ['monospace', '0', '1D7F6']
  ];
  it.each(cases)('%s maps %s to U+%s', (style, ch, expected) => {
    expect(cp(applyStyle(ch, style))).toBe(expected);
  });
  it('underline and strikethrough use combining marks after each letter', () => {
    expect(applyStyle('ab', 'underline')).toBe('a̲b̲');
    expect(applyStyle('ab', 'strike')).toBe('a̶b̶');
  });
});

describe('Verification (2026-12-07): evidence-based rules', () => {
  const para = 'I spent last quarter testing how our team writes release notes and what readers actually open. ';
  it('length passes inside 1,200–2,500 characters and warns below', () => {
    const short = analyzePostV2('Short post about one thing I learned today at work.');
    expect(short.checks.find((c) => c.id === 'length').status).toBe('warn');
    const mid = analyzePostV2((para + '\n\n').repeat(14).trim());
    const len = mid.checks.find((c) => c.id === 'length');
    expect(mid.metrics.visibleChars).toBeGreaterThanOrEqual(1200);
    expect(mid.metrics.visibleChars).toBeLessThanOrEqual(2500);
    expect(len.status).toBe('pass');
  });
  it('fails over 3,000 using LinkedIn (UTF-16) length, so emoji count twice', () => {
    const emojiPost = '🚀'.repeat(1600); // 1,600 visible, 3,200 UTF-16 units
    const r = analyzePostV2(emojiPost);
    expect(r.metrics.chars).toBe(3200);
    expect(r.checks.find((c) => c.id === 'length').status).toBe('fail');
  });
  it('flags research-backed LLM vocabulary', () => {
    const labels = detectAiTone('This underscores how meticulous work, showcasing intricate detail, is commendable.').hits.map((h) => h.label);
    expect(labels).toEqual(expect.arrayContaining(['underscore(s)', 'meticulous(ly)', 'showcasing', 'intricate', 'commendable']));
  });
  it('hashtags: 0–3 pass, 4–5 warn, 6+ fail', () => {
    const tags = (n) => analyzePostV2(GOOD_POST + '\n\n' + Array.from({ length: n }, (_, i) => `#topic${i}`).join(' ')).checks.find((c) => c.id === 'hashtags').status;
    expect(tags(3)).toBe('pass');
    expect(tags(5)).toBe('warn');
    expect(tags(6)).toBe('fail');
  });
  it('comment bait detail cites LinkedIn', () => {
    const r = analyzePostV2(GOOD_POST + '\n\nComment YES below if you agree!');
    expect(r.checks.find((c) => c.id === 'comment-bait').detail).toMatch(/LinkedIn newsroom/);
  });
});

describe('verdict guards (QA 2026-12-08)', () => {
  const status = (r, id) => r.checks.find((c) => c.id === id)?.status;

  it('a failing check keeps the post below "Ready to post"', () => {
    const spam = "I rewrote 40 posts last month. Here's what moved the numbers.\n\nCheck out my blog https://example.com for more! #growth #linkedin #tips #marketing #sales #career\n\nAgree?";
    const r = analyzePostV2(spam);
    expect(status(r, 'hashtags')).toBe('fail');
    expect(r.score).toBeLessThan(85);
    expect(r.verdict).not.toBe('Ready to post');
  });

  it('flags unfilled template placeholders', () => {
    const r = analyzePostV2('[Hook: the moment things went wrong]\n\n[Context in 1–2 short sentences]\n\n[The turning point]\n\nThe lesson: [one sentence]\n\n[Question for readers]?');
    expect(status(r, 'placeholders')).toBe('fail');
    expect(r.verdict).not.toBe('Ready to post');
  });

  it('ignores numeric brackets like citations', () => {
    expect(status(analyzePostV2(GOOD_POST + '\n\nSource [1]'), 'placeholders')).toBeUndefined();
  });

  it('catches "Comment YES if you…" and "Like and share" bait', () => {
    expect(status(analyzePostV2('Comment YES if you want the template!'), 'comment-bait')).toBe('fail');
    expect(status(analyzePostV2('Big news today for the team.\n\nLike and share.'), 'comment-bait')).toBe('fail');
    expect(status(analyzePostV2('I like and use this tool daily.'), 'comment-bait')).toBe('pass');
  });

  it('a one-word closing question does not count as a real question', () => {
    const r = analyzePostV2(GOOD_POST.replace(/\n[^\n]*\?\s*$/, '') + '\n\nAgree?');
    expect(status(r, 'closing-question')).toBe('warn');
    expect(status(r, 'comment-bait')).toBe('fail');
  });

  it('hashtags alone do not make a post "Worth saving"', () => {
    expect(status(analyzePostV2('Short update from the week.\n\n#tips #guide'), 'saveable')).toBe('warn');
  });
});

describe('Linter v2 score explanations', () => {
  it('splits the 100 points between earned and lost across checks', () => {
    for (const t of [GOOD_POST, BAD_POST]) {
      const r = analyzePostV2(t);
      const total = r.checks.reduce((s, c) => s + c.earned + c.lost, 0);
      expect(total).toBeGreaterThan(99);
      expect(total).toBeLessThan(101);
      for (const c of r.checks) {
        expect(c.why).not.toBe('');
        if (c.status !== 'pass') expect(c.fix).not.toBe('');
      }
    }
  });

  it('matches category loss to the sum of its checks and reports the fail cap', () => {
    const r = analyzePostV2(BAD_POST);
    for (const cat of r.categories) {
      const lost = r.checks.filter((c) => cat.checkIds.includes(c.id)).reduce((s, c) => s + c.lost, 0);
      expect(Math.abs(lost - cat.lost)).toBeLessThan(0.2);
    }
    expect(r.cap.blockers).toEqual(expect.arrayContaining(['ai-tone', 'comment-bait']));
    const decent = analyzePostV2(GOOD_POST + '\n\nSee www.example.com');
    expect(decent.cap.blockers).toEqual([]);
  });

  it('gives concrete fixes: words to cut, replacements, dense paragraph ranges', () => {
    const r = analyzePostV2(BAD_POST);
    expect(r.checks.find((c) => c.id === 'hook-length').fix).toMatch(/cut \d+ words/i);
    const ai = r.checks.find((c) => c.id === 'ai-tone');
    expect(ai.items.find((i) => i.text === 'delve').hint).toMatch(/dig into/);
    const dense = analyzePostV2('Short hook.\n\nOne. Two. Three. Four. Five.\n\nEnd?').checks.find((c) => c.id === 'paragraphs');
    expect(dense.ranges[0].kind).toBe('dense');
    expect(dense.items[0].hint).toMatch(/5 sentences/);
  });
});

describe('Auto-format keeps every word', () => {
  const words = (t) => t.replace(/․/g, '.').split(/\s+/).filter(Boolean).join(' ');
  it('does not drop text around decimals or inline list markers', () => {
    const raw = 'I rewrote our onboarding. Signups were fine but activation was not. So I watched 15 recordings and wrote down where people stopped. Here is what I changed: 1. Cut the form 2. Moved the connect step 3. Added a sample project. What would you cut first? Activation hit 41.5% after two weeks. Version 2.0 shipped on Friday!';
    const out = organizePostStructure(raw);
    expect(words(out)).toBe(words(raw));
    expect(out).toContain('41.5% after two weeks');
    expect(out).not.toMatch(/\b1\.\n/);
  });
});

describe('Markdown headings', () => {
  it('turns # headings into bold text and leaves hashtags alone', () => {
    const out = parseMarkdown('## My title\n\nBody with #hashtag and C# code.\n#tag');
    expect(out.split('\n')[0]).toBe(applyStyle('My title', 'sansBold'));
    expect(out).toContain('#hashtag and C# code.');
    expect(out.endsWith('#tag')).toBe(true);
  });
});

describe('autoImprove', () => {
  const words = (t) => toPlainAscii(t).replace(/[.:]/g, ' ').split(/\s+/).filter(Boolean).join(' ');
  const RAW = 'I rewrote our onboarding. Signups were fine but activation was not. So I watched 15 recordings and wrote down where people stopped. Here is what I changed: 1. Cut the form 2. Moved the connect step 3. Added a sample project. Activation hit 41.5% after two weeks. What would you cut first?';
  it('turns an inline list into lines, isolates the hook, keeps every word, and scores higher', () => {
    const out = autoImprove(RAW);
    expect(out.split('\n')[0]).toBe('I rewrote our onboarding.');
    expect(out).toMatch(/\n1\. Cut the form\n2\. Moved the connect step\n3\. Added a sample project\n/);
    expect(words(out)).toBe(words(RAW));
    expect(analyzePostV2(out).score).toBeGreaterThan(analyzePostV2(RAW).score);
  });
  it('moves hashtag lines to the end and leaves a good post alone', () => {
    expect(autoImprove('Shipped it today\n\n#product #saas\nWhat would you build next?').endsWith('#product #saas')).toBe(true);
    expect(autoImprove(GOOD_POST)).not.toMatch(/• \d\./);
  });
});

describe('Fix guidance', () => {
  const LONG_HOOK = 'After eleven years of building data pipelines for banks, insurers and logistics companies across three continents, I finally understood why most automation projects quietly fail in their second year.\n\nIt is rarely the code.\n\nWho owns automation in your team?';
  it('every failing or warning check has an action and steps; passing ones do not carry fixes', () => {
    for (const t of [LONG_HOOK, BAD_POST, GOOD_POST]) {
      for (const c of analyzePostV2(t).checks) {
        if (c.status === 'pass') { expect(c.quickFix, c.id).toBeUndefined(); continue; }
        expect(c.action, c.id).toBeTruthy();
        expect(c.steps.length, c.id).toBeGreaterThan(0);
      }
    }
  });
  it('marks the part of the hook hidden behind "see more"', () => {
    const fold = analyzePostV2(LONG_HOOK).checks.find((c) => c.id === 'hook-fold');
    const [seen, hidden] = fold.preview.segments;
    expect(hidden.mark).toBe('cut');
    expect(seen.text + hidden.text).toBe(LONG_HOOK.split('\n')[0]);
    expect(fold.meter).toMatchObject({ mode: 'max', unit: 'characters' });
  });
  it('one-click fixes change layout, never words, and help the score', () => {
    const tags = 'Shipped it.\nWhat would you build next? #a #b #c #d #e #f';
    expect(applyFix('trim-hashtags', tags)).toBe('Shipped it.\nWhat would you build next? #a #b #c');
    expect(applyFix('add-hook-gap', 'Hook\nBody')).toBe('Hook\n\nBody');
    expect(applyFix('dashes-to-commas', 'Fast — and cheap, 2010—2020')).toBe('Fast, and cheap, 2010—2020');
    const dense = 'Hook.\n\nOne thing happened. Then another. Then a third. Then a fourth one. And a fifth.';
    const split = applyFix('split-paragraphs', dense);
    expect(split.split(/\s+/).join(' ')).toBe(dense.split(/\s+/).join(' '));
    expect(analyzePostV2(split).checks.find((c) => c.id === 'paragraphs').status).toBe('pass');
    expect(applyFix('unstyle-body', '𝗛𝗼𝗼𝗸\n𝗕𝗼𝗱𝘆')).toBe('𝗛𝗼𝗼𝗸\nBody');
  });
});

describe('hashtag ranking', () => {
  const POST = 'We rebuilt onboarding for our SaaS product.\n\nProduct management meant cutting 4 steps. Onboarding time fell by half.\n\nWhat would you cut? #motivation #onboarding #productmanagement #saas #viral #Onboarding';

  it('ranks tags the post talks about first, bait and duplicates last', () => {
    const r = rankHashtags(POST);
    expect(r.map((t) => t.tag)).toEqual(['#onboarding', '#productmanagement', '#saas', '#motivation', '#viral', '#Onboarding']);
    expect(r.filter((t) => t.keep).map((t) => t.tag)).toEqual(['#onboarding', '#productmanagement', '#saas']);
    expect(r[0]).toMatchObject({ mentions: 2, reason: 'Your post mentions it 2 times' });
    expect(r[3].reason).toBe('Not mentioned in your post');
    expect(r[4]).toMatchObject({ bait: true, keep: false });
    expect(r[5]).toMatchObject({ duplicate: true, keep: false });
  });

  it('suggests CamelCase for glued lowercase tags the post spells out', () => {
    const pm = rankHashtags(POST).find((t) => t.tag === '#productmanagement');
    expect(pm.suggestion).toBe('#ProductManagement');
    expect(rankHashtags('Product management is hard. #ProductManagement #a #b #c')[0]).toMatchObject({ tag: '#ProductManagement', mentions: 1, suggestion: '' });
  });

  it('keeps your order when nothing matches', () => {
    const r = rankHashtags('Shipped it.\nWhat next? #a #b #c #d #e');
    expect(r.filter((t) => t.keep).map((t) => t.tag)).toEqual(['#a', '#b', '#c']);
  });

  it('trim keeps the top 3 in place and never deletes words from a sentence', () => {
    expect(trimHashtags(POST)).toBe('We rebuilt onboarding for our SaaS product.\n\nProduct management meant cutting 4 steps. Onboarding time fell by half.\n\nWhat would you cut? #onboarding #productmanagement #saas');
    const inline = 'Big week for #design and #ux.\n\nWe shipped design fixes and ux tests. #design #ux #a #b';
    const out = trimHashtags(inline);
    expect(out.replace(/#/g, '').split(/\s+/).filter((w) => !['a', 'b'].includes(w))).toEqual(
      expect.arrayContaining(['Big', 'week', 'for', 'design', 'and', 'ux.'])
    );
    expect((out.match(/#\S+/g) || []).length).toBeLessThanOrEqual(3);
    expect(trimHashtags('Shipped it.\n#a #b #c #d #e')).toBe('Shipped it.\n#a #b #c');
  });

  it('the health item lists tags best first with Keep marks', () => {
    const c = analyzePostV2(POST).checks.find((x) => x.id === 'hashtags');
    expect(c.items.map((i) => i.text).slice(0, 3)).toEqual(['#onboarding', '#productmanagement', '#saas']);
    expect(c.items.filter((i) => i.keep)).toHaveLength(3);
    expect(c.quickFix.label).toBe('Keep the top 3');
    expect(analyzePostV2(trimHashtags(POST)).checks.find((x) => x.id === 'hashtags').status).toBe('pass');
  });
});

describe('score withheld until there is something to judge', () => {
  it('an unfilled template gets no verdict', () => {
    const tpl = '[Hook: the moment things went wrong]\n\n[Context in 1–2 short sentences]\n\n[The turning point]\n\nThe lesson: [one sentence]\n\n[Question for readers]?';
    const a = analyzePostV2(tpl);
    expect(a.pending).toMatchObject({ reason: 'placeholders', words: 2, need: 40, brackets: 5 });
    expect(a.verdict).toBe('Template not filled in');
    expect(a.grade).toBe('–');
    expect(a.checks.find((c) => c.id === 'placeholders').status).toBe('fail');
  });
  it('a mostly written post with one bracket left still gets a score', () => {
    const post = 'I rewrote our onboarding in one weekend and churn dropped.\n\nWe had 14 steps before a new user saw any value. Most people quit at step 6.\n\nSo I cut it to 4 steps. [result with a number]\n\nWhat would you cut first?';
    expect(analyzePostV2(post).pending).toBeNull();
  });
  it('a one-liner is too short to score', () => {
    for (const t of ['Hello', 'ok', '😀😀😀', '𝗛𝗲𝗹𝗹𝗼 there']) {
      expect(analyzePostV2(t).pending?.reason, t).toBe('short');
      expect(analyzePostV2(t).verdict).toBe('Too short to score');
    }
  });
  it('20 words of your own get a score, brackets or not', () => {
    const twenty = 'Proud of my team today. We shipped the new onboarding flow after three long months of work. What is your team shipping?';
    expect(analyzePostV2(twenty).pending).toBeNull();
    expect(analyzePostV2(twenty + ' [one more thing]').pending).toBeNull();
    expect(analyzePostV2('').pending).toBeNull();
  });
});

describe('bait is an instruction, not a mention', () => {
  const bait = (t) => analyzePostV2(GOOD_POST.replace('\n\n', `\n\n${t}\n\n`)).checks.find((c) => c.id === 'comment-bait').status;
  it('ordinary sentences that mention liking, sharing or comments pass', () => {
    for (const t of ['Teams that share and comment on drafts ship faster.', 'Nobody will like or share a PDF.', 'Read the comment thread below for details.', 'I say more below.', 'You will like this if you run a small team.', 'Say AI is overrated and you get blocked.']) {
      expect(bait(t), t).toBe('pass');
    }
  });
  it('commands to the reader still fail', () => {
    for (const t of ['Comment YES below and I will send it.', 'Please like, comment and share!', '👇 Comment "guide" and I\'ll DM you', 'Comment GUIDE below.', 'Repost if you agree.', 'Drop a 🔥 below']) {
      expect(bait(t), t).toBe('fail');
    }
  });
  it('Auto-format bolding a bait line does not hide it', () => {
    const t = GOOD_POST.replace('\n\n', '\n\nComment YES below and I will send it to you:\n\n');
    const after = autoImprove(t);
    const r = analyzePostV2(after.text ?? after);
    expect(r.checks.find((c) => c.id === 'comment-bait').status).toBe('fail');
    expect(r.score).toBeLessThan(85);
  });
});

describe('the fold treats a line break as a word boundary', () => {
  const line1 = 'I rewrote our whole onboarding flow in one weekend, cut it from fourteen steps to four, and churn dropped by a third in thirty days flat';
  const rest = '\n\nWe had 14 steps before a new user saw any value.\n\nWhat would you cut first?';
  it('a first line under 140 characters is never cut, whatever line 2 starts with', () => {
    for (const next of ['Sadly, it was hard.', 'So, it was hard.']) {
      expect(analyzePostV2(`${line1}\n${next}${rest}`).checks.find((c) => c.id === 'hook-fold').status, next).toBe('pass');
    }
  });
  it('an invisible trailing space does not change the score', () => {
    expect(analyzePostV2(`${line1} \nSadly, it was hard.${rest}`).score).toBe(analyzePostV2(`${line1}\nSadly, it was hard.${rest}`).score);
  });
});

describe('junk does not score Ready to post', () => {
  it('the same sentence over and over fails the repetition check', () => {
    const r = analyzePostV2(Array(50).fill('We shipped the new onboarding flow this week.').join('\n\n'));
    expect(r.checks.find((c) => c.id === 'repetition').status).toBe('fail');
    expect(r.score).toBeLessThan(85);
  });
  it('a few words repeated fail on low variety', () => {
    const r = analyzePostV2(Array(60).fill('AI').join('\n'));
    expect(r.checks.find((c) => c.id === 'repetition').title).toBe('Only 1 different word');
    expect(r.score).toBeLessThan(85);
  });
  it('links and hashtags do not count toward the 20-word minimum', () => {
    expect(analyzePostV2(Array.from({ length: 40 }, (_, i) => `https://example.com/post/${i}/read-more`).join('\n')).pending?.reason).toBe('short');
    expect(analyzePostV2('Great read on hiring. https://example.com/blog/2026/12/how-we-hired-our-first-ten-engineers-without-recruiters #hiring #startups').pending?.reason).toBe('short');
  });
  it('a normal post has no repetition check', () => {
    expect(analyzePostV2(GOOD_POST).checks.find((c) => c.id === 'repetition')).toBeUndefined();
  });
});

describe('AI rewrite helpers', () => {
  it('the prompt carries the flagged problems and no ranking-algorithm claims', () => {
    const { system, user } = buildRewritePrompt('My draft', ['Hook is cut off on mobile: trim 20 characters']);
    expect(user).toContain('Hook is cut off on mobile');
    expect(user).toContain('DRAFT:\nMy draft');
    expect(system).not.toMatch(/360Brew|algorithm/i);
    expect(system).toContain('delve');
  });
  it('no flagged problems means no problem list', () => {
    expect(buildRewritePrompt('x').user).toBe('DRAFT:\nx');
  });
  it('lists numbers, links and mentions the rewrite dropped', () => {
    const before = 'Activation hit 41.5% after 2 weeks. Thanks @dana. See https://x.com/a_b';
    expect(missingFacts(before, before)).toEqual([]);
    expect(missingFacts(before, 'Activation hit 41% after 2 weeks. Thanks @dana.')).toEqual(['41.5%', 'https://x.com/a_b']);
  });
  it('reads styled digits as their plain value', () => {
    expect(missingFacts('We hit 𝟰𝟬%', 'We hit 40%')).toEqual([]);
  });
});
