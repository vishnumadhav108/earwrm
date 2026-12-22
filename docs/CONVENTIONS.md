# Conventions

## Shared workflow

Both Codex and Claude Code follow this file. It owns the engineering rules. The run order lives in docs/README.md, current assignments in docs/PROGRESS.md, and product decisions in docs/DECISIONS.md. Use one source for each. Local instructions and provider hooks supplement the checks in CI.

### Start and finish

- Start a fresh session per handoff. Read AGENTS.md, this file, the latest progress entry, the active handoff, relevant ARCHITECTURE sections and the last 20 commits. Confirm the branch, clean base SHA, intended changes and dependencies. Read the relevant bundled Next.js guide before coding.
- Optional context for both providers. Discover file locations with `git config --local --get earwrm.founderContext` and `git config --local --get earwrm.privateResearch`. Read only relevant sections for product rationale. History never grants approval. Current instructions and decisions take precedence. Keep personal paths and notes local. Skip missing sources.
- Start every task in plan mode. If the host has no plan mode, show the plan in chat before work. Ask before changing anything outside the handoff. State assumptions and the plan before editing. A few lines suffice for routine approved work. Ask about ambiguity that changes the result. Keep changes small, in scope and consistent with existing patterns.
- On a fresh implementation checkout use Node 24, restore the lockfile with npm ci and generate local configuration with npm run env:local under the stack owner's control. Never copy hosted environment files. Establish a passing npm run check baseline before dependent changes. Report baseline failures and fix them first. Ask if the fix falls outside scope.
- One branch per handoff, with separate PRs for independently reviewable or release-ordered parts. Never relax tasks, tests or acceptance criteria. Stop the affected work if a requirement is wrong or on missing approval or credentials, scope expansion, unresolved design questions or consequential operational risk. Report evidence, impact and a recovery path. Continue independent approved work. Never improvise around an approval.
- Automatically correct in-scope formatting, lint, type, test and substantiated review findings. Limit each issue to two targeted correction and verification cycles. If it is still unresolved, stop the affected work and report it to the integration owner. Retry an external infrastructure failure at most once within existing authorization, counting any CI rerun. Stop and report if it persists. Never suppress errors, remove valid assertions, weaken acceptance criteria or change unrelated behavior to pass. Run full required gates before integration.
- Return the actual model and provider, branch/base, paths, elapsed time if known, changes, commands and summary lines, blockers, recovery and next eligible task. Only the integration owner appends a compact batch entry to PROGRESS and updates run-order status. Keep prior evidence. No separate task tracker.

### Ownership and concurrency

- Claude Code (Opus 5.6) normally coordinates, leads implementation and owns integration. Codex (GPT-6.3-Astra) is second-in-command, an independent engineer, delegated implementer and cross-provider reviewer. Opus 5.6 stays the integration owner whichever provider starts the session. Coordination and integration ownership move only by explicit handover, recorded in PROGRESS. Both providers can implement. Limit concurrent implementers to two including an implementing coordinator. Only the founder can increase that cap, after reviewing reliability, usage and throughput.
- Agree on interfaces, acceptance tests, file boundaries, shared configuration ownership and integration order before dependent work. Fill free slots promptly with independent approved work, including during hosted checks. Serialize only for dependencies, shared resources, privacy, approvals or safety. Briefly explain blocked capacity. T3 implementation delegates get worktree isolation from the same agreed commit. Verify separate paths, branches and HEADs, and that uncommitted files do not cross over. Never share a writable checkout. Reviewers work read-only. Use additional focused read-only review or research agents only when they materially improve quality or throughput. Avoid duplicate investigations and redundant reviews.
- The coordinator assigns one owner for migration order, generated types and the shared local stack. Serialize stack lifecycle, resets, database checks, migration rehearsal, full checks, builds and fixed-port E2E on this machine. Record the holder in the active assignment and release it explicitly. Worktrees share Docker and ports. Separate stacks require distinct project IDs, workdirs and ports. Keep restore drills disposable and isolated as specified in 01.
- For substantial changes request one focused review by the other provider. Resolve disagreements against tests, shared contracts and acceptance criteria. Escalate consequential product choices or unresolved risk to the founder. The integrator verifies the combined diff on the current base and runs applicable full gates before merge. A review never grants permission to merge.
- Use Medium reasoning by default and High selectively for difficult or consequential work. Use Opus 5.6 or GPT-6.3-Astra for complex changes and substantial review, Sonnet 5.6 for focused implementation, tests, investigation and routine work, and the simplest capable available model for smaller tasks. For very simple, repetitive tasks use Gemini Helium instead of Haiku, with thinking set explicitly to low. Give it public repository content only, never private notes, research, credentials or production data. Never use it for save logic, schema, privacy or reviews, and spot-check its output. Set the model and reasoning effort explicitly on every delegation, since provider defaults differ. Avoid duplicate work. Record requested versus executed models if different or unconfirmed. Quotas and live switching may be unavailable. Report constraints and use an available approved alternative for unassigned work. Never silently substitute a requested provider or buy credits.

### Batch completion and publication

- The integrator compares each assignment with the integrated files, including relevant untracked paths. Check the original base and later overlapping changes. Recommend retirement once per batch, listing owners, unique work and uncertainty. Preserve original worktrees until separate cleanup approval. Reuse a clean publication workspace where possible.
- Prepare at most two PRs at a time by default. Check actual bases, dependencies, full outgoing history, publication content, hosting effects and required checks before requesting publication. Record original, publication and merged SHAs as they become known.
- After authorized publication, use the native T3 tools when available to read existing comments and checks and start one parent PR watch. Continue eligible independent work while checks run. Obtain any required approval for CLI fallback. On updates inspect current head, required checks, conflicts and reviews. Diagnose failures and verify scoped local fixes before any approved push. Report readiness and outstanding decisions. Never auto-approve or bypass checks. Merge and deployment require explicit authorization.
- Append the progress entry. If configured, the coordinator runs the trusted local report script identified by `git config --local --get earwrm.snapshotScript` with Node 24 at batch completion and meaningful Git changes. Check the target before execution. Compare rows with local main and registered worktrees. Flag stale local refs after merges. Skip absent configuration, report a configured failure once and continue. No dependency in CI.
- Give the founder a short report with user impact, quickest test, evidence, branch and worktree, exact verification base, checks actually run, blockers, decisions, milestone progress and next work. Separate planned, local, tested, committed, published, hosted checks, merged and deployed states. Include safe screenshots when relevant.

### Public repository and local research

- Describe earwrm in its own language. Keep direct product comparisons, research names and URLs, feature comparisons, reference screenshots, change monitoring, internal strategy and unnecessary brand inspiration outside Git. Preserve technical sources, licenses and required attribution. Keep the behavior, handoff owners and testable requirements in the public roadmap.
- Both providers may consult an optional, locally configured research directory for relevant work. Keep it local. Never copy, link, mount or symlink those materials into a checkout. Engineering work must remain possible without that directory.
- Before committing, stage explicit paths only. Inspect `git diff --cached --name-status` and `git diff --cached`. Check filenames, new and changed text including comments and fixtures, generated files, asset contents and metadata. Use the local names file if available and review matches in context. Keep search terms out of tracked rules. Stop publication if private material is present.
- Repeat the review on the complete outgoing range, including branch names, commit messages, PR titles and descriptions, issues, release notes, screenshots and attachments. Apply the same rules to all public surfaces. Publication still requires authorization.

### Safeguards

- Ask before adding dependencies, pushing, using gh, fetching external resources outside approved research, accessing hosted targets or writing through hosted tools. No production work, paid service or deployment without explicit approval. Keep credentials and private data out of the repo and logs. Do not read .env* except .env.example and .env.localstack.example, keys, PEM files or supabase/.temp/.
- Run npm run check:fast for code and configuration edits. It uses the same format, type, lint and unit commands as CI. Run the full PR checklist below, plus format:check, test:e2e:guard and migration checks as applicable. A quick pass never replaces CI. Keep required job names stable. Use failing regression tests first. Verify real command results.
- Claude Code project settings request permissions and run the Node Stop hook when the host loads trusted project settings. Literal shell checks are best effort. The hook skips clean/docs-only trees and a second stop, so committed changes still require explicit checks. Codex uses its own host approvals and sandbox. Neither provider may assume the other provider's hooks run. CI and shared scripts are the common enforcement layer.
- Check external API behavior against current sources and record limits in docs/EXTERNAL-SOURCES.md.

## Code
- Web, iPhone and Android share business rules. No client owns a rule alone.
- TypeScript strict. No `any` without a comment explaining why.
- Components never import the Supabase client. All data access goes through `src/data/*`.
- Database types come from `npm run db:types` (`supabase gen types`). Never write them by hand.
- Business rules go in SQL functions or `src/lib`, which stays pure and testable. Components only render and handle events.
- Follow `docs/DESIGN.md`. Use existing primitives (currently `src/components/ui.tsx`, moving to `src/components/ui` in 03) and the design tokens only, with no raw colors or font sizes. Geist Serif is for display text only (20 px and up). UI and body text use Geist Sans, and numbers and meta use Geist Mono.
- Every new screen works at 390 px and 1440 px. Put screenshots of both in the PR.
- Every async UI has a loading state (skeleton), an empty state and an error state with retry.
- Optimistic updates roll back on failure and tell the user what didn't save.
- Dates: store `timestamptz` in UTC, and show and bucket them in the user's `profiles.timezone`.

## Database
- Make every change with a new migration (`supabase migration new <name>`). Never edit a migration that has already merged.
- Every table gets RLS turned on, policies and explicit GRANTs, all in the same migration.
- Every policy that shares data uses `can_view()`. Write a pgTAP test for each new policy.
- Add an index for every query a screen runs. Check stats queries with `explain analyze` on seeded data at scale (scale seed planned for 04a).

## Release order
- **Schema changes ship as a migration-only PR** that stays compatible with the app that's currently deployed. Vishnu applies it to production by hand and verifies it there. Only then does the app PR that depends on it merge.
- **Breaking changes use expand → transition → remove**, each its own release: add the new shape alongside the old one, move the app over, and remove the old shape only once nothing uses it.
- **Optional features may fall back explicitly** (for example a kill switch reading its default). **Required reads and writes must fail visibly and safely** when the schema they need is missing. They never report success or silently drop data.
- The CI check **Release order** fails a PR that adds a migration together with anything outside its allowlist (`supabase/tests/`, `supabase/fixtures/`, `supabase/seed.sql`, the generated `src/data/database.types.ts`, `docs/`, `tests/`), and any PR that edits, renames or deletes a merged migration. It can't prove the production migration was applied. That's the manual checklist item below.

## Tests (required for every PR)
- **Unit (Vitest):** any logic in `src/lib` and `src/data`, plus import parsers and matching logic.
- **pgTAP:** RLS policies and SQL functions.
- **E2E (Playwright):** each flow the PR adds or changes, run against `/demo` and local Supabase.
- **Bug fixes:** write a test that fails before the fix and passes after.

### Product checks for changed flows

- Exercise the task on phone (390 px), desktop (1440 px) and a relevant intermediate width. Check loading, empty, error, retry and success. Inspect long titles, unusual metadata, missing art, text contrast, clipping, touch targets, labels, keyboard focus, overlays, Back and navigation against DESIGN. Fix in-scope regressions and flag wider issues.
- Use deterministic demo data for visual checks. Set `EARWRM_UI_EVIDENCE=1` locally for the release example with `npm run test:e2e -- demo.spec.ts`. Inspect the resulting screenshots in ignored test output and retain useful comparisons outside Git. No private content in reports, traces or attachments.
- Use the real local backend for persistence. Reload and check a fresh read after saving. Test double actions, rapid edits, interrupted requests, visible failure, rollback, retry without duplicates, input retention on navigation and recovery, local dates and access from another account as applicable. Prioritize saving a recommendation, queue order, reopening it, service handoff and repeat logs with prior history intact. Add regression cases as features land.

## PR checklist
- [ ] `npm run check` passes (typecheck, lint, unit, db tests, build)
- [ ] `npm run test:e2e` passes
- [ ] Demo mode works and has seed data for the new feature
- [ ] The PR description lists: what changed, how it was tested, migrations to apply, env vars to add, and screenshots for UI changes
- [ ] `docs/` updated if any architecture or decision changed
- [ ] **Release order:** a migration PR is migration-only and compatible with the deployed app; an app PR that depends on a migration merges only after that migration was applied **and verified in production by hand** (say when and how)
- [ ] **Migration check:** migrations apply to an empty database *and* to the prototype-shaped fixture. The PR says how to roll back, or why it can't be rolled back
- [ ] **A user-visible acceptance test** (e2e) for the main behavior the PR adds
- [ ] **Recovery note:** what to do if this breaks in production (kill switch, revert, restore), proportionate to the risk
- [ ] Privacy: any new place that shows user content has a leak test (D19)
- [ ] **Cost note:** does this add a metered usage item, a new background job or an add-on? If so, give the expected monthly usage and how it's capped (COSTS.md). No `next/image` optimization of external covers
