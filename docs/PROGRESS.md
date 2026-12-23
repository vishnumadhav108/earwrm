# earwrm progress

Read the last entry first. The integration owner appends one short entry per batch.
Include branch, owner/model, elapsed time if available, evidence, blockers, recovery, next work and founder actions.

## 2026-12-11 · Baseline through 01 D1 · main b7f6aa8

- Done: 00 Windows setup, 01 A–D1, November audit and AUD-07. November decisions await adoption.
- Verified by Codex (GPT-6.3-Astra High) in a fresh worktree: npm run check passed, 139 unit tests, 80 pgTAP tests, 8 static pages. Zero-match Vitest, Playwright and empty pgTAP each exited 1.
- Open problems: November adoption and F-5 remain pending. Baseline elapsed time unavailable.
- Active: 01b shared harness and AUD-06 on separate branches. Next: PR C after both land, independent identity/preview and AUD-03/05 when available.
- Needs Vishnu: F-5 remains open. No production changes authorized.

## 2026-12-18 · Workflow review on main c305e60

- Integrated through AUD-02, including roadmap adoption, CI and database safeguards, preview protection, attribution, signup and Unicode handling. Merge status does not establish production migration state.
- Codex GPT-6.3-Astra Medium ported workflow checks while retaining the signup regression. Claude Sonnet 5.5 reviewed the original workflow diff. Local format, types, lint, 208 unit, 111 database, build, 11 browser and 5 guard tests passed with synthetic evidence enabled. Elapsed time unavailable.
- Next: verify recovery and migration order before database changes. AUD-08 implementation requires verified production application of AUD-02. Retest catalog write failures and partial saves. Founder approval remains required for operations and contract adoption.

## 2026-12-22 · Coordination handover on main c305e60

- Founder decision: Claude Code Opus 5.6 is now coordinator, lead implementer and integration owner. Codex GPT-6.3-Astra is second-in-command, independent engineer and cross-provider reviewer. Sonnet 5.6 takes focused work. Gemini Helium at low thinking replaces Haiku for very simple, repetitive tasks on public content. The two-implementer cap, approvals and gates are unchanged.
- Updated the two role and model rules in CONVENTIONS. Codex GPT-6.3-Astra Medium reviewed the wording and its two findings are fixed. Documentation only. The 2026-12-18 results above still cover the unchanged test files.
- Next: unchanged from the entry above. No publication or operation is authorized by the handover.

## 2026-12-22 · Save reliability repair · fix/save-reliability on a07d28c

- Founder-approved change to the run order. It ran ahead of AUD-08 and 02b, starts neither, and needs no migration. #50 merged at a07d28c with main CI, production health and skipped staging migrations verified.
- Claude Code Opus 5.6 implemented. An album whose details were not saved is never logged, the rating screen stays open until the save is confirmed, a failed queue cleanup can be retried alone, and new entries use the local date. 02b item 7 is done. Notes are in the AUD-08 and 02b handoffs.
- Codex GPT-6.3-Astra Medium reviewed the first version. Its five findings (interleaved deletes, edits during a save, stale-tab dates, a wrong cleanup message, a weak test) were reproduced or tightened in tests, then fixed in one correction cycle.
- Still open: dragging across the stars sends one write per step (02b item 1), and the Listened toggle deletes without asking (02b item 8).
- Next: publication approval for this branch. Production migrations, backup, F-5 and contract confirmation are unchanged.

## 2026-12-22 · Diary follow-ups · fix/diary-follow-ups on 6dc6434

- #51 merged at 6dc6434 with main CI, production health and skipped staging migrations verified.
- Claude Code Opus 5.6 implemented the founder-approved follow-ups. Logging always clears the queue and the setting is gone. The Listened button asks before deleting stars or a review (02b item 8). A star drag or reorder drag saves once, on release, and a failure restores the last confirmed order (02b item 1). No migration or dependency.
- Codex GPT-6.3-Astra Medium reviewed the first version. Its seven findings (a slow reorder reviving a removed album, Listened deleting feedback it could not see, stale membership after a drag, one failed change undoing another, second fingers, weak tests) were fixed in one correction cycle with regression tests.
- Next: publication approval. The contracts update and the backup runbook are separate drafts.

## 2026-12-22 · Contracts for 1A and early repeat listens · docs/contracts-1a-recovery on 6dc6434

- Founder choices recorded in D49: lighter 1A recovery, album-only repeat listens straight after the 03a data layer (05a-1), direct conversion of existing entries, and logging always clears the queue. Documentation and executable examples only. No migration, app code or publication.
- Claude Code Opus 5.6 wrote it from `ebb5647`. Codex GPT-6.3-Astra High reviewed it. Its nine blocking findings are fixed in one correction cycle. The main changes are conversion in one step at the switch instead of a live copy, Undo state kept in the database, guarded queue writes in 05a-1, and a discard that can't delete a saved listen.
- A throwaway local database with synthetic rows and the API roles checked conversion, the switch, going back, retries, Undo, discards, reviews, queue writes, direct writes and account deletion. It is evidence for the rules, not a migration to copy. Merge undo, drafts and browser sessions are only modeled in `tests/unit/catalog/`.
- Next: founder confirmation. 03 has not started.
