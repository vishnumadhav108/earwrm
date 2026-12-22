# Shared client contract · 03 draft

For founder review before routes, schema or shared-client work. D35, D47, D48 and D49 define the behavior, and D49 wins where they differ. Function names and wire examples are provisional. This draft is not evidence of a running API.

## Read and authorize

- Web sends a session cookie to GET /api/queue. Native sends Authorization: Bearer <access-token> to the same endpoint. Validate the actor on the server. Reject conflicting credentials and protect cookie writes against cross-site requests. Never accept an owner supplied in a body as authorization.
- Unauthenticated API requests return HTTP 401 JSON, never a login redirect. Example: {"error":{"code":"auth_required","message":"Sign in again","retryable":false}}. Return the same missing result for hidden and absent objects. Validate body, page and search bounds. Distinguish invalid input, stale state (409), rate limiting (429 with Retry-After), unavailable provider (503) and successful empty results. No sensitive errors or shared caches of private results.
- One SQL function per screen, e.g. read_album(album, edition), shared by server components and API clients. Enforce ownership, visibility, blocks, moderation and consent in the backend. Route handlers handle authentication, validation and external providers such as catalog search. SQL owns business rules and atomic multi-table writes. Use platform-neutral types, schemas, data helpers and typed design tokens without Next.js, DOM or cookie imports.
- GET /api/diary?limit=20 returns {items, nextCursor}. Resume with the opaque cursor bound to actor, filters and stable descending (local date, creation time, UUID) order. Recheck visibility each page. Null ends the sequence. Restart invalid cursors. Realtime may invalidate but every screen must work by fetching alone.

## What the database enforces

These rules hold for every caller. A client that skips the app and calls the Data API directly gets the same answers.

1. **Functions are the only way to write.** `anon`, `authenticated` and `service_role` get no INSERT, UPDATE, DELETE or TRUNCATE on listens, ratings, reviews, Undo state and, from the 05a-1 switch, the queue. Turn on RLS for every table. Revoke everything from PUBLIC and those three roles first, on tables and functions, because the schema's default privileges hand it out. Then grant the owner SELECT on their live rows, and `authenticated` EXECUTE on the public write functions only, never on their helpers. The write functions are SECURITY DEFINER with an empty search_path and filter by auth.uid() themselves, because RLS doesn't protect rows inside them.
2. **A trigger checks every row change as a second layer.** The version must rise by exactly one. Owner, ID and creation time never change. A deleted row never comes back. A row is only really removed when its account is.
3. **Every write names the account it was written under.** The function refuses it with `wrong_account` if that isn't auth.uid(). Tabs share one cookie, so a tab still showing the first account would otherwise write into the second. The value is a guard, never authorization.
4. **One account's diary writes run one at a time.** Take a per-account transaction lock first. Then check the listen ID, then the versions, then write.

A version is a whole number that only goes up, including through clearing and deleting. "Nothing there yet" is version 0. Clearing a rating keeps its row with no value and a higher version. A deleted review keeps its version and album, so a review written later continues the count.

| Write | Must send, besides the account | Refused when |
|---|---|---|
| Log a listen | Listen UUID, album, local date, optional stars for that listen only | The UUID was used before (see below) |
| Log and Rate | The same, plus the rating version on screen | The rating version is old. Nothing is saved, not even the listen |
| Edit or delete a listen | UUID, version on screen | The version is old |
| Edit a listen and also set the rating | UUID, both versions on screen | Either version is old. Nothing is saved |
| Set or clear the rating | Album, version on screen | The version is old |
| Save or delete the review | Review UUID, album, review version on screen | The version is old, that review was deleted, or another live review exists |
| Undo a log | Listen UUID | The listen was edited, or another listen was logged since |
| Discard a draft | Listen UUID | Never deletes a saved listen (see below) |
| Add to or remove from the queue | Album | Never. Doing it twice changes nothing |
| Reorder the queue | Every album in order, queue version on screen | The version is old. A reorder can't add or remove an album |

The review version belongs to the owner and album, not to one review. Reads return it even when there is no live review. A review written after a deletion gets a new UUID and the next version, so a late edit or delete of the first can't touch the second.

The client must supply the listen UUID. The function refuses a log without one, because the database couldn't recognize a retry.

Reply with one of: `saved`, `already_saved`, `deleted`, `discarded`, `stale`, `too_late`, `not_open`, `wrong_account`. Include the current row and version, except for `wrong_account`. A UUID that belongs to someone else gets the same answer as an invalid one.

A review is never part of a log. It has its own save, so a failed review can't lose a listen or the other way round.

## Retrying without duplicates in 1A

A draft gets its listen UUID when it is opened and keeps it until it is saved or discarded, through edits, reloads and any number of retries. No receipts are stored.

**A log's side effects happen only in the transaction that creates the listen row.** Those are setting the rating and clearing the queue. A repeat finds the UUID taken and changes nothing:

| What happened before the late retry | Reply | Effect |
|---|---|---|
| The first try never arrived | `saved` | Saved once |
| It arrived and the reply was lost | `already_saved` with the current row | None |
| It arrived, then the listen was edited | `already_saved` with the edited row | None. The edit stays |
| It arrived, then the rating changed or was cleared | `already_saved` | None. The rating isn't reapplied |
| It arrived, then the album was queued again | `already_saved` | None. The album stays queued |
| It arrived, then the listen was deleted or undone | `deleted` | None. Nothing comes back |
| It never arrived, and the rating changed meanwhile | `stale` | None. Ask, then save with the new version |

- Deleting a listen leaves a marker with its UUID, owner, version and deletion time. Erase the album, date, stars and any other content. The marker lasts as long as the account, because a manual retry has no time limit.
- If the draft was edited after a try whose result is unknown, send it with the same UUID. If the first version turns out to be saved, show it beside the draft and offer an edit at the current version.
- Discarding a draft whose result is unknown is its own call. If the UUID was never used, it leaves a marker, and a request still on its way is then refused. If the listen was saved after all, nothing is deleted. Show the listen and offer to keep it, delete it at its current version, or Undo while that is possible. This needs a connection. Without one, keep the draft and say why.
- A repeated rating, review, edit or delete is `stale` or already done, because its own first try raised the version. If the current row equals what was sent, show it as saved.
- Two intentional listens have two UUIDs, even on the same day.

## Failures and conflicts in 1A

- Show Saving, Saved, Not saved and "Couldn't confirm it saved" in words a screen reader announces. Keep everything typed. Retry is a button the person presses.
- Nothing retries by itself, on a timer or on reconnecting.
- On `stale`, warn and don't overwrite. Say that it changed somewhere else, keep the draft and show the newer version. The person can keep the newer one, or choose Use mine, which sends a new write with the version they have just seen. If that has moved on too, warn again.
- Never put an older version on screen over a newer one. Drop a read that started before the latest confirmed write.

## Undo

**The database remembers what Undo needs. The client sends only the listen UUID**, so an old or invented version can't be used to bring back a rating.

- Logging stores one small row per account: the listen, the rating row and version it created, the previous rating, and the queue place it cleared. The next log replaces it. Using Undo, or editing or deleting the listen, erases it. It is never readable through the API and isn't a receipt: it holds no request or reply.
- Undo runs in one transaction and its effects happen only when it turns the listen into a deleted marker. A repeated Undo changes nothing.
- If the rating is still the version the log created, put the previous rating back as a new version, or clear it if there was none. If it changed since, keep it, delete only the listen and say so.
- Put the album back at its old place in the queue. If that album was added or removed by hand after the log, leave the queue alone.
- After an edit or another log, reply `too_late` and offer Delete, which keeps the rating and the queue.
- A lost reply doesn't matter. The app can still offer Undo after a reload while the row exists.

## Drafts, accounts and tabs

- 1A drafts stay on this device and are never uploaded by themselves. Browser storage isn't encrypted, so say that someone using the same browser profile could read them.
- Store each draft under the account ID and its own draft UUID. One tab holds a draft at a time. Claiming it is one IndexedDB transaction that raises a claim number, and every save to the draft checks that number in the same transaction. So two tabs can't both win, and a tab that lost the draft can't write to it. A second tab can read it and take it over explicitly. Two tabs writing about one album have two drafts.
- Key every cache and stored value by account ID. There is no shared "current user" key.
- Each request remembers the account and sign-in session it started under. When its response arrives, compare that with the browser's stored session, not with what this tab remembers, because the tab may have missed a sign-in elsewhere. Read responses also name their account. Drop the response on any mismatch.
- Make the same comparison before showing private data when a tab comes back from the background, and before a Retry.
- Signing out or switching account in one tab tells the others. They stop requests, clear private screens and lock. A tab that missed the message is stopped by the session comparison when it reads and by `wrong_account` when it writes.
- Before signing out, list unsaved drafts by type. Offer Cancel, or Discard and sign out. Never publish or log a draft as a way out. After sign-out clear that account's cached data.
- When a session expires, lock the drafts and keep them. Only the same account can open them again.
- Mark private responses no-store. A service worker never caches them.

## Queue

- Logging a listen removes that album from the queue in the same transaction, every queued edition of it, whatever the listen's date. There is no setting. Rating or reviewing doesn't remove it. This is the exception to independent actions in D47.
- **An out-of-date tab can't put a logged album back.** Adding and removing name one album. A reorder names the queue version and only changes the order. Today's app instead sends the whole queue on every add, so direct writes close when 05a-1 opens the new diary.
- 05a-2 adds exact editions with the D47 conflict choices. In 05a-1 the queue holds albums, as today.

## Before friends beta

D49 moves these from 1A to the friends beta gate. They add to the rules above and replace none of them.

- **Automatic background retry.** Resume eligible writes on reconnect with bounded backoff. Stop seven days after the original intent and never extend that. Then ask.
- **Stored receipts.** Commit one mutation and one minimal receipt together, or neither. Keep the operation ID, a keyed payload digest, the outcome and the server time for thirty days, then purge. No review text, device details or response bodies. Reject a reused operation ID with a different payload. Row UUIDs and markers outlive receipts, so an expired receipt never reopens a write.
- **Two-device conflict screens.** Show both versions with local date, time, zone and device type where known. Keep both for the author until they choose. Store no device history and never fingerprint.

Private drafts that follow the account across devices remain milestone 2. Full offline catalog access stays deferred.

## Compatibility and proof

- All clients fetch a safe flag allowlist, e.g. {queueEnabled:true, minimumVersion:1}. Enforce disabled writes server-side. After store release add optional fields only. Gate retirement behind a minimum supported version and test an older client. Never expose privileged flags.
- One push_subscriptions table for web, APNs and FCM, e.g. register this device for APNs after consent. Bind to the current account, revoke on logout, rotate invalid tokens and recheck eligibility before delivery. Expose ordinary authenticated calls for export, deletion, blocking and reporting. Never depend on web navigation for account controls.
- **Web alpha gate.** Route handler tests pass with a cookie and with a bearer token, with the same errors and rows. Test a lost reply, a revoked session and a second account.
- **Expo proof, separate.** Prove one read and one interrupted write on iPhone and Android development builds with the same shared core. Record simulator and device evidence separately. It runs when there is capacity, must pass before native feature work, and never blocks the web alpha. No paid setup assumed.

**Review gate.** Verify the transactions, local storage and conversion plan together with [IDENTITIES](IDENTITIES.md) and [05a-1](handoffs/05a1-repeat-listens.md).
