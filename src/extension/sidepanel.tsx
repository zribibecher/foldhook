import { render } from 'preact';
import { Studio, type InsertOutcome } from '../studio/Studio';
import '../studio/styles.css';
import { restoreFromChromeStorage } from '../studio/store';

/** Sends the post to the LinkedIn composer in the active tab (content.js inserts it). */
async function insertIntoLinkedIn(text: string): Promise<InsertOutcome> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return { ok: false, msg: 'No active tab' };
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'scrollstop:insert', text });
    if (!res?.ok) return { ok: false, msg: res?.error || 'Open the LinkedIn post composer first' };
    return { ok: true, msg: res.already ? 'This draft is already in the composer' : 'Inserted into the LinkedIn composer' };
  } catch {
    // No content script answered: either not a LinkedIn tab, or a LinkedIn tab opened before Foldhook
    // was installed or updated (the script only arrives after a reload). The panel can't tell which
    // without the "tabs" permission, so the message covers both.
    return { ok: false, msg: 'Open a LinkedIn post. Already there? Reload the tab first.' };
  }
}

restoreFromChromeStorage().then(() => render(<Studio embedded onInsert={__CONTENT_SCRIPT__ ? insertIntoLinkedIn : undefined} />, document.getElementById('app')!));
