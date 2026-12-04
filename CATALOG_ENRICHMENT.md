# Catalogue enrichment

This command repairs incomplete **Google Books volume metadata** without merging editions or changing reading records. It reads the Supabase `shelves` schema, prioritizes books on readers' shelves, then plausible individual fiction. Criticism, bundles, and special editions remain eligible for a later review but do not lead the fiction queue.

## Current Free Render workflow

The Shelves Render web service has the Google Books key and the allowed outbound IP. Render's Free web service cannot run one-off jobs, so the local command calls the existing deployed book-detail refresh and compares the stored record afterward.

```powershell
npm run db:backup
npm run catalog:enrich -- --limit=5 --via-web=https://shelves-web-9bfd.onrender.com
npm run catalog:enrich -- --limit=5 --via-web=https://shelves-web-9bfd.onrender.com --apply
```

The default is a **read-only dry run**. Review its `selected` books before adding `--apply`. The limit must be 1–50; use five at a time for the current service. Requests are sequential and spaced by 1.2 seconds. A failed web request stops the batch. No Google API key or database URI is printed.

After each web response, the command compares missing ISBN, author, description, cover, pages, year, publisher, and language fields against Supabase. It records confirmed improvements in `book_metadata`; unchanged responses are marked `unverified` and retried after one day. Confirmed attempts are deferred for 30 days even when the source has no further fields. Running the dry run again shows the next candidates.

The direct `--apply` mode is reserved for an execution environment whose IP is allowed by the Google key, such as a future Render one-off job on a paid service. Do not run that mode from the current local connection.

## First supervised batches · 2026-12-04

A verified local Supabase backup was taken before writes. The first three batches processed 14 volumes: 12 gained at least one field and two returned no confirmed change. The batches included _The Name of the Wind_, _The Vanishing Half_, _The Midnight Library_, and _The Hobbit_. No editions or reading histories were merged. Continue in small, reviewed batches; the remaining queue contains many records that are not novels.

A fourth, five-volume batch followed a fresh verified backup. Three volumes gained fields: _The Farthest Shore_ gained a page count; _The Escaped Cock_ and _Marriage Most Scandalous_ gained ISBNs and publishers. _The Book of Lost Things_ and _Starship Troopers_ returned no confirmed change. Cumulative result: 19 processed, 15 improved, four unchanged. The shared catalogue continued to grow through normal discovery during this work, so queue totals can change between dry runs.
