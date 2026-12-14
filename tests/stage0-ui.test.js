import { describe, it, expect } from 'vitest';
import { parseHtml } from '../src/core/index.js';
import { fixDocsHtml, stripMarkdownBold, isHashtagOnlyLine } from '../src/studio/editing.ts';
import { draftsFromStorageEvent } from '../src/studio/store.ts';

describe('stage 0 UI fixes', () => {
  it('Google Docs wrapper (font-weight:normal) does not bold the paste', () => {
    const html = '<b style="font-weight:normal;" id="docs-internal-guid-1"><p><span style="font-weight:700;">Tier1 Bold</span><span style="font-weight:400;"> plain text</span></p></b>';
    // Node's regex parser ignores span weights, so this checks only that the wrapper no longer bolds everything.
    expect(parseHtml(html)).toMatch(/𝗽𝗹𝗮𝗶𝗻/);
    expect(parseHtml(fixDocsHtml(html))).toBe('Tier1 Bold plain text');
  });
  it('real <b> and nested tags are kept', () => {
    expect(fixDocsHtml('<b>a</b><b style="font-weight:normal"><strong>b</strong></b>')).toBe('<b>a</b><span style="font-weight:normal"><strong>b</strong></span>');
  });
  it('strips ** from AI output', () => {
    expect(stripMarkdownBold('**Hook line**\nbody **x** end')).toBe('Hook line\nbody x end');
  });
  it('hashtag-only line check is linear', () => {
    const t = Date.now();
    expect(isHashtagOnlyLine('#a'.repeat(22) + ' z')).toBe(false);
    expect(Date.now() - t).toBeLessThan(50);
    expect(isHashtagOnlyLine('  #one #two  ')).toBe(true);
    expect(isHashtagOnlyLine('text #one')).toBe(false);
  });
  it('storage event from another tab yields its drafts, ignoring other keys and junk', () => {
    const d = [{ id: 'x', content: 'Tier1 Test Draft', createdAt: 1, updatedAt: 2 }];
    expect(draftsFromStorageEvent({ key: 'scrollstop.v2.drafts', newValue: JSON.stringify(d) })).toEqual(d);
    expect(draftsFromStorageEvent({ key: 'other', newValue: JSON.stringify(d) })).toBeNull();
    expect(draftsFromStorageEvent({ key: 'scrollstop.v2.drafts', newValue: 'nope' })).toBeNull();
    expect(draftsFromStorageEvent({ key: 'scrollstop.v2.drafts', newValue: null })).toBeNull();
  });
});
