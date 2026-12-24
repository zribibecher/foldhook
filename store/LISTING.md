# Chrome Web Store listing: Foldhook

Everything to paste into the developer dashboard, field by field.
Assets are in `store/assets/`. The upload zip is `release/foldhook-1.2.0.zip` (built from `dist-ext/`).

This is the one listing source. The older `LISTING.draft.md` was merged in and set aside in `_removed/`.
The side-panel-only build (`npm run build:ext:panel`) has no content script: for it, drop the linkedin.com host permission paragraph, the Insert and on-page bar sentences, and keep the rest.

Rules checked against Google's docs on 2026-12-08: summary ≤132 characters, 1 to 5 screenshots at
1280x800, small promo tile 440x280 (optional), marquee 1400x560 (optional), a privacy policy is required
when the extension handles user data, no implied endorsement by another company, no brand-keyword spam.

---

## Store listing tab

**Name** (from the manifest, can't be edited in the dashboard)
Foldhook: LinkedIn Post Formatter & Preview

**Summary** (from the manifest description, 119/132 characters)
Format LinkedIn posts in bold and italic, preview the “see more” cut and get a health score. Free, private, no account.

**Description**

```
Foldhook checks your post before you hit publish, and tells you why.

WHAT IT DOES
• Formats text: bold, italic, monospace, underline and lists, using Unicode characters that survive copy and paste.
• Previews the fold: see about where "…see more" will hide the rest of your post, on phone and on computer. The position is an estimate.
• Scores the post: hook length, readability, links, hashtags, engagement bait, AI-sounding phrases and accessibility. Every check says what it found and why it matters, and jumps to the spot in your draft.
• Works where you write: the full studio opens in Chrome's side panel. On linkedin.com a small formatting bar appears when you select text, a live score sits near the post editor, and Insert puts a finished draft into the post box.

PRIVATE BY DESIGN
• No account, no login, no tracking, no analytics.
• Drafts and settings stay in your browser.
• AI rewrite is optional and needs your own Google Gemini API key. When you click Rewrite, your draft and key go from your browser to Google. Foldhook also contacts Google with your key to check it and to list the available models, for example when you open Settings.

FREE AND OPEN SOURCE
Full source code: https://github.com/zribibecher/foldhook

The score is based on common advice from creators and third-party studies. These are not official rules, and a high score does not promise more views.

Foldhook is an independent tool. It is not affiliated with, endorsed by or sponsored by LinkedIn Corporation. LinkedIn is a trademark of LinkedIn Corporation.
```

"LinkedIn" appears 4 times in the description (the policy flags more than 5 repeats of one keyword).

**Category:** pick the closest productivity or communication category the dashboard offers. I could not see the current category list from Google's docs, so choose it in the dashboard.

**Language:** English

**Graphic assets**
- Store icon: already in the zip (`icons/icon-128.png`).
- Screenshots (1280x800, upload in this order):
  1. `store/upload/screenshot-1-health.png`: the studio with a draft and its health score breakdown.
  2. `store/upload/screenshot-2-preview.png`: the "see more" preview on mobile.
  3. `store/upload/screenshot-3-settings.png`: settings, with the optional Gemini key and "never sent anywhere".
- Small promo tile (440x280): `store/assets/promo-small.png`
- Marquee (1400x560): `store/assets/promo-marquee.png`

**Additional fields**
- Homepage URL: https://zribibecher.github.io/foldhook/
- Support URL: https://github.com/zribibecher/foldhook/issues
- Mature content: No

---

## Privacy practices tab

**Single purpose description**

```
Foldhook helps people write and check LinkedIn posts before publishing: it formats text, previews about where the "see more" cut falls, and scores the post with explained checks.
```

**Permission justifications**

storage
```
Saves the user's drafts, settings and, if they add one, their own Gemini API key in chrome.storage.local, on the user's device.
```

sidePanel
```
The studio opens in Chrome's side panel when the user clicks the toolbar icon, so they can write next to the post composer.
```

Host permission (content script on https://www.linkedin.com/*)
```
On linkedin.com only: shows a formatting bar when the user selects text in a text box (the post composer, and also comments and messages, only to apply the bold or italic style the user clicks), shows a live score for the post composer's text (computed locally), and inserts a draft into the post composer when the user clicks Insert. It reads only the text box the user is working in. It does not read feeds, messages, profiles or contacts, and sends nothing off the device.
```

**Remote code:** No, I am not using remote code. (All code ships in the zip. The AI rewrite sends text to Google's API and gets text back; it never runs downloaded code.)

**Data usage: what the extension collects**

My reading, kept on the cautious side because the listing must match what the code does:
- [x] Website content: the post text is sent to Google's Gemini API when the user clicks AI rewrite.
- [x] Authentication information: the user's own Gemini API key, stored locally and sent only to Google, to check it, list models and run the rewrite.
- [x] Personally identifiable information: the name and headline the user may type into Settings are stored locally only (the Chrome Web Store user-data FAQ counts that).
- [ ] Everything else (health, financial, personal communications, location, web history, user activity): not collected.

Nothing is sent to the developer. There is no server.

**Certifications** (tick all three; the dashboard's exact wording may differ)
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases.
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** https://zribibecher.github.io/foldhook/privacy.html
(The page is `src/web/public/privacy.html`. It goes live when the branch is merged to `main` and GitHub Pages deploys.)

---

## Before you submit

1. Pay the one-time $5 developer registration fee and finish account setup.
2. Merge to `main` so the privacy policy URL is live. The dashboard will check the link.
3. Upload `release/foldhook-1.2.0.zip`, fill in the fields above, add the assets.
4. Choose visibility (Public or Unlisted) and submit. Google says review can take up to a week.
