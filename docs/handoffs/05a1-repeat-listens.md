# 05a-1 · Repeat listens, albums only

**Goal:** log the same album more than once, on any date, with one rating and one review that don't depend on the listens. Only the owner can see any of it.
**Read:** DECISIONS D47 to D49, [CLIENT-CONTRACT](../CLIENT-CONTRACT.md), [IDENTITIES](../IDENTITIES.md) and the 05a rules table in [05](05-diary-upgrade.md).
**Depends on:** 03a, and the ordered fixes in run order step 4 applied and verified in production.

First part of 05a, moved ahead of 04a by D49. The rest of 05a is 05a-2 and stays where it was.

## What is in and out

| In 05a-1 | Stays in 05a-2 or later |
|---|---|
| `diary_entries` for album listens | Song listens, editions and placements |
| `ratings` for albums | Recording ratings, edition overrides |
| `reviews`, one live review per album | Spoilers, tags, comments, reactions |
| Log, Log and Rate, edit date, delete, Undo | Quick log, re-listen annotations, filters |
| Diary list with every listen, "Listened N times" on the album | Stats, imports, activity, sharing |
| Clearing the queue on log, queue functions and queue version | Queued editions and their conflict dialog |
| Conversion of today's entries | Renaming `releases`, stable album UUIDs, catalog merges |

Albums keep today's key, `releases.id`. 05a-2 adds the stable album UUID as a one-to-one step, so nothing here has to be converted twice.

## What it needs from 04a

**No 04a migration has to ship first.** That holds only while all of these are true:

- **Owner-only access.** Each table has RLS, an explicit revoke of everything, then SELECT of live rows for the owner. `anon` gets nothing. Nothing is shared, so `can_view()` isn't needed yet.
- **No visibility column or public surface.** No public link, metadata, count, feed or statistic reads these tables. The owner's own screens may count and link.
- **No new collection.** The tables hold what `entries` holds today. No interaction events and no shared training inputs. D44 notice and consent still come before 05b's events.
- **Dates come from the device** as calendar dates, as today. `profiles.timezone` replaces that in 04a.
- **Founder-only accounts.** The first-invite gate is unchanged.

Before the switch, the function that loads albums (`my_releases()` from 02a) must also count listens, ratings and reviews. Otherwise an album held only by a rating would show without a title.

Bring the owner, second account and signed-out pgTAP cases forward from 04a's matrix. 04a then adds visibility to these tables. Every row that exists by then starts private (D32), and the full 04a matrix runs against them.

## Mapping old entries to new records

Each row in `entries` becomes exactly one listen. Record the pair in `entry_conversions`, an owner-only table with one row per old entry holding the new listen and review IDs. A second run finds the pairs and changes nothing.

| Old entry | New record |
|---|---|
| The row itself | One listen with a new UUID and `source = 'converted'` |
| `logged_on` | The listen's date, unchanged. The column can't be empty. If one ever is, stop. Never fill in today |
| `created_at` | The listen's creation time, unchanged |
| `release_id` | The album. The edition stays unknown |
| `rating` 0 | No rating |
| `rating` 0.5 to 5 in half steps | The current album rating. The listen itself shows no stars, because the old app didn't record when they were given |
| Any other `rating` | Stop the switch before converting anything. The old table allows 4.3 but the app can't make it. Report the count and let the owner choose. Never round |
| `review` with nothing but whitespace, including tabs, line breaks and Unicode spaces | No review |
| Any other `review` | One review with a new UUID and the exact text. Edition unknown, not marked as edited |
| Queue, likes, favorites and lists | Not touched. Conversion never clears the queue |

Some old rows may be a rating or review without a real listen, and some dates may be one day off from an earlier time zone bug. Neither can be told from the data. Convert them as they are, label them "From your earlier diary" and let the owner change the date or delete the listen. Deleting it keeps the rating and review.

`entries` stays as the original. After the switch it is read-only to its owner and never shown in the app. It goes when the account is deleted. Before friends beta, remove it in its own approved release, because until then a review deleted in the new diary would still exist there.

## Releases

**Everything is converted in one step, at the switch.** Until then the old diary is the only one, so there are never two copies to keep in step. A write made during the conversion waits, then is refused with the text kept. It is never lost and never half converted.

1. **Migration A**, in its own migration-only PR. Creates the empty tables, functions and grants, plus the phase, set to `old`. Adds triggers to `entries` and `queue` that do nothing yet. The deployed app doesn't change. Apply it by hand and verify it in production.
2. **App**, merged only after that. It reads the phase and works in both. Verify it in production while the phase is `old`, and wait until it is the only deployment being served.
3. **The switch.** One function call by the founder, after a fresh verified backup and separate approval. In one transaction it locks `entries` and `queue` against writes, checks every row can be mapped, converts them, compares every old entry with its new records in both directions, sets the phase to `new` and closes direct writes to both tables. Any difference stops it and leaves nothing behind. Run its check alone first, which only counts problems.
4. **App without the old mode**, merged and verified after the founder has used the new diary for a while.
5. **Cleanup migration**, last and separately approved. Removes the phase, the triggers and the original table. Nothing that is still deployed may read them.

| When | Old app or old tab writes to `entries` or `queue` | A call to a new function |
|---|---|---|
| Phase `old` | Works as today | `not_open`, nothing saved |
| While the switch runs | Waits, then refused | Waits, then works |
| Phase `new` | Refused for every API role. The tab shows "Not saved" and keeps the text | Works |

- **An open tab at the switch.** On `not_open` or a closed table, the app reads the phase again, keeps the draft and its UUID, and reloads the diary. If an earlier try had no reply, it may already have been converted. Show any listen of that album on that date and ask before saving another.
- **Rolling back the app.** Before the switch, any deployment works. After it, never go back to one that doesn't know the phase: it would show the old diary as if it were current, though it couldn't write.
- The triggers and functions check the phase themselves. A grant alone isn't enough for a write that was already waiting. Deleting an account still removes everything in either phase.

**Going back.** One function locks the phase, which waits for any write that is finishing, then looks for anything that didn't come from the conversion. If there is nothing, it returns to `old` and removes the converted copies. If there is any, it refuses, because a second listen has no place in the old table. Then fix forward.

## Screens

- **Log a listen** from the album and from the queue. Date defaults to today and can be changed. Stars are optional. The button says Log and Rate only when the stars will also become the current rating. For an earlier date they go on that listen only, unless "Also set as my rating" is checked (05a rules table).
- **Rating** and **review** each have their own Save on the album. Neither makes a listen or clears the queue.
- **Diary** lists every listen by date, with the current rating and a link to the review. Edit the date or delete from there.
- **Failures, retry, drafts, conflicts and Undo** follow CLIENT-CONTRACT.
- Demo mode has an album logged twice, one with a rating and no listen, and one listen with no rating.

## Tests

- **Conversion:** compare each fixture account's visible diary before and after. Cover unrated, whitespace review, long and multiline review, dates near midnight, two accounts with the same album, off-step rating refused, and running it twice.
- **Concurrency, with two real connections:** a write to `entries` or `queue` waiting on the switch is refused and its table is unchanged. A first new write that is still finishing stops going back. The same draft sent twice at once saves one listen.
- **Stopping:** an off-step rating, an extra record or any mismatch leaves the phase, tables and queue as they were.
- **Bypass:** direct insert, update, delete, upsert and truncate on each table fail for the owner, a second account, anon and service_role, tested with the real default privileges. So do the helper functions. A function call with an old or missing version fails.
- **Retry and Undo:** every row of the CLIENT-CONTRACT retry table, on the real functions. Deliver the late retry after delete, Undo, rating change, rating clear, requeue and review delete. Undo after an edit, a later rating, a later queue change and another log.
- **Queue:** log an album, then add another one and reorder from a tab that still shows the logged album. It stays out.
- **Accounts:** a tab left open on Alice writes nothing after Bob signs in elsewhere, and never shows a response that was on its way. Two tabs claim one draft at the same moment and one wins. Repeat with a revoked session and with the account deleted during a save.
- **Deployments:** an old tab, and the previous deployment, against the new phase.
- **Browser:** log twice on one day and once on an earlier date, reload and see three. Delete all three and still see the rating and review. Lose a reply, reload the page and press Retry, giving one listen. Check 390 px and 1440 px.

## Acceptance

Every old entry has exactly one listen. No rating or review exists that wasn't in an old entry. The comparison query in the PR returns nothing. The founder logs one album three times and corrects one converted entry.
