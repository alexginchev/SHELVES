# Shelves handoff — 30 November 2026

Read this first when continuing on the main PC. API keys and the local database are deliberately excluded from Git; pulling this commit does not transfer or replace that PC's secrets or reading data.

## Saved in this checkpoint

- Based on main commit `c8344ba` (Link verified book editions and finish Orbit discovery), downloaded on 30 November.
- Breathing variable-font greeting in the sign-in/registration form, using the user-supplied Typeforward TF Mix font, served locally. Live names, stable text geometry and reduced-motion fallback are implemented.
- Successful sign-in/registration now shows a personalized welcome and animated stack of books. Continue reading/Escape skips it; normal auto-dismiss is 2.8 seconds, reduced motion is static and dismisses after 0.9 seconds. Failed sign-in retains the form/error. Existing route is preserved.
- Fixed unreadable All posts / Reviews profile filters using theme colors. Both selected and unselected labels meet the tested 4.5:1 text contrast threshold in light/dark themes. Welcome button hover contrast is also covered.
- `EXTERNAL_SOURCES.md` records external UI sources, CodePen credits, fonts, local files and retained licence/attribution records. Linked from README and the master plan. The success book stack is custom Shelves CSS.
- Added `npm run test:auth:browser` for isolated authentication/welcome/filter checks.

Validation on this PC: production build, 34 active API tests (one migration test skipped), focused welcome/filter browser tests and the full app browser regression with 66 route/viewport checks passed. The broad browser test initially timed out in list sharing and passed on rerun. Local SQLite was used; cloud deployment was not tested.

## Groq recommendation direction — agreed, NOT implemented

The user rejected using AI only to rerank the existing algorithm's shortlist. The intended flow is:

1. Summarize the reader's favorite books, ratings, preferred genres, More/Pass feedback and exclusions.
2. Groq generates new book suggestions from that taste, beyond the local catalogue, including title, author and a supported fit reason.
3. Resolve those suggestions through Google Books into real books/editions with covers, descriptions and identifiers.
4. Verify title/author and language; exclude saved/dismissed works, duplicates and unwanted guides/derivative editions; preserve series-order safeguards.
5. Ask Groq for replacements when titles cannot be verified or are excluded. Keep unverified suggestions separate from real catalogue records.
6. Cache verified recommendations and refresh after meaningful taste changes. Use the last verified result during provider failures rather than silently filling it with poor matches from the old recommender.

There is no Groq SDK/client, recommendation endpoint integration, taste-profile storage, generation/resolution pipeline or job/cache implementation yet. Existing recommendation behavior is still active. Keep the Groq key server-side; minimize external user data and define the disclosure/settings before enabling AI processing of reading preferences. Never send private journal text, names, emails or passwords by default.

## What must be configured again on the main PC

The app loads optional `.env.supabase` and `.env` files. The example files are templates, not loaded configuration. Preserve any working main-PC environment files; add missing entries rather than replacing them with this PC's configuration.

```env
# Private local .env, never committed
GROQ_API_KEY=your_own_groq_key
GOOGLE_BOOKS_API_KEY=your_own_google_books_key
```

- A Groq key was added only to this PC's ignored `.env`. A real minimal request to `openai/gpt-oss-20b` succeeded with HTTP 200 and an OK reply. No reading data was sent. Reconfigure/test Groq on the main PC using its own key; do not paste keys into chat or tracked files.
- No Google Books key is currently configured on this PC. The `GOOGLE_BOOKS_API_KEY` lines in the examples are blank. An earlier diagnostic mistakenly counted a following comment as a value; the corrected check confirmed no key. Add or retain the real key in the main PC's private environment and test Google Books there.
- This PC has no `.env.supabase` and uses its own ignored `data/shelves.db`. Preserve the main PC's existing database/Supabase settings and data. Do not copy this PC's database over them.
- Restart the server after changing environment variables. Usual startup: `npm install`, then `npm run dev`; local URL is `http://127.0.0.1:3000`.

## Continue here

1. Pull the latest main and preserve the main PC's local `.env` / `.env.supabase`.
2. Add/test Groq and confirm Google Books works with the main PC's configuration.
3. Implement the Groq-generates → Google-Books-resolves pipeline described above, with validated structured output, grounded matches, timeouts, per-user caching, request coalescing and provider failure handling. Do not expose keys in a `VITE_` variable.
4. Test with a fixed set of reader tastes and disliked books. Verify recommendation relevance, language, duplicates, series order, invented-title rejection and failed lookup replacement before enabling it broadly.
5. Update the project plan and external-source register as the integration becomes real.

The unfinished Bulgarian localization and earlier statistics experiments are not part of the current main implementation. Their prior checkpoint remains locally on `codex/reading-stats-bulgarian-wip-2026-11-24` / `backup/checkpoint-before-main-2026-11-30`; that old checkpoint's push did not succeed. Do not assume it is available on the main PC or reapply it over current main automatically.
