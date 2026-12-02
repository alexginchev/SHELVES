# Book data audit — 2026-12-02

This audit checks the live Supabase catalogue and the book API path. It does not merge or delete reading records. Recheck the counts after the Google Books key restriction is corrected and the new code is deployed.

## Confirmed issues

| Priority | Finding | Evidence | Status |
| --- | --- | --- | --- |
| Critical | Fresh Google Books requests fail from Render. | The live `/api/books/discover` returns 503; server logs show Google's 403. The only Books API key is restricted to the website URL, while the call originates from Render's server. | Google Cloud change to Render outbound IP ranges is prepared but not saved pending approval. |
| High | Many saved volumes have only lightweight search fields. | Of 837 books, 570 lack an ISBN, 589 lack a publisher, 346 lack a language, 417 lack a page count, 341 lack a publication year, 408 lack a useful description, and 132 have an unknown author. Counts overlap. | Author and edition imports now request the extra fields; historical rows still need a bounded enrichment pass after Google access works. |
| High | Most editions cannot use verified work-level identity. | 726 of 837 records lack an Open Library work ID. The read-only work audit found one exact-credit cluster with conflicting IDs and many groups where some copies are linked and others are not. | Edition queries now include verified work IDs, and the verified Piranesi starter identity is recognized. Existing unlinked copies remain incomplete. |
| High | Author pages miss books beyond the local catalogue and first Google page. | The old page required a click and repeatedly queried `startIndex=0`, so only ten Google results could be imported. | The page now loads its first detailed Google page automatically and advances by ten on each further request. |
| Medium | Author credit punctuation hides books. | Supabase holds 40 Sarah J. Maas credited editions, but the live exact author filter returns 38. | The catalogue now normalizes spaces, periods, and hyphens in author initials. |
| Medium | Author profiles have no sourced biographical data. | Google Books volume data does not supply an author biography. | An Open Library profile lookup now supplies biography, photo, and source link when there is exactly one matching author name. Ambiguous names intentionally show no biography. |
| Medium | Google Books credits and titles include questionable companion or derivative records. | The stored Sarah J. Maas set includes box sets, a coloring book, and titles that require independent verification. | No automatic deletion or author claim is made. A separate provenance and quality review is needed before suppressing records from author bibliographies. |

## Next checks after the Google key works

1. Run the live smoke test and verify uncached `Mystery`, author, and ISBN searches return provider results rather than 503 or saved-catalog fallback.
2. Compare the first three Google result pages for Sarah J. Maas with the author page; confirm paging advances and does not repeat the first ten.
3. Enrich historical volumes in small, rate-limited batches, beginning with books on readers' shelves. Verify ISBN, language, publisher, and page count before linking works. Do not infer a work solely from a matching title.
4. Rerun `npm run catalog:review-works`; manually inspect conflicting work IDs before any merge. Check translated editions and reading-state deduplication.
5. Review suspicious author attributions against publisher or library records. Separate novels, companion books, and bundles in the author UI rather than silently presenting them as the same kind of work.

The Open Library author API supports exact author lookup and author records: https://openlibrary.org/dev/docs/api/authors. Its API usage guidance asks applications to cache responses and limit request rate: https://openlibrary.org/developers/api.
