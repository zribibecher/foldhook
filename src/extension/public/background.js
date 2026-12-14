// Clicking the toolbar icon opens the Foldhook side panel.
// Storage holds the user's Gemini key: keep it away from the script running inside linkedin.com
// (content scripts can read storage.local by default). content.js never uses storage.
function setup() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })?.catch?.(() => {});
}
setup(); // also on every service-worker wake, in case the access level doesn't persist
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup?.addListener(setup);

// The in-page gauge mirrors the score on the toolbar icon for that tab (no extra permission needed).
const BADGE = { good: '#1fb57f', ok: '#f0a20b', bad: '#ef4359' };
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== 'scrollstop:score' || sender.tab?.id === undefined) return;
  const tabId = sender.tab.id;
  const s = msg.score;
  if (typeof s !== 'number') {
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    chrome.action.setTitle({ tabId, title: 'Open Foldhook' }).catch(() => {});
    return;
  }
  const color = s >= 85 ? BADGE.good : s >= 65 ? BADGE.ok : BADGE.bad;
  chrome.action.setBadgeText({ tabId, text: String(s) }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
  // White on amber fails contrast, so amber gets dark text.
  chrome.action.setBadgeTextColor?.({ tabId, color: color === BADGE.ok ? '#1d1d1f' : '#ffffff' })?.catch?.(() => {});
  chrome.action.setTitle({ tabId, title: `Foldhook: post health ${s}/100` }).catch(() => {});
});

// The in-page score gauge's card asks to open the panel for its tab. Chrome only allows
// sidePanel.open() during a user gesture, and a gesture forwarded from a content script
// isn't always honoured, so report failure and let the pill tell the user what to click.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'scrollstop:open-panel' || sender.tab?.id === undefined) return;
  chrome.sidePanel
    .open({ tabId: sender.tab.id })
    .then(() => reply({ ok: true }))
    .catch(() => reply({ ok: false }));
  return true; // keep the channel open for the async reply
});
