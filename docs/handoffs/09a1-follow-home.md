# 09a-1 · Following and Home

**Branch:** feat/09a1-follow-home

**Depends on:** Core 06 and 04c. No dependency on lists, artist follows or song detail.

**Read:** DECISIONS D10, D11, D14, D24 and D29, and ARCHITECTURE §4 (Social, Artist follows and alerts) and §7. Also D35–46, the current release gates and CONVENTIONS. Use migration-only PRs before dependent app releases.

## Tasks

2. **Following:**
   - Follow or unfollow from profiles and from reviews.
   - Private accounts get follow requests (accept or decline).
   - Followers and following lists.
   - "Find people": search by username, plus invite links. Suggestions are out of scope.
3. **Home (D39), two segments:**
   - **Following** (the default until there's enough activity): diary entries (rating and review snippet), new reviews, and, after 08, lists created or updated, from accounts the viewer follows, whatever `can_view` allows.
   - **For You:** reviews the viewer is allowed to see, ranked by relevance. In this handoff the rule is popular and recent reviews of albums the viewer has logged. 09a-2 adds reviews of releases by artists the viewer follows. Handoff 11 replaces the ordering with relevance to the viewer's taste. It includes public reviews from anyone (when the account and the review are both public) and reviews from followed accounts that are visible to the viewer. It never shows anything `can_view` would hide from the viewer, or anything from a user blocked in either direction.
   - Both segments are built per viewer and checked at read time. Neither is served from a shared cache (D24, D27 § 5).
   - **Leak test:** a private account's review appears in For You for an approved follower, and for no one else: not a pending follower, a stranger, a blocked user or a signed-out visitor.
   - Bulk-imported entries (handoff 07) never show up in the feed one by one. At most, one summary item appears: "Ana imported 812 albums", and only if she opts in.
   - Uses cursor pagination and pull to refresh. New items show a "N new" pill that arrives through Realtime.
   - The empty state offers queue, diary and find people. Link to Discover only when useful.
6. **Album and song pages:** turn on the Following section and the Following reviews tab from 06b. Apply to album pages now and to song pages when available.
8. **People and activity (D39, D45):**
   - Find and add people: search by username, and invite links.
   - Follow requests (for private accounts), followers and following.
   - An activity feed of follows and queue adds from people the viewer follows. 09a-2 adds likes and list adds. An item appears only if the actor's "Activity in others' feeds" setting is on and the viewer may see the underlying object. Queue adds follow the diary setting. A block removes items at once. The exact rules come from the privacy gate before 04.
   - Two people who follow each other are shown as friends. Nothing else depends on it in this handoff.
   - Evaluate access from Home, notifications and profiles. Hide unfinished destinations.
9. **Before the first invite:**
   - Add read-only cohort queries to `docs/RUNBOOK.md`: accounts that logged three or more albums in their first week; accounts that logged in week 4; follows per account; Home use by observed sessions until 11 permits open events, then days per week Home was opened. Use existing tables for queries. Add a migration with RLS for the opt-in below. No analytics vendor is added.
   - **Import demand test (D37):** Settings shows "Import your listening history" with a short explanation and a "Tell me when it's ready" button. Tapping it records one row per user. Nothing else is built.

## Tests and acceptance

- pgTAP feed matrix across all viewers, privacy states and blocks. Two-user E2E follows, logging and reviewing, then feed visibility and revocation.
No query or subscription leaks data that the privacy matrix forbids, and the tests prove it.
