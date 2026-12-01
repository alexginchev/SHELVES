# Shelves handoff — 1 December 2026

Read this first when continuing on the main PC. API keys and the local database are deliberately excluded from Git; pulling this commit does not transfer or replace that PC's secrets or reading data.

## Latest checkpoint: Render preparation, paused before hosting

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
