# earwrm roadmap

[Run order and release gates](README.md) · [Decisions](DECISIONS.md) · [Product acceptance](#product-acceptance-by-handoff)

## 1A · Personal alpha

A daily web diary for the founder. From phone and desktop, find an album quickly by title or artist, distinguish editions, check the tracklist, queue and reorder it, log it twice on different dates and twice on the same local date, rate and review it, favorite it and reopen it after signing back in. One retry must create one entry. An interrupted save must visibly fail, keep what was typed and allow a manual Retry (D49). Test undo, simultaneous edits, local dates, keyboard actions and recovery. Album repeat listens arrive first, in 05a-1 after 03a. This is an incremental checkpoint in 03, 04a, 05 and 06. The phone proof runs separately and doesn't hold it up. No second store, throwaway app, public profiles or external invitations.

## 1B · Friends beta

Before invitations, add automatic retry, stored receipts and two-device conflict screens (D49). Complete the README gates for accounts, audit fixes, backup and restore, moderation, mail, notices, age and region policy, monitoring and access control. Make the product useful alone with an optional first-minute rating grid, shareable profile, independent Top 5 and rotation of up to five, private release notes, early personal statistics and a fast save/log flow. On a phone, have a friend queue a real recommendation, open the preferred service, return, log, favorite a track when available and reopen the app to verify persistence. Repeat on desktop. Test authorized activity from a second account. A non-follower must see only eligible content. Collect actual cohort feedback before expanding.

## 2 · Music, discovery and community

Use the 42 outcomes as the acceptance checklist, including 1A and 1B evidence. Reuse the following handoffs.

- **03/05/06:** authorized album and track previews, persistent player and ranked playback, track likes/ratings and community standouts, exact edition reviews, alternate art, release-specific feedback, provider links, barcode scanning, missing releases and contributions. Complete artist, label, genre, release and song surfaces, advanced filters and browsing.
- **04/05/08:** deeper queue organization, tags, notes, drafts, showcase, ranked and unlisted lists, challenges and annual voting. Keep unlisted access distinct from follower permissions.
- **09/11:** direct recommendations with inbox and opt-out, compatibility, expanded feeds, notifications, comments, moderation, new releases, taste suggestions and sparse-data fallbacks. Direct recommendations do not require messaging.
- **07d/10:** archive and CSV imports, list import, selective round-trip exports, personal stats, retrospectives and sharing. Require a consented sample for each diary format.
- **Native v1 / Android release:** deliver the shared core flows on real devices, quick actions, accessible native controls, dashboard, sharing, deep links, push, widgets, translation and offline retry where applicable. Test each platform independently.

## 3 · Personalization and integrations

Retain 07a–c Spotify and Apple Music history imports, advanced personalized ranking, independent recording diary, advanced listening analytics, discovery and compatibility, queue experiences, personalized recaps, 12 and later recommendation phases, 13 achievements and optional integrations, mutual messaging and artist communities. The original ideas below remain tracked, including those still conditional.

## Cross-milestone tracks and original backlog

1. **Phone apps: iPhone first, then Android** (D33, D38). Expo / React Native in this repository, with native modules where needed, on the same backend under the client contract (D35). The website stays a first-class client throughout.
   - **S-1, the scan spike.** It needs no backend and can run at any time. **A 1–2 day spike** on a real iPhone (a free Personal Team is enough). Measure library vs non-library streams, downloaded vs streamed tracks, skips, repeat plays, offline playback and later sync, plays on another device, how fast timestamps and counts update, and behavior with background refresh unavailable. Also: what do `MPMediaItem.lastPlayedDate` and `playCount` cover (library vs streamed songs), how often does background refresh run, and how should a scan before a replay be handled? Record the findings in EXTERNAL-SOURCES. The result decides whether an on-device scan is ever built (D34).
   - **Native v1, phone app v1.** Starts after core 06 and 09a-1, in parallel with the remaining web handoffs. Sign-in (email, Apple, Google), onboarding, Home, Discover and search, album, song and artist pages, the logging sheet and quick log, Library (diary, lists, queue), the Social people tools, profile, settings, account deletion, report and block. iPhone and Android build from day one. iPhone goes to TestFlight first.
   - **Android release, Android store release.** A closed test on Google Play, then production.
   - **After that:** push notifications on both platforms (the table comes from 09a-2), home-screen widgets ("friend just reviewed…"), and, only if D34's conditions hold, on-device scanning for "Log this?" suggestions and Full Album Day One badges (evidence source `device`).
2. **MetaBrainz commercial account or a MusicBrainz mirror.** One of these is required before earwrm makes any money (EXTERNAL-SOURCES).
3. **Videos on album and song pages** (music videos, reviews, reactions). Postponed in D17. What I found:
   - **Verified:** YouTube Data API gives 100 `search.list` calls a day by default. `videos.list` costs 1 unit. Apps can't cache or store YouTube video files, so use the embedded player only. [quota](https://developers.google.com/youtube/v3/determine_quota_cost), [policies](https://developers.google.com/youtube/terms/developer-policies)
   - **Unverified:** the 30-day limit on storing API data and the 7-day deletion rule. Those came from a summary of the policy, so read the live policy before building.
   - **Unverified:** MusicBrainz recording → music-video URL relationships.
   - **Plan when this comes back:**
     1. Start with music videos linked in MusicBrainz, which cost nothing.
     2. Add links users submit, with moderation.
     3. Add a small daily search for review and reaction videos, popular albums only.
     4. Apply for more quota through YouTube's compliance audit once there's traffic.
4. **More import sources:** ListenBrainz export, Last.fm (via CSV) and other diary apps, where their terms allow it.
   - 07d ratings CSV and archive imports follow D46.
5. **Optional live tracking (opt-in).** The research is in the git history of `docs/`. If it ever comes back, it fits into diary entries with `source != 'manual'` (D6) and builds on the import matching from handoff 07.
   - Android notification access is unverified. Review platform rules before considering any opt-in tracking.
6. **Ideas from your notes, not scheduled:**
   - new music night
   - artist communities and community camps
   - the worm that grows the more you log
   - swipe-to-queue discovery (the "Rate your imports" flow from 07 is a first version of this)
   - Timely new-release alerts for followed artists
7. **Recommendations phase 3** (RECOMMENDATIONS §4 and §7): sequence-aware models, two-tower retrieval in pgvector, real-time updates, **context-aware calibration** (S3, contextual bandits) and **LLM-generated personal shelves** (S5). **Audio embeddings only after a legal review** of whichever audio source gets used: Spotify's audio endpoints are closed to new apps, and AcousticBrainz is frozen and low quality.
8. **Scale:** partition `diary_entries` and `interaction_events`, make stats updates incremental, and put public album and song pages behind a CDN or ISR.

9. **Direct messages: a planned handoff after 09** (D39). Only friends (two people who follow each other) can message each other. Placement follows navigation testing (D45). Not built now, and not part of handoff 09.
   - **Fixed rules:** message content never trains recommendation models (D27 covers activity, not messages). Realtime carries a refresh signal only (D24). Blocking ends the conversation in both directions.
   - **Decisions it needs from Vishnu before a plan:**
     - the minimum age for messaging
     - text only, or links and images too
     - whether albums, reviews and lists can be shared into a message
     - how long messages are kept, and the unsend and delete rules
     - server-readable or end-to-end encrypted (reporting needs a moderator to see reported messages)
     - what a report shows a moderator
     - what blocking or unfollowing does to an existing thread
     - what a push notification may show
     - read receipts and typing signals
     - rate limits
     - what data export and account deletion do with messages
     - one-to-one only, or groups
     - a legal check before the EEA and UK open (D36)

## Product acceptance by handoff

Use these cases with the release gates above and in [the run order](README.md). Record web, iPhone and Android evidence with each feature, including test or PR, device, state and reason for any platform exception. Distinguish pending, blocked, partial and verified work. Check signed-out and signed-in use, empty and failed states, retry, accessibility, revocation and restricted access. A working link alone cannot verify playback. Deliver the utility of these features independently of any pricing decision. Before marking a milestone complete, exercise every applicable account tier on web, iOS and Android with authorized access. Check settings, less visible controls, translation, notifications, migration and accessibility. Record gaps, task time, catalog coverage, match accuracy and save reliability.

### Account, navigation and privacy

- **R06 · 03** Give each web destination a shareable URL and predictable Back behavior. Verify desktop and phone layouts, keyboard navigation, web installation, demo access and signed-out browsing limited to eligible public content.
- **R07 · 02/04** Migrate an existing account without losing data. Test registration, email confirmation, recovery, settings, export and deletion. Require a chosen public username before sharing.
- **R03 · 04** Enforce separate rules for viewing, broadcasting, unlisted URLs and private recommendations. After a block or visibility change, check profiles, feeds, notifications, widgets, link cards, statistics and exports. Preserve private data and exclude notes from social features and training.
- **R42 · 04** Make help searchable. Explain limits, data use and account controls. Provide problem reports, feedback and a contact route. Membership badges, subscription controls and early access need a separate pricing decision.

### Finding and identifying music

- **R01 · 03/05** D47. Verify two editions, two versions and a bonus track. Rate a recording 4★ on a single, edit it on an LP and see the edit on both, a deluxe edition, compilation and soundtrack. Test separate live, acoustic, remix and re-recording scores even with similar metadata. Retain placement IDs, provider references, disc and position for contextual feedback. Preserve independent song history. Confirm identity before implementation.
- **R08 · 03/06** Find a release by title or artist, distinguish namesakes and editions, and queue from results. Verify art, date, artist, tracklist and listening links on the release page. Collapse ordinary results by stable album. Test original official default and fallback, direct edition search and keyboard-accessible switching without rewriting history.
- **R05 · 03/06** Preserve entries and feedback during remapping, catalog merges, removals and provider outages. Distinguish a cache miss, confirmed absence and temporary failure. Sample four new-release Fridays.
- **R13 · 06** Open a preferred streaming service or switch to another. For friends beta, resolve an album link from at least one verified source and offer a clear search fallback. Start preview feasibility now. Wider link coverage and the persistent player belong in milestone 2.
- **R18 · 03** Accept Spotify, Apple Music, Tidal, Deezer and Bandcamp URLs, plus MusicBrainz IDs and links for albums, artists and labels. Search barcodes by typing or native camera scan. Support a keyboard shortcut, autocomplete, recent queries and recently viewed items.
- **R19 · 06** Check for duplicates before taking missing-release requests by source URL or ID, including permitted Discogs references. Route unresolved items to review. Credit sources for submitted links, corrections and descriptions.
- **R20 · 06** Let readers enlarge art, switch editions and find original titles, aliases, linked descriptions and track credits for production, mixing and mastering. Attribute press links and permitted score data. Handle submissions and removals.
- **R21 · 06/09** Connect artist and label pages to discographies, genres, latest and upcoming releases. Show catalog progress, eligible averages, follow controls and preferences per follow.

### Queue and listening diary

- **R02 · 05** Describe and test the effects and undo behavior of a heart, rating, listen, review, queue save and rotation change. Offer one action to log and rate. A rating alone creates no dated listen. Allow old favorites back into the queue. Include favorites and onboarding. Test an unrated listen, a standalone review and all independent actions under D47. Logging always clears the album from the queue, and rating or reviewing never does (D49).
- **R09 · 05** Verify adding, removing, moving and revisiting queued records, logging from the queue and undoing changes. Refresh after success, concurrent edits and simulated failure. Surface errors and recover without duplicate writes. Reject same-edition duplicates. For other editions test Keep both, targeted Replace in place, Undo and Cancel with multiple candidates.
- **R10 · 05** Log repeat listens and past dates, set half-star ratings, like independently, write and edit reviews, and inspect the date-ordered diary and personal history. Test late-evening entries and backdating. Separate intentional same-day repeats from retries. Deleting a listen preserves the review and current rating.
- **R11 · 04/05** Choose a Top 5 independently of up to five records in rotation. A release note is visible only to its owner.
- **R24 · 05** Search within a collection, list or discography. Configure queue insertion, move to either end, show upcoming releases on a timeline and browse by availability. Keep the originating review, list, profile or recommendation private.
- **R25 · 05** Tag saved releases before listening, plus logs, reviews, lists, artists and labels. Browse tags. Follow D49 for local private recovery in 1A and private cross-device drafts by milestone 2. Recover a draft with text, date, rating, tags and standout picks intact.
- **R16 · 05/06** Like and rate tracks separately from albums. Show duration, eligible mean and count. Filter profile feedback by year, rating and likes. Rank standouts per entry and explain community picks with minimum support and a breakdown.
- **R17 · 05/06** Keep edition title, date and art with an edition review. Offer alternate art on personal posts and lists. Reconcile track picks when switching editions and blur sensitive covers by default where appropriate. Edit the one album review in place across editions. Preserve links and interactions. Test a 4★ main score, 5★ deluxe override, main edit, inheritance, override removal and just one eligible main vote.

### Playback and discovery

- **R04 · 03/06** Assess previews, outgoing links, catalog data, credits, genres, artwork and press separately. Verify rights independently for each use. Availability elsewhere grants no rights. Record permitted platforms and territories, attribution, cost, commercial rights, retention and quotas. After authorization, measure 30 releases spanning new, obscure, international, explicit, clean, live, remix and deluxe cases. Record correct and false matches, gaps, response time and regional differences. Reject uncertain clips.
- **R14 · 06** Where licensed, let a listener start a 30-second sample without a paid music account. Offer a track, album sequence, reviewer ranking or community highlights first from the cover menu. Handle missing and region-restricted clips.
- **R15 · 03/06** Keep one mini-player across routes with pause, resume, previous, next and close. A new selection stops the old clip. Keep touch controls above navigation and suppress shortcuts inside editors. Test interruptions and retries on real phones. Never log automatically.
- **R22 · 11** Browse music, artists, labels, genres, lists, people and reviews. Provide trending, upcoming, new, anniversary, popular, top-rated, high-consensus, random and taste-based discovery. Apply evidence minimums and fallbacks for sparse data.
- **R23 · 03/06** Filter by year, decade, date interval, genre, format or type, availability, duration, stars, likes, reviewed, unrated, queued, listened and tags. Support multiple selections, all-match and untagged queries. Show counts. Sort by popularity, duration, rating, title or artist. Remember each view's settings including art-only grids and hiding or fading items.

### People, collections and community

- **R12 · 04/09a-1** Find and follow people, approve requests, block, report and moderate. Show chronological activity. Verify a friend's activity cannot expose a hidden entry.
- **R28 · 04** Support bio, avatar, links, pronouns, favorites, rotation, tagged activity, pinned lists and reviews, rating distribution and followers. Redirect prior usernames safely. Use only mutually eligible data for compatibility and explain insufficient overlap.
- **R29 · 09** Give Home shortcuts, Following, grouped activity, fresh-item indicators, friends' likes and trending lists and reviews. Filter releases and review length, and explain suggested connections.
- **R30 · 09** Recommend albums directly without a messaging dependency. Keep sent history and a recipient inbox, preserving multiple senders. Notify only for allowed responses. Exercise private listens, opt-out, rate limits, unfollow and block.
- **R31 · 09** Support reactions, comments and direct replies on reviews, lists, releases including upcoming music, artists and labels. Link mentions of people, releases, artists, labels and lists. Include hover cards with accessible touch alternatives, links, translation and moderation.
- **R32 · 09** Configure in-app, push and email delivery. Include weekly release digests, upcoming alerts, filters by release type and followed artist or label, replies, mentions and challenges. Test unsubscribe, multi-device delivery and deep links.
- **R26 · 08** Create ranked or unranked lists with descriptions, notes, exact positions, drag and keyboard ordering. Track progress, source credit, cloning, likes, comments and pins. Test public, private and unlisted sharing independently.
- **R27 · 08** Turn any list into a scheduled challenge. Configure pace, schedule, prior-listen rules and reminders, support skip and log, and show progress without accumulating missed days. Specify what happens when a source changes, disappears or loses access.
- **R33 · 06/10** Generate rich links and customizable images for reviews, diary entries, Top 5, rotation and lists. Make rank, title, artist and preferred art optional. Check metadata and exported images for private information.
- **R34 · 08/10** Seed a private annual ballot from rankings or ratings. Explain eligibility by original release year and exclusions. Accept five to 25 qualifying entries. Use a test clock for a full cycle from opening through the edit window, deadline and closing. Verify minimum support, ranked results, critics’ picks and year-in-review pages.

### Moving data and understanding listening

- **R35 · 07d** Provide distinct import adapters for a rated-release catalog export and an annual album rating/review archive, plus Discogs collections and wantlists and generic CSV. For each archive test source IDs, artist and release fields, its own rating scale, missing dates and optional review text against a redacted fixture. Use consented fixtures for each source. Map into listens, queue, tags or lists. Ownership cannot prove a listen. Preview duplicates, allow manual search or skip, preserve existing data and subsequent edits, tag batches, report results and support undo.
- **R36 · 07d/08** Bring in lists from pasted text, permitted links and CSV. Preserve notes and ranks, confirm append or replace before writing, and handle duplicate IDs and missing music.
- **R37 · 04/07d** Offer selective CSV with stable IDs for queued and listened records, ratings, reviews, dated entries, standouts, liked releases, liked and rated tracks, list entries and follows. Test synthetic round trips. Support migration of a full third-party diary archive once a consented sample is available.
- **R38 · 10** Show lifetime and annual genre, decade, listening and rating trends. Separate ratings from listens. Respect visibility in all personal views and shared results. Start the current year private, offer optional sharing and past years, and build the community retrospective only from eligible public data.

### Phone and web delivery

- **R39 · 03/native** Verify shared contracts across web, iPhone and Android. Include Apple, Google and email sign-in with confirmation, deep links, sharing, push, D48 offline retry and account isolation, pull-to-refresh, user choice of light or dark theme, shortcuts, haptics and user-selected app icons where supported.
- **R40 · Native** On physical phones, verify a dashboard with rotation, queue, suggestions and up to four pinned lists. Test iOS sharing to Instagram Stories and on-device translation of reviews and comments where supported.
- **R41 · iPhone** Offer three widget sizes for queue and rotation. Select items for oneself or a mutual friend. Invalidate stale content immediately when access changes.

Keep batch list actions and additional filters on the later roadmap. Last.fm import depends on export access and permission. No paid plan, provider or audio integration is approved by these cases.
