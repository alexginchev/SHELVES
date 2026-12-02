# Book data audit — 2026-12-02

This audit checks the live Supabase catalogue and the book API path. It does not merge or delete reading records. Baseline completeness counts below were taken before the 2026-12-02 deployment and new live searches; new imports increased the catalogue from 837 to 883 records.

## Confirmed issues

| Priority | Finding | Evidence | Status |
| --- | --- | --- | --- |
| Critical | Fresh Google Books requests failed from Render. | The live `/api/books/discover` returned 503; server logs showed Google's 403. The key was restricted to the website URL, while the call originated from Render's server. | Resolved: key is limited to the Books API and Render outbound IP ranges. A fresh live author query now returns Google Books results. |
| High | Many saved volumes have only lightweight search fields. | Of 837 books, 570 lack an ISBN, 589 lack a publisher, 346 lack a language, 417 lack a page count, 341 lack a publication year, 408 lack a useful description, and 132 have an unknown author. Counts overlap. | Author and edition imports now request the extra fields; historical rows still need a bounded enrichment pass after Google access works. |
| High | Most editions cannot use verified work-level identity. | 726 of 837 records lack an Open Library work ID. The read-only work audit found one exact-credit cluster with conflicting IDs and many groups where some copies are linked and others are not. | Edition queries now include verified work IDs, and the verified Piranesi starter identity is recognized. Existing unlinked copies remain incomplete. |
| High | Author pages miss books beyond the local catalogue and first Google page. | The old page required a click and repeatedly queried `startIndex=0`, so only ten Google results could be imported. | The page now loads its first detailed Google page automatically and advances by ten on each further request. |
| Medium | Author credit punctuation hides books. | The old live filter returned 38; the updated filter returns 39 Sarah J. Maas editions. A broad audit found one additional multi-author anthology credited to “Sarah Maas”, which is not sufficient evidence to attribute it to Sarah J. Maas. | The catalogue now normalizes spaces, periods, and hyphens in author initials without folding distinct names together. |
| Medium | Author profiles have no sourced biographical data. | Google Books volume data does not supply an author biography. | An Open Library profile lookup now supplies biography, photo, and source link when there is exactly one matching author name. Ambiguous names intentionally show no biography. |
| Medium | Google Books credits and titles include questionable companion or derivative records. | The stored Sarah J. Maas set includes box sets, a coloring book, and titles that require independent verification. | No automatic deletion or author claim is made. A separate provenance and quality review is needed before suppressing records from author bibliographies. |

## Post-deployment verification

- Commit `9dd4a0f` is live on Render; the read-only browser smoke test passed 16 desktop/mobile route checks with no server errors.
- An uncached N. K. Jemisin search returned three consecutive Google Books pages: 9, 10, and 10 volumes, with 29 unique volume IDs and no fallback warning.
- A fresh Sarah J. Maas author search returned 10 Google volumes. The first imported edition retained an ISBN, publisher, language, page count, and year. The author profile returned a sourced Open Library biography.
- The live catalogue author filter returns 39 Sarah J. Maas editions. The one additional broad “Maas” match is a multi-author anthology with a “Sarah Maas” credit and is intentionally not claimed as the same author.
- The read-only work audit now scans 883 records. Its conflicting work IDs and shared-work/different-credit groups still require manual review; notably, some illustrated adaptations share an Open Library work ID with a base novel.

## Next data-repair checks

1. Enrich historical volumes in small, rate-limited batches, beginning with books on readers' shelves. This must run from Render or another approved Google-key IP; the local machine is not in the key's allowed ranges. Verify ISBN, language, publisher, and page count before linking works. Do not infer a work solely from a matching title.
2. Manually inspect conflicting work IDs and illustrated adaptations before any further automatic work linking. Check translated editions and reading-state deduplication.
3. Review suspicious author attributions against publisher or library records. Separate novels, companion books, and bundles in the author UI rather than silently presenting them as the same kind of work.

The Open Library author API supports exact author lookup and author records: https://openlibrary.org/dev/docs/api/authors. Its API usage guidance asks applications to cache responses and limit request rate: https://openlibrary.org/developers/api.
