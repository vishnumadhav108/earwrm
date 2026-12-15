# 04b · Profiles

**Branch:** feat/04b-profiles

**Depends on:** 04a applied and verified in production, domain name chosen. Storage migration first. Keep public access gated through 04c. Use synthetic data to test public pages.

**Read:** `docs/ARCHITECTURE.md` §4 (Identity and privacy) and §7, and DECISIONS D10 and D11. Also D35–46, the current release gates and CONVENTIONS. Use migration-only PRs before dependent app releases.

## Tasks

2. **Storage:** `avatars` and `banners` buckets. The user can only write under their own `user_id/` folder, and reads follow profile visibility. Resize on the client before upload (avatar 512², banner 1500×500), **and enforce maximum size and allowed MIME types in the bucket configuration on the server**, since browser resizing can be bypassed.
3. **Edit profile** (from your own profile → Edit):
   - avatar and banner pickers with crop
   - display name, username (live availability check), bio, accent, links
   - showcase editor: turn widgets on and off and drag to reorder them. Widgets available now: Favorites (top 5), Recent logs, Lists, Stats summary (diary counts). Later handoffs add Pinned review, Pinned list, Top artists, Ratings spread and Latest recap.
4. **Privacy settings:** a "Privacy" section in Settings with a Public / Followers / Only me control for each item in ARCHITECTURE §7, plus the Private account toggle. Each one has a short line explaining who can see it.
5. **Public profile page `/u/[username]`:**
   - Server-rendered, with an OG image (`next/og`, check the Next 16 docs) showing avatar, name and top favorites.
   - Signed-out visitors see what `public` allows, with a "Join earwrm" call to action. Private items aren't rendered at all, not just hidden with CSS.
   - Profiles that don't exist or are private return a proper 404.
   - Private content never shows up in `<head>` metadata, OG images or link previews. Add a test for this.
   - Never display placeholder usernames (D41). Keep public reads, metadata and sharing disabled until 04c safety is verified.
6. **Onboarding (first sign-in):**
   - Pick username → avatar (optional) → **main music service (Apple Music, Spotify, YouTube Music, Tidal or Other, stored as `profiles.main_service`)** → privacy defaults explained in one screen (with a "Change anytime" link) → done. If approved, 13c offers the optional bridge to everyone. Order service links by main_service.
   - Under 30 seconds. Every step but the username can be skipped.
   - **Existing accounts** go through the username step on their next sign-in, and their profile stays non-public until they have picked one. New accounts get a neutral default username that isn't taken from their email (D31); change `handle_new_user()` accordingly, keeping AUD-01's collision handling. (Added 2026-11-16, audit Q-01, A-007.)
11. **Realtime rule (D24):** set this pattern up now for 09 to use. Channels send a generic refresh signal only, the content is fetched through RLS, and the JWT expiry is short.
12. **Demo mode:** a filled-out demo profile with a banner, links and showcase.

## Tests and acceptance

- pgTAP for Storage policies.
- **Race and revocation tests:** a block that lands while a pending request is being accepted; opening an old notification after you've been removed as a follower; a private list made public while the owner stays private; a public rating that becomes private after the nightly model build (it's gone from aggregates and shared artifacts after the next build unless separately eligible under D44); a Realtime subscription that's already open when a block happens (it only gets a generic signal, and the follow-up read is denied).
- **Unit:** username validation, link validation, showcase ordering.
- **E2E:** edit profile end to end, change privacy, then open `/u/<name>` signed out and confirm the right things show; onboarding.

## Acceptance criteria
Setting every privacy control to "Only me" makes `/u/<name>` show only name and avatar to signed-out visitors, and this is proven by both a pgTAP test and an e2e test.
