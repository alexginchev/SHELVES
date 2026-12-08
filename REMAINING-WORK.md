# Shelves remaining work

Reconciled on 29 November 2026 against the implementation, current routes, schemas, and React views. `IMPLEMENTATION.md` remains a chronological log; later milestones supersede earlier pending-work statements.

The application is functional but the full master plan is not complete. “Implemented” below describes code present, not a claim that every production condition has been verified.

## Upcoming updates — 8 December 2026

User-requested roadmap. Checked items are implemented in the codebase; unchecked items remain planned without a scheduled release. This section takes precedence over older next-step lists below.

The current deployed baseline includes CAPTCHA, email verification, password reset, branded account emails/forms, and the recent UI cleanup (release `2930355`). Older references below to deferred email workflows or an unverified initial deployment are historical.

- [x] **About page and footer link.** Added `#about`, reachable from the footer beside Terms and Cookies. Explains personal reading, discovery, community and privacy in both themes. Implemented locally; deployment remains a separate step.
- [x] **Version tracking in About.** About shows the package version, release name and local release history through `shared/version.ts` and `releases.json`. The health endpoint uses the same package version. Release preparation increments patch/minor/major versions and CI publishes named GitHub tags/releases after checks. GitHub is not linked from the reader-facing site.
- [x] **Support page and footer link.** Added a guest-accessible Support form, common help topics and private request references. Requests persist in the database and reach the administrator-only Support inbox in Account settings, with pagination and resolve/reopen actions. Existing CAPTCHA and rate limits protect submissions. Follow-up is handled using the supplied email; no automatic confirmation or reply email is claimed.
- [x] **Admin dashboard and panel.** Unified reports, support replies, account bans/restoration, direct public content removal and decision/email history. Decision emails use Resend with retry status and duplicate protection. Authority and the verified badge are bound to the existing @alexginchev account ID. Implemented locally; deployment and live email acceptance remain separate checks. Catalogue correction and Reading Edit management remain future workflows.
- [ ] **A second book API alongside Google Books.** Select and integrate a complementary book-search/metadata provider to widen catalogue coverage. Keep the provider configurable behind a server-side adapter, retain source attribution, and handle missing fields, timeouts and rate limits. The additional provider has not yet been selected.
- [ ] **Rework discovery and recommendations for both providers.** Combine candidates from Google Books and the additional provider, reconcile verified work/ISBN identities, remove duplicate works, and rank a wider variety of relevant books across authors, genres and languages. Preserve reader preferences, feedback, reading history, privacy and edition accuracy. Measure variety, relevance and repetition, and retain a useful fallback when either provider is unavailable.
- [ ] **Optimization.** Measure and improve initial loading, navigation, cover loading, search and recommendation latency. Review frontend bundle splitting, payload sizes, caching and database query costs. Record before/after results on representative desktop and mobile flows while preserving accessibility and both themes.
- [ ] **Fill the Reading Edit book lists.** Populate the existing genre editions with complete, verified book selections and working covers, metadata and source links. Use the existing 20/30-book publication rules, dated research and archive behavior. Keep empty/error states honest and do not publish partial or invented lists.

## Accepted boundaries

- Preserve Shelves and the supplied watercolor, paper-and-sage design in DESIGN.md.
- App-managed cookie sessions and Supabase PostgreSQL are the current architecture. Supabase Auth, Storage, Realtime, proposed libraries and example route names are not prerequisites for completing equivalent behavior.
- Private ratings, journals, shelves and preferences stay private. Public shelves, profile statistics or automatic activity publication require explicit visibility design; never expose existing records by default.
- Email verification, password recovery and branded transactional email are implemented through the existing Resend integration. Treat any additional email/provider work as a separate milestone.
- Separate catalogue editions retain their own factual metadata. Reading state and recommendations group editions only when a curated mapping or verified Open Library work ID establishes the same work; unknown translations remain separate until reviewed.

## Current milestone and next steps — 30 November 2026

- [x] Three-book Reading Orbit with private taste anchors, optional genres, animation and a post-save path to readers with overlapping public book reviews.
- [x] Home book/reader discovery when the social feed is sparse, plus public-review overlap in recommendation ranking.
- [x] Verify ISBN checksums, batch lookup catalogue editions against Open Library work identifiers, persist work IDs in book metadata, and use those IDs when merging a reader's editions and excluding already-read works from recommendations. The eligible pending ISBN-backed catalogue was processed on the configured database; titles without usable ISBN/work evidence were not forced together.
- [x] Keep a bounded best-effort provider lookup and local metadata cache so a timeout or rate limit does not prevent saving or browsing.
- [x] Add an opt-in Groq → Google Books recommendation path with structured proposals, verified editions, work/series exclusions, a per-reader cache, explicit provider states and a visible Shelves fallback. Synthetic live-provider smoke check and disposable PostgreSQL tests pass.
- [x] Start a repeatable, synthetic recommendation evaluation and read-only work-identity review. See `RECOMMENDATION-EVALUATION.md` for baseline results and the remaining quality gaps.
- [ ] **Next: recommendation evaluation.** Build a consented, repeatable taste fixture set and measure relevance, duplicate works, language, series order and novelty across refreshes. Record recommendation impressions and explicit feedback; tune proposal diversity and grounding from those results. Current quality checks cannot prove taste relevance or cover every unnamed series.
- [ ] **Next: identity review.** Add a reviewable work/series mapping workflow for titles without ISBNs, translated/renamed editions and provider records with no work ID. Provide a way to correct a false link. Expand series-order protection beyond the curated ACOTAR mapping, with regression fixtures for translated editions and later volumes.
- [ ] **Then: recommendation quality.** Evaluate a fixed, consented reader/book fixture set for repetition, work duplication, series order, language, and general reading relevance. Track recommendation impressions and explicit feedback so rotation can be measured rather than inferred from reloads. Tune candidate generation and diversify from verified work-level signals.
- [ ] **Then: connected onboarding.** Make the path from favorite books to relevant readers and first feed/book actions explicit for new accounts, with skip/edit controls and browser verification at desktop and mobile sizes. Favorite authors may follow if they add value beyond selected books.
- [ ] **Before deployment:** configure Render secrets for the existing Supabase project, verify a current backup and restore access, then approve the reviewed Blueprint. Verify provider failures, hosted startup/rollback, and the actual domain and proxy behavior. Password recovery and email verification remain deferred by the user's direction. Do not present local test success as hosted readiness.

The feature table below is the 1 November baseline. Completed milestone sections and this current list supersede its historical “remaining work” cells.

## Feature reconciliation

| Plan sections | Implemented and source evidence | Remaining work |
| --- | --- | --- |
| 5, 64, 113: accounts | Registration, login/logout, seven-day sessions, password change, session revocation, account deletion (`server/auth.ts`, `server/account.ts`, `src/AccountSettings.tsx`) | Reserved username protection; registration password confirmation and terms agreement; optional remember-session choice. Username maximum is currently 24, versus the plan's 30. Email workflows remain deferred. |
| 6: onboarding | Private genres, three favorite books and animated Orbit (`src/ReadingPreferences.tsx`) | The full guided first-run path and favorite-author controls remain. Orbit now surfaces matched readers after saving. |
| 9–10, 36: search | Google Books import/recovery, local fallback, title/author/ISBN query handling, language isolation, paginated local catalogue (`server/google-books.ts`, `server/catalog.ts`, `src/Catalog.tsx`) | Unified book/author/reader/list search; rating, format and page-count filters; popularity/review-count sorting. Current provider imports search results immediately, rather than only after a save. No active secondary-provider recovery pipeline. |
| 11, 14–16, 65–67: book pages/reviews | Metadata, covers, public averages, one public review per reader/edition, spoilers, edit/delete, likes and flat comments (`src/BookPage.tsx`, `server/services.ts`) | Review pagination and sorting/filtering, rating distribution, related books, public friends-review section, direct Add to list. Public rating currently requires a review; private star ratings do not count publicly. Review titles, formatting and profile pins are absent. |
| 12–13, 83: editions/authors | Edition comparison, language preservation, name-based author catalogue/import and ISBN-backed work links (`server/editions.ts`, `server/work-linking.ts`, `src/AuthorPage.tsx`) | Work identity coverage for records without verified links, review/correction tooling, broader series data, author identities, biographies/photos and follows. Never infer binding or invent absent metadata. |
| 18–20, 24–25: reading | Want to read, reading, finished and DNF; page progress, optional public sharing, private shelves/journal, annual goal and summary totals (`shared/types.ts`, `server/reading-progress.ts`, `server/services.ts`) | Paused status, percentage input, reading-session/history model and rereads; monthly charts, rating/genre/author/format/language breakdowns and streaks. Public/follower-only shelves, descriptions and covers are absent. |
| 21, 57: lists | Ordered books, private/public visibility, share links, owner controls and paginated discussion (`server/lists.ts`, `server/list-comments.ts`, `src/Lists.tsx`) | Browse pagination and server-side own-list filtering; full-catalogue picker; likes, artwork, ranked/unranked mode and per-book notes. List browsing currently stops at 100. |
| 22–23, 46: profiles | Photo/banner, overlapping portrait, bio, public wall, follower directories and private management section (`src/ProfileIdentity.tsx`, `src/ReaderPage.tsx`) | Pinned favorite books, website/location and dedicated public list/review sections. Public reading/stats/genre sections need opt-in visibility. |
| 8, 16–17, 26–27, 33, 104: community | Cursor-paged feeds, follows, public-review reader matching, post/review likes, own-comment edit/delete, safety exclusions (`src/PagedFeed.tsx`, `server/services.ts`) | Comment history beyond 100, one-level replies, comment likes, list-comment editing, ranked For You feed and reading-activity filter. No general activity-event model. Reader matching does not yet compare full rating patterns or use follow-graph similarity. |
| 28–32, 105, 131: discovery | Genre/author weights, Orbit taste anchors, followed and overlapping public-review signals, dismissal, quality checks, work-level deduplication where verified, limited daily rotation and Home book/reader sections (`server/recommendations.ts`) | Evaluate relevance and repetition, broaden verified work/series data, then add time-decayed trending, hidden gems, genre landing pages, community tags and editorial modules. Impression/event tracking and candidate-generation scaling remain. |
| 34, 73, 115: notifications | Recipient-private follow/like/comment history, full-history unread filter, cursor pages and read actions (`src/Notifications.tsx`, `server/services.ts`) | Preferences and new event types: replies, mentions, list likes, followed reviews and goal completion. Polling exists; realtime push does not. |
| 3, 61–62, 74, 79–82, 107, 116–117: moderation | Mute/block, reports including list comments, admin content removal, suspension/restoration and action history (`server/social-safety.ts`, `src/AdminAccounts.tsx`) | Separate moderator roles, role assignment, warnings/timed suspensions, dashboard analytics, book/author editing, duplicate merging and featured-content management. Review aggregates currently include suspended authors even though visible feeds exclude them; define and test the aggregate policy. |
| 112–115: settings/data | Account security, profile management, private genres and muted/blocked reader controls | User-owned JSON/CSV export, notification preferences, privacy settings and appearance preferences. |
| 38–49, 85–93, 119–124: experience | Responsive paper/sage shell, native dialogs/selects, validation, retry/empty states, cover fallback and reduced-motion support | Comprehensive assistive-technology/contrast audit, route splitting and performance budgets, light/dark/system preference, richer guest landing/discovery. Hash URLs limit per-page SEO/social previews. Preserve existing spacing and clipping regressions throughout. |

## Completed priority: complete book-review browsing — 2 November 2026

The former 50-review cap has been replaced by 20-item cursor pages, Recent/Most appreciated sorting and a Following filter. The feature table above records the 1 November baseline; book-review pagination and these controls are now implemented.

- [x] Add validated server pagination, retaining independent access to the viewer's own review.
- [x] Add Recent/Most appreciated and Following controls with URL state and pre-pagination safety filters.
- [x] Reuse shared cursor loading and activity footer with preserved refresh depth and retry recovery.
- [x] Preserve spoilers, ownership and private/public separation.
- [x] Add API and browser coverage with 65 reviews, tied timestamps/ranks, filter changes, anchor deletion, unauthenticated access and failures.
- [x] Verify 1440/390/320px layout and keyboard controls.

Suggested sequence after the completed lists milestone: public-review-based similar-reader book recommendations; pinned favorite books/onboarding; then richer statistics and remaining administration. Production preparation can proceed alongside these features without selecting a paid host or publishing changes implicitly.

## Completed priority: lists and comment history — 10 November 2026

- [x] Paginated list browsing and server-side My lists filtering, with URL state.
- [x] Full saved-catalogue book picker with search, clear, pages and preserved selection.
- [x] Add to list from book pages, including a prefilled new-list path and atomic/idempotent additions.
- [x] Complete post-comment history beyond 100, in 20-note cursor pages with safety exclusions and retry.
- [x] Preserved private defaults, ordering, 50-book capacity, spoilers and ownership checks.
- [x] API coverage on SQLite/PostgreSQL and focused responsive browser coverage.

The baseline feature table above predates this milestone. List likes/artwork/ranked mode/per-book notes and comment replies/likes remain later work. Public-review-based similar-reader book recommendations are recorded in the later milestone below.

## Completed priority: reader-overlap recommendations and fuller Home feed — 26 November 2026

- [x] Use overlapping positive public book reviews to find similar readers and recommend their other highly reviewed books. Exclude muted, blocked and suspended readers, as well as books the viewer saved, reviewed or dismissed.
- [x] Preserve existing genre, author, followed-reader and community signals as the fallback when public review overlap is sparse.
- [x] Add real book picks, a paged Google Books row and responsive reader links below the Home conversations, including when the post feed is empty.
- [x] Verify the ranking and privacy boundary in SQLite and PostgreSQL tests, plus Home layout at desktop and mobile widths.

The next product milestone is a connected first-run path from profile and interests to favorite books and readers. Broader collaborative filtering, trend evaluation and candidate-generation scaling remain later work.

## Deployment readiness

| Area | Current evidence | Remaining acceptance work |
| --- | --- | --- |
| Hosting/runtime | Render Blueprint and GitHub CI prepared; production requires HTTPS origin and Supabase, supports HOST/PORT and bounded shutdown | Configure current-project secrets and domain, run Render platform validation, verify actual TLS/proxy topology and exercise hosted startup/rollback. See DEPLOYMENT.md. |
| Health/monitoring | `/api/health` returns status, engine and version; `/api/ready` queries the database and returns 503 on failure | Add request IDs, sanitized structured logs, provider failure/latency metrics and actionable alerts. |
| Backups | SQLite pre-migration backup and verified import receipts; repeatable `npm run db:backup` creates a checked local archive of the app schema | Copy the archive off this PC and rehearse PostgreSQL restore into a separate database, including profile-image data. Free Supabase has no automatic backup retention. |
| Security | Password hashing, hashed sessions, Secure production cookie, origin/header guard, validation, server ownership checks, private-schema RLS, basic response headers and configurable proxy hop trust | Validate actual hosted proxy/rate-limit behavior; limiter storage remains process-local. Review CSP/HSTS delivery, dependency risk and production configuration. This audit is not a security certification. |
| Performance | Indexed queries and pagination exist for feeds, inbox, catalogue and directories | Feed hydration performs per-post likes/comments queries; recommendation ranking considers the catalogue before LIMIT 500 and loads all metadata. Measure realistic PostgreSQL latency/load, reduce these costs, and bound client payloads. |
| Release | Local automated API/browser suites and committed source | CI, reproducible release verification, secret-safe staging review and a migrations/rollback runbook. No hosted deployment was verified. |

## Explicit later scope

- [ ] Messaging, clubs/groups, quote collections, Goodreads import, annotations, audiobook/e-reader integrations and native mobile app (35, 108–111).
- [ ] Command search, localization and richer public-page SEO (37, 92–93).
- [ ] Recommendation embeddings/pgvector, learned ranking and experimentation (131 later phases). Rule-based personalization remains the immediate foundation.

## Verification snapshot — 29 November 2026

- `npm test`: 34 passed, one hosted-only migration test skipped. The new work-linking cases cover translated editions, cached lookups, rate-limit fallback and stable same-day/different-day ranking. The seven focused PostgreSQL cases passed against disposable schemas. `npm run test:browser` passed with 66 route/viewport checks and no page runtime errors; it also caught and resolved a 320px rating-dialog overflow. The production build passed. The commit history is the publication record.
- The configured catalogue backfill exhausted the currently eligible ISBN-backed pending rows. A successful lookup establishes only the provider's work relationship, not complete series metadata or a universal translation match.
- Provider result quality still varies. Keep targeted fixtures for misleading author credits, bundles, derivative editions and same-title unrelated works before broadening imports.
