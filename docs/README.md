# earwrm specs

A service-neutral music diary, discovery and social platform. Manual logging, shared rules and an original first-class experience on the web, iPhone and Android. Stay at $0 until spending is expressly approved.

Both providers start with AGENTS.md and docs/CONVENTIONS.md.

| File | What it's for |
|---|---|
| `ARCHITECTURE.md` | How the system fits together: data model, pages, enrichment jobs, privacy |
| `DECISIONS.md` | Why it's built this way. Read this before changing anything big |
| `EXTERNAL-SOURCES.md` | What MusicBrainz, Cover Art Archive, Wikidata and Wikipedia allow, plus what's inside the listening-history exports, with sources |
| `DESIGN.md` | The visual system: clean and dark, Geist Serif display with Geist Sans and Mono, tokens, layout, components |
| `RECOMMENDATIONS.md` | The recommendation engine: data sources and licenses, privacy rules, the taste profile, candidates → ranking → re-ranking, evaluation |
| `COSTS.md` | Billing safety: free-plan rules, spend caps, which add-ons bill even with the cap on, design choices that keep usage low, staying portable |
| `CONVENTIONS.md` | Shared engineering, testing and PR rules |
| `ROADMAP.md` | Milestones, checkpoints and long-term tracks |
| `handoffs/` | Scoped engineering assignments and dependencies |
| `audits/` | The 2026-11-16 audit and its handoffs, AUD-01 to AUD-08 |
| [PROGRESS.md](PROGRESS.md) | Current assignments and evidence |

## Run order from here

Updated 2026-12-22. D49 sets 1A recovery, repeat listens and queue clearing. D48 governs reconciliation, links and later recovery. D47 controls catalog, queue and diary semantics across earlier amendments. This sequence supersedes the audit order and the November packet. See [progress](PROGRESS.md) for owners and evidence. Start independent work when capacity opens. A dependency blocks only work using its results.

1. **Preparation.** 00 and 01 A–D1, audit, F-1 to F-4 and AUD-07 complete. Renew backups before every production migration and monthly. 01b and AUD-06 merged before combined PR-01. Keep the two-implementer cap and scoped reviews.
2. **Independent now.** AUD-03 (two PRs), AUD-04 and AUD-05. Coordinate STAGING and EXTERNAL-SOURCES edits. Draft 03 identities with synthetic fixtures. Check 30 preview matches and terms before playback, separately from search and diary. Founder F-5 key rotation, F-6 private export requests and F-7 recruitment (20–30 testers, five observed demo sessions, four Friday catalog samples) can proceed independently. S-1 is a separate optional iPhone investigation requiring its own go-ahead.
3. **Operations.** D2 after preparation and remaining guardrails. Run F-5 independently before AUD-08-i deploys (Q25). Prepare backups and drill, Sentry, billing limits, provider inquiries and SMTP choice. Staging checklist follows D2 and AUD-03/04. Keep SMTP off in production through AUD-01, AUD-02 and AUD-08. Reconcile migration state with the founder first.
4. **Ordered fixes.** AUD-01 → AUD-02 → AUD-08-i compatible app (F-5 complete before deployment) → founder uses it for a day and verifies → AUD-08-ii migration → 02a → 02b → 02c → 02d. Keep every production approval, fresh backup, apply and verification step. Ship prerequisites before dependent apps.
5. **Personal alpha.** Confirm IDENTITIES and CLIENT-CONTRACT before 03 implementation. Ship 03a, then [05a-1](handoffs/05a1-repeat-listens.md) for album repeat listens, owner-only and before 04a. Run 03b and 03c alongside or after it. Confirm visibility, revocation, activity and aggregate rules before 04a. Use 04a owner safety and existing private accounts, then the core 05a-2/b and 06a/b flows. Confirm data policy and notice before any new collection in 05. The shared-core iOS/Android proof is a separate track that never blocks this step. Keep collection, sharing and public exposure off until their safeguards ship. Do not wait for social UI, audio or advanced pages. See [daily use acceptance](ROADMAP.md#1a--personal-alpha).
6. **Friends beta.** Add automatic retry, stored receipts and two-device conflict screens (D49), and remove the original entries table. Finish 04b/c (choose domain name before 04b), remaining 05 and 06 core, personal 10a overview and 09a-1. No public content before reporting and removal. Run the first-invite gate below.
7. **Music, discovery and community.** Complete the wider 06, 08, 09a-2 then 09b, 10, 07d and 11 according to dependencies. Native v1 runs alongside web after the core and 09a-1. Android release follows iPhone distribution. Wider invitations require public launch approval.
8. **Personalization and integrations.** Retain 07 history imports, 12, 13 and the full [roadmap](ROADMAP.md). Confirm import contract and demand before 07a–c, real data volume before 12, interest in 13a before 13b/c and S-1 evidence before scanning.

## First invite and public launch

**Personal alpha is founder-only.** Existing protections, tests, data migration, recovery and accessibility requirements apply throughout. First invite means anyone outside the Supabase organization. Require all items before allowing friends in.

- [ ] AUD-01/02/08 verified in production, F-5 done. Invite access enforced. Domain and mail live. Validate recovery, export and deletion.
- [ ] Terms, privacy notice, neutral 13+ screen and server region gate (EEA, UK, Switzerland) live. Blocking, reporting, rate limits, admin removal and contact tested. Founder sets a response target.
- [ ] Weekly encrypted backups scheduled, DB and Storage recovery drilled, scrubbed monitoring active. Kill switches and failure paths tested.
- [ ] Automatic retry, receipts and two-device conflicts verified (D49). Core 05, 06, 09a-1, rotation, notes, basic stats and second-account visibility checks pass. Verify desktop, 390 px mobile, keyboard, iPhone Safari and Android Chrome PWA installation. Cohort queries in RUNBOOK and founder-approved measures. No invented Home-open metric before 11. Use observed sessions if unavailable.

**Public launch** requires founder review of cohort outcomes, native iPhone quality on TestFlight, distribution enrollment, region and legal assessment (or continued restrictions), backup tier, Vercel suitability, MetaBrainz reply and moderation capacity. All spending needs separate approval. Keep the relevant gate closed while unmet.

## November adoption record

[Register](plan-review/2026-11-16/DECISION-REGISTER.md) Q1–31 and §5 remain recorded. [Exact amendments](plan-review/2026-11-16/AMENDMENTS.md) remain historical. All ranges below are inclusive.

| Amendments | Disposition |
|---|---|
| 01–09, 95 | Status index and D33–41, followed by D42–49 |
| 10–15 | Roadmap retained, mobile names/timing, navigation and import order revised |
| 16–25 | Shared contract, client quality and design. D47–49, D44 and D45 govern recording identity, consent and navigation evaluation |
| 26–38 | Preserve cost gates and dated research. Verify sources before use. D42 removes automatic purchases |
| 39–45, 52 | Run order and gates above, shared 01b and single rulebook replace duplicated rules |
| 46–51 | Recommendation timing and D2 additions, subject to D44 |
| 53–60 | 03 client boundary and search. D45 replaces placeholder routes |
| 61–66 | 04 split with D41 placeholders, D44 notice and no public exposure before safety |
| 67–72 | 05/06 retry, links, sharing, first rating. D49/48/47/44 and 1A/1B scopes govern |
| 73–80 | Candidate uploads, separate 07d, safety moves earlier |
| 81–85 | 09 split, per-viewer feeds, cohort and push. No reserved empty tabs or premature events |
| 86–94 | Early stats, on-demand recaps, Discover ordering, delayed pilot and service-neutral badges |

## Starting a session

Start a fresh session (or `/clear`) for each handoff.

> Read AGENTS.md, docs/CONVENTIONS.md, the latest entry in docs/PROGRESS.md, the run order, the assigned handoff and relevant sections of docs/ARCHITECTURE.md. Check recent history. State the plan before coding and stay within the approved scope.
