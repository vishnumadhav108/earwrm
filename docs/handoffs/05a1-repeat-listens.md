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
| Clearing the queue on log | Queue versions and queue functions |
| Conversion of today's entries | Renaming `releases`, stable album UUIDs, catalog merges |

Albums keep today's key, `releases.id`. 05a-2 adds the stable album UUID as a one-to-one step, so nothing here has to be converted twice.

## What it needs from 04a

**No 04a migration has to ship first.** That holds only while all of these are true:

- **Owner-only access.** Each table has RLS, an explicit revoke of everything, then SELECT of live rows for the owner. `anon` gets nothing. Nothing is shared, so `can_view()` isn't needed yet.
- **No visibility column or public surface.** No links, metadata, counts, feeds, exports or statistics read these tables.
- **No new collection.** The tables hold what `entries` holds today. No interaction events and no shared training inputs. D44 notice and consent still come before 05b's events.
- **Dates come from the device** as calendar dates, as today. `profiles.timezone` replaces that in 04a.
- **Founder-only accounts.** The first-invite gate is unchanged.

Bring the owner, second account and signed-out pgTAP cases forward from 04a's matrix. 04a then adds visibility to these tables. Every row that exists by then starts private (D32), and the full 04a matrix runs against them.

## Mapping old entries to new records

Each row in `entries` becomes exactly one listen. Record the pair in `entry_conversions`, an owner-only table with one row per old entry holding the new listen and review IDs. A second run finds the pairs and changes nothing.

| Old entry | New record |
|---|---|
| The row itself | One listen with a new UUID and `source = 'converted'` |
| `logged_on` | The listen's date, unchanged |
| `created_at` | The listen's creation time, unchanged |
| `release_id` | The album. The edition stays unknown |
| `rating` 0 | No rating |
| `rating` 0.5 to 5 in half steps | The current album rating. The listen itself shows no stars, because the old app didn't record when they were given |
| Any other `rating` | Stop before converting. The old table allows 4.3 but the app can't make it. Report the count and let the owner choose. Never round |
| `review` empty or only spaces | No review |
| Any other `review` | One review with a new UUID and the exact text. Edition unknown, not marked as edited |
| Queue, likes, favorites and lists | Not touched. Conversion never clears the queue |

Some old rows may be a rating or review without a real listen, and some dates may be one day off from an earlier time zone bug. Neither can be told from the data. Convert them as they are, label them "From your earlier diary" and let the owner change the date or delete the listen. Deleting it keeps the rating and review.

`entries` stays as the original. After the switch it is read-only to its owner and never shown in the app. It goes when the account is deleted. Before friends beta, remove it in its own approved release, because until then a review deleted in the new diary would still exist there.

## Releases

1. **Migration A, expand.** In one transaction: take a lock on `entries` that blocks writes, stop if any rating can't be mapped, create the tables, functions and triggers, add the copy trigger to `entries`, then convert every row. A write that was waiting runs afterwards and goes through the trigger, so none is missed. The deployed app keeps working and the new functions refuse every call. Prove that the migration tool really runs the file as one transaction.
2. **App.** Reads the phase and works in both. In `old` it behaves as today. In `new` it uses the new functions. Deploy and verify it while the phase is still `old`.
3. **The switch.** One function call by the founder, after a fresh verified backup and separate approval. In one transaction it takes the same lock, compares every old entry with its new records, stops on any difference, sets the phase to `new` and closes `entries` to writes.
4. **Cleanup migration.** Later and separately approved. Removes the copy trigger, the phase and the original table.

### Writes during the conversion

| When | A write to `entries` | A call to a new function |
|---|---|---|
| Before migration A | Works | Doesn't exist |
| While A or the switch holds the lock | Waits, then follows the row below that applies | Waits, then the same |
| Phase `old` | Works. The trigger makes the same change to the new records in the same transaction | Refused |
| Phase `new` | Refused by a trigger, for every role. An open old tab shows "Not saved" and keeps the text | Works |

- In phase `old`, an insert makes the records in the mapping table. An edit updates them. Clearing the stars or review removes that record. A delete removes the listen, rating, review and pair, as deleting an entry does today. Logging it again makes new UUIDs. A changed `release_id` counts as a delete and an insert.
- Check the phase inside the trigger and inside each function with a shared row lock. A grant alone isn't enough for a write that was already waiting. Refuse TRUNCATE in both phases.
- In phase `old` nothing else writes to the new tables, so there is never a second version to reconcile. Every row has version 1 at the switch.

**Going back.** Before the switch, drop the new objects. The old table was never changed. After the switch and before any new write, set the phase back. After the first new write, fix forward: a second listen has no place in the old table, so going back would lose it. The switch function refuses to go back once such a write exists.

## Screens

- **Log a listen** from the album and from the queue. Date defaults to today and can be changed. Stars are optional, and with stars the button says Log and Rate. For an earlier date the stars go on that listen only, unless "Also set as my rating" is checked (05a rules table).
- **Rating** and **review** each have their own Save on the album. Neither makes a listen or clears the queue.
- **Diary** lists every listen by date, with the current rating and a link to the review. Edit the date or delete from there.
- **Failures, retry, drafts, conflicts and Undo** follow CLIENT-CONTRACT.
- Demo mode has an album logged twice, one with a rating and no listen, and one listen with no rating.

## Tests

- **Conversion:** compare each fixture account's visible diary before and after. Cover unrated, whitespace review, long and multiline review, dates near midnight, two accounts with the same album, off-step rating refused, and running it twice.
- **Concurrency, with two real connections:** a write waiting on migration A's lock is converted. A write waiting on the switch is refused. Insert, edit, delete and log again in phase `old` match exactly.
- **Bypass:** direct insert, update, delete, upsert and truncate on each table fail for the owner, a second account, anon and service_role. A function call with an old or missing version fails.
- **Retry:** every row of the CLIENT-CONTRACT retry table, on the real functions. Deliver the late retry after delete, Undo, rating change, rating clear, requeue and review delete.
- **Accounts:** a tab left open on Alice writes nothing after Bob signs in elsewhere, and never shows Bob's response.
- **Browser:** log twice on one day and once on an earlier date, reload and see three. Delete all three and still see the rating and review. Lose a reply, reload the page and press Retry, giving one listen. Check 390 px and 1440 px.

## Acceptance

Every old entry has exactly one listen. No rating or review exists that wasn't in an old entry. The comparison query in the PR returns nothing. The founder logs one album three times and corrects one converted entry.
