## What changed

## How it was tested

## Migrations to apply

## Environment variables to add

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
