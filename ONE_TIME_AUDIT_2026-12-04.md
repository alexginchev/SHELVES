# Shelves one-time quality audit · 2026-12-04

## Scope and evidence

- `npm test`: API, authentication, privacy, moderation, reading identity, recommendations, database, and provider error cases. **71 passed, one skipped, zero failed**.
- `npm run test:browser`: a disposable, populated SQLite database with account, post, review, shelf, dialog, catalogue and profile flows. Its layout checker covers **66 route/viewport pairs** at 1440, 1280, 1024, 768, 390 and 320 px; it checks horizontal clipping, card containment, sibling overlap and bottom navigation clearance. **Passed with zero browser exceptions**.
- Additional isolated browser suites: edition switching, inline search, home interactions, profile image management, list artwork, site identity and moderation. All seven passed after updating older test assumptions. These exercise keyboard access, mobile layouts and image failure recovery.
- `npm run test:audit:live`: read-only security header, guest access, CSRF/origin and unknown-path probes, plus five warm samples each of the home document and four API routes. The audit was also run against the disposable fixture before deployment.
- `npm audit`: found a high-severity `body-parser` denial-of-service advisory and a moderate `qs` advisory. Compatible lockfile updates resolved both; the full dependency audit now reports **zero advisories**. The API and browser suites passed again after the update.

## Findings and fixes

1. **Dorian Gray identity:** Open Library assigns one 2019 edition to a smaller work that also contains excerpts and adaptations. Only the exact source-checked Google volume is now linked to the main novel identity. Its metadata and all other smaller-work records remain untouched.
2. **Unknown paths:** The production SPA catch-all returned HTTP 200 with the app shell for `/.env.supabase`. It did not expose a secret, but was a misleading response. Client navigation uses URL fragments, so unknown server paths now return 404. The read-only audit checks ordinary and encoded hidden paths.
3. **Browser test drift:** The safety test counted posts before asynchronous paging finished; the home and site tests targeted controls from older layouts or assumed a fixed recommendation order. The tests now wait for the rendered state and inspect the current shelf iframe and visible greeting. The cookie choice is set explicitly for tests unrelated to consent.
4. **Visual capture timing:** Some full-page screenshots were taken during page entrance opacity transitions. The 66-case route matrix now uses reduced motion for stable geometry and captures. Animation behavior remains covered by separate interaction tests.
5. **Dependency advisories:** Updated the resolved `body-parser` and `qs` packages through `npm audit fix` without changing the app's direct dependency ranges.

## Live speed sample before the final deploy

The first probe timed out at 15 seconds without recording its route, possibly during a Render Free wake-up. A second probe identified routes and allowed a longer initial wake-up; with the service warm, five samples gave:

| Route | Median | Slowest sample |
| --- | ---: | ---: |
| `/` | 49 ms | 50 ms |
| `/api/health` | 49 ms | 56 ms |
| `/api/books/catalog?page=1` | 68 ms | 217 ms |
| `/api/books/seed-piranesi` | 63 ms | 84 ms |
| `/api/feed?filter=all` | 117 ms | 121 ms |

These are request completion times from this computer, **not** a global latency guarantee or a browser Core Web Vitals measurement. The production JavaScript and CSS decode to about 427 KB and 159 KB respectively; the server responded with Brotli encoding. A Free service can still incur a cold-start delay after inactivity. No warm-route speed regression was reproduced.

## Remaining limits

- Automated geometry checks and selected stable screenshots cannot prove every visual state or device is perfect. The author catalogue's uncertain credits and incomplete historical metadata remain separate data-quality work.
- The Dorian Gray alias covers one verified volume. Other editions under the smaller Open Library work need individual source review before linking.
- The audit used no production account and made no authenticated write request. Ownership and destructive-account scenarios ran against disposable test databases.
