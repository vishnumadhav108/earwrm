# 03: App architecture and design system (real URLs, data layer, API boundary, fonts and tokens)

**Branch:** `refactor/architecture`, in 3 PRs:
- 03a: routes and data layer (tasks 1–4, 6)
- 03b: MusicBrainz limiter (task 5)
- 03c: design system (task 7)

**Goal:** reshape the app so every later feature has an obvious place to go, and lock in the visual system before features pile up. Preserve existing flows through 03a/b. Add the approved API, search and launch-state behavior in separate tested changes. 03c is the only PR that changes how the app looks, and it must follow `docs/DESIGN.md`. The e2e tests from 01 and 02 must pass without any edits. They should select by role or text, never by style.
**Read:** `docs/ARCHITECTURE.md` §3, `docs/DESIGN.md`, and DECISIONS D9, D12, D13 and D18.

## Why
Right now the whole app is one page. `AppShell` keeps a stack of overlays in React state, so nothing has a URL, the browser back button leaves the app, and nothing can be shared or linked. All data goes through one ~440-line context (`src/lib/store.tsx`) that every screen re-renders from. Public profiles, deep links, pagination, realtime and a future mobile app all need this changed.

## Tasks
0. **Identities first (write `docs/IDENTITIES.md` before any routes):**
   - Stable internal album → release group (/album/[rg-mbid]). Edition → exact release via selector or query. Song → recording (/song/[recording-mbid]). Keep provider aliases separately.
   - Distinct immutable UUIDs for listens and primary album reviews. Reserve /u/[username]/entry/[id] and /u/[username]/review/[id] for when those pages first ship. No old links exist to support (D49). Test current access after rename, listen deletion, blocks and review removal.
   - **User** = a UUID inside the app. URLs use the username, and an `old_usernames` table redirects to the current one after a rename. **Old usernames stay reserved forever**, so a later user can never take over someone's review links. Entry URLs resolve by the entry UUID, whatever username appears in the path.
   - **Merged MBIDs** redirect (MusicBrainz guarantees this, verified). Resolve them through an `mbid_redirects` lookup, then serve a 301 to the canonical URL.
   - **Merge collisions:** rehearse idempotent reconciliation of aliases, all histories, queue rows, overrides and placements. Follow D48 and IDENTITIES for automatic confirmed merges, explicit disputes, private recovery, interaction ownership and an undo that keeps later edits.
   - **Default edition:** the earliest official release by full date. Partial dates sort after full dates in the same year. Undated releases sort last within status. Ties go to the release with the most complete tracklist, then the lowest release MBID. If there's no official release, use the earliest release of any status. Confirmed imports and entries **store the edition they used**, so a later catalog correction can't change what "7 of 10 tracks" meant.
   - D47. Test standard, deluxe and regional edition discovery, bonus tracks, repeated placements, remaps and outages. Apply D48 typed exact MusicBrainz validation and verified official redirects only. Reject fuzzy and provider-only matches. Test local-only 1A draft recovery, sign-out warning, cancellation, explicit discard, session expiry and isolation between accounts and tabs. Preserve prior editions even if the displayed default changes. Confirm identity before dependent architecture, routes or schema.
0b. **Client contract second (write `docs/CLIENT-CONTRACT.md` before any routes, D35).** It states, with one example each: how a route handler authenticates (cookie session or `Authorization: Bearer`); the error shape and the 401 rule; cursor pagination; idempotent writes with client-supplied UUIDs; which calls are SQL functions and which are route handlers; how a client reads the safe feature flags; the "only add" rule for backend changes once an app is in a store; the push-subscription table; and that Realtime is optional. Vishnu confirms it before task 1 (decision gate).
   - Prove a shared cookie/bearer read and a safe retry after a lost reply on the web, with identical errors and no web-only imports in the core.
   - **Expo proof, its own track (D49).** Repeat that on development builds for both phones, recording simulator and device evidence separately. It must pass before native feature work and never blocks 03a, 05a-1 or the web alpha. Costs require approval.
1. **Routes** (App Router, with a route group for the signed-in shell):
   - `/` opens the diary until Home works. Keep existing useful URLs including /queue reachable. Hide unfinished destinations. Evaluate D45 at 03c.
   - `/album/[mbid]` → album page (today's release screen). `/song/[mbid]` and `/artist/[mbid]` get placeholder pages that 06 fills in.
   - `/list/[id]` → list detail
   - `/u/[username]` → profile (the signed-in user's own profile for now; handoff 04 makes it public)
   - `/settings` and `/search`
   - The tab bar and segments become links. The back button works. Scroll position is restored when going back to a tab.
   - Sheets and dialogs (action sheet, confirmations, "pick lists") stay as overlays, but closing them with the back button works on mobile.
   - 03a keeps today's behavior, because `entries` can't hold a rating without a log. 05a-1 makes rating and logging independent. Design the interface for that now. The explicit combined action and edit-log screen can be `/album/[mbid]/log`, or a sheet. Pick one and explain why in the plan.
   - Demo mode keeps working under `/demo/...` with the same routes. Pick the cleanest mechanism (a route segment, or a cookie plus provider) and explain it in the plan.
2. **Data layer (`src/data/`):**
   - Add TanStack Query. Make one module per domain: `entries`, `reviews`, `ratings`, `queue`, `lists`, `favorites`, `likes`, `releases`, `profile` and `settings`. Each exports typed query hooks and mutation hooks with optimistic updates that (a) run one at a time per resource, in the order the user made them, (b) roll back by refetching that resource, never by restoring an older snapshot, and (c) do any write that touches two tables in one SQL function, so it can't half-succeed (changed 2026-11-16, audit A-005). Such a function ships first in its own migration-only PR. Diary, rating, review and queue functions come with 05a-1, not here. This also covers the release-FK wait (`ensureRelease`) and the error dialog.
   - Demo mode becomes an alternative adapter behind the same interface (in-memory), not `if (demo)` branches spread through the code.
   - Remove `src/lib/store.tsx` once nothing uses it.
   - Components never import Supabase.
3. **Features:** move screens into `src/features/<feature>/`. Pull repeated inline styles into `src/components/ui` primitives (header, segmented control, row, section label, avatar, empty state, dialog buttons). Match the current look exactly.
4. **API boundary:** anything the future mobile app would need (search, release detail, account delete) stays as route handlers with typed request and response schemas (zod). Don't use server actions for those.
5. **MusicBrainz throttle across instances (DECISIONS D9):** today the 1.1 s spacing is per serverless instance. Move it to a single shared limiter, either an Upstash Redis token bucket or a Postgres-based one. Choose one, explain why in the plan, and keep the in-memory version as the local-dev fallback.
   - It needs **two priority lanes**. `interactive` (search, release detail) always goes ahead of `background` (the enrichment jobs coming in 06). Background calls back off as soon as interactive traffic shows up.
   - Add a test proving that a full background queue doesn't slow down interactive search.
   - Put a Postgres-backed cache table in front of release detail too, so a cold lambda doesn't refetch it.
   - Every upstream fetch (MusicBrainz, Wikidata, Wikipedia) has a timeout, and the limiter's queue has a maximum length; a full queue answers 503 quickly. (Added 2026-11-16, audit A-009.)
5b. **Caching and cost (COSTS.md §3):**
    - public pages use ISR or edge caching with revalidation
    - add a robots.txt
    - add Vercel Firewall rate-limit rules for `/api/*` and search, written down in `docs/BILLING-SETUP.md`
    - covers are never optimized by Vercel
    - rate-limit rules also cover expensive pages and OG routes, and the rule's pricing goes in the cost note
    - **request limits:** maximum body size on every route handler, plus limits on pagination size and search query length
    - OG generation has bounded inputs and is cached
    - Realtime refetches are debounced and jittered on the client
    - **Security headers:** a content security policy (covers from coverartarchive.org and the archive.org hosts it redirects to; the Supabase project URL for connections; no third-party scripts), `X-Content-Type-Options`, `Referrer-Policy` and frame-ancestors, set in `next.config.ts`, with an e2e test that an image from an unlisted host is blocked. (Added 2026-11-16, audit A-010.)
6. **PWA basics:** manifest, icons, theme color, installable. Defer full offline catalog access. For 1A prove manual retry after a lost reply, the stale warning, local drafts and isolation between accounts and tabs against CLIENT-CONTRACT. Background retry, receipts and two-device conflicts come before friends beta (D49). The first cohort uses the PWA on their phones, so check the install flow, the standalone display and the safe areas on iPhone Safari and on Android Chrome, and put both screenshots in the PR.
7. **Design system (03c, following `docs/DESIGN.md`):**
   - **Fonts:** replace Archivo with the `geist` package: `geist/font/serif/regular` for display, plus `geist/font/sans` and `geist/font/mono`. Expose them as CSS variables. Check the current package exports first (v1.9.1 was checked). This also removes the build's dependency on Google Fonts.
   - **Tokens:** move the colors, type scale, radii, spacing and motion from DESIGN into CSS variables, plus a typed `theme.ts`. Merge the 40-step alpha ramp into the semantic tokens, and map every old use to its closest token. Add an ESLint rule (or a lint script) that flags raw hex or rgba colors and raw font sizes in components.
   - **Primitives:** build the components DESIGN lists (Cover, Stars, Histogram, Button variants, Chip, Row variants, SectionHeader, Empty/Skeleton/Error states, Dialog, Sheet) in `src/components/ui`, and move every screen onto them. Use Geist Serif only at 20 px and up. Dialog and Sheet follow `docs/DESIGN.md` § Accessibility (dialog semantics, focus, Escape). (Added 2026-11-16, audit A-020.)
   - **Responsive shell:** keep the mobile layout and tab bar. Remove the fixed 402 px device-frame column on desktop, and add the desktop top nav and content column from DESIGN. Album and list pages get their two-column desktop layout here, using today's content.
   - **Album header backdrop:** a blurred and darkened version of the cover, fading into `bg`.
   - Add a **`/design` page**, a dev-only route that isn't linked anywhere, showing every token and primitive. Use it for visual review in the PR.
   - **Screenshots** at 390 px and 1440 px of Diary, album page, list page, profile and settings, before and after. Accessibility must stay at 95 or above.

## Shared contract and search additions (D35, D42–45)

- The data core (query and mutation functions, schemas, and everything in `src/lib`) imports nothing from `next/*`, `react-dom`, the DOM or cookies. The React hooks are a thin layer on top. An ESLint rule enforces the boundary, so the core can become a shared package when the phone app starts.
- Every route handler gets the user through one helper that accepts the cookie session or an `Authorization: Bearer` access token. Under `/api/*`, a missing or invalid session answers 401 as JSON; the proxy never redirects an API path to `/login`. A unit test covers both ways of signing a request. A safe subset of `feature_flags` is readable by any client through one function.
- Search responses are cached in Postgres by normalized query, with an expiry. Matches already in the local catalog are returned at once while the upstream call waits its turn. An empty result shows a "Can't find it?" state that says the catalog comes from MusicBrainz and how a missing release gets added. Record two more metrics: the share of searches with no result, and the share of upstream calls answered 503.
- The typed `theme.ts` is the single source. The CSS variables are generated from it, and it imports nothing web-only, so the phone apps can read it.
- Separate unavailable provider, empty catalog result and cache miss. Test artist/title ambiguity, a verified pasted album link, search fallback, merge recovery, and queue from results. Preview rights only block playback.

## Acceptance criteria
- A route handler test passes with a cookie session and with a bearer token, and an unauthenticated API call gets 401 JSON, not a redirect.
- Every e2e test from 01 and 02 passes unchanged.
- New e2e tests:
  - deep link to `/album/<mbid>` and `/list/<id>` loads the right screen
  - back button behavior
  - a demo deep link works
- No component imports `@/lib/supabase`. Add an ESLint rule that enforces this.
- An e2e test delays the first of two rating writes so it arrives second; after reload the second rating is shown. (Added 2026-11-16, audit A-005.)
- Lighthouse mobile on `/demo`: Performance at least 90, Accessibility at least 95. Include the reports in the PR.
- 03c: no raw colors or font sizes are left in components, Geist Serif never renders below 18 px, and `npm run build` works with no network access to Google Fonts.

## PR
A before/after directory tree, the route map, the limiter choice with its reasoning, and (03c) the before/after screenshots plus the mapping from old to new tokens.
