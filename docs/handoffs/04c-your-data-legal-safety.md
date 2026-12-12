# 04c · Account controls, notices and safety

**Branch:** feat/04c-data-legal-safety

**Depends on:** 04b. Required before enabling public profiles or first invites.

**Read:** `docs/ARCHITECTURE.md` §4 (Identity and privacy) and §7, and DECISIONS D10 and D11. Also D35–46, the current release gates and CONVENTIONS. Use migration-only PRs before dependent app releases.

## Tasks

7. **Your data:**
   - **Export:** Settings → Download my data gives a documented JSON and CSV export of diary entries, ratings, reviews, lists, favorites and the queue.
   - **Account deletion:** cascades across database rows, Storage objects (avatars, banners), import staging and overrides, notifications, cached pages, OG images, interaction events, the taste profile, personal recommendations and aggregate contributions. **Jobs queued before the deletion must not recreate data for the deleted user** (workers check that the user still exists). Recompute aggregates. Test it end to end with synthetic fixtures in staging.
8. **Age and region rules (D36).**
   - Sign-up asks for a birth date on a neutral screen: no default year, no hint at the answer that passes. Under 13 is refused, and the refusal can't be retried by going back.
   - Sign-up is refused for requests from the EEA, the UK and Switzerland, by the request's country, with a short message that earwrm isn't available there yet. Public pages stay readable. The check runs on the server and applies to every client.
   - The Terms state both rules.
   - **Tests:** a sign-up with a gated country is refused, one without is accepted, and an under-13 birth date is refused.
9. **Legal pages:** the Privacy notice must cover everything in DECISIONS D44 and compatible parts of D27 §7: the activity collected, which visibilities influence others, the named service providers, retention, deletion, and the objection route with an owner and deadline. It also names the other recipients of data: Internet Archive (cover images load straight from coverartarchive.org, so it sees the visitor's IP address), and MusicBrainz and Wikimedia (search terms and article titles, sent from earwrm's server). (Added 2026-11-16, audit A-026.) Publish a Privacy notice and Terms (drafts for Vishnu to review, clearly marked as not legal advice) before anything public launches. The privacy notice has to exist before handoff 07's import ships.
   - Describe optional scrobble services and device library access, private defaults, opt-in, withdrawal and how long confirmed import evidence is kept. Test controls before any collection.
10. **Storage recovery:** Supabase database backups **don't include Storage objects** (verified). Write down the decision for avatars and banners in `docs/RUNBOOK.md` (for example, a scheduled copy to a second bucket or an external store) and run one restore drill.
13. **Safety basics, shipped with the first public content (D14).** 04b content remains gated until these tools pass:
   - **Report** a profile, an avatar or banner, and (from 06b) a review, with a reason.
   - **Block** from a profile, using the tables from 04a.
   - **A minimal `/admin` removal path** with an audit log: a moderator can remove or restore reported content and its Storage object.
   - **Per-user rate limits** on reports and profile edits.
   - Ship basic profanity and slur checks on usernames, display names and bios now. Allow only approved domains and HTTP(S) on profile links. Test rejected edits, safe edits and direct writes. 09b extends these filters to lists, comments and submitted links.
   - A published contact address for safety concerns, in the Terms.
   - **Tests:** e2e: a user reports a profile image, a moderator removes it, the image is gone from the public page and from Storage, and the audit log has the entry. pgTAP: only a moderator can read reports.
   - Handoffs 08 and 09b extend these to comments, lists and the full queue. They don't introduce them.

## Tests and acceptance

- Prove deletion leaves no rows behind and queued work cannot recreate them. Test blocking, reporting, removal and restore including Storage and audit log. Verify age, region and signup controls across clients.
