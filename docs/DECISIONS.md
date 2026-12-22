# Decisions

These are short decision records. To change one, add a new entry that supersedes it. Never edit the history.

## Status index

Added 2026-11-16 (plan review, Q21). This index is the only part of this file that gets edited. Update it in the PR that adds an entry.

| Entry | Status |
|---|---|
| D1–D8 | D47 supersedes entry-owned album reviews in D3 and clarifies D4–6 and D43. Other provisions retained |
| D9 | Accepted, as revised by D21 |
| D10–D12 | Accepted. D47 extends D12 with independent review links |
| D13 | Accepted, clarified by D35 |
| D14, D15 | Accepted |
| D16 | Accepted. Its first rule is revised by D37 |
| D17–D20 | D17–19 retained. D47 supersedes D20 entry-based review permalinks. No old public URLs exist (D49) |
| D21 | Accepted. Its session and raw-row bullets are revised by D37 |
| D22 | Accepted. One sentence replaced by D27 |
| D23 | Historical. Superseded by D25, D26 and D27, except its explanation row |
| D24 | Accepted |
| D25 | Settings and notice superseded by D44. Admin exclusion retained |
| D26 | Superseded by D27 |
| D27 | D44 replaces conflicting training, centering, notice and withdrawal rules |
| D28 | Accepted. Its platform ranking is superseded by D34. Its badge list, labels, data hooks and implementation rules stand |
| D29, D30 | Accepted |
| D31 | Accepted, refined by D41 |
| D32 | Accepted |
| D33–D41 | November record. Apply D42–49 for December changes |
| D42–D46 | D42 replaces timing and spending in D38/40. D43 placement stars are superseded. D47 requires one shared recording rating across all placements. D44 overrides D25/27 training and notice, D45 revises D39, D46 updates D34/37 scheduling. |
| D47 | Current. Supersedes conflicting D3–6, D20 and D43 rules on placements, reviews, listening and edition behavior. |
| D48 | Current, amended by D49. Extends D35 and D47 for reconciliation, links, retry eligibility, local drafts and sign-out. |
| D49 | Current. Amends D48 on 1A recovery and old links. Makes logging clear the queue, an exception to D47. Moves album repeat listens ahead of 04a |

**Read D47, D48 and D49 before D3, D12, D20 or D43.** Earlier wording is retained verbatim for history. The recording owns shared stars and the album review has an independent identity.

**Implementation notes that sit inside decisions:** D20's pointers to handoff 05 and `IDENTITIES.md`; D21's queue metrics; D27 § 10–12; D28 "Implementation rules"; D29's detection job.

**Owner choices recorded outside this file:** the 3.5★ floor (RECOMMENDATIONS § 5); "Early on earwrm" counts logs at any visibility for private eligibility only (handoff 13). Public counts follow D19.

**D1. earwrm is a music diary. Everything in it is logged by the user.**
No automatic listening tracking in this plan. Earlier research showed Spotify's policy against building stats from its data, its 5-user cap, Last.fm's non-commercial terms and Apple Music's missing live data. Together those made tracking a liability, not a feature. Tracking can come back later as an opt-in add-on (ROADMAP) without a rewrite (D6).

**D2. Stay on Next.js + Vercel + Supabase.**
Postgres with RLS, auth, storage, realtime, cron and queues all live with one vendor.

**D3. Diary entries and ratings are separate things (Letterboxd model).**
- A **diary entry** is one listen on one date. You can log the same album as many times as you like, and later logs are marked as re-listens. Each entry can carry a rating, a review, a like and tags.
- A **rating** is your *current* rating for an album or song. Each entry records the rating at that moment, so your rating history is the list of your entries.
- This replaces today's schema, which allows only one entry per user per album.

**D4. Albums and songs both get pages.**
- Songs are MusicBrainz **recordings**. A song page works like an album page, scoped to that song.
- The tracklist on an album page comes from one chosen release of that album (the earliest official release, which is today's logic). Its tracks link to recording pages.
- Song ratings are attached to recordings, so a song rated on the single and on the album is the same rating whenever MusicBrainz uses the same recording for both. Where it doesn't, they stay separate. That's accepted for now.

**D5. Album and song statistics are maintained in the database.**
Average rating, star histogram, number of logs, reviews and likes, and "N people have it queued" live in stats tables. Triggers or a queue keep them up to date, so pages never count rows when they load.

**D6. Leave room for optional tracking later.**
Diary entries have a `source` column (default `manual`). Nothing else gets built for tracking now.

**D7. Enrichment runs in the background, never while a page loads.**
Critic scores (Wikidata), review links (MusicBrainz), tracklists, blurbs and import matching are done by Supabase Edge Function jobs. Supabase Cron kicks them off and Supabase Queues feeds them work. Results are cached in tables with `fetched_at`, and a page shows whatever is cached at that moment.

**D8. Link out to critics, don't copy them.**
Show the score, publication name and a link to the review. Never show review text or combined scores across publications, and never scrape critic sites. Sources are in EXTERNAL-SOURCES.md.

**D9. One MusicBrainz limiter with priority lanes.**
It's shared across all serverless instances. Interactive requests (search, opening a page) always go ahead of background enrichment.
*Revised by D21:* background work gets a guaranteed minimum share so it can't starve.

**D10. Social follows the Letterboxd model: one-way follows.**
You follow people and see their activity. Nobody has to approve a follow request. A private account option (where follows need approval) and blocking cover privacy.

**D11. One visibility model, enforced in the database.**
- `can_view(owner, viewer, visibility)` with `public`, `followers` or `private`. Every sharing policy uses it.
- Anon users can only read rows that are public.
- Each list has its own visibility setting.

**D12. Real URLs for real things.**
`/album/[mbid]`, `/song/[mbid]`, `/artist/[mbid]`, `/list/[id]`, `/u/[username]`, `/u/[username]/entry/[id]`, `/recap/[id]`. Private content never shows up in page metadata or link previews.

**D13. One typed data layer that a mobile app can reuse.**
Components never call Supabase directly. Logic lives in SQL functions and route handlers.

**D14. User-generated content gets moderation from the start.**
Reviews, comments, list text and submitted links all need: reporting, blocking, rate limits, a basic profanity and spam filter on links, and an admin queue. Everything is soft-deleted so moderators can review it.

**D15. Keep the long-term foundations even though they're slower.**
The goal is a solid app over time, not a quick beta. Vishnu decided this explicitly.

**D16. History import is an optional, one-time upload, not tracking.**
Users can upload their own data export (Spotify Extended Streaming History, Apple's privacy export, or a generic CSV) to have past albums logged automatically. Rules:
- Parse it in the browser and upload only normalized play rows. Identifying fields stay on the user's device.
- Imported entries start unrated, are tagged by batch, and can be undone completely.
- Imports never flood followers' feeds.
- This is the user's own personal data, uploaded by them. It isn't Spotify API content, so Spotify's API developer policy doesn't apply directly as far as we can tell. That's our reading, not legal advice, so confirm it before monetizing.

**D17. Videos are postponed.**
YouTube's default quota (100 searches a day) and its storage rules make videos a lot of work for a section that isn't a priority now. The research is in ROADMAP.

**D18. Design system: clean and dark, Geist type.**
The rules live in DESIGN.md. Geist Serif is display-only: it ships in one weight, and Vercel describes it as a face for large sizes. Geist Sans handles UI and body text, and Geist Mono handles data. Extend earwrm’s own visual language and keep branding original. Components use only design tokens.

**D19. Public aggregates count only *effectively public* current ratings.**
"Effectively public" means the rating is public **and** the account isn't private. Each user contributes one vote per album or song: their current rating, and only when it's effectively public. Sparse averages on small albums are accepted. Thresholds like "include private ratings once 10 exist" are rejected, because comparing a page before and after one person's change still reveals their rating. Private and followers-only ratings never affect averages, histograms, counts, "hottest takes" or popularity charts. (What can train recommendation models is set by D27.) Otherwise someone could work out a hidden rating by comparing a page before and after. Every page or image that can show a review or rating gets a leak test.

**D20. Entries vs current rating, plus stable identities.**
- The interaction rules are in handoff 05. In short: rating without logging creates no diary entry, a backdated log doesn't change your current rating unless you choose to, deleting an entry never silently changes your rating, and "rating history" means "Your past logs".
- Identities are defined in `docs/IDENTITIES.md` (handoff 03):
  - album = release group, edition = release, song = recording MBID
  - review permalinks use the entry UUID
  - old usernames and merged MBIDs redirect

**D21. The import suggests listens. It never decides them.**
- Imported data produces **proposals with evidence** that the user confirms.
- Sessions are grouped before dates are assigned, completeness is judged against the matched edition, and ambiguous matches stay unresolved.
- Only system-verified matches enter the shared cache.
- Raw rows are temporary, imports are private by default, and undo keeps entries the user has edited.
- The MusicBrainz queue gives background work (imports, enrichment) a guaranteed minimum share, with metrics: search p95, oldest import age, cache-hit rate.

**D22. Recommendations are built on first-party taste data, then made smarter.**
- The core signals are mean-centered ratings, logs, list co-occurrence and follows, plus CC0 catalog structure.
- MusicBrainz genre and tag associations are non-commercial (CC BY-NC-SA) until MetaBrainz grants a commercial license.
- Spotify's audio features and recommendations endpoints are off-limits for new apps.
- There's no legitimate audio-feature source at scale yet.
- Phase 1 is SQL-based collaborative filtering (handoff 11). Phase 2 is a Python hybrid model with learning-to-rank (handoff 12).
- Every recommendation is explained. *(This decision originally said private data only shapes its owner's own recommendations. D27 replaces that.)*

**D23. Signal eligibility contract.** *(Historical. The "Shared" row is superseded by D26 and then D27, and the user controls by D25. The explanation row still applies.)*
| Destination | Allowed inputs |
|---|---|
| Public averages, histograms, rating charts, "hottest takes" | One **effectively public** current rating per user |
| ~~**Shared** recommendation models~~ *(superseded by D26)* and artifacts (`item_neighbors`, embeddings, MF factors, popularity) | Effectively public current ratings, effectively public **lists**, and public **review text**. Each other signal (follows, favorites, likes, queue adds, events) is added only after its eligibility is written into RECOMMENDATIONS §2 and has a paired privacy test |
| **One user's own** ranking | Everything that user is allowed to see about themselves, including private ratings, private queue adds and their own events. These can only re-order *their* results |
| Explanations that name another person | Only after a fresh check, at render time, that the person and the rating are visible to the viewer and neither has blocked the other |

*(D25 drops the user-facing recommendation controls. The eligibility rules in this table still apply in full.)*

**D24. Realtime is a signal, never the content.**
For **private Broadcast and Presence channels**, Supabase caches authorization for the life of the connection, so revoked access only takes effect when the JWT is refreshed or expires (verified). Postgres Changes checks RLS on every event for each subscriber, except DELETE events (verified). So sensitive channels (notifications, feed) only broadcast a generic "refresh" signal, and the client fetches the actual content through a fresh RLS-checked read. JWT expiry is kept short.

**D25. No recommendation settings. The privacy rules stay.** *(Supersedes the three controls originally listed in D23.)*
earwrm only uses activity to run earwrm itself: personalization and shared recommendations. Nothing is sold or used for ads. Service providers that process data are named in the privacy notice (D27 §7). So there are no on/off switches, which is the same approach Letterboxd and Spotify take.
- Which data can train shared models is now set by **D27**. D19's display rule is unchanged.
- The privacy notice (handoff 04) says plainly that activity is used to personalize and improve recommendations, and that it's never sold.
- Account deletion removes all events, the taste profile and personal recommendations.
- If a user asks to be excluded (for example under GDPR's right to object), a support or admin action sets an internal `exclude_from_shared` flag that the build respects. There's no UI for it. The deadline and legal-review trigger are in D27 §7–8. This is not legal advice.

**D26. All ratings, lists and reviews can train shared models.** *(Historical. Mostly superseded by D27: review text, the support rule, blocks and the wording all changed. Read D27.)*
Visibility controls who can **see** something, not whether it can anonymously improve recommendations. Ratings, lists, reviews, likes, favorites, queue adds and events at any visibility (public, followers or only me) can train shared models, with these guardrails:
1. **Display stays public-only (D19 unchanged).** Averages, histograms, counts, "hottest takes", popular lists and anything else shown as a number or list come only from effectively public data.
2. **Minimum crowd:** an album, song or album pair uses non-public signals only once **k = 5** distinct users have contributed to it (`MIN_PRIVATE_CROWD`, a named constant). Below that, shared artifacts for it are built from public data only. Text embeddings use non-public review text only for albums with at least k reviews.
3. **No attribution:** explanations and "people who rate like you" never name anyone, or show counts, based on activity the viewer can't see. They say "Popular with people who share your taste" instead.
4. **Transparency:** the privacy control copy reads "Private hides it from people. It still anonymously helps improve recommendations." The privacy notice says the same. The admin `exclude_from_shared` flag (D25) removes someone from all shared training.
5. **Blocks:** a blocked user's activity never shapes recommendations shown to the user who blocked them (or the other way around), at any visibility.

**D27. Private numerical activity trains shared models. Promises match what the system can actually do.** *(Supersedes D26 items 2–5 and the D25 notice wording.)*
1. **Inputs to shared models:** ratings, lists, likes, favorites, queue adds and events at **any** visibility. **Review text at any visibility is included too** (the owner's call: a weak signal, but still useful), under the text rules in §12. Bulk imports and backdated edits count as taste signals but never as "next discovery" labels.
2. **Minimum support (k = 5, an experiment constant):** count **distinct contributors to the actual statistic**. That means distinct users per album for item statistics and distinct users who rated *both* albums for pair similarity, so 5 reviews by one person count as 1. **Centering means:** each user's centering mean uses **all** their ratings, public and private. Private ratings therefore influence shared centering and recommendations. **There is residual inference risk:** if enough of a user's other ratings are known, a changed mean can reveal an individual rating. The owner accepted that risk in exchange for simpler, more accurate centering. The support tests only claim protection for the item and pair statistics they actually test. The k = 5 support rule still applies to the actual item and pair statistics.
3. **What each surface may use (replaces D19's "any displayed list" wording):**
   | Surface | Inputs |
   |---|---|
   | Public averages, histograms, counts, popularity charts, "hottest takes" | effectively public only (D19) |
   | Personalized surfaces (For you, Home shelves) and the shared "Similar albums" | shared models trained under rules 1–2, plus the viewer's own data |
   | Explanations, "your circle", anything naming or counting people | only what the viewer can see right now, checked **at read time** |
4. **Blocking** removes, in both directions and **immediately**: visible content, attribution, follower-based signals ("your circle", friends' ratings shelves), and cached explanations. It doesn't remove either user's contribution to shared model training. Blocking controls interaction, not model quality.
5. **Visibility changes:** attribution and block checks happen at read time. Public aggregates for the affected item are invalidated and recomputed **on the privacy write**, or hidden while they're recomputed. Only rebuilding recommendation artifacts waits for the nightly build.
6. **Honest copy, with no "anonymous" or "never revealed" claims.** The visibility picker says: "Private hides it from people. It still helps improve recommendations across earwrm, and it's never shown or credited to you."
7. **Privacy notice (handoff 04), shown before the first event is recorded (05):**
   - what activity is collected, and what optional connected services (Last.fm for badges, iPhone Music-library access) read and keep: only badge results and minimal evidence. Also, confirmed imports keep per-track qualifying evidence (recording plus play-end time) permanently for badges
   - which visibility levels can influence other people's recommendations (all of them, including review text, which is only ever used as album-level blends)
   - the service providers that process data (hosting, database, error monitoring: Supabase, Vercel, Sentry, plus any others added later)
   - how long events and derived artifacts are kept (events for 18 months; artifacts are rebuilt nightly)
   - what happens on deletion
   - the objection route: a contact email, an owner, and a deadline (left out starting with the next nightly build, per §10)
   - Never say "nothing is shared with third parties".
8. **Legal review trigger:** GDPR applicability depends on what earwrm does, not on how many users it has. It applies when earwrm offers its service to people in the EU or monitors their behavior there (GDPR Art. 3(2), as commonly understood; confirm with counsel). So **assess the lawful basis and how objections will be handled before enabling recommendation processing for EU users**, for example by geo-gating EU signups until that's done. The notice and the admin objection route are pieces of the answer, not the whole answer. This is not legal advice.
9. No ad hoc noise or differential-privacy claims. The protections are narrowing the inputs and minimum support.
10. **Exclusion applies to future builds only.** After an exclusion request:
    - the user's inputs **stop being admitted right away**
    - the next nightly build rebuilds **every affected artifact** from eligible inputs, **from scratch rather than warm-started** from a model that contained the user
    - the served version switches, and caches keyed to the old `model_version` expire
    - **Maximum deadline: 72 h.** If a build fails, retry. If the deadline is missed, alert the owner, and as a fallback serve the previous public-only or phase-1 baseline for shared surfaces until a compliant build is live.
    - Whether this timetable satisfies any particular legal objection depends on the case (not legal advice).
11. **Visibility changes for text:** a review keeps training the model when it goes private. Only its *display* and attribution change, right away, under §5.
12. **Text rules** (private text is used **only for recommendation scoring**, with no quotes, extracted descriptors, summaries or attribution displayed. Recommendations are themselves derived outputs, so we don't claim more than that):
    - **Album-level blends only.** Review text is embedded and then averaged into one vector per album. Per-review vectors are never stored in shared artifacts.
    - **At least k = 5 distinct reviewers** before an album's vector includes any non-public text. Below that, it's built from public reviews only.
    - **No display of private text or anything extracted from it:** no quotes, keywords, summaries or "vibe" tags. Visible vibe labels and any generated text come from public reviews only.
    - **Embeddings stay internal.** No API, page, export or OG image exposes them. (Averaging isn't a formal guarantee. If a mean vector and four of its five components leaked, the fifth could be recovered, so keeping vectors inaccessible matters.)
    - **One contribution per reviewer per album** (their latest review), with text length capped before embedding.
    - **Test the 5 → 4 transition:** when a deletion or exclusion drops an album below 5 reviewers, its vector goes back to public-only at the next build.
    - **Private text never goes to debug logs, Sentry or an external embedding API** unless that processor and use are disclosed in the privacy notice. The default is a self-hosted embedding model in the batch job.

**D28. Listening badges are opt-in extras, Apple-first.**
- Badges recognize being early: Release Day (calendar date), Release Weekend (48 h grace), First Week, Full Album Day One, Early on earwrm (logs at any visibility count), OG (logged an artist's first release of any type within its first week; formerly "Day-one fan"), Called it (handoff 13). **Every other feature works without them.**
- **Where the evidence comes from, from strongest to weakest:**
  1. the log's server timestamp, which can't be edited
  2. on-device Apple Music data in the earwrm iPhone app (MediaPlayer `lastPlayedDate` / `playCount`)
  3. Last.fm scrobbles for Spotify users who choose to connect
  4. the user-supplied history import

  Labels are honest: "logged" for log-based badges, "played · source" for play-based ones, and never "verified" for imports.
- **The iPhone app is the main platform, and on-device Apple Music scanning is its headline feature.** Start with a 1–2 day spike on a real iPhone to confirm what `lastPlayedDate` and `playCount` cover (library songs vs streamed songs) before designing anything around it.
- **Spotify users get an optional Last.fm prompt during onboarding.** Last.fm only fetches release windows, raw scrobbles are thrown away, and it's flag-gated by Last.fm's non-commercial terms.
- **Data hooks needed now, because they can't be added later:**
  - full release dates with their precision (06)
  - a server-set `created_at` on diary entries that can never be edited (05)
  - import session windows kept as evidence (07, already planned)
- **Implementation rules (after round 6 review):**
  - `created_at` is protected on **INSERT as well as UPDATE**. The database sets it, and anything a client sends is ignored.
  - Badges use the **release group's original first release date**, never a reissue's, so logging a new reissue can't earn release-window or OG badges for an old album.
  - Each badge stores the date source, timezone, edition and `rule_version`. Recomputing after corrections never reorders anyone's historical "first N" position unexpectedly.
  - **The iPhone scan collects evidence conservatively:**
    - scan on app launch, manual refresh and opportunistic background refresh
    - keep an observation when a matched track's `lastPlayedDate` falls inside the window, and never let later plays overwrite it
    - award only when every required track has qualifying evidence, treating missing evidence as unknown
    - label the reported play time separately from earwrm's observation time
  - Background refresh can't guarantee a scan before timestamps get overwritten, because Apple decides when it runs. The spike finds the major limits, not long-term reliability, so **scanning is a headline feature only once the spike passes**.
  - **Last.fm meaning:** a scrobble means the track was "longer than 30 seconds" and played "for at least half its duration, or for 4 minutes" (verified). So the badge evidence is "each track scrobbled". Tracks of 30 seconds or less are exempt from the requirement.
  - Ownership of a Last.fm account is proven through Last.fm web auth before a badge is awarded. Public profiles alone don't count. Now-playing records are ignored, and window boundaries are tested exactly.
  - **The onboarding badge offer stays behind its feature flag** until at least one play-evidence source works. Before turning on 13c, ask Last.fm about this exact use and what happens to existing badges if earwrm becomes commercial.

**D29. Artist pages, artist follows and new-release alerts.**
- Every artist has a page (06e) with: header, About, your badges for them, a full discography with release-page actions, popular-on-earwrm, reviews from people you follow, related artists, and lists.
- **Images:** Cover Art Archive collages and covers by default. Apple Music artwork or Wikimedia Commons photos only after their terms are verified. Never Spotify images.
- Following an artist (09) creates **new-release alerts**: a popup on the next app open with Listened already, Add to queue or Not now, plus an inbox notification and opt-in push. Detection is one shared daily MusicBrainz job per followed artist, never one per user.

**D30. Only the server writes catalog rows.** *(2026-11-16. Audit Q-02, finding A-002.)*
Clients never insert or update `releases` (later `release_groups`). A route handler validates the MBID, takes the row's fields from MusicBrainz, and writes with the service role.

**D31. Usernames aren't derived from email addresses.** *(2026-11-16. Audit Q-01, finding A-007.)*
New accounts get a neutral default. Before a profile can be public, its owner picks a username.

**D32. The prototype's "Private diary" setting carries into the privacy model.** *(2026-11-16. Audit Q-05, finding A-006.)*
A profile with `settings.privateDiary = true` starts with `privacy.diary = 'private'`.


**D33. Two first-class clients, one backend.** *(2026-11-16. Vishnu's goal; plan review Q1.)*
earwrm is built to last, to the highest quality Vishnu can reach, for people who want to use it and keep coming back. It has two first-class clients on one backend:
- phone apps for iPhone and Android. They are the main experience, and iPhone comes first.
- a website designed for desktop and mobile browsers as its own product, not the phone app in web form.

It works equally well for Apple Music users, Spotify users and anyone who listens elsewhere, and depends on no single streaming service. It costs $0 until Vishnu chooses to upgrade, and going commercial later stays possible. Where an older entry or doc says "personal project", "personal-use" or "Apple-first", this entry wins.

**D34. Badges are service-neutral.** *(2026-11-16. Supersedes D28's platform ranking. Plan review Q8, Q9.)*
- These parts of D28 no longer apply: the words "Apple-first" in its title; "The iPhone app is the main platform, and on-device Apple Music scanning is its headline feature"; and "Spotify users get an optional Last.fm prompt during onboarding".
- Evidence sources are ranked by strength, not by service:
  1. the log's server timestamp
  2. on-device play data in a phone app, where the platform offers it and a spike has shown it works
  3. scrobbles from a scrobble service the user connects
  4. the user-supplied history import
- The scrobble bridge supports two providers, Last.fm and ListenBrainz. It is offered to every user, whatever they listen on. Each provider sits behind its own feature flag and is on only while its terms allow earwrm's use.
- Badges from log timing (13a) ship regardless. Badges from the import (13b), the scrobble bridge (13c) and any on-device scan are built only when two things are known: the people using 13a care about badges, and, for the scan, the spike passed. Vishnu decides then.
- The phone apps' headline is fast logging and the people you follow, not scanning.
- Everything else in D28 stands: the badge list, the honest labels, the data hooks (they are still built in 05, 06 and 07, because they can't be added later) and the implementation rules.

**D35. The client contract.** *(2026-11-16. Clarifies D13. Plan review Q4.)*
iPhone, Android and the website use the backend the same way. The rules live in `docs/CLIENT-CONTRACT.md`, written in handoff 03 before any route. In short:
1. Route handlers accept a cookie session or an `Authorization: Bearer` access token. API paths answer 401 as JSON. They never redirect.
2. Every business rule lives in a SQL function. Each screen's read is one SQL function that any client can call, and the website's server components call the same one.
3. The data core (typed queries and mutations, schemas, `src/lib`) imports nothing from Next.js, the DOM or cookies, so it can become a shared package when the apps start.
4. Writes are idempotent. The client supplies the row's UUID, and a repeated write changes nothing.
5. Once an app is in a store, backend changes only add. Removing something waits until a minimum-version flag has moved old app versions on.
6. A safe subset of the feature flags is readable by every client, so kill switches reach the apps.
7. Push subscriptions for every channel (web push, iPhone, Android) live in one table.
8. Realtime is an enhancement. Every screen works by fetching alone.
9. Account deletion, data export, reporting and blocking are plain API calls every client can make.
10. Design tokens come from one typed, platform-neutral file.

**D36. Sign-ups are limited by region and age at first.** *(2026-11-16. Applies D27 § 8. Plan review Q11, Q12.)*
- Until the public-launch gate, sign-up is refused for people connecting from the EEA, the UK and Switzerland. The Terms say earwrm isn't offered there yet. Public pages stay readable.
- The minimum age is 13, asked with a neutral age screen: one that doesn't hint at the answer that passes.
- Both rules are reviewed together before those regions open. Opening needs representatives where the law requires them, a written assessment of the legal basis for D27's use of private activity, and Vishnu's decision on whether those users get a self-serve objection control (which would change D25). This is not legal advice.

**D37. The import uploads candidate sessions, not play rows.** *(2026-11-16. Revises the first rule of D16 and the session and raw-row bullets of D21. Plan review Q10. To be confirmed at the import-contract gate.)*
- Parsing **and session grouping** run on the user's device. Only candidate album sessions are uploaded: for each one, the artist and album names, the session window, and for each distinct track its name, service track ID and play-end time. Plays that belong to no candidate session never leave the device.
- The server matches names to MusicBrainz, applies the edition and threshold rules, and writes proposals. The rest of D21 stands: proposals carry evidence and the user confirms them; ambiguous matches stay unresolved; only system-verified matches enter the shared cache; undo keeps entries the user has edited.
- Uploaded candidates are temporary, as staging rows were: deleted after confirmation, cancellation or 7 days.
- Before 07 is built, a demand test runs with the first cohort: an "Import your listening history" entry with a "Tell me when it's ready" button. 07 is scheduled from the result.
- A separate, small ratings import (a CSV of album, rating and date) lets people bring ratings from other diary apps. It follows the same private-by-default and undo rules.
- If the contract gate finds that grouping on the device can't support D21's rules, this entry is revisited before 07 starts.

**D38. Phone apps: one codebase, in this repository.** *(2026-11-16. Plan review Q2, Q3, Q23.)*
- Expo / React Native, in this repository, sharing the data core with the website (D35).
- iPhone and Android are built from the same codebase from the start. Only Android's store release follows iPhone's.
- App work (M1) starts after handoffs 06 and 09a-1 and runs in parallel with the remaining web handoffs.
- Sign-in in the apps: email, Sign in with Apple and Google, from M1.
- The on-device scan spike (S-1) is separate, needs no backend, and can run at any time.

**D39. Navigation, friends and the Home feeds.** *(2026-11-16. Plan review Q7, Q26–Q29.)*
- **Phone tab bar, left to right:**
  1. **Home**, with two segments. "Following" is the default until there's enough activity. "For You" is the other.
  2. **Discover:** shelves, charts, popular lists, recommendations, search entry points.
  3. **+**: opens the action sheet.
  4. **Social:** find and add people, follow requests (for private accounts), followers and following, notifications, and an activity feed of likes, queue adds, list adds and follows. Direct messages will live here later.
  5. **Library**, with segments Diary, Lists, Queue and Stats/Recaps.

  Profile and settings open from the avatar in the top corner.
- **Website top nav:** Home, Discover, Social, Library, a Log button, search, and the avatar menu. It uses wider layouts and is designed as its own product.
- **Friends.** Follows stay one-way (D10). When two people follow each other, they are friends. Only friends can message each other. Sections that show people you follow are named "Following", never "Friends".
- **Home › Following** shows only content from accounts the viewer follows (public accounts, and private accounts that approved the viewer), whatever `can_view` allows.
- **Home › For You** may show anything the viewer is allowed to see, ranked by relevance: public content from anyone, when both the account and the item are public, plus content from followed accounts that's visible to the viewer, including followers-only items. It never shows anything `can_view` would hide from that viewer, and never anything from a user blocked in either direction. Before handoff 11, "relevance" means popular and recent reviews of albums the viewer has logged or by artists they follow.
- D19's "effectively public only" rule still governs public aggregates (averages, counts, charts, Discover). It doesn't govern these two personal feeds.
- Both feeds are built per viewer and checked at read time (D24, D27 § 3 and § 5). They are never served from a shared cache. A leak test proves that a private account's items appear in For You only for its approved followers.
- **Social activity feed:** an item appears only if the actor's "Activity in others' feeds" setting is on and the viewer may see the underlying object. Queue adds follow the diary setting. A block removes items at once. The details are settled at the privacy gate before handoff 04.
- **Until 09a-1 ships,** the app opens on Library › Diary, and Home, Discover and Social show "Coming soon".
- **Direct messages** aren't built now and aren't part of handoff 09. They are a planned handoff after 09 (ROADMAP), with their own privacy, blocking, reporting and moderation rules.

**D40. Paid steps happen at named gates.** *(2026-11-16. Plan review Q13, Q14, Q22.)*
- **Domain:** bought before the first invite. The name is chosen before handoff 04b, so public URLs, share images and email links are built against it.
- **Backups:** from the first invite, a weekly scheduled local dump. The database credential is kept in a secure store (for example Windows Credential Manager), never in a script. Supabase Pro is taken at public launch.
- **Vercel:** ask Vercel during handoff 01 PR D2 whether a free public app fits the Hobby plan. Decide the plan at public launch.
- **App stores:** the Apple Developer Program and Google Play registration are joined when the app handoffs need them (M1 and M2). Vishnu confirms each at that point.
- COSTS rule 4 still applies to every add-on.

**D41. A placeholder username is never public.** *(2026-11-16. Refines D31. Plan review Q30.)*
- Every username chosen from handoff 04b on is 3–20 characters from `[a-z0-9_.]`.
- Usernames that exist before then (derived from an email address, or AUD-01's fallback) and the neutral default a new account gets (D31) are temporary placeholders. They stay valid only until the owner picks a username.
- The owner must pick one before the profile can be public, and the pick must satisfy the rule.
- A placeholder is never shown publicly: not on a profile, a review, a feed, a list, a URL or a share image.

**D42. Delivery and cost gates.** *(2026-12-11. Revises D33, D38, D40 and AM-41–43.)*
Three first-class clients share one backend. Build the founder's daily web loop first (1A), invite friends after the 1B gates, cover the December baseline in milestone 2 and go beyond it in milestone 3. Native v1 and Android release are tracks, not product milestone numbers. Prove one shared flow on iOS and Android early after the client contract. Retain the shared Expo codebase, iPhone-first distribution and email, Apple and Google sign-in plan. Full app work can overlap web work after the core loop and follows. S-1 remains separate. No spend without specific approval, even at a named gate. If a gate needs paid infrastructure, keep it closed. Never trade away recovery, accessibility, integrity, privacy or moderation for speed.

**D43. Catalog and intentional actions.** *(2026-12-11. Extends D4, D5 and D20.)*
An album has stable internal identity and a release-group mapping. Preserve the exact edition when known. Track feedback belongs to an edition placement (including disc and position) linked to a recording. A single and LP can have different feedback for the same recording. Independent song feedback stays recording-based. One current vote per user per album. Preserve picks, editions and history across merges. Confirm the identity contract before dependent routes, architecture or schema work. Ratings, likes, queue, rotation and favorites are independent. Only an explicit listen or confirmed import creates a dated entry.

**D44. Recommendation controls and eligibility.** *(2026-12-11. Supersedes D25's no-settings rule and conflicting D26/D27 provisions, especially D27 §§1–2, 6–7, 11–12.)*
- Give plain-language controls before collection. Separate personal ranking, public display, broadcast and shared training. Visibility never implies consent to use imported history. Never use private notes or messages for shared training.
- Exclude non-public review text by default. No private-text training path is approved. Private and followers-only numerical inputs and imported activity require affirmative opt-in for shared use, including pre-existing data. An absent choice means excluded. Confirm control granularity, eligible public text and notice before collection. Record no unapproved training events.
- Filter before normalization, centering, support counts, embeddings and evaluation. Keep D27's applicable minimum support, explanation, revocation, deletion, versioning and 72-hour failsafe. Re-check eligibility at build time. Withdrawal or loss of visibility removes eligibility unless separately authorized. Invalidate public display immediately and rebuild affected artifacts. Respect the admin exclusion regardless of user settings. D19 public statistics remain effectively public only.
- Preserve D24, D32, D36 and the distinction between viewer-specific feeds and public aggregates. Test owner, approved, pending, stranger, blocked and signed-out access after privacy changes on every surface including notifications, widgets, exports and share previews. Never expose hidden counts through badges.

**D45. Queue and navigation.** *(2026-12-11. Revises D39, Q7 and Q29.)*
Make Queue central and useful with zero follows. Hide unavailable destinations and empty reservations. Evaluate Home, Discover, +, Queue, Library on phones and moving social tools to Home, notifications and profiles. Validate against the existing map before selecting the layout. Desktop gets its own layout. Keep D39's relationships, feed eligibility and mutual-only future messaging. Keep the diary reachable before Home is useful.

**D46. Product scope and retained roadmap.** *(2026-12-11. Refines D34 and D37 timing.)*
Use the product acceptance cases in ROADMAP.md. Build each capability with original design and independent implementation. Confirm rights, commercial compatibility, cost and platform evidence. Explore free access to utility features without committing to pricing. Portability imports belong to milestone 2 and do not depend on demand for streaming history. Keep the latter in milestone 3 with D37's contract, confirmation and demand gates. Retain the original long-term features, conditional evidence integrations and data-volume gates.

**D47. Recording ratings, editions and independent actions.** *(Founder approval, 2026-12-15. The original D43 decision above is retained for history. Its separate placement stars and the earlier entry-owned review model are superseded.)*

- One editable rating per person and recording, everywhere that recording appears. Contextual track hearts, picks and rankings can reference placements. Keep an independent recording diary. Separate live, acoustic, remixed and re-recorded performances. Never equate recordings by fuzzy metadata alone.
- One stable album identity per mapped release group, distinct editions and a deterministic original official default. Ordinary search groups albums. Explicit edition searches and accessible selection open that edition. A display change cannot rewrite known editions on listens or reviews.
- One current main rating in 1A. In milestone 2 allow opt-in edition overrides. Label inherited versus explicit values. Main edits update only inherited displays. Removing an override restores inheritance, including unrated. Only the eligible main rating contributes to album aggregates, at most once per user.
- Queue exact editions independently, with conflict choices and safe undo as specified in 05. Rating, listening, reviewing, liking, queueing, favoriting and rotation are independent actions. Offer explicit Log and Rate. No inferred listens from any other action, ownership or playback. Imported listens require confirmation.
- One primary editable review per person and album, independently addressable even without a listen. It may identify a different edition after editing. Keep the review ID, links and eligible interactions, mark edits and omit public revision history. Deleting a listen leaves the review and current rating intact. Keep same-day intentional repeats and local dates distinct from retries.

These are behavior requirements. The 03 identity, reconciliation, schema and client designs remain subject to review. Preserve D19, D24, D35 and D44.

**D48. Reconciliation, permanent links and recoverable writes.** (Founder-approved behavior, 2026-12-15.) Extends D35 and D47. Supersedes earlier unresolved retry windows, blanket offline deferral and manual approval for every catalog collision. Automatically reconcile confirmed identities only. Preserve originals, reversible provenance, all distinct listens, the latest unambiguous rating and primary review, private recovery and interaction ownership. Disputes, ambiguous order and irreconcilable conflicts require resolution. Review UUIDs and permanent links are independent of listens. Never expand access.

Milestone 1A includes local private drafts, pending writes, automatic sync within seven days, atomic receipts retained for thirty days, version conflicts and account-safe recovery. Milestone 2 adds private cross-device drafts. See IDENTITIES and CLIENT-CONTRACT for acceptance rules. Automatic reconciliation requires validated exact MusicBrainz identities of the appropriate entity type or verified official MusicBrainz redirects. Fuzzy matches and provider signals alone never qualify. In 1A unfinished drafts remain private and local only. Warn before sign-out and allow cancellation or explicit discard. Lock on authentication expiry for same-account recovery. Implementation, schema and wire design still require review.

**D49. Lighter 1A recovery, earlier repeat listens and queue clearing.** *(Founder choices, 2026-12-22. Amends D48. Adds one exception to D47.)*

- **1A recovery is lighter.** 1A has drafts on the device, clear errors, a manual Retry that can't create a duplicate, and a warning instead of overwriting newer changes. Automatic background retry, stored receipts and two-device conflict screens move to before friends beta. Everything else in D48 stands.
- **Retries stay safe without receipts.** A late retry never restores a deleted listen or reapplies its rating. The database checks versions for every write, including deletes, combined saves and Undo, so writing to a table directly can't get around them. What Undo needs is kept in the database, for the latest log only.
- **Repeat listens come earlier.** An album-only, owner-only version ships straight after the 03a data layer, as handoff 05a-1. The rest of 05a keeps its place.
- **Existing entries convert directly.** Each becomes one listen. Keep the originals and allow manual correction. Never invent an edition, rating or review. All of them convert in one step when the new diary opens, and anything written meanwhile is refused with its text kept.
- **Logging clears the queue.** Logging a listen always removes that album from the queue, with no setting. This is an explicit exception to the independent actions in D47. Once ratings and reviews are separate from listens, they don't remove it. Until then, saving a rating or review still counts as logging, as today. Queue writes move into versioned functions in 05a-1, so an out-of-date tab can't put the album back.
- **No old links to support.** The app has never had public review or entry pages. Drop the compatibility work for them in D47 and D48. New ones get permanent IDs.
- **Undoing a catalog merge keeps later edits.** It changes where records appear, never what they say.
- **The phone proof doesn't block the web alpha.** The shared Expo proof runs on its own track and must pass before native feature work.

See CLIENT-CONTRACT, IDENTITIES and handoff 05a-1 for the testable rules. Schema and implementation still need their own review and approval.
