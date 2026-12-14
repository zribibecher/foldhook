# Foldhook: launch and 12-month growth plan

Written 2026-12-14. Solo dev, no budget, EN/FR/AR. Sources are linked inline; anything I could not verify is marked **VERIFY**.

Limits of this research: web search gave no keyword volumes and no current text of individual subreddit rules. Volumes below are not measured; the keyword list comes from what competing tools rank for. Check each rule the day you post.

---

## 0. What I read, and the problems that matter

| # | Finding | Where | Fix |
|---|---|---|---|
| 1 | Two summaries exist and disagree. `LISTING.md` has "Check LinkedIn posts before you publish: bold and italic text, a 'see more' preview and a health score. Runs in your browser." The draft has "Style your LinkedIn post, preview the 'see more' cut and get a score with reasons. Free, no account." Both come from the manifest, so pick one and rebuild. | `store/LISTING*.md` | Use the new summary in 1.2 |
| 2 | Title "Post Checker" leads with a word nobody searches. People search "formatter", "bold", "font generator" (see 1.4). | manifest name | See 1.1 |
| 3 | Description opens with "checks your post... and tells you why". The strongest hook (free, no account, no tracking, open source) comes after the feature list. | `LISTING.md` | See 1.3 |
| 4 | `LISTING.md` still says "see exactly where" and reads only the post editor. `stage0-launch.md` §4.3 already flags both. Mismatch with the privacy page is a rejection risk. | `LISTING.md` | Fix before paste |
| 5 | Landing page `<title>` is fine. The meta description is 190 characters, so Google will cut it. No `og:image`, no `twitter:card`, no `canonical`, no store link, no `lang` alternates. | `src/web/index.html` | See 1.5 |
| 6 | The README states the "~140 chars phone / ~210 desktop" cutoff as fact. The store text calls it an estimate. Keep one wording: "estimate". | README | Align |
| 7 | Screenshots from 8 Dec show the old UI, and #1 names a competitor in its tip text. | `store/assets/` | Reshoot (already on the checklist) |
| 8 | Product is English-only in practice (AI-tone phrases, readability grade). Unicode bold does not exist for Arabic script. | core | Say so in the listing; do not claim Arabic support |

---

## 1. Listing and landing page rewrites

### 1.1 Rules the rewrites follow (Google's own guidance)
Source: [Creating a great listing page](https://developer.chrome.com/docs/webstore/best-listing), [Listing requirements](https://developer.chrome.com/docs/webstore/program-policies/listing-requirements), [Spam policy FAQ](https://developer.chrome.com/docs/webstore/program-policies/spam-faq).
- Title: clear, matches core function, no keyword stuffing.
- Summary: 132 characters or fewer. Repetitive or irrelevant keywords can get the item suspended.
- Description: more than one sentence, concise, accurate. No superlatives.
- Screenshots: 1 minimum, 5 recommended, not blurry, not overloaded with text. Branding must match the icon.
- No claims like "Number One" or "Editor's Choice".
- Over 5 uses of one keyword draws extra scrutiny but is allowed when relevant. Current description uses "LinkedIn" 4 times. Keep it at 5 or fewer.

### 1.2 Title and summary

| Field | Current | Proposed | Why |
|---|---|---|---|
| Name | Foldhook: Post Checker for LinkedIn | **Foldhook: LinkedIn Post Formatter & Preview** | "formatter" and "preview" are what searchers type; still describes the core function. Name limit is set by the manifest; **VERIFY** the current character limit in the dashboard. |
| Name alt | | Foldhook: LinkedIn Bold, Italic & Post Preview | More literal, but risks reading as keyword stuffing. Use only if the first is not found in test searches. |
| Summary (<=132) | "Check LinkedIn posts before you publish: bold and italic text, a 'see more' preview and a health score. Runs in your browser." (125) | **Bold and italic text, a "see more" preview and a post score for LinkedIn. Free, no account, drafts stay in your browser.** | Starts with the searched feature, adds the differentiator. Count it in the manifest before building: I did not count it. |

### 1.3 First three lines of the description
Only about the first 2 to 3 lines show before "Read more" in the store (**VERIFY** in the live listing). Current opening is a promise without a feature. Proposed:

```
Format, preview and score your LinkedIn post before you publish. Free, no account, no tracking.

Bold, italic and lists that survive copy and paste. A preview of where "...see more" is likely to cut your post on phone and desktop. A score with reasons for each check.

Your drafts stay in your browser. The source code is public: https://github.com/zribibecher/scrollstop
```

Then keep the existing WHAT IT DOES / PRIVATE BY DESIGN / disclaimer blocks. Keep the "not affiliated with LinkedIn" line.

Also add one line to the description, for honesty and for support load: "Styled letters can be read letter by letter by screen readers. Foldhook shows a preview and warns you when you style too much."

### 1.4 Screenshot captions
Google says avoid text-heavy images, so use one short caption line (about 6 words) per 1280x800 image.

| # | Shot | Caption |
|---|---|---|
| 1 | Studio with draft + score and highlighted problems | "Score your post, with reasons" |
| 2 | Mobile fold preview | "See where 'see more' cuts" |
| 3 | Toolbar + styled text | "Bold and italic that paste cleanly" |
| 4 | LinkedIn composer with the score pill | "Works inside the post box" |
| 5 | Settings with "drafts stay in your browser" | "No account. Drafts stay local." |

Reshoot with the current light UI, no competitor names, no fake metrics.

### 1.5 Landing page (`src/web/index.html`)
- [ ] Meta description to 155 characters or fewer: "Free LinkedIn post formatter: bold and italic text, a 'see more' preview and a post score. No account, drafts stay in your browser." (about 130)
- [ ] Add `og:image` (1200x630), `og:url`, `twitter:card=summary_large_image`, `<link rel="canonical">`.
- [ ] Visible H1 plus 3 lines of static text in the HTML. A Preact-only page gives crawlers little to read (**VERIFY** with Search Console "URL inspection" after deploy).
- [ ] "Add to Chrome" button once the store link exists, "Open the web app" as the second button.
- [ ] Add `/fr/` and `/ar/` landing pages (static, one screen each) only after month 3, see 4.4.
- [ ] Add `hreflang` only when those pages exist.

### 1.6 Keywords
Volume data: **not measured**. The three phrases below appear as the names or titles of competing free tools, which suggests people search them: "LinkedIn font generator", "LinkedIn text formatter", "LinkedIn bold italic" ([Postiz](https://postiz.com/tools/linkedin-font-generator), [Typefully](https://typefully.com/tools/linkedin-text-formatter), [Adaptly](https://adaptlypost.com/free-tools/linkedin-bold-italic)). Most of these are marketing pages of larger vendors, so expect hard competition for generic terms.

| Intent | Candidate phrase | Where to use | How to check (free) |
|---|---|---|---|
| Formatting | linkedin text formatter, linkedin bold italic, linkedin font generator | Title, summary, H1 | Google autosuggest; Google Keyword Planner (needs an Ads account, no spend) |
| Preview | linkedin see more cutoff, linkedin post preview, how many characters before see more | Landing sub-page, blog | Autosuggest; "People also ask" |
| Quality | linkedin post checker, linkedin post analyzer, ai tone linkedin | Description, blog | Same |
| Accessibility | linkedin bold text screen reader, unicode bold accessibility | Blog post (low competition, differentiator) | Same |
| Extension | linkedin formatting chrome extension | Description (once) | CWS search box autosuggest |

Method before editing anything: type each phrase into the Chrome Web Store search and Google, write down the top 5 results and their names, then pick a name that is not a copy of any of them. After launch, Search Console (free) shows the queries that actually bring impressions; replace guesses with those at day 45.

---

## 2. First 30 days

Assumptions: store review takes up to a week, so submit early. Pages live and privacy URL working before submitting ([stage0-launch.md](../stage0-launch.md) §3 to 5). Free every day after 16:00 Tunisia time (UTC+1), so launches that need a US morning fit the evening.

### 2.1 Platform rules checked

| Channel | Rule that matters | Source |
|---|---|---|
| Hacker News | Show HN must be something people can try. Landing pages are not allowed. Title starts with "Show HN". Do not ask for upvotes. No uppercase or exclamation marks. | [showhn.html](https://news.ycombinator.com/showhn.html), [guidelines](https://news.ycombinator.com/newsguidelines.html) |
| Product Hunt | Schedule for 12:01 AM Pacific; you can create the page up to 30 days ahead. You cannot ask directly for upvotes, you can ask people to visit and comment. | [PH launch guide](https://www.producthunt.com/launch/preparing-for-launch) |
| Reddit | Each sub has its own rules, and moderators enforce them. General norm is mostly participation, a small share self-promotion. Some subs use weekly promo threads. | [redship 2026 guide](https://redship.io/blog/reddit-self-promotion-rules-2026) (secondary) |
| LinkedIn | See section 5. | |

### 2.2 Reddit subs
Read the sidebar and pinned posts the day before. I could not verify the rules of r/chrome_extensions or r/linkedin through search. One secondary source says r/SideProject is built for feedback and welcomes launch posts ([SaaSCity](https://saascity.io/best-subreddits-for-indie-hackers)); treat it as unverified.

| Sub | Why | Format | Status |
|---|---|---|---|
| r/SideProject | Built for makers sharing projects | "I built X, here is what it does, what I'd like feedback on" | **VERIFY** rules |
| r/chrome_extensions | On-topic | Same, with the store link | **VERIFY** rules |
| r/InternetIsBeautiful | Web app, no signup | Link post to the web app, title is the plain description. This sub is for sites, not extensions | **VERIFY** rules |
| r/linkedin | Audience is the user, but promotion rules are likely strict | Do not post a link. Answer questions about formatting, mention the tool only if a rule allows it | **VERIFY**; skip if unclear |
| r/opensource, r/typescript, r/preact | Technical angle: zero-dependency core, Preact + MV3 | Write about how it was built | **VERIFY** |
| r/privacy | Local-first angle | Only if the post teaches something; no product push | **VERIFY** |

Rule for all of them: one post per sub, never the same text twice, answer every comment for 24 hours, no cross-posting spree.

### 2.3 Calendar

| Day | Do | Done when |
|---|---|---|
| -7 to -1 | Fix listing mismatches (section 0 #4). Reshoot 5 screenshots. Submit to CWS ("Unlisted" first is fine for review). Create the Product Hunt page as a draft and schedule for the chosen day. Record the 15 s GIF. | CWS submitted; GIF in README |
| 1 | CWS approved and set to Public (or still in review: post the GitHub release with "Load unpacked"). Add store link and badge to README and site. Publish GitHub release v1.0.0. Set repo topics and social preview. | Install link works from a clean profile |
| 2 | LinkedIn post #1, build-in-public: the problem (no bold, "see more" cuts you off), 20 s screen recording, link to the web app, store link in the first comment. Written with Foldhook. | Post live |
| 3 | Install it yourself from the store on a clean Chrome profile and run `TESTING.md` §5. Fix anything broken. No promotion today. | Zero install-time errors |
| 4 | Show HN, 12:00 to 17:00 UTC. Title: "Show HN: Foldhook, a free open-source LinkedIn post checker that runs in your browser". Link the web demo. First comment: why you built it, that scores are heuristics (not LinkedIn rules), what is local, what is sent to Google (optional rewrite only). Stay online and answer. | 6 hours of replies |
| 5 | Write down what HN criticised. Fix the cheap items. | Issue list triaged |
| 6 | Reddit: r/SideProject post (check rules). | Replies answered |
| 7 | Reddit: r/chrome_extensions post. LinkedIn post #2: what Hacker News said about it, one fix you made. | |
| 8 | Directories batch 1 (2.4): 5 submissions. | |
| 9 | Post in r/InternetIsBeautiful if rules allow. | |
| 10 | LinkedIn post #3: one post that teaches (the "see more" cutoff, with a before/after you made in Foldhook). | |
| 11 | Directories batch 2: 5 submissions. | |
| 12 | Email or DM 5 LinkedIn creators asking for honest feedback (not for a share). Only people who write about LinkedIn formatting or accessibility. | 5 sent |
| 14 | Product Hunt launch, 12:01 AM Pacific (01:01 Tunisia time, so schedule it, do not stay up). Maker comment ready. Reply to comments from 15:00 Tunisia time on. Do not ask for upvotes. Day 14, not earlier, so the store link, a few reviews and fixes from HN are in. | Launch page live |
| 15 | Post the PH link on LinkedIn only as "launched today, here is what I learned", not as a vote request. | |
| 16-18 | Reply to every review, issue and DM. Ship a v2.0.1 with the top fixes. | Release notes written |
| 19 | LinkedIn post #4: numbers so far (installs, stars, what broke). Only numbers you read from the dashboards. | |
| 20 | Newsletter pitches batch 1 (2.5). | 5 sent |
| 22 | LinkedIn post #5: "The accessibility cost of Unicode bold" with the screen-reader preview. Offers a reason to share beyond promotion. | |
| 24 | Directories batch 3. Awesome-list PRs (2.4). | |
| 26 | French post (LinkedIn) for FR-speaking audience, short. | |
| 28 | Arabic post (LinkedIn), honest that Arabic script has no Unicode bold. Ask what Arabic writers need. | |
| 30 | Review metrics (section 3) against the gate in `stage0-launch.md` §6 (300+ weekly users or 100+ stars). Decide: continue, change message, or stop. Write the decision in the memory log. | Decision written |

### 2.4 Directories and lists that accept free tools
Free status changes. Check each submission page before filling it in. Sources: [Indie Hackers list of 93](https://www.indiehackers.com/post/where-to-submit-your-saas-or-ai-tool-the-list-of-93-directories-catalogues-and-newsletter-websites-9a86fd8fef), [AI directory roundup](https://www.lilachbullock.com/free-ai-tool-directories-to-submit-your-tool/), [PH alternatives comparison](https://aiidelist.com/product-launch-sites).

| Target | Type | Note |
|---|---|---|
| Product Hunt | Launch | Free. Day 14. |
| Peerlist Launchpad | Launch | Reported free; **VERIFY** |
| Uneed | Launch | Free listing exists, paid tiers for speed; reported dev-tools focus; **VERIFY** |
| BetaList | Launch | Sources conflict on whether it is free; **VERIFY** its FAQ first, skip if paid |
| SaaSHub | Directory | Reported free; **VERIFY** |
| Insidr.ai, TopAI.tools | AI directories | Reported free; the AI-tone detector gives a reason to list; quality uneven |
| Indie Hackers | Community post | Product page plus a "what I learned" post |
| dev.to / Hashnode | Writing | Technical write-up of the zero-dependency core and MV3 |
| GitHub awesome lists (chrome-extensions, linkedin tools, privacy tools) | PR | Read each list's CONTRIBUTING; one PR each |
| Chrome Web Store itself | Store | The main channel; reviews matter more than any directory |

Skip paid "submit to 100 directories" services. About 15% of AI directories are usable for free according to one anecdotal source, and some block automated submission ([DEV test of 100 directories](https://dev.to/claudeprime/i-tested-100-ai-directories-heres-which-ones-actually-work-2025-nie)).

### 2.5 Newsletters
I did not verify which newsletters accept submissions or what they charge. Method: for each, open the submit/advertise page, note "free" or "paid", and skip paid ones.
- [ ] Hacker Newsletter style roundups: read how they pick (usually from HN front page, so Show HN is the route).
- [ ] Indie / maker newsletters that list free submission forms (search "submit your product" on each site).
- [ ] LinkedIn-creator newsletters: pitch a useful fact (the accessibility finding, the cutoff test), not the product.
- [ ] Accessibility newsletters: the screen-reader preview is directly relevant. Pitch it as a tool, one paragraph, with the honest limits.
- [ ] French and Arabic tech communities: Tunisian dev groups and French-language maker communities are free to ask; post in your own language.

---

## 3. Metrics without a backend

Principle: the privacy page says no analytics. Do not add any. Use only numbers other people's dashboards already give you, plus opt-in feedback.

| Metric | Where | How often | What it tells you |
|---|---|---|---|
| Weekly users, installs, uninstalls | CWS Developer Dashboard (Statistics) | Weekly | Main health number. Gate: 300+ weekly users. |
| Listing page views to installs | CWS dashboard | Weekly | Listing quality. Change one thing at a time. |
| Ratings and reviews text | CWS | Weekly | Real bugs and requests |
| GitHub stars, forks, clones, referrers | Repo Insights > Traffic (14-day window, so copy to a sheet every 2 weeks) | Biweekly | Developer interest, where traffic comes from |
| GitHub release downloads | Releases page | Monthly | Manual-installers |
| Web app visits | GitHub Pages has no analytics. Use Cloudflare Web Analytics only if you move to your own domain; it is cookieless, but say so on the privacy page first. Otherwise skip. | | |
| Search queries and impressions | Google Search Console on the landing page (free) | Monthly | Real keywords |
| Issue and discussion count | GitHub | Weekly | Support load, requests |
| Opt-in feedback | A "Send feedback" link opening a GitHub issue template or a mailto. A one-question form only if the user clicks it. | | Why people use it |
| Post performance | LinkedIn's own post analytics for your posts | Per post | Which angle gets read |

Do not: add telemetry "anonymous" pings, fingerprint, or log usage in the extension. This would contradict the listing and the CWS data-usage answers.

Tracking sheet (one row per week): weekly users, installs, uninstalls, rating, stars, issues open, posts published, one-line note. Review monthly.

Decision thresholds (suggestions, not research; change them when you have data):
- Day 30: gate from `stage0-launch.md` §6.
- Month 3: uninstall rate not rising, rating of 4.0 or more across at least 10 reviews.
- Month 6: weekly users growing month over month without a launch spike.

---

## 4. Months 2 to 12

### 4.1 Content engine (posts written with the tool)
Each post is also a product demo. Rule: publish the draft's before and after score only when it is a real post you wrote.

| Cadence | Format | Example | Goal |
|---|---|---|---|
| 2 posts/week | Teaching post | "Why your first line gets cut" with the fold preview | Search and shares |
| 1/week | Build in public | "This week: fixed X, 12 new installs" (real numbers) | Trust |
| 1/month | Long-form write-up (dev.to, personal site) | "What the linter checks and where each rule comes from" using `docs/verification.md` | Backlinks, credibility |
| 1/month | Short video (screen recording, 30 to 60 s) | A messy paste to a clean post | Reach |
| 1/quarter | Teardown of an AI-sounding post (your own, or a consenting person's) | Uses the AI-tone detector | Shareable |

Languages: English main channel. French and Arabic posts about once a week each from month 2, written natively, not translated. Say plainly in Arabic posts that Unicode bold is not available for Arabic letters; do not oversell.

The strongest content angle is the honest one in the README: most scoring rules are third-party heuristics, only the engagement-bait rule comes from LinkedIn. That differentiates from tools that claim to predict reach.

### 4.2 Partnerships (zero budget)
- [ ] LinkedIn creators who write about formatting or accessibility: offer a free feature in exchange for honest feedback, no payment, no requirement to promote.
- [ ] Accessibility advocates: ask them to check the screen-reader preview. Their corrections improve the product, and their audience is relevant.
- [ ] Writing and copywriting communities (Slack/Discord groups): answer questions, mention the tool when asked.
- [ ] Open-source: accept PRs for new checks that have a public source; list contributors.
- [ ] Teaching: a free workshop ("Write a LinkedIn post that does not get cut off") in French or Arabic for a local community; it feeds both the product and the teaching goal.
- [ ] Cross-links with other free, local-first writing tools (swap a mention, one line each).

### 4.3 Paid tier: when and how
The README and listing promise free, open, private. Keep all of that free forever. A paid tier must add something, not remove something.

| Trigger (all must hold) | Value |
|---|---|
| 1,000+ weekly users, or 50+ people asking for the same feature | Demand is real |
| Feature that costs you money or time to run, or is clearly for heavy users | Natural paywall |
| You are willing to run support and payments | Solo-dev reality |

Order of options, lowest risk first:
1. **Tips/sponsors** (GitHub Sponsors, Ko-fi): month 3, zero code.
2. **Pay once for a local pro pack** (the "My voice" idea in Stage 1: voice profile, template packs, bulk draft export). Works offline, no server, license check without tracking is the hard part: **decide before building**. A key file validated locally is simple and weak; accept that.
3. **Subscription** only if you add a server feature (sync, team sharing). This breaks "no account", so it needs a separate opt-in product line and a new privacy policy. Do not do this before month 9, and only with evidence.

Do not: gate the linter, the preview or the formatting; add ads; sell data; make the free version nag.

Payments: Tunisia has limits on some processors, so check which payout options work for you (Paddle, Lemon Squeezy and Stripe support differs by country). **VERIFY** before planning revenue.

### 4.4 Quarterly plan

| Month | Focus | Output |
|---|---|---|
| 2 | Fix what launch showed. Search Console review. | v2.1 release; 2 teaching posts/week |
| 3 | French and Arabic landing pages and localized CWS description (CWS supports per-locale descriptions and screenshots; the small promo tile cannot be localized, per the [listing guide](https://developer.chrome.com/docs/webstore/best-listing)). Sponsors link. | Localized listings |
| 4 | Long-form write-up on the linter's sources. Submit to awesome lists missed earlier. | 1 article |
| 5 to 6 | Own domain decision (see `stage0-launch.md` §3: it changes origin, so drafts need an export/import step). Stage 1 feature, free. | Feature release |
| 7 to 8 | Partnership outreach round 2. Teardown series. | 4 teardowns |
| 9 | Re-check the paid-tier triggers. Decide yes or no, in writing. | Decision |
| 10 to 12 | Paid pro pack only if triggers held; otherwise keep growing free. Year review against the metrics. | Annual review |

---

## 5. Risks

### 5.1 LinkedIn terms for extensions that touch the DOM
What LinkedIn says: its help page on [prohibited software and extensions](https://www.linkedin.com/help/linkedin/answer/a1341387) bans unauthorized third-party software, including bots and browser extensions, that "copy data, modify the appearance of, or automate activity on" the site. Consequences named: degraded experience, restricted functionality, account restriction; tools may stop working without notice. A related page covers [automated activity](https://www.linkedin.com/help/linkedin/answer/90586).

Where Foldhook sits:
- The content script adds a toolbar, a score pill and an Insert button on linkedin.com. "Modify the appearance" is wide enough to cover a pill under the editor. I cannot tell how LinkedIn applies it to a tool that does not scrape or automate. **This is a real, unquantified risk. Do not claim it is allowed.**
- It reads only the text of the editor the user types in, and does not scrape feeds, profiles or messages. Keep it that way.
- Insert writes text into the composer on a click. That is user-initiated. Do not add auto-posting, scheduling that posts for the user, auto-commenting or auto-connecting. Those are the clear violations.

| Risk | Mitigation |
|---|---|
| Account restriction for users | Say in the listing and README: "Foldhook is independent; LinkedIn's rules on extensions apply to you." The web app and side panel work without touching linkedin.com, so make the web app the main path and the on-page features optional (a setting to turn off the content script, **check whether it exists**). |
| DOM changes break it | Small selectors, fail silently, no retries or polling loops. Add a "report broken on LinkedIn" issue template. |
| LinkedIn contacts you | Remove the content script in a minor release within days; the studio and side panel remain useful. Keep that fallback ready, in a branch. |
| Trademark | Keep the disclaimer. Do not use LinkedIn logos or blue-box lookalikes in icons, screenshots or promo images. |
| Marketing | Never say "official", "works with LinkedIn's algorithm" or "boost reach". |

I did not read LinkedIn's full User Agreement text, only the help pages above and secondary summaries. Read the current agreement yourself before launch.

### 5.2 Chrome Web Store rejection reasons
Sources: [Troubleshooting violations](https://developer.chrome.com/docs/webstore/troubleshooting), [Program policies](https://developer.chrome.com/docs/webstore/program-policies/policies), [Listing requirements](https://developer.chrome.com/docs/webstore/program-policies/listing-requirements).

| Reason | Foldhook exposure | Mitigation |
|---|---|---|
| Keyword spam in title, summary, description | Medium: the "formatter" rewrite adds searched words | Keep the title to one phrase; "LinkedIn" 5 times or fewer in the description |
| Spam and store placement (vague rejection) | Low | No fake reviews, no review swaps, no install incentives. A family or friends review push can look like manipulation |
| Listing does not match what the extension does | Medium: `LISTING.md` host-permission text vs privacy page (format bar works in any text box) | Make them say the same thing; this is a known open item |
| Excessive permissions or weak justification | Low: `storage`, `sidePanel`, `clipboardWrite`, host `linkedin.com` | Drop `clipboardWrite` if unused (stage0 §4.3); each justification must match the code |
| User data disclosure mismatch | Medium: data usage answers vs Gemini calls | Keep the checkboxes as in `LISTING.md` plus PII, per stage0 §4.3 |
| Broken functionality | Medium on LinkedIn DOM changes | Test the store build on a clean profile; keep selectors defensive |
| Misleading claims | Medium: "score", "health" suggest guarantees | Keep "heuristics, not official rules"; no "boost reach" |
| Single purpose | Low: one purpose in the listing | Do not add unrelated tools (e.g. a scheduler, a profile scraper) to this extension |
| Remote code | Low: none | Keep it that way; no CDN scripts, no `eval` |
| Impersonation / trademark | Low | Disclaimer; no LinkedIn branding |
| Duplicate listings | Low | One extension only; no separate FR and AR extensions (policy says combine, use locales) |

Rejection response plan: read the email's violation ID, fix only that, resubmit with a short note, do not resubmit unchanged. Keep the previous zip so you can roll back.

### 5.3 Other risks
| Risk | Mitigation |
|---|---|
| Score treated as truth | Already stated in the listing and README; repeat it in launch posts |
| Gemini key handling | Session storage by default, "Remember" warns. Shared `github.io` origin issue is in `stage0-launch.md` §3: publish no other Pages project with third-party scripts, or move to own domain |
| Saturated niche (many free generators) | Differentiate on privacy, open source, accessibility warnings, fold preview. Do not compete on font count |
| Solo-dev burnout | Cap support to one slot per day; use issue templates; stop criterion at day 30 and month 6 |
| Launch spike then nothing | Plan content (4.1) before launch, not after |

---

## 6. Checklist: what to do this week
- [ ] Choose one summary and rebuild (1.2).
- [ ] Fix the three listing mismatches in section 0.
- [ ] Reshoot 5 screenshots with captions from 1.4.
- [ ] Add og/twitter tags and shorten the meta description (1.5).
- [ ] Record the 15 s GIF and the 20 s LinkedIn clip.
- [ ] Check CWS name limit and the exact text shown before "Read more" in the dashboard.
- [ ] Open each Reddit sub's rules and the newsletters' submit pages; fill the **VERIFY** cells.
- [ ] Per the repo rule: no commit, push or deploy until Becher approves.
