# 09a-2 · Interactions and notifications

**Branch:** feat/09a2-interactions

**Depends on:** 08, 09a-1 and 06e for artist alerts

**Read:** DECISIONS D10, D11, D14, D24 and D29, and ARCHITECTURE §4 (Social, Artist follows and alerts) and §7. Also D35–46, the current release gates and CONVENTIONS. Use migration-only PRs before dependent app releases.

## Tasks

1. **Migrations:** `likes_on`, `notifications`, plus whatever extra moderation fields are needed. `follows`, `blocks`, private accounts and the access rules already exist from 04, and reports from 04c and comments from 08. Policies from 04 shouldn't need to change. If one does, fix the 04 design instead of patching around it.
4. **Interactions:** likes on reviews, lists and comments, and comments on reviews and lists. Both live on the review permalink page and the list page.
5. **Notifications:**
   - New follower or follow request
   - Likes and comments on your reviews and lists
   - Replies to your comments
   - Updates to lists you follow
   - New releases from artists you follow (one per release, also shown as the popup on next open)
   - An in-app inbox with an unread badge, delivered through Realtime.
   - Push is opt-in per device. Share push_subscriptions(user_id, channel web|apns|fcm, token, last_seen_at) and one worker. Add web push here and app channels at Native v1. Never send private content.
   - Similar notifications get grouped, for example "Ana and 4 others liked your review".
7. **Following artists and new-release alerts:**
   - **Tables:** `artist_follows(user_id, artist_mbid, created_at)`, plus `release_alerts(user_id, release_group_mbid, status pending|seen|listened|queued|dismissed, created_at)`.
   - The **Follow** button on artist pages (06e). Its follower count is effectively public follows only, under the D19 spirit.
   - **Detection:** a daily job, on the background MusicBrainz lane, batched and deduplicated across users, checks each followed artist for new release groups where they're the primary artist. New ones go into the catalog and become one `release_alert` per follower. Cache the results per artist and share them across all followers.
   - **On the next app open,** pending alerts show as a **popup card** (one per release, or a swipeable stack if there are several) with the cover, title, artist and release date, plus:
     - **Listened already**, which opens the logging sheet with today's date
     - **Add to queue**
     - **Not now**, which dismisses it
   - **Push:** an in-app notification and inbox entry (this handoff's notification system). Opt-in push is rate-limited to one per release across channels.
   - **Upcoming releases:** if MusicBrainz has a future date, show "Out Friday" with a "Remind me" toggle that fires on release day.
   - Alerts follow blocks and moderation (an artist page is never blocked, but a removed or merged catalog item cancels its alert).
- Extend activity to likes and list adds. Offer an off switch for liked reviews. Respect activity choices, underlying visibility and blocks on every channel. Add followed artists to Home relevance.

## Tests and acceptance

- **pgTAP:** the full visibility matrix (owner, follower, pending, stranger, blocked, anon) × each privacy item × each visibility value; block symmetry; moderators can see hidden content and normal users can't.
- **Integration:** a Realtime subscription never receives notifications or feed items the user isn't allowed to see.
- **E2E:** two users follow each other → B logs and reviews something → it shows in A's feed → A likes and comments → B gets a notification. Verify opt-out and revocation. 09b runs the complete interaction, report and removal journey.

## Acceptance criteria
No query or subscription leaks data that the privacy matrix forbids, and the tests prove it.

**D47 verification.** Attach comments and reactions to the primary review UUID. Test editing text and edition, then deleting a listen. Existing links and eligible interactions survive without duplicate posts. Recheck moderation, privacy, blocks and revocation on every read.
