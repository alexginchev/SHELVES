# Recommendation evaluation — first repeatable baseline

Run `npm run evaluate:recommendations` to score four fixed synthetic readers against
the real Shelves catalogue recommender. The fixtures live in
`tests/recommendation-evaluation.test.ts`; the default run uses in-memory SQLite with no real accounts or provider requests. `npm test` includes the safety assertions.

The report prints the first five titles, number actually shown, precision at five,
relevant share of shown titles, duplicate works, already-read works, wrong-language
editions and later series volumes. Next-day novelty is reported only when both
days have at least five picks. The expected relevant works are manually labeled in
the fixture, separately from ranking code.

The initial fantasy fixture surfaced a story match followed by a generic fantasy
title. The Bulgarian fixture found one relevant Bulgarian title while suppressing
the English edition and the translated edition of an already-finished work. Both
fixtures were too small to measure next-day novelty. This is a regression baseline,
not evidence that recommendations are good for real readers. Expand it with
consented reader taste cases, richer candidate sets, and human relevance labels
before changing weights or claiming a quality improvement. Record actual visible
impressions and More/Pass outcomes with a privacy design before using behavioral
metrics.

## English and Bulgarian regression cases

Two larger mystery profiles each have ten equally strong matches, a weaker genre match, an unlinked duplicate, a finished book without its work ID, a later volume and an edition in the other language. Before the fix each returned both copies. On the fixed December 1–2 dates the top five in both languages contained five relevant works, with five new works the next day. Refreshing on the same day preserved order. Separate tests check out-of-order finishes and incomplete volumes in both languages.

Rotation applies within tied catalogue scores. Small pools, stronger matches and verified AI suggestions may recur. English fallback remains available when the preferred edition is unavailable.

## Work identity review

`npm run catalog:review-works` reads catalogue books and metadata only. It reports
exact-title/author groups with conflicting Open Library work IDs, unlinked editions
that share exact credits with a linked edition, verified work IDs used across
different credits, and gaps in explicitly numbered series. It never writes to the
database or auto-links editions. A suggested work ID is only a review cue;
translated titles and author spellings need independent evidence.

On 1 December 2026 the configured catalogue contained 837 books. The first audit
found one conflicting-work group, 21 possible missing links, four shared works
with different credits, and two numbered-series gaps. A local ignored snapshot is
at `data/work-identity-review-2026-12-01.json`. Review the conflicting
_Picture of Dorian Gray_ identifiers first. Do not merge or split those records
until the provider evidence and actual editions are checked.

## Hosted verification still open

The read-only Supabase readiness check passed. The disposable-schema PostgreSQL
suite did not pass: the configured pooler returned `53300` and then
`EMAXPOOLSREACHED` while tests created distinct schemas. Running files serially
did not resolve that project-level pool limit, so no database or test-runner
workaround is claimed. Use a separate staging project or an appropriately sized
direct/staging connection, then rerun the suite before deployment. No Render
service was created, no production migration was applied, and live monthly Groq
research was not enabled by this work.
