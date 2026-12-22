# 05: Diary upgrade (re-listens, rating history, song ratings, fast logging)

**Branch:** `feat/diary-v2`. 05a covers the schema and migration, 05b covers the UI. D49 splits 05a: [05a-1](05a1-repeat-listens.md) ships album repeat listens right after 03a, and 05a-2 is everything below that it doesn't cover.
**Goal:** make the diary work the way Letterboxd does, and make logging fast.
**Read:** DECISIONS D47, D48 and D49 first, then the compatible parts of D3, D4, D6 and D20, and ARCHITECTURE §4 (Catalog, Diary and ratings) and §4a (Identities).

## Why
Today the `entries` table has a primary key of `(user_id, release_id)`, so each person can log an album only once. That rules out re-listens, rating history and first-listen dates, which were all in the original notes. Albums are also the only thing you can rate.

## Delivery within 05

- 05a-1 comes first and doesn't wait for 04a. The rest of 1A comes after 04a and confirmation of the 03 contracts and applicable D44 controls. Keep access owner-only until 04b/c. Recover drafts privately on this device only. Test sign-out warning, cancellation, explicit discard and same-account recovery after a session expires. Never enqueue drafts as writes or listens. Save from search in one action. Queue add/remove/reorder/requeue, log, combined listen and rate, undo, retries and visible failures must survive refresh and concurrent edits. No new data collection before notice.
- 1B adds the optional onboarding rating grid, independent Top 5, handpicked rotation up to five and owner-only release notes. Keep notes out of feeds, sharing, metadata and training. Show basic stats from 10a.
- 2 adds release tags before listening, private cross-device draft sync, edition attribution on the primary review, explicit edition rating overrides, recording stars, track likes and ranked picks. Keep independent recording diary for 3. Retain every test with its feature.

### D47 acceptance across 05a and 05b

- **1A.** Save an unrated listen with no other changes. Allow independent rating and review without dates. Keep a primary review even when no logs remain. Test creation, edits, spoiler controls, changing the stated edition in milestone 2 and deleting the last listen without deleting the review, current rating or eligible reactions. Same-day repeats use different UUIDs. Retry after a lost response with the original UUID. A replay never changes an existing row, resets later edits, restores a deleted listen or reapplies its rating. Recompute chronological first/latest and repeat counts after backdating or deletion.
- **Queue.** Logging a listen always removes that album, with no setting. Rating and reviewing never do (D49). Use a single save for an unqueued album. An exact edition already queued is a no-op. For another edition open an accessible “Another edition is in your queue” dialog. Name existing and incoming editions. Keep both inserts independently. Replace keeps position and requires an explicit row choice when several exist. Cancel or Escape changes nothing. Return focus. Undo restores the original row in place without overwriting later edits. Preserve unknown legacy editions until resolved. Name the album and editions, e.g. “Another edition is in your queue. You already have Original. Replace it with Deluxe or keep both?”
- **Reliability.** Check uniqueness and ordered changes atomically on the server. Scope idempotency to the authenticated actor and intent. Reject stale queue revisions, refetch, preserve input and request a fresh choice. Test concurrent add, replace, undo, failure, interrupted response and safe retry with fresh reads across accounts and reloads. Announce errors and recover visibly.
- **Reviews.** Enforce one primary review per owner and album under concurrent writes. Authorize it independently under privacy.diary, moderation and blocks. Save text, optional edition, spoiler and tags on the review. Show an edited indicator and retain its identity. Verify revocation for reactions, shares and review links. Do not cascade review writes from logging.
- **Milestone 2.** Add separate override storage behind migration gates. Test inheritance, explicit override, clearing and visibility independently. A private override cannot change public album statistics. The ordinary rating action still targets the main album.

## 05a: Schema and data migration
Continues from 05a-1, which has already created album listens, ratings and reviews and converted the old entries.

1. Rename `releases` to `release_groups` and add the new columns, keeping a compatibility view during the migration. Add `recordings`, `release_group_tracks`, `artists` and `favorite_tracks` as described in ARCHITECTURE §4. Extend the `diary_entries`, `ratings` and `reviews` tables from 05a-1 to songs and editions, and move them to the stable album UUID one to one.
2. Don't convert `entries` again. 05a-1 did that. Move its records to the new keys with the same UUIDs, versions, dates and markers. Never manufacture dates or votes. Quarantine ambiguous or competing records without loss for explicit resolution. Keep queue, likes and favorites target-typed across albums and songs. Reruns must be safe.
   - **Rehearse it:** run the migration against a fixture shaped like the prototype's data. Include reviews, unrated listens, favorites, queue items, list items, and dates near midnight.
   - **Verify** by comparing each fixture user's *visible* history before and after (the diary rendered as JSON), not just the row counts.
3. **How entries and the current rating interact.** These are product rules. Enforce them in SQL and test each one.

   | Action | Result |
   |---|---|
   | Log today with an explicit 4★ selection | Show the checked “Also set as my rating” option and label submission Log and Rate. Only this combined action writes both the snapshot and current rating. Clearing the option keeps only the snapshot. Plain Log never writes a current rating or silently copies one. |
   | Backdate a 2★ log from 2021 | Keep 2★ on that entry. The current rating is **unchanged** unless the user checks "Also set as my rating" (unchecked by default for backdated logs). |
   | Rate without logging (album page, tracklist stars, quick-rate) | Update the current rating only. **No diary entry is created.** |
   | Delete an entry | The review and current rating are never changed. Matching star values alone don't prove the entry set the rating, so clearing your current rating is a separate action on the album page. |
   | Edit an old log's stars | Only that entry changes, unless the user checks "Also set as my rating". |
   | Log and Rate, then Undo | The explicitly combined listen and rating update happen in **one transaction** that records the previous current rating. Undo deletes the entry and restores the previous rating, **but only if the current rating hasn't been changed since**. If it has, Undo removes just the entry. |
   | Undo an import (07) | Ratings and reviews the user wrote themselves are kept. The confirmation lists what will be removed. |
   | Log the same album 5 times | 5 diary entries. Only the **current** rating counts toward the album average (06), as one vote. |

   - "Rating history" in the UI means **"Your past logs"**: the ratings stored on your past diary entries. We don't keep a separate log of every edit to your current rating.
   - Derive the repeat default from earlier surviving listens for the same owner and target, ordered by local date, server creation time and UUID. Recompute on backdating, deletion or import undo. Preserve explicit user annotations separately from computed counts.
   - Store the edition context on an entry when it's known (`release_mbid` nullable, plus `recording_mbid` for song logs that come from a tracklist).
4. **`created_at` is set by the server and can never be edited.** A BEFORE INSERT trigger always sets it to `now()` and ignores any client value. UPDATE is revoked on that column. Both are tested. Backdating only changes `listened_on`. Badges (13) depend on this.
4b. **Entry ids and retries (D35).** The client must supply `diary_entries.id` as a UUID. The log function refuses a log without one, because a retry couldn't be recognized (D49). The log function is idempotent on that id: sending the same log twice creates one entry and returns it, and sending it again after a delete creates nothing. pgTAP proves it. Phones retry on bad networks.
5. Tracklists: the enrichment job, or the existing release-detail fetch for now, writes `recordings` and `release_group_tracks` for the chosen edition. Persist placement ID, disc, position and recording independently (D47).
6. RLS: diary entries follow `privacy.diary` through `can_view`. The owner always has full access.

## 05b: UI
1. **Logging sheet** (it replaces the current rate screen and also opens from the action sheet):
   - date (defaults to today in your local timezone, and you can backdate it)
   - star rating (half stars, using the existing setting)
   - optional explicit edit of the primary album review (no fixed limit, but warn at 2,000 characters), plus a "contains spoilers" toggle
   - a separate explicit like action, a re-listen toggle defaulting to the derived value, and listen tags. Only the review editor changes review tags. Saving a listen never implicitly likes or edits a review.
   - "Save" keeps you where you are. Logging from search returns you to search.
2. **Quick log:** choose the clearly labeled Log and Rate shortcut, then tap 1–5 stars. That logs it today **and** sets your current rating, and the toast says both ("Logged today · rating set to 4★ · Undo"). Hold to set half stars. Undo follows the guarded rule in the table above.
3. **Diary tab:** entries grouped by month, newest first, with a re-listen icon, a link to the independent album review when visible, and filters for year, rating, albums/songs and tags. Edit or delete with swipe, using the existing gesture code.
4. **Recording feedback (D47):** inline stars and song controls edit the same recording rating. Retain contextual hearts and ranked placements. Test a shared recording on a single, LP and deluxe bonus disc. The later song diary uses that recording too. Stars and hearts never imply a listen.
   - **Keyboard and screen-reader access:** quick-log, inline stars and drag-to-reorder all need a visible, keyboard-reachable alternative (a menu or arrow keys).
5. **Search:** results include songs (recordings) as well as albums, with type tabs All / Albums / Songs / Artists. Album results keep using the existing two-branch search, and songs get their own MusicBrainz recording search through the same limiter.
6. **Interaction events under D44.** Show new and existing users the collection notice and controls before recording any events. Once approved, record log, rate, like and queue add with visibility_at_write. Defer open until 11. Re-check current eligibility and admin profiles.exclude_from_shared at every build. Filter before computing means.
   - Account deletion removes all of these too.
   - This handoff only records events. Impressions are added in 11.
7. **Demo mode:** seed data with re-listens, a rating that changed over time, song ratings and favorite tracks.

## Tests
- **pgTAP:** the migration keeps every row, the rating-history rules all hold, and RLS matches the privacy settings.
- **Unit:** the re-listen default, local-date handling, and the quick-log undo.
- **E2E:**
  - log an album twice and confirm the later listen defaults to repeat. Backdate it before the first and verify the markers exchange. Delete the earlier event and verify the remaining one becomes first. Test a same-day tie.
  - backdate a 2★ log while the current rating is 4★, and confirm the current rating stays 4★ and "Your past logs" shows both
  - rate without logging, and confirm no diary entry is created
  - edit stars from a tracklist and verify every appearance and the song page after reload. A live version remains independent.
  - **Going private:** Alice makes a public rating, list and review private. Right away, her attribution is gone everywhere, and the public histogram for that album updates or hides. Her review text is excluded and non-public numbers require opt-in under D44, and nothing from them is shown or attributed. With the admin flag set, all of her shared training inputs are excluded.
  - **Privacy copy:** test that the picker explains who can see the item and shows the current training choice. The default excludes private reviews and excludes private numerical activity and imports unless the owner opts in. Test withdrawal and existing accounts.
  - **Exclusion (D27 §10):** set the admin flag on Alice. The next nightly build leaves her inputs out, and the check confirms it.
  - quick log, then undo, with three cases: rating restored; rating kept because it was edited after the log; entry-only undo
  - backdate an entry and confirm it sorts into the right month

## Acceptance criteria
- Existing users lose no data. Production row counts match before and after the migration, and the PR includes the query that proves it.
- Logging an album with a rating takes 3 taps or fewer from its page.


## 05b addition · 1B

8. **Rate albums you know (optional, skippable).** After onboarding, and from an empty diary, offer a grid of well-known albums across genres and decades. Tapping stars sets the current rating only, with no diary entry (the rule in 05a task 3). "Pick your top 5" fills Favorites. The grid comes from a curated seed list of MusicBrainz release groups, committed with the code and inserted by the server (D30). It never blocks: one tap skips it.
   - **Tests:** e2e: a new account rates three albums from the grid; its profile shows them; the diary is still empty.
