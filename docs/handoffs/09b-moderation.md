# 09b · Extended moderation

**Branch:** feat/09b-moderation

**Depends on:** 09a-2. Extend 04c and 08 protections.

**Read:** DECISIONS D10, D11, D14, D24 and D29, and ARCHITECTURE §4 (Social, Artist follows and alerts) and §7. Also D35–46, the current release gates and CONVENTIONS. Use migration-only PRs before dependent app releases.

## Tasks

1. Report reviews, comments, lists, critic-link submissions and profiles, with a reason. Extend the protections from 04c and 08.
   - Once enough **distinct reporters** (a named threshold) report something, it goes into **temporary review**. It's never hidden permanently by reports alone.
   - Only a moderator decision removes it. Every step is written to the audit log.
   - Reports from accounts that are new or linked to each other count for less, so a small group can't bury a review.
2. **Admin queue** at `/admin`, gated by an `is_moderator` role checked in RLS. It shows reports with their context, with actions to remove, restore, warn the user or suspend the account. Every action is written to an audit log.
3. **Rate limits:** posts, comments, follows and link submissions, per user per hour, enforced in SQL or the route handler. Return friendly errors.
4. **Filters:** a basic profanity and slur filter on usernames, list titles and comments (block, or send to the queue), and an allowlist of domains for submitted links.
5. Blocking hides content in both directions, removes any follows, and blocks mentions and comments.
6. Soft-delete everything so moderators can review it. Hard-delete when an account is deleted.
7. **Age policy:** recheck D36 and the existing 04c age screen before wider launch. Show it in the Terms.



## Tests and acceptance

- **pgTAP:** the full visibility matrix (owner, follower, pending, stranger, blocked, anon) × each privacy item × each visibility value; block symmetry; moderators can see hidden content and normal users can't.
- **Integration:** a Realtime subscription never receives notifications or feed items the user isn't allowed to see.
- **E2E regression from 09a-2 through moderation:** two users follow each other → B logs and reviews something → it shows in A's feed → A likes and comments → B gets a notification → A reports the comment → a moderator removes it. Verify the audit record, denied access for non-moderators and visibility after restoration.

## Acceptance criteria
No query or subscription leaks data that the privacy matrix forbids, and the tests prove it.
