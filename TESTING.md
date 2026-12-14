# Foldhook: manual test sheet

Built on 2026-12-10 from the local `feat/v2` working tree. Every "Expect" below was measured by running the engine on the exact text, not guessed.

---

## 1. Open the website

The dev server is running at **http://localhost:3000**. If it's not running:

```bash
cd ~/Desktop/ScrollStop && npm run dev
```

To test the production build instead: `npm run build && npm run preview`, which serves on http://localhost:4173.

## 2. Load the extension in Chrome

1. Open `chrome://extensions` and switch on **Developer mode** (top right).
2. Click **Load unpacked** and pick the folder `~/Desktop/ScrollStop/dist-ext`.
   - `release/foldhook-extension.zip` is the same build zipped, for sharing. To load the zip, unzip it first, then load that folder.
3. Pin Foldhook. Clicking the icon opens the side panel.
4. Open linkedin.com and **reload any LinkedIn tab that was already open**. The script only reaches tabs loaded after install.

After any code change: `npm run build:ext`, then press the reload ↻ icon on the Foldhook card in `chrome://extensions`, then reload LinkedIn.

---

## 3. Test texts (paste into the editor on the website or in the side panel)

### A. Good post: expect a score of 97, "Ready to post"

```
I rewrote our onboarding in one weekend.

Signups were fine. Activation was not: 22% of new users finished setup.

So I watched 15 session recordings and wrote down every place people stopped.

Here is what I changed:

1. Cut the form from 9 fields to 3
2. Moved the "connect your data" step to day two
3. Replaced the empty dashboard with a sample project
4. Sent one plain-text email after 24 hours

Two weeks later activation is at 41%.

The biggest win was number 3. People need to see the product working before they trust it with their own data.

What is the one onboarding step you would cut first?
```

- [ ] Score **97**, "Ready to post"
- [ ] The only item under "Fix these first" is **"605 characters"**: add about 595 characters.
- [ ] The stats bar says **Fold at 113**.

### B. Bad post: expect a score of 39, "Needs work"

```
In today's fast-paced world, I'm thrilled to announce that we will delve into a game-changer that will revolutionize everything for everyone who has ever tried to build a product from scratch.

Comment YES below and I'll send it! https://example.com #AI #ML #Tech #Startup #Growth #Data
```

- [ ] Score **39**, "Needs work", and the red **"Score capped"** box does **not** show (39 is already below 84).
- [ ] The top fix is **"5 AI-sounding phrases"**.
- [ ] 4 failing checks: hook cut off on mobile, AI-sounding phrases, engagement bait, hashtags.
- [ ] Open Authenticity: each phrase has a "Try: …" replacement, and clicking it selects that phrase in the editor.
- [ ] Editor highlights: blue on the AI phrases, red on "Comment YES below", amber on the link and the hashtags.

### C. Hook cut off on mobile: expect 75, "Almost there"

```
After eleven years of building data pipelines for banks, insurers and logistics companies across three continents, I finally understood why most automation projects quietly fail in their second year.

It is rarely the code.

It is ownership. Nobody owns the workflow once the consultant leaves.

Who owns automation in your team?
```

- [ ] Score **75**. The top fix is **"Hook is cut off on mobile"**, and its text says how many characters to trim.
- [ ] "Hook is N words" is a **warning**, not a second failure (the hook double-penalty fix).
- [ ] Preview tab, Mobile: "Readers see the first 139 characters".

### D. Unfilled [brackets]: expect no score

```
I just hit [milestone] after [how long].

The hardest part was [obstacle]. What helped most was [what helped].

If you are working toward [goal], start with [first step].

What milestone are you chasing right now?
```

- [ ] No score: the ring shows **—**, the title says **"Template not filled in"**, the line reads "Replace the [brackets] with your own words to get a score. 6 left." The Health tab shows no number.
- [ ] **Go to the first [bracket]** selects "[milestone]".
- [ ] Fill in four of the six brackets with a few words each: a score appears, capped at **84**, and the first to-do item is **"Fill in every [bracket] with your own words"**.
- [ ] Press **Tab** in the editor: it jumps from one [bracket] to the next. Shift+Tab goes back.

### E. Heavy styling: expect about 78

Type this in plain text, select all, then click **Bold** in the toolbar:

```
This whole post is written in bold letters because I think it looks great in the feed and stands out from everyone else
```

Then add a blank line, type the sentence below, select it and click **Italic**, and finish with these emoji: 🚀🔥💡✅🎯🙌👇

```
And this second part is italic for even more emphasis on every single word I wrote today
```

- [ ] Score **about 78** (78 when typed exactly as above; spacing can move it a point or two). The top fix is **"100% styled text"**, and there is a failing Accessibility check.

### F. Auto-format, no lost words

Paste the text below, then click **Auto-format**:

```
I rewrote our onboarding. Signups were fine but activation was not. So I watched 15 recordings and wrote down where people stopped. Here is what I changed: 1. Cut the form 2. Moved the connect step 3. Added a sample project. Activation hit 41.5% after two weeks. What would you cut first?
```

- [ ] You get 3 paragraphs, and **"41.5%" is still there** (this used to delete text).
- [ ] "1. Cut the form 2. Moved…" stays on one line, not split after "1."
- [ ] ⌘Z undoes it.

### G. Markdown paste

Copy this from a text editor and paste it into the post editor:

```
## Why we cut our form

**Activation doubled** after one change.

- Cut fields from 9 to 3
- Moved setup to day two

See https://x.com/a_b_c and `my_var_name`.
```

- [ ] A toast says "Converted Markdown".
- [ ] The heading becomes **bold text** with no `##`, and "Activation doubled" is bold.
- [ ] The two lines become `•` bullets.
- [ ] The URL `https://x.com/a_b_c` is untouched (not italic), and `my_var_name` is monospace.

---

## 4. Button checklist (website)

**Header**
- [ ] Copy for LinkedIn: toast "Copied with blank lines preserved". Paste into a note: blank lines survive.
- [ ] ⌘K palette: type "bold", arrow keys, Enter, Esc.
- [ ] Settings → Light/Dark switches instantly (also in ⌘K).
- [ ] Settings: name and headline show on the Preview card. Export drafts downloads a JSON file, and Import drafts reads it back.

**Toolbar** (select a word first)
- [ ] Bold, Italic, Underline.
- [ ] Clicking a style again toggles it off.
- [ ] Bullets and numbered list on 3 lines; click again to remove.
- [ ] The eraser removes styling.

**Drafts**
- [ ] New, switch, search, pin (pinned goes to the top).
- [ ] Delete asks first; an empty draft is deleted without asking.

**Health**
- [ ] Clicking a "Fix these first" row selects the text.
- [ ] Category cards open and close.
- [ ] "How the score works" opens.

**Preview**
- [ ] Mobile/Desktop switch; "see more" and "show less".

**Window sizes**
- [ ] About 1000px wide: a "Drafts" button opens a drawer, and **Esc** closes it.
- [ ] Phone width: the bottom tabs Write / Health / Preview / Drafts all work.

## 5. Extension checklist (on linkedin.com)

### Pre-launch check: CSP and Insert target (about 10 minutes)

Do this once on the exact build you upload. Never click Post: close the composer and discard at the end.

1. **Load it.** `npm run build:ext`, then `chrome://extensions` → Developer mode on → **Load unpacked** → `dist-ext/`. If Foldhook is already loaded, press its reload ↻ instead.
   - [ ] The Foldhook card shows no red **Errors** button.
2. **Side panel console.** Click the toolbar icon. Right-click inside the panel → **Inspect** → Console tab. Click Health, Preview, Drafts, Settings and the theme toggle.
   - [ ] No red lines. Type `Content Security Policy` in the console filter: nothing matches.
3. **API still allowed (optional).** Settings → AI rewrite → paste `Tier1 Test Key` → Connect.
   - [ ] An error from Google shows under the field (the fake key is rejected and not saved), and the console still has no CSP error. Then clear the field.
4. **LinkedIn console.** Open linkedin.com and reload the tab. Open DevTools on that tab (⌥⌘I) → Console, filter `Refused`.
   - [ ] Nothing that mentions `chrome-extension://` or `content.js`. (LinkedIn logs its own errors; ignore those.)
5. **Insert into the post composer.** Click **Start a post**, type 20+ words. In the side panel, write `Tier1 Test Insert` and click **Insert**.
   - [ ] The text lands at the end of the composer, on its own paragraph. The gauge appears.
   - Close the composer → **Discard**.
6. **Insert never lands in a comment.** With the composer closed, click into a comment box under any feed post and type one letter. Click **Insert** in the side panel.
   - [ ] The panel says "Open the LinkedIn post composer first". The comment box still has only your letter. Delete it.
7. **Insert never lands in a DM.** Open Messaging (the bottom-right overlay, then any conversation), click into the message box and type one letter. Don't press Enter. Click **Insert**.
   - [ ] Same message, and the DM box still has only your letter. Delete it.
8. **Wrong tab.** Switch to any non-LinkedIn tab and click **Insert**.
   - [ ] "Open a LinkedIn post. Already there? Reload the tab first."

If step 6 or 7 fails, right-click the box → Inspect, and note its `aria-label` and `aria-placeholder`. The composer check (`isPostEditor` in `src/extension/content.ts`) rejects boxes whose labels say comment, reply or message, and anything under 60px tall.

**In-page score**
- [ ] Start a post and type 20+ words. A round score gauge appears in the composer's bottom-right corner, and the toolbar icon shows the same number as a badge.
- [ ] Click the gauge: a card with the verdict, 6 category bars and "Fix next".
- [ ] The card closes with ✕, with Esc, or by clicking outside.
- [ ] "Open Foldhook" either opens the side panel or tells you to click the toolbar icon. Chrome sometimes blocks this; that's expected.
- [ ] A comment box gets **no** gauge.

**Selection toolbar**
- [ ] Select text in the composer: a dark bar appears. B, I and U work, and Aa removes styling.

**Side panel**
- [ ] Write a post, open LinkedIn's "Start a post" box, then click **Insert**. The text goes in.
- [ ] If the composer already has text, the new text starts on its own paragraph instead of being glued to the last word.
- [ ] Insert with the composer closed: "Open the LinkedIn post composer first".
- [ ] Insert on a non-LinkedIn tab: "Open a LinkedIn post. Already there? Reload the tab first."
- [ ] Drafts survive closing and reopening the panel.

**AI rewrite (optional)**
- [ ] This needs your own Gemini key from Google AI Studio.
- [ ] Settings → paste the key → Connect, then **AI rewrite** → Rewrite → Replace draft.
- [ ] The result shows "Score X → Y" and either "Every number, link and @mention kept" or a red "Missing from the rewrite: …" line.
- [ ] The result has no `**` asterisks and no new hashtags.
- [ ] Only this part sends text off your machine (to Google).

### Known limits
- I've never tested on the real linkedin.com. LinkedIn changes its page often, so the gauge, toolbar and Insert are the most likely to break. If something doesn't show up, note the page (feed composer, article editor, comment) and what you clicked.
- Scores are heuristics from 2026 creator studies, not LinkedIn rules.
