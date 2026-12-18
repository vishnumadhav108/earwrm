# Catalog identity proposal · 03 gate

Draft for founder review. D47 controls behavior and replaces the original pilot's per-placement stars and entry-owned review. D19, D24, D35 and D44 still apply. D48 approves reconciliation behavior and immutable review UUIDs. Storage and alias mechanisms remain proposals. No migration, provider merge, route or playback is authorized.

| Entity | Proposed reference | Invariant |
|---|---|---|
| Album | Stable internal UUID with current and prior release-group aliases, public /album/[rg-mbid] | Main current rating and primary review unique by owner and album. A separate single and album can have distinct album scores while sharing a recording |
| Edition | Exact release, /album/[rg-mbid]?edition=[release-mbid] | Validate membership. Preserve edition artwork, dates and precision, durations, credits, tracklist, links, provider identifiers and metadata provenance |
| Placement | Stable ID, edition, provider track identifiers, disc, position, recording | Repeated tracks remain addressable. Contextual hearts, standouts and rankings never fork stars |
| Song | Recording MBID and redirect aliases, /song/[recording-mbid] | One owner rating and independent song history across appearances. Missing or disputed identity stays unresolved |
| Listen | Client UUID, /u/[username]/entry/[id] | Resolve by UUID regardless of username after authorization. Keep the local date, known edition and optional star snapshot. Unknown edition stays unknown |
| Review | Separate immutable UUID, /u/[username]/review/[id] | Preserve legacy links through aliases or an entry view linking to the independently authorized review. After listen deletion the old review link still resolves to the authorized review via its alias, with no deleted listen data |
| User | UUID | Reserve old public usernames forever, redirect after authorization and never expose temporary handles |

## Discovery and continuity

Group ordinary results by album. Explicit edition queries go directly to matching releases. Prefer the earliest official edition, falling back to any status only if none are official. Within that set sort known years first, then full dates before partial dates within a year, then chronological date, tracklist completeness descending and release MBID ascending. Undated editions sort last. A user selection takes precedence. Missing or mismatched deep links must explain the problem and offer alternatives. Never substitute a default for a known historical edition.

Switching the displayed edition is read-only. For an explicit edit that transfers picks, propose only unique matching recordings. Ask about duplicates and missing tracks. Retain unresolved picks. Never silently retarget entries, reviews, queue rows or overrides. Store exact known imports with the original tracklist evidence. Never equate a recording by title, artist, duration or a shared provider hint alone. Keep live, acoustic, remix and re-recording versions distinct.

## Independent state

- Test D47 and 05 across clients, including onboarding without dates. Main stars are the default. Overrides are optional per owner and edition in milestone 2. Removing one restores live inheritance, including unrated if the main score is absent. Apply visibility separately and never reveal a private value or override through another view. Main public aggregates include one eligible main vote only. Track means group by recording.
- Preserve the review UUID through text and edition edits, with an edited marker and permitted comments and reactions. No public revisions. Each intentional listen has its own UUID even on the same day. A retry reuses it. Neither deleting the last listen nor undoing an import discards independent edits. Only an explicit listen or confirmed listen import creates history.
- Queue unique exact editions. Show all existing editions before adding another. Keep both inserts, Replace targets one named row and keeps its slot, Cancel leaves state intact. Guard Undo against later edits. See CLIENT-CONTRACT for lost responses.

## Proposed reconciliation and approval boundary

Resolve verified public aliases with 301 redirects. Preserve original IDs, provenance and historical metadata even after provider removal. Distinguish cache miss, genuine no-match and temporary failure. Before re-keying, rehearse twice on legacy and clean fixtures. Compare per-owner visible histories, links, interaction ownership, privacy, queue ordering and aggregates. Retain original records for recovery. Never broaden visibility. Keep production gates.

### D48 acceptance rules

- Automatic reconciliation requires a validated exact MusicBrainz ID of the correct type (release group for album, release for edition, recording for song) or a verified official MusicBrainz redirect between validated IDs of that type. Verify each hop and direction. Hold cycles, disputed links, unverified destinations and type mismatches for resolution. Fuzzy metadata and supplementary provider signals, even combined, never suffice. A group match does not collapse editions or prove a recording match. Record source IDs, evidence, original relationships and reversible changes. Scope personal records to each owner. Disputed mappings stay separate. Require explicit resolution for ambiguous edit order or irreconcilable conflicts. Replaying a merge is harmless. Reversal restores original associations without losing subsequent edits or reviving deleted data or revoked access.
- Union listens by stable occurrence identity, retaining original dates, edition and provenance. Same-day repeats survive. Use trustworthy comparable server edit ordering per field, never device clocks, unrelated row counters or listen dates. Keep the latest current rating and latest edited primary review independently. Recompute eligible aggregates once per owner. Never inherit a broader audience or expose private values through derived counts.
- Restrict superseded review content to private recovery, even at its legacy links. Keep it recoverable by its owner under the original UUID. Leave comments and reactions attached to their actual review and authors. Never redirect them to the winner. A permanent review URL resolves by immutable UUID even after rename. Preserve authorized legacy entry links independently of deleted listens. Recheck the current viewer, blocks, moderation, visibility and deletion before disclosing anything, including redirects. Return the same missing response for denied and absent reviews. Optional short links can follow later.
- Collapse only identical queued editions to one active row. Preserve original positions and ask the owner to choose when they conflict, without silently committing a reorder. Preserve distinct editions and require an explicit choice between conflicting overrides for the same edition. Keep alternatives private until resolved. Version-check choices against subsequent changes.
- Before implementation test the MusicBrainz validation rules and reversal procedure on split, merge, remerge and intervening edits. No title, artist or duration heuristic is sufficient.

Synthetic cases exercise proposals only. Repeat against real SQL, RLS, redirects, recovery and clients before shipping.
