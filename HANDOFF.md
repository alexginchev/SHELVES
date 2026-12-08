# Shelves handoff — 1 December 2026

Read this first when continuing on the main PC. API keys and the local database are deliberately excluded from Git; pulling this commit does not transfer or replace that PC's secrets or reading data.

## Local checkpoint — admin dashboard, 8 December 2026

The new `#admin` workspace joins reports, support, accounts, public content and decision/email history. Account settings links to the dashboard. Support replies can keep a ticket open or resolve it; the reply is emailed through the existing Resend configuration. Reports support dismiss, content removal and resolve-after-review, including an account-management link. Admins can ban/restore readers and remove public posts, reviews and comments. Every endpoint enforces server-side authority.

The SQLite/PostgreSQL migrations bind the existing @alexginchev account ID as the only administrator. The verified badge uses the same authority check; `SHELVES_ADMIN_IDS` no longer grants roles. The username is reserved against registration, and deleting the owner never promotes a replacement. Fresh databases need deliberate owner provisioning. Existing production data has not been migrated in this chat.

Decision/email records commit atomically with moderation actions and support replies. Initial delivery is automatic; failed mail is visible with manual retry. A stored payload and idempotency key guard against duplicate sends. Provider acceptance is distinguished from confirmed inbox delivery, and ambiguous attempts older than 23 hours require provider reconciliation. Reporters and content authors receive separate notices without reporter details being disclosed to authors.

Validation: full existing API/unit suite passed (77 passed, one hosted-only test skipped); the added admin workflow test passed on SQLite and disposable PostgreSQL schemas. PostgreSQL migration/transaction tests passed. Production build passed. Dashboard browser coverage checks both themes at 1440/1024/768/390/320px, full support/report/content/ban/restore flows, history, keyboard, contrast, verified badge and failed-submit recovery. Existing moderation browser regression passed. All test emails were intercepted or left unsent in isolated fixtures; no real readers were contacted.

This checkpoint is local and not deployed. For production, follow AGENTS.md/RELEASING.md: prepare a named minor release, run checks, commit/push, wait for CI/release, then deploy the exact SHA and verify shelves.world. Check the bound owner and real email provider acceptance during deployment verification.

## Latest checkpoint: blank ratings and quieter reading pages

New private and public ratings start empty. Saved ratings are preserved. The scale
is 1 Bad read, 2 Okay, 3 Good, 4 Great, 5 Instant classic. Publishing a public
review requires an explicit selection, with an inline error and focus on the
stars when missing. Private records can still be saved unrated or cleared.

Reading dialogs omit the repeated synopsis and decorative kicker. Discover,
community and collection pages omit generic introductions; privacy notes and
list editor headings are shorter. Status shelves no longer repeat the same
status below every unrated book; custom shelves retain individual statuses.
User-written list descriptions, journal notes and book-page summaries remain.

The focused rating browser test covers blank defaults, all five labels,
missing-rating validation without a publish request, edit persistence, animation,
keyboard, both themes, narrow layouts, reduced motion and error recovery.

## Previous checkpoint: collection spacing and pull-to-reorder

The user supplied screenshots showing unpadded/tall collection tiles and awkward
up/down ordering controls. Collection details now use compact numbered rows with
inset covers, aligned metadata and no reserved blank description space. The editor
uses `src/SortableBooks.tsx`: grab handles support mouse and touch, visual insertion
preview, dialog auto-scroll, keyboard reordering and Escape cancellation. Drafts
remain local until Save list, failed saves retain order, and ownership/50-book
limits are unchanged. AddToList's create flow reuses the same editor.

`npm run test:list-order:browser` checks single-book spacing, both themes, 320px,
mouse/touch moves, keyboard pick/move/cancel/drop, save failure/retry, reload,
removal, reduced motion and a longer list's auto-scroll/cancellation. The main
browser regression now uses keyboard grabbing instead of removed arrow buttons.
The older lists browser script sets an existing cookie preference before running
its unrelated collection/conversation checks.

## Previous checkpoint: animated stars from the supplied CodePen ZIP

The user supplied `animated-star-rating.zip` and requested its animated stars for
book ratings, plus an entry in the CodePen/external-source register.

- `src/StarRating.tsx` and `src/star-rating.css` adapt Jon Kantner's original SVG,
  expanding rings, popping fill and spark rays. Newly selected stars animate in a
  50ms stagger. Private ratings and public book reviews use this one control.
- Saved summaries, shelves, journal entries and public review posts reuse the same
  static star geometry. Saved values do not replay, and the original demo's global
  form-reset JavaScript is deliberately replaced with local React state.
- Retained native keyboard/radio behavior, unique IDs, 44px targets, optional
  private No rating, required public 1–5, saving-disabled state, reduced motion,
  and light/dark colors. All five targets stay on one row at 320px.
- Added `npm run test:rating:browser`, covering animation delays, hover vs saved
  values, keyboard, themes, mobile layout, persistence, failed-save retry,
  private/public independence, clear, disabled state, reduced motion and credits.
- CodePen: https://codepen.io/jkantner/pen/BarvVNa . EXTERNAL_SOURCES.md records the
  adaptation. The original README and MIT notice are retained under
  `public/credits/animated-star-rating/`.
- Verified typecheck, production build with Vite's native config loader, 56 unit/API
  tests (one cloud test skipped), the main browser regression and focused animated
  rating checks. The native config loader keeps the build within this Windows
  sandbox's readable paths. No new app dependency or external service was added.

The preceding bug-fix commit is already on GitHub (`c81b77c`). Its final local Git
sync was blocked by the approval system's usage limit; that sync was not retried.
The local working files include both that checkpoint and this stars integration.

## Previous checkpoint: bug fixes and expanded verification

The user requested more tests, a running app and a bug hunt. Added 11 unit/service
regressions (56 passing tests, one cloud-only migration test skipped), expanded
monthly/search browser checks, and `npm run test:live` for read-only checks against
an already-running app. The live smoke script checks 16 route/viewport pairs,
database readiness, browser exceptions and unexpected API errors. It reports the
known missing-Google-key fallback separately rather than hiding arbitrary 503s.

Fixed five reproduced bugs:
- A monthly job could publish after its lease expired or was replaced. The final
  database write now checks the same unexpired lease atomically.
- A monthly list could cite only one publisher for its actual selected books while
  supplying an unused second source. Selection now requires multiple source hosts.
- Repeated research citations were published twice; source URLs are deduplicated.
- An archive link for a missing month could show another month's article. Explicit
  article URLs now require an exact genre/month match; current sidebar fallback
  behavior is retained.
- Search pagination could briefly label old results as the new page. Results and
  errors now belong to their exact query/language/page/retry request key.

Also refreshed older browser test steps for current labels, reader actions menus,
collapsed conversations, existing cookie preferences, and the established single
reading record per work when changing editions. These were outdated test steps,
not reasons to revert current product behavior. Authentication, search, editions,
notification history, safety/moderation, monthly articles and the full app browser
regression passed. PostgreSQL coverage now includes monthly-editions tests through
`npm run test:postgres`, but real cloud/provider checks still need the main PC's
private configuration. No Render deployment or secret changes were made.

## Previous checkpoint: monthly genre editions on Home

Design follow-up: the user requested the editions under Readers to know, with a
stronger design. Previews now live in that sidebar position, with a publication
masthead, large Cabinet headline, featured cover spread and compact genre index.
Only selected articles appear in the main column. Below 1200px the sidebar follows
the feed, retaining Readers to know above the edit; article/genre links remain
available on phones. Shared Cover and BookCard remain the rendering owners.

The user added public monthly genre lists/articles to the Home brief: Groq should
search for trending books each month, then Google Books verifies real editions.
This feature is implemented and prepared for keys, without deploying or enabling
paid generation on this PC.

- Home now has Fantasy, Romance, Mystery & thriller, Science fiction, Literary
  fiction and Nonfiction editions. Each published edition has an original short
  article, linked dated sources and 20 or 30 verified unique books.
- Groq uses `openai/gpt-oss-20b` with the actual `browser_search` tool required,
  followed by a separate JSON extraction call. The old Compound model is not used.
- Monthly publications persist in `monthly_editions` (SQLite and Supabase
  migrations included). Durable job leases and a 24-hour failure backoff prevent
  duplicate/repeated paid generation. Home reads stored content only.
- Enable on the main PC or Render with GROQ_API_KEY, GOOGLE_BOOKS_API_KEY,
  MONTHLY_EDITIONS_ENABLED=true and MONTHLY_EDITION_SIZE=20 (or 30). Automatic
  generation checks at startup/every six hours, skips published genres and catches
  up after an idle service wakes. `npm run editorial:refresh` is an explicit run.
- Without verified content, genres honestly show their first edition is coming
  soon. Failures keep the previous edition under its original month. No fabricated
  trend data is shipped. AI source relevance needs live staging evaluation.
- Verified: production build; 45 tests passed, one cloud migration test skipped;
  full existing browser regression including 66 route/viewport layout checks;
  new monthly preview/article, 20/30-book, reload, keyboard, light/dark contrast,
  320px layout and error/empty/loading/retry browser checks; strict UI audit;
  Render public-schema validation. Provider tests use mocks. No live Groq search
  or Supabase connection was tested here because this checkout has no secrets.

Continue with DEPLOYMENT.md. Preserve the main PC's private configuration and data
before pulling. Hosting remains at the prepared, undeployed checkpoint below.

## Previous checkpoint: Render preparation, paused before hosting

The user asked to save this work to GitHub and continue from the main PC. Leave
the hosting setup at this checkpoint until they resume. No Render service was
created or deployed, no cloud settings were changed, and repository visibility
was not changed.

- Based on main commit `c147426`, added `render.yaml` for one Node 24 web service
  using external Supabase. Free plan selected for initial testing; automatic
  deploys disabled. Review plan, region and staging schema before applying.
- Secrets are placeholders entered privately in Render. No `.env` files, API keys,
  database credentials or local database records are included in this checkpoint.
- Added `/api/ready` with a real database query and sanitized 503 response;
  configurable `TRUST_PROXY_HOPS`; production configuration checks requiring
  PostgreSQL and an exact HTTPS origin; bounded graceful shutdown.
- Added hosting tests and a GitHub Actions workflow for tests and production build.
- `DEPLOYMENT.md` records configuration, staging checks, backups and rollback.
- Verified production build; 41 tests passed, one cloud migration test skipped;
  built-server smoke check passed (readiness, HTML, JavaScript); `render.yaml`
  passed Render's current public JSON schema. Render CLI/platform validation,
  actual hosted proxy behavior and live Supabase/API connections remain untested.

### Continue from the main PC

1. Inspect that PC's working tree before pulling; preserve its uncommitted work,
   ignored `.env` / `.env.supabase` files, certificate and reading data.
2. Pull the latest main without overwriting local work, run `npm ci`, then read
   `DEPLOYMENT.md`. Local development still uses `npm run dev`.
3. This session could read the Render plugin skills, but had no Render account
   tools or Render CLI available. Check the main PC's actual plugin connection;
   verify access and workspace before creating any resources. Render also needs
   GitHub provider access to clone the repository.
4. Validate the Blueprint with Render, choose a staging database/schema and add
   secrets directly in Render. Do not copy secrets into Git or chat.
5. Back up the production database before connecting: application startup applies
   pending database migrations. Then perform the hosted checks in DEPLOYMENT.md.

## Previous checkpoint: 30 November 2026

## Saved in this checkpoint

- The earlier visual/authentication checkpoint was based on `c8344ba`. This checkpoint adds the optional Groq → Google Books recommendation pipeline on top of current main.
- Breathing variable-font greeting in the sign-in/registration form, using the user-supplied Typeforward TF Mix font, served locally. Live names, stable text geometry and reduced-motion fallback are implemented.
- Successful sign-in/registration now shows a personalized welcome and animated stack of books. Continue reading/Escape skips it; normal auto-dismiss is 2.8 seconds, reduced motion is static and dismisses after 0.9 seconds. Failed sign-in retains the form/error. Existing route is preserved.
- Fixed unreadable All posts / Reviews profile filters using theme colors. Both selected and unselected labels meet the tested 4.5:1 text contrast threshold in light/dark themes. Welcome button hover contrast is also covered.
- `EXTERNAL_SOURCES.md` records external UI sources, CodePen credits, fonts, local files and retained licence/attribution records. Linked from README and the master plan. The success book stack is custom Shelves CSS.
- Added `npm run test:auth:browser` for isolated authentication/welcome/filter checks.

Validation on this PC: production build, 38 active API tests (one migration test skipped), the full app browser regression with 66 route/viewport checks, and focused recommendation tests against a disposable Supabase PostgreSQL schema passed. A live Groq → Google Books check with synthetic preferences in an in-memory database returned five verified titles. Cloud deployment was not tested.

## Groq recommendation path — implemented on this PC

The user rejected using AI only to rerank the existing algorithm's shortlist. The intended flow is:

1. Summarize the reader's favorite books, ratings, preferred genres, More/Pass feedback and exclusions.
2. Groq generates new book suggestions from that taste, beyond the local catalogue, including title, author and a supported fit reason.
3. Resolve those suggestions through Google Books into real books/editions with covers, descriptions and identifiers.
4. Verify title/author and language; exclude saved/dismissed works, duplicates and unwanted guides/derivative editions; preserve series-order safeguards.
5. Ask Groq for replacements when titles cannot be verified or are excluded. Keep unverified suggestions separate from real catalogue records.
6. Cache verified recommendations and refresh after meaningful taste changes. Use the last verified result during provider failures rather than silently filling it with poor matches from the old recommender.

The server implementation is in `server/groq-recommendations.ts`, with an explicit AI switch in Reading Orbit. Keys stay server-side. The model receives only book titles/authors, genres, ratings and More/Pass choices; it receives no name, email or private notes. Structured suggestions must match real Google Books records and pass quality, language, exclusion and known-series checks. Verified picks are cached per reader; the ordinary recommender remains a visibly labeled fallback while checking or when a provider fails. A live test using an in-memory synthetic reader returned five verified titles. SQLite and disposable PostgreSQL tests pass. Broader relevance evaluation with real consented readers remains open.

## What must be configured again on the main PC

The app loads optional `.env.supabase` and `.env` files. The example files are templates, not loaded configuration. Preserve any working main-PC environment files; add missing entries rather than replacing them with this PC's configuration.

```env
# Private local .env, never committed
GROQ_API_KEY=your_own_groq_key
GOOGLE_BOOKS_API_KEY=your_own_google_books_key
```

- This PC's ignored environment files have working Groq and Google Books keys, and its configured Supabase connection passes disposable-schema tests. Keep keys out of chat and tracked files. Other PCs need their own private configuration.
- Preserve each PC's existing database/Supabase settings and data. Do not copy a local SQLite database over them.
- Restart the server after changing environment variables. Usual startup: `npm install`, then `npm run dev`; local URL is `http://127.0.0.1:3000`.

## Continue here

1. Enable the AI choice in Reading Orbit for a test account, save three favorites, and review Home/Discover picks. Do not enable it for existing accounts automatically.
2. Expand series/work identity mappings for records without verified identifiers, then evaluate recommendations with a consented taste fixture set. Check relevance, repetition, language fallback, duplicate editions, later volumes and replacement behavior.
3. Measure provider latency, token usage and cache hit rate before rollout. Keep Groq and Google keys in private server environment files, never `VITE_` variables.

The unfinished Bulgarian localization and earlier statistics experiments are not part of the current main implementation. Their prior checkpoint remains locally on `codex/reading-stats-bulgarian-wip-2026-11-24` / `backup/checkpoint-before-main-2026-11-30`; that old checkpoint's push did not succeed. Do not assume it is available on the main PC or reapply it over current main automatically.
