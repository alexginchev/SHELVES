# Hosting SHELVES on Render

Render runs the app. Supabase stores its data. Google Books and Groq keys are
entered privately in Render; they never belong in Git, even in a private repo.

## Prepared configuration

`render.yaml` defines one Node 24 web service, with a production build and
`npm start`. It uses the Free plan for initial testing (it can sleep when idle;
review the plan before public launch). Automatic deploys are off for this first
setup. The service is named `shelves-web`, placed in Render's Frankfurt region
near the configured Supabase project's London region, and uses the existing
`shelves` schema in Supabase. It creates no Render database and does not change
repository visibility. This choice exposes the same accounts and reading data as
the current app, so keep the Render URL private until hosted checks pass.

GitHub Actions runs the API/hosting tests and production build on pull requests
and main-branch pushes. These checks do not use production secrets or databases.

The host provides PORT. HOST is 0.0.0.0. `/api/ready` checks the database and
returns 503 when it cannot connect. Production startup refuses SQLite and missing
Supabase settings, preventing accidental use of an ephemeral hosted database.

## First current-data deployment

1. Review and push the prepared files to GitHub. Connect Render to that repository
   through its Git provider connection (works with private repositories).
2. Plan the Blueprint in the connected Render workspace with auto-sync disabled.
   Review the planned service name, Free plan, Frankfurt region, and
   `DATABASE_SCHEMA=shelves` before approving. The plan does not deploy.
   `render blueprints validate render.yaml --workspace <workspace-id>` is an
   additional check when the separately authenticated Render CLI is available.
3. Before applying the plan, run `npm run db:backup` on this PC and copy the
   resulting `data/backups/*.dump` file and its `.json` checksum manifest to a
   separate, protected location. This command uses the ignored `.env.supabase`
   file, requires PostgreSQL 17 command-line tools and the configured Supabase CA
   certificate, and exports only the app-owned `shelves` schema. The archive is
   ignored by Git but contains private reader data. It is checked with
   `pg_restore --list`, a full data decode and SHA-256; a restore into a separate
   database has not yet been rehearsed. The app applies pending SQL migrations at
   startup. At the 1 December 2026 preflight, the existing `shelves` schema had
   13 migrations through `013_ai_recommendations.sql`; the next migration
   (`014_monthly_editions.sql`) creates two new editorial tables. Record the
   backup or export checkpoint before approving the Render plan.
4. Enter these values for the same existing Supabase project directly in Render
   when prompted:

| Setting | What to enter |
| --- | --- |
| PUBLIC_ORIGIN | Exact HTTPS app address, without a trailing slash |
| SUPABASE_URL | Your Supabase project's https://...supabase.co URL |
| SUPABASE_DATABASE_URL | The private Postgres connection string from Supabase > Connect |
| SUPABASE_CA_CERT_BASE64 | If needed, a base64 encoding of the project's public PEM CA certificate |
| GOOGLE_BOOKS_API_KEY | Your server's Google Books API key |
| GROQ_API_KEY | Your Groq API key |

Do not paste the connection string or API keys into chat. Do not use `db:migrate`
or the SQLite import against the populated schema. If Render assigns a different
service URL than expected,
update PUBLIC_ORIGIN and redeploy before testing account actions. A custom domain
also requires updating PUBLIC_ORIGIN to the address readers will actually use.

Use the Supabase Session pooler connection string if the hosting network needs
IPv4. Use the same project in both Supabase variables. If Supabase requires a
custom CA, download it from Supabase, add a Render Secret File named
`supabase-ca.crt`, and set SUPABASE_CA_CERT to `/etc/secrets/supabase-ca.crt`.
Alternatively, set `SUPABASE_CA_CERT_BASE64` to a base64 encoding of that same
public PEM certificate in the service Environment page. The app decodes it in
memory and still verifies the database server certificate. Never disable
certificate verification. SUPABASE_PUBLISHABLE_KEY is used by the
optional local diagnostic script, not by the app's runtime database connection.

Blueprint secret prompts apply on initial creation only. Later key changes belong
in the service's Environment settings and need a deploy to take effect.

The admin-dashboard migration binds the existing @alexginchev account ID as the only administrator. SHELVES_ADMIN_IDS no longer grants authority. Verify that account exists before applying the migration; a fresh database has no administrator until deliberately provisioned by a database operator. Decision emails reuse RESEND_API_KEY and AUTH_EMAIL_FROM.
Keep keys server-side; never put them in VITE_ variables.

## Verify before inviting readers

- Confirm `/api/ready` returns 200 with database `postgres`.
- Sign in with an existing account, reload, sign out, and verify secure cookies.
- Save a book and confirm it survives a service restart.
- Check Google Books search. Opt into AI in Reading Orbit and verify Groq picks.
- Check two client connections have distinct rate-limit identities. The Blueprint
  trusts one nearest ingress hop. Verify Render's actual forwarded address chain
  before launch; adjust TRUST_PROXY_HOPS only to a verified topology. Do not set
  blanket trust or add a CDN without reviewing this setting.
- Review logs for failures without printing credentials.
- On this Windows PC, set `$env:SMOKE_BASE_URL='https://<actual-render-host>'`
  and run `npm run test:live`. This is read-only and checks public routes at
  desktop and mobile widths; use an existing account separately for sign-in and
  persistence checks.

The readiness endpoint checks Postgres, not third-party API availability. The
rate limiter is per process; keep a single instance until a shared limiter is
implemented. Hosted TLS, proxy behavior, API quotas and live Supabase connectivity
must be tested on Render; local test success does not verify them.

## Production and rollback

### Monthly genre articles and lists

Home has six public genre editions: Fantasy, Romance, Mystery & thriller,
Science fiction, Literary fiction and Nonfiction. Generation is prepared but off
by default. After adding Groq and Google Books keys, set
`MONTHLY_EDITIONS_ENABLED=true` and `MONTHLY_EDITION_SIZE=20` (or `30`). For a
Blueprint-managed service, change those non-secret values in render.yaml before
syncing so a later sync does not revert them. No additional search API key is
needed: the Groq request explicitly uses its `browser_search` tool with
`openai/gpt-oss-20b`, then a separate JSON extraction request. Browser search
availability and charges depend on the Groq account; verify them before enabling.
Reference: https://console.groq.com/docs/tool-use/built-in-tools/browser-search

The running app checks at startup and every six hours for missing current UTC
month editions. Already-published genres are skipped. A durable lease prevents
concurrent jobs; failures back off for 24 hours. Every title needs a dated source
from that month and a matching English Google Books edition. At least two source
hosts and the full 20/30 verified unique titles are required before publication.
Dates and URLs are checked against the research output; this is not independent
fact-checking of every popularity claim. Evaluate source quality and relevance in
staging before making a public "top books" claim. Lists are labeled editorial
selections, not a universal sales chart. No reader records go into this research.

`npm run editorial:refresh` runs one explicit refresh using local private env
files, even when automatic generation is disabled. A failed refresh keeps previous
editions with their original dates; Home never generates content per visitor.
Published editions persist in Supabase across restarts. A sleeping Free service
checks when it wakes; use an always-on service or an external scheduled command
when exact calendar timing matters. No cron service has been provisioned.

Run `npm run test:monthly:browser` for fixture-based article/20/30-book/theme/mobile
checks. Keys, live model calls and live trend research have not been tested here.

### Existing data

Back up Supabase and verify restore access before the first production connection.
Startup automatically applies pending SQL migrations to DATABASE_SCHEMA. Using
the existing `shelves` schema reuses its accounts and data; it does not import
this machine's SQLite records. Never run the SQLite import against populated
cloud data. Test new migrations on staging first.

Deploy a reviewed commit manually. Record that commit and the backup checkpoint.
If the release fails, redeploy the previous compatible commit; a code rollback
does not undo database migrations. Restore or repair the database only using a
reviewed recovery procedure. Add monitoring and exercise backup/restore before
calling the app production-ready.

## References

- https://render.com/docs/blueprint-spec
- https://render.com/docs/configure-environment-variables
- https://render.com/docs/web-services
- https://supabase.com/docs/guides/database/connecting-to-postgres

## Account security: Resend and Cloudflare Turnstile

Before deploying the account-security change, add these environment variables to the existing Render service. Save them without deploying until the tested code is pushed; then deploy once.

| Variable | Value |
| --- | --- |
| `RESEND_API_KEY` | Server-only sending API key from Resend |
| `AUTH_EMAIL_FROM` | `Shelves <accounts@your-verified-domain>` using a domain verified in Resend |
| `TURNSTILE_SITE_KEY` | Public site key for a managed Turnstile widget |
| `TURNSTILE_SECRET_KEY` | Server-only secret belonging to that widget |
| `PUBLIC_ORIGIN` | Exactly `https://shelves.world`, the app's only public domain, without trailing slash |

Create the Turnstile widget with the exact public hostname `shelves.world` allowed. The Render-generated address is a hosting detail and must not replace `PUBLIC_ORIGIN` or be used as the public app URL. Verify account and support form requests on `https://shelves.world` after deployments. No Cloudflare DNS migration is needed. Verify your sender domain's DNS in Resend before using its sender address. Configure credentials directly in Render; never commit them or use `VITE_*` for secrets. Production startup rejects missing provider values so a misconfigured rollout fails before replacing the running version.

Production requires CAPTCHA for registration, login, reset requests and verification-email requests. The server validates Cloudflare's response, action and hostname. Email verification is required before a session is granted or accepted, including for existing accounts: existing readers must request a verification email on their next sign-in. Existing accounts are not automatically marked verified. No books, shelves, passwords or reading records are removed.

Verification links expire after 24 hours; reset links after 30 minutes. Only SHA-256 token hashes are stored, and redemption is atomic and single-use. Resetting or changing the password revokes sessions and outstanding reset tokens. Email requests share a persistent per-account, per-purpose 60-second cooldown and an IP rate limit. Requests for an unknown email use the same response text. Provider failures log only a generic message, revoke the undelivered token, and allow another request after the cooldown. Verification/reset links live in fragments and are removed from the address bar when the form opens; opening a link does not consume it until the reader submits.

Development and tests work without provider credentials. To exercise verification locally, set `REQUIRE_EMAIL_VERIFICATION=true`, `PUBLIC_ORIGIN=http://localhost:3000`, and real Resend settings. To exercise CAPTCHA locally, also set both Turnstile keys and allow the local hostname on a development widget. Test mocks are isolated in the security tests; there is no client-controlled bypass.

Validation: `npm test`, `npm run build`, and `node tests/auth-security-browser.cjs`. The security tests mock the external providers; final delivery and real CAPTCHA must also be checked against the configured production accounts after setup.

Provider references: [Resend Send Email API](https://resend.com/docs/api-reference/emails/send-email), [Turnstile server validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).

### Branded account email previews

Verification and reset emails share `server/account-email.ts`: table-based HTML, inline styles, a CID-embedded PNG of the Shelves logo, a primary action, a copyable one-use link, and a plain-text alternative. They use the existing Resend settings; no extra provider or API key is needed. The in-app request, inbox and completion screens live in `src/AuthRecovery.tsx` and `src/auth-recovery.css`, using the application's light/dark theme tokens.

- `npm run preview:emails` writes local HTML/text examples under `test-results/emails` with dummy tokens. It does not send email.
- `npm run test:email:browser` builds the app and checks email previews and the request/inbox forms at desktop and mobile widths, including both app themes.
- `node tests/auth-security-browser.cjs` exercises the complete account flow against mocked providers.

Browser previews do not emulate every inbox renderer. Check one delivered verification and reset email in the email clients you support before releasing the templates. Never publish real account links as preview examples.
