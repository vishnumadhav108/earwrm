# External sources

These are the outside data sources earwrm depends on (plus the export formats users upload) and what each one allows, checked in November 2026.

- **Verified** means read in the primary source.
- **Unverified** means not confirmed yet. Code can't depend on an unverified claim until someone confirms it.

Update this file in the same PR as any code change that relies on it.

## MusicBrainz (catalog: artists, albums, songs, tracklists)
- **Verified:** core data is CC0, "effectively placing the data into the Public Domain". Supplementary data is CC BY-NC-SA 3.0. [data license](https://musicbrainz.org/doc/About/Data_License)
- **Verified:** the rate limit is about 1 request per second per IP on average, plus User-Agent checks and a global cap. Going over it gets every request rejected with 503 until you slow down. A User-Agent like `App/version ( contact )` is required. [rate limiting](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting)
- **Verified (read 2026-11-16, re-read 2026-12-11):** non-commercial API use is free with an identifying User-Agent. Confirm commercial arrangements before monetization. [MusicBrainz API](https://musicbrainz.org/doc/MusicBrainz_API)
- **Verified (read 2026-11-16, re-read 2026-12-11):** the rate limit is measured **per source IP address**, currently about 1 request per second on average, with a User-Agent that carries a contact URL or email (`Application name/<version> ( contact )`). Over the limit, all requests from that IP get 503 until the rate drops. The audit summarised this as "one call per second per client"; the page says per IP. earwrm's limiter in `src/lib/rateLimit.ts` is per server instance, so see the README note about concurrent lambdas. [rate limiting](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting)
- **Verified:** MetaBrainz asks pre-revenue startups that expect revenue to sign up for a commercial account. Bronze, starting at $100/month, is for "small to mid-size start-ups with public products". The page refers to datasets and the live data feed. It doesn't say whether the hosted API needs one. [account types](https://metabrainz.org/supporters/account-type)
- **What this means:** while earwrm is a free non-commercial service, use the hosted API through the shared limiter (D9). Before earwrm makes any money, get a MetaBrainz commercial account, or run a mirror from their database dumps (see ROADMAP).
- **Verified:** there's a release-group → URL **Review** relationship: "Indicates a page that reviews the release (group) in question, whether it be in text, audio or video form." [relationship](https://musicbrainz.org/relationship/c3ac9c3b-f546-4d15-873f-b294d2c1b708)
- **Verified:** "When an entity is merged into another, its MBIDs redirect to the other entity." [MBID](https://musicbrainz.org/doc/MusicBrainz_Identifier)
- **Verified, and this matters for genres and recommendations:** supplementary data under CC BY-NC-SA (**non-commercial**) includes "tags (including genre associations) and ratings". Genre *names* are core CC0 data. MetaBrainz offers commercial licensing. [data license](https://musicbrainz.org/doc/About/Data_License)
- **Contact MetaBrainz during handoff 01**, not "before monetization", about the hosted API account type and a commercial license for tags and genres. A mirror is a capacity decision, made later based on measured numbers.

## Cover Art Archive (covers)
Already in use. earwrm links covers from `coverartarchive.org` (`src/lib/cover.ts`); it doesn't copy or store them.
- **Verified (read 2026-11-16, re-read 2026-12-11):** the archive makes artwork publicly accessible and asks users to respect creators’ rights. Access does not establish reuse permission. [Cover Art Archive](https://musicbrainz.org/doc/Cover_Art_Archive)
- **What this means:** linking is the current implementation. Review the terms for every use. Any reuse of covers in generated images (handoffs 06b and 10, for example share cards) and any commercial use needs its own review first.

## Wikimedia APIs (rate limits)
- **Verified (read 2026-11-16, re-read 2026-12-11):** limits are per minute and enforced per user. **200 requests a minute** for unauthenticated bot requests with a compliant User-Agent header (and for browser requests), and **10 a minute** for "Unidentified" requests, those "with no identifying characteristics other than IP address". Over the limit the gateway answers 429. The page says the limits "are new in 2026 and are subject to experimentation and change". [Wikimedia APIs: Rate limits](https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits)
- **What this means:** earwrm's Wikidata and Wikipedia calls must always send the same descriptive User-Agent as the MusicBrainz ones. Re-check this page before relying on a number, since the page itself warns it may change.

## Wikidata / Wikipedia (blurbs and critic scores)
- **Verified:** structured data on Wikidata is CC0. [licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)
- **Verified (through a mirror of the property page):** property **P444 "review score"** is "review score received by a creative work". [mirror](https://citygraph.abudhabi.nyu.edu/wiki/Property:P444)
- **Reported, not checked by me:** P447 "review score by" names who gave the score. **Unverified:** how many albums people actually log have P444 data. Handoff 06d samples at least 100 albums and only ships scores if coverage is meaningful.
- **What this means:** critic scores like "Pitchfork 9.0" come from Wikidata P444 where it exists. earwrm shows the score, the publication name and a link out to the review. **It never copies review text.**
- **Verified (read 2026-12-11):** Wikipedia article text can be reused under the Creative Commons Attribution-ShareAlike 4.0 International License (CC BY-SA 4.0), subject to article-specific exceptions. [Wikipedia:Copyrights](https://en.wikipedia.org/wiki/Wikipedia:Copyrights) § "Reusers' rights and obligations → Re-use of text" asks reusers for:
  - **Attribution:** a hyperlink to the page being reused.
  - **Indicate changes:** say in a reasonable fashion that the original was modified.
  - **Licensing notice:** state that the work is released under CC BY-SA and link the licence text. The page names `https://creativecommons.org/licenses/by-sa/4.0/` as a suitable URL.
- **What this means:** Wikipedia lead sentences are used for the release blurb. The release screen shows the sentence with **"From Wikipedia · CC BY-SA 4.0 · Excerpt"** directly under it. "From Wikipedia" links to the article the text was read from, and "CC BY-SA 4.0" links to the licence, each as its own link. The note reads "Excerpt, shortened" when the sentence had to be cut short (`blurbSource.modified`). The article URL is built from the title we read, never from a URL in the upstream response. **A blurb with no source is not rendered** (`creditedBlurb` in `src/lib/types.ts`). Handoff 06b will store source, licence and the modified flag with each blurb. Keep the same credit when it does.
- **Not covered:** images on Wikipedia carry their own licences, and earwrm does not use them. No author list is shown: the page offers a hyperlink to the article as an alternative to one.

## CritiqueBrainz (review links)
- **Verified:** `GET /review/?entity_id=&entity_type=release_group` returns reviews, with `source` and `source_url` and a **license per review** (the documented example is CC BY-NC-SA 3.0). [API](https://critiquebrainz.readthedocs.io/api/endpoints.html)
- **What this means:** use it for extra links. Label community reviews as community. Check each review's license before showing any text.

## Recommendation data (see RECOMMENDATIONS.md)
- **Verified:** Spotify Related Artists, Recommendations, Audio Features and Audio Analysis: "*new* Web API use cases will no longer be able to access or use" them (Nov 27, 2024). [Spotify blog](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api)
- **Verified:** AcousticBrainz stopped collecting data in 2022. Its data is CC0, but MetaBrainz says it "isn't of high enough quality to be useful for much", and its own similarity results "didn't give good results". [blog](https://blog.metabrainz.org/2022/02/16/acousticbrainz-making-a-hard-decision-to-end-the-project/)
- **Verified:** ListenBrainz labs has a similar-artists dataset viewer (`labs.api.listenbrainz.org/similar-artists`). It isn't a documented API, and no license is stated. Don't use it until MetaBrainz confirms the terms.
- **Verified:** pgvector is supported on Supabase. [docs](https://supabase.com/docs/guides/database/extensions/pgvector)
- **Unverified:** how many albums have Wikidata P136 (genre) set. Measure it before relying on it as a CC0 genre source.

## Supabase (platform facts that affect the plan)
- **Verified (read 2026-11-16, re-read 2026-12-11):** "Supabase pauses Free Plan projects that show low activity over a 7-day period". The page says "You can restore a paused project for up to 1 year after it was paused", from the dashboard. A paid plan can't be paused. [project pausing](https://supabase.com/docs/guides/platform/free-project-pausing). Difference noted: an older Supabase knowledge-base article is titled "Restore a project after 90 days of pause"; the current guide says 1 year, so the 1-year figure is used here.
- **Verified:** "Database backups do not include objects you store via the Storage API." [backups](https://supabase.com/docs/guides/platform/backups)
- **Verified:** wrapping `auth.uid()` as `(select auth.uid())` lets Postgres cache the result once per statement. This works only when the result doesn't depend on row data. [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- **Verified:** branching creates isolated per-PR environments with no production data by default. It's billed by usage (Micro compute from $0.01344/hour). [branching](https://supabase.com/docs/guides/deployment/branching)

### Supabase CLI v3 (pinned at 3.0.0, `supabase` devDependency)
Verified 2026-11-05/06 against the installed CLI's `--help` and the [v3 migration guide](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3) and [local and hosted projects](https://supabase.com/docs/guides/local-development/local-and-hosted-projects). The hosted [CLI reference](https://supabase.com/docs/reference/cli) still shows v2 flags (`--linked`, `--local`, `--db-url`). Trust `--help`.
- **Verified:** database commands (`db pull/dump/push/reset/query/diff`, `migration list/repair/up/fetch`, `gen types`, `test db`) target the **local stack by default**. A hosted target needs `--remote` (the linked project) or `--remote=<ref|branch|url>`, placed **last** with `=`. `--linked`, `--local`, `--db-url` and `--project-ref` are deprecated (removed in v4).
- **Verified:** hosted mutations ask first, and the default answer is No. Without a terminal (CI, JSON output, or an AI agent detected) they **fail closed** unless `--yes` is passed or `SUPABASE_YES` is exported in the shell. `SUPABASE_YES` in `supabase/.env` or any project `.env` file is ignored, and piped `y` doesn't count.
- **Verified:** `db pull --remote` can write the remote migration history (it needs `--yes` when it does), so it isn't a read-only way to capture a production schema. `db dump --remote` needs no confirmation.
- **Verified:** without `--password`, a hosted command uses a **temporary login role** created with your access token. The docs don't say how long the role lives or whether it's dropped afterwards, so treat it as a write. `db query` and `migration fetch` have no `--password` flag in 3.0.0.
- **Verified:** `SUPABASE_DB_PASSWORD` is no longer sent to a project other than the linked one.
- **Verified:** the default `db dump` skips the `auth`, `storage` and extension schemas, and includes no data or roles. `--schema auth` dumps the auth schema explicitly (we use it to capture triggers on `auth.users`).
- **Verified:** `supabase start -x <containers>` excludes services. `[analytics] enabled = false` in config.toml stops the `vector` container from starting.
- **Verified:** `db query -o json --agent=no` prints plain JSON rows. In agent mode it wraps them in an "untrusted data" envelope.
- How earwrm uses this: `scripts/db/target.mjs` (see `docs/STAGING.md` § Guards).
- **Verified (3.0.0 `--help`):** `db query --read-only` "Runs the statement in a read-only transaction; a hosted target needs no confirmation". `migration list --output-format json` prints `{"migrations":[{"local","remote","time"}]}`.

### Supabase access tokens (checked 2026-11-06)
- **Verified:** a classic (Legacy) token "carries every permission on every organization and project you belong to". A scoped token "can only reach the organizations, projects, and permissions you choose when creating it". Permissions are per resource (e.g. Migrations, Database, Project Settings), each Read or Read-write. A token never exceeds its account's roles. [PATs](https://supabase.com/docs/guides/platform/personal-access-tokens)
- **Verified:** commands that connect with the database password (e.g. `db push` with `SUPABASE_DB_PASSWORD`) "aren't limited by the token's permissions". Staging CI uses only the bot account's scoped token, never a password.
- **Verified:** on Free orgs, roles are Owner, Administrator or Developer. Project-scoped roles are Team/Enterprise only. [access control](https://supabase.com/docs/guides/platform/access-control)
- **Verified:** Free projects get no automatic backups ("We automatically back up all Pro, Team, and Enterprise Plan projects"). Free users should export with `db dump`. [backups](https://supabase.com/docs/guides/platform/backups)

## GitHub (CI, rulesets)
- **Verified:** tag rulesets can restrict creations, updates and deletions of matching tags. Bypass actors are repository roles (admin, maintain, write), teams, GitHub Apps and Dependabot. `GITHUB_TOKEN` isn't listed as a bypass actor, so the staging tags are moved by a dedicated GitHub App. [rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository)
- **Not documented:** whether repository admins bypass rulesets automatically. STAGING.md asks for a manual push test.
- **Verified:** events triggered by `GITHUB_TOKEN` don't start new workflow runs (except `workflow_dispatch`/`repository_dispatch`). [GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token)
- **Reported, not re-checked here:** scheduled workflows are disabled after 60 days without repository activity. The staging pinger is best effort for that reason.

## Vercel (build)
- **Verified:** `buildCommand` in `vercel.json` "overrides the Build Command in Project Settings", for every deployment of that commit. [vercel.json](https://vercel.com/docs/project-configuration/vercel-json)
- **Verified:** `VERCEL_ENV` (production, preview or development), `VERCEL_GIT_COMMIT_SHA`, `VERCEL_GIT_REPO_OWNER` and `VERCEL_GIT_REPO_SLUG` are available at build time when system env vars are exposed. [system env vars](https://vercel.com/docs/environment-variables/system-environment-variables)
- **Not documented:** clone depth and whether `.git` exists during builds. The preview guard fetches the tag itself and falls back to demo mode if git isn't usable.

## Platform behavior checked in round 3
- **Verified (Supabase Realtime, private channels: Broadcast and Presence):** "Client access policies are cached for the duration of the connection." When access is revoked, a connected client "keep[s] receiving messages until their JWT expires or a new one is sent". **Postgres Changes is different:** it "authorizes every event against each subscriber" through RLS, except DELETE events, where "RLS policies are not applied". [postgres changes](https://supabase.com/docs/guides/realtime/postgres-changes). See DECISIONS D24. [authorization](https://supabase.com/docs/guides/realtime/authorization)
- **Verified (Sentry):** `beforeSend` "applies to error and message events". Spans, transactions, logs and metrics have their own `beforeSendSpan`, `beforeSendTransaction`, `beforeSendLog` and `beforeSendMetric` hooks. Replay and attachment controls weren't on this page (unverified). [sensitive data](https://docs.sentry.io/platforms/javascript/data-management/sensitive-data/)
- **Verified (ListenBrainz), two endpoints:**
  - `GET /1/lb-radio/artist/{seed_artist_mbid}`: "Get recordings for use in LB radio with the given seed artist. The endpoint returns a dict of all the similar artists, including the seed artist". Parameters: `mode`, `max_similar_artists`, `max_recordings_per_artist`, `pop_begin`, `pop_end`. [core API](https://listenbrainz.readthedocs.io/en/latest/users/api/core.html)
  - `GET /1/explore/lb-radio`: takes a prompt and a mode and returns a JSPF playlist. [misc API](https://listenbrainz.readthedocs.io/en/latest/users/api/misc.html)
  - **Unverified:** commercial reuse and retention terms. The integration stays parked until MetaBrainz replies.
- **Verified (Discogs):** monthly Release, Artist, Label and Master dumps, "made available under the CC0 No Rights Reserved license". [data.discogs.com](https://data.discogs.com/)

## Scrobble services (optional 13c)
- **Verified:** Spotify connects to Last.fm natively and scrobbles "from any Spotify app on any device or platform". [track my music](https://www.last.fm/about/trackmymusic)
- **Verified:** Last.fm does **not** auto-scrobble Apple Music on iPhone. Its iOS app offers only "Scan & submit scrobbles manually (works with Apple Music)". Third-party apps (Finale, QuietScrob, Marvis Pro) claim background scrobbling, but their reviews describe it as unreliable.
- **Verified:** web auth is one click, and the session key lasts until the user revokes it. `user.getRecentTracks` returns timestamped scrobbles. [webauth](https://www.last.fm/api/webauth), [getRecentTracks](https://www.last.fm/api/show/user.getRecentTracks)
- **Verified:** the terms are non-commercial only, with a 100 MB usage cap, and attribution is required. [ToS](https://www.last.fm/api/tos)
- **Verified:** `getRecentTracks` takes `from` and `to` ("UNIX timestamp format ... This must be in the UTC time zone"), with `limit` up to 200 and `page`. It needs only an API key, no user authentication. **Verified:** scrobbles happen only when a track is "longer than 30 seconds" and has played "for at least half its duration, or for 4 minutes". [scrobbling](https://www.last.fm/api/scrobbling)
- **Verified (Apple):** a free Personal Team in Xcode can install your app on your own iPhone. Up to 3 devices, and provisioning "will expire 7 days from issuance", so you rebuild weekly. Distribution needs the paid program. [developer account](https://developer.apple.com/help/account/basics/about-your-developer-account/)

## Apple play history on iPhone (optional S-1, D34)
- **Verified:** `MPMediaItem.lastPlayedDate` is "The most recent play date of the media item". `playCount` is "The number of times the user plays the media item". [lastPlayedDate](https://developer.apple.com/documentation/mediaplayer/mpmediaitem/lastplayeddate), [playCount](https://developer.apple.com/documentation/mediaplayer/mpmediaitem/playcount)
- **Unverified:** whether these cover streamed Apple Music songs that aren't in the user's library, and how reliable background refresh is. The iOS spike in ROADMAP item 1 answers both.

## Artist images (06e)
- **Verified (Spotify):** its design guidelines say any Spotify metadata or artwork "must always be accompanied by the Spotify brand", "Don't crop the artwork in any way", and content "must always link back to the Spotify Service". The artwork rules name album and podcast art, so whether they cover artist images isn't confirmed. **Not used**, given those rules plus the 5-user cap and policy limits. [design](https://developer.spotify.com/documentation/design)
- **Verified (Apple):** the Apple Music Identity Guidelines cover badges and lockups ("You must provide a link to Apple Music wherever a badge or lockup is used online"), not API artwork. [guidelines](https://marketing.services.apple/apple-music-identity-guidelines)
- **Unverified:** whether the Apple Music API's Artist resource includes artwork, and what the display terms are (the docs page failed to load). Confirm this in 06e.
- **Unverified:** the Wikidata P18 image property, and the attribution and license rules for Wikimedia Commons reuse (both pages failed to load). Confirm this in 06e.
- **Default:** Cover Art Archive release covers, already in use.

## Pitchfork, Metacritic and other critics
- No official public API was found. The libraries that do exist call themselves "unofficial" and parse HTML ([example](https://github.com/tejassharma96/pitchfork_api/)).
- **What this means:** don't scrape critic sites. Use Wikidata scores and MusicBrainz review links, and let users suggest review links (with moderation). Never show a combined critic score derived from third-party reviews.

## Listening history exports (handoff 07)
- **Note:** the Spotify timestamp is when a stream **ended**, and ms played doesn't prove the stream was uninterrupted (see handoff 07's contract).
- **Verified:** Spotify's "Download your data" delivers JSON files. **Extended Streaming History** covers "the lifetime of your account". Per stream it includes:
  - when the stream ended (UTC) and milliseconds played
  - track, artist and album names, and the Spotify track URI
  - episode and show fields
  - why the track started and ended, and whether it was shuffled, skipped, played offline or in a private session
  - username, platform, country, IP address and user agent

  The plain Streaming History file covers only "the past year". Field names are documented in a "Read Me First - Extended Streaming History" file that comes inside the export. [Spotify: understanding your data](https://support.spotify.com/ca-en/account_payment_help/privacy/understanding-my-data/)
- **Unverified:** the exact JSON field names and how long Spotify takes to deliver the export. Handoff 07a checks both against a real export.
- **What this means:** never upload the username, platform, country, IP address or user agent. Parse in the browser and send only track, artist, album, time, ms played and the track URI.
- **Unverified:** Apple's privacy export (privacy.apple.com) has Apple Music play activity. The file names, the columns, whether it has per-play timestamps, and the delivery time are all unknown. Handoff 07a checks a real export.
- **Unverified:** whether Last.fm offers an official export. If not, users can bring a CSV from a third-party export tool through the generic CSV importer.
- **Legal note:** this is the user's own personal data, uploaded by them, not data taken from a service's API. See DECISIONS D16. That's our reading, not legal advice.

## November amendments AM-30–38 · source checks 2026-12-11

[Historical findings and limits](plan-review/2026-11-16/AMENDMENTS.md) remain dated. Links do not confer rights. Keep unverified claims open, including sources that did not render. Recheck terms at each decision.

- S-1 must establish actual device coverage. A forum report is insufficient. [Apple play history observations](https://developer.apple.com/forums/thread/751255) · [Apple device observations (unverified)](https://developer.apple.com/forums/thread/696318) · [Apple membership](https://developer.apple.com/support/compare-memberships/) · [Expo membership comparison](https://expo.dev/blog/apple-developer-program-explained-free-vs-paid)
- Optional bridges need user authorization and commercial clearance. Last.fm terms could not be reopened. ListenBrainz time bounds are alternatives. Never fetch an entire history to check a release. [Last.fm terms (unverified)](https://www.last.fm/api/tos) · [ListenBrainz API](https://listenbrainz.readthedocs.io/en/latest/users/api/core.html)
- No reliance on streaming APIs for analytics or model training. Verify exports with redacted fixtures, especially Apple timestamps. [Spotify quota](https://developer.spotify.com/documentation/web-api/concepts/quota-modes) · [Spotify policy](https://developer.spotify.com/policy) · [Spotify migration](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide) · [Spotify export](https://support.spotify.com/us/article/understanding-my-data/) · [Apple export](https://support.apple.com/en-us/102208)
- Verify free Cron and Queues eligibility before 06a and service capacity at D2. [Supabase pricing](https://supabase.com/pricing) · [Function limits](https://supabase.com/docs/guides/functions/limits) · [Cron](https://supabase.com/docs/guides/cron) · [Apple authentication](https://supabase.com/docs/guides/auth/social-login/auth-apple) · [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Vercel cron](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- For applicable new personal Play accounts plan for 12 continuous closed testers for 14 days before applying. Confirm current account requirements and distribution costs. Review sign-in, deletion, moderation and platform capabilities before submission. [Google testing](https://support.google.com/googleplay/android-developer/answer/14151465) · [Play registration](https://support.google.com/googleplay/android-developer/answer/6112435) · [Expo pricing](https://expo.dev/pricing) · [Local builds](https://docs.expo.dev/guides/local-app-development/) · [App Review](https://developer.apple.com/app-store/review/guidelines/)
- D36 is a launch constraint, not legal clearance. Keep regions restricted pending current legal review of scope, representation, processing basis, objections, age and safety obligations. UK summaries, representative pricing and Apple free capabilities remain unverified. [GDPR scope](https://gdpr-info.eu/art-3-gdpr/) · [Representation](https://gdpr-info.eu/art-27-gdpr/) · [Processing basis](https://gdpr-info.eu/art-6-gdpr/) · [Objections](https://gdpr-info.eu/art-21-gdpr/) · [Digital Services Act](https://eur-lex.europa.eu/eli/reg/2022/2065/oj) · [Neutral screening](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) · [Representation estimates](https://rep4.eu/) · [Alternative estimates](https://prighter.com/pricing) · [UK guidance (secondary)](https://www.osborneclarke.com/insights/ofcom-publishes-final-illegal-content-risk-assessment-guidance-and-codes-practice-under-uk) · [UK guidance (unverified)](https://www.taylorwessing.com/en/interface/2025/online-safety-update/ofcoms-osa-illegal-harms-statement)
