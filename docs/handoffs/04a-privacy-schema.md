# 04a · Privacy schema

**Branch:** feat/04a-privacy-schema

**Depends on:** 03, 05a-1 and the privacy gate. Confirm revocation, object versus broadcast visibility, unlisted links, private recommendations and public aggregates. Ship pgTAP with the migration. Put the scale seed in its own PR.

**Read:** `docs/ARCHITECTURE.md` §4 (Identity and privacy) and §7, and DECISIONS D10 and D11. Also D35–46, the current release gates and CONVENTIONS. Use migration-only PRs before dependent app releases.

## Tasks

1. **Schema migration:**
   - Add to `profiles`: `bio` (max 160), `avatar_path`, `banner_path`, `accent` (one of a fixed palette that works with the theme), `links` (max 5: label + URL, http/https only), `showcase` (ordered widget list) and `timezone` (IANA).
   - Make `username` citext and unique. After username selection enforce 3–20 characters `[a-z0-9_.]`, with a reserved list (`admin`, `api`, `settings`, `u`, `demo` and so on).
   - Add a `visibility` enum (`public` | `followers` | `private`) and a `privacy` table, with the defaults from ARCHITECTURE §7. Add `profiles.private_account`.

   - **Shared training consent (D44).** This migration owns persistent choices for non-public numerical activity and imports. Confirm granularity at the privacy gate. Missing choices exclude both categories, including for existing accounts and older rows. Never infer an opt-in from visibility. Restrict grants and RLS to the owner for user access. Use pgTAP for defaults, cross-account denial, explicit opt-in and withdrawal. 05b must use these choices before collecting eligible events and invalidate affected artifacts on withdrawal.

   - **Relationship tables now, Social UI later (09):** `follows(follower, followee, status accepted|pending)`, `blocks(blocker, blocked)` and `profiles.private_account`, with RLS and indexes on `(followee, status)` and both sides of `blocks`.
   - **State rules, each one tested:**
     - A pending request grants **zero** access.
     - When a public account goes private, existing followers stay approved and new follows become requests.
     - Removing a follower revokes their access right away.
     - A block in either direction removes **both pending and accepted** follows, both ways, and hides everything both ways for **signed-in** use. Public content is still viewable while signed out, and share images someone already downloaded can't be recalled. We only promise to revoke the URLs and caches earwrm controls.
     - **Effective visibility** = the item's own setting combined with the account's private status (a public list on a private account is visible to followers only).
     - Unblocking doesn't bring the follow back.
   - Add `can_view(owner, viewer, v)`, with the viewer taken from `(select auth.uid())` (Supabase's per-statement optimization). Use it for **follower-visible reads**. Public catalog reads, owner-only writes and moderator actions get their own simpler policies. Benchmark the main feed and profile queries as an ordinary signed-in user on the scale seed.
   - Policies:
     - anon and authenticated can read a profile when `can_view(..., privacy.profile)`
     - entries and reviews follow `privacy.diary`, each list and its items follow that list's own `visibility` (new lists start from `privacy.lists_default`), favorites follow `privacy.profile`
     - the owner always has full access
   - **05a-1 ships first (D49).** Its listens, ratings and reviews are owner-only and have no visibility yet. Add them to these policies. Every row that exists when this migration runs starts private.
   - Grant anon `select` *only* on the tables that need it, with policies limiting it to public rows.
   - **Scale seed:** create `supabase/seed/` with a script that loads 10k users and 1M diary entries into the local stack with one documented command, and use it for the benchmarks here and in 06a and 10a. (Added 2026-11-16, audit A-016.)
   - **Existing users:** every profile with `settings.privateDiary = true` gets `privacy.diary = 'private'` (D32). pgTAP: such a user's review is invisible to anon and to a stranger after the migration. (Added 2026-11-16, audit Q-05, A-006.)
   - Existing usernames aren't rewritten by this migration. They, AUD-01's fallback and the neutral default for new accounts are temporary placeholders (D41). The 3–20 character rule applies to every username chosen from 04b on: the set-username function enforces it, a `username_chosen_at` column records the pick, and the constraint covers only profiles that have one. Until an account has picked, its profile can't be public and no policy or function returns its placeholder to anyone but its owner. pgTAP: a placeholder that breaks the rule survives the migration; a new pick that breaks the rule is refused; anon, a stranger and a follower can't read a placeholder username through any table, view or function.

## Tests and acceptance

- **pgTAP:** every policy × viewer (owner, accepted follower, pending, stranger, blocked, anon) × each visibility value; every follow and block state transition above.
- Race block against pending acceptance, test private-account lists and revoke public aggregates immediately. Test D32 carryover and D41 placeholders. No new public surfaces in 1A.
