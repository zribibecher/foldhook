import { describe, it, expect } from 'vitest';
import { importDrafts, MAX_IMPORT_BYTES, MAX_IMPORT_DRAFTS } from '../src/studio/store.ts';

const file = (data) => new File([typeof data === 'string' ? data : JSON.stringify(data)], 'drafts.json', { type: 'application/json' });

describe('draft import', () => {
  it('keeps valid drafts and fixes bad timestamps', async () => {
    const out = await importDrafts(file({ drafts: [{ content: 'Tier1 Test Draft', createdAt: 'yesterday', updatedAt: { x: 1 }, pinned: 'yes' }, { nope: 1 }] }));
    expect(out).toHaveLength(1);
    expect(Number.isFinite(out[0].createdAt) && Number.isFinite(out[0].updatedAt)).toBe(true);
    expect(out[0].pinned).toBe(false);
  });
  it('refuses files over the size limit', async () => {
    await expect(importDrafts(file('x'.repeat(MAX_IMPORT_BYTES + 1)))).rejects.toThrow(/over 2 MB/);
  });
  it('refuses too many drafts', async () => {
    const drafts = Array.from({ length: MAX_IMPORT_DRAFTS + 1 }, () => ({ content: 'a' }));
    await expect(importDrafts(file({ drafts }))).rejects.toThrow(/limit/);
  });
  it('says so when the file is not JSON', async () => {
    await expect(importDrafts(file('not json'))).rejects.toThrow('Not a Foldhook drafts file');
  });
});
