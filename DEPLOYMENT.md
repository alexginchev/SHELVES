# Hosting SHELVES on Render

Render runs the app. Supabase stores its data. Google Books and Groq keys are
entered privately in Render; they never belong in Git, even in a private repo.

## Prepared configuration

`render.yaml` defines one Node 24 web service, with a production build and
`npm start`. It uses the Free plan for initial testing (it can sleep when idle;
review the plan before public launch). Automatic deploys are off for this first
setup. It creates no database and does not change repository visibility.

GitHub Actions runs the API/hosting tests and production build on pull requests
and main-branch pushes. These checks do not use production secrets or databases.

The host provides PORT. HOST is 0.0.0.0. `/api/ready` checks the database and
returns 503 when it cannot connect. Production startup refuses SQLite and missing
Supabase settings, preventing accidental use of an ephemeral hosted database.

## First staging deployment

1. Review and push the prepared files to GitHub. Connect Render to that repository
   through its Git provider connection (works with private repositories).
2. Validate with `render blueprints validate render.yaml` once the Render CLI is
   installed and authenticated. Local schema validation is a structural check;
   it does not replace Render's platform validation.
3. In Render, choose New > Blueprint and select the repository and main branch.
4. Review the plan and region. Place the service near the Supabase database.
5. Enter these values when prompted:

| Setting | What to enter |
| --- | --- |
| PUBLIC_ORIGIN | Exact HTTPS app address, without a trailing slash |
| SUPABASE_URL | Your Supabase project's https://...supabase.co URL |
| SUPABASE_DATABASE_URL | The private Postgres connection string from Supabase > Connect |
| GOOGLE_BOOKS_API_KEY | Your server's Google Books API key |
| GROQ_API_KEY | Your Groq API key |

For staging, use a separate Supabase project or change DATABASE_SCHEMA to
`shelves_staging` in the Blueprint before applying. Do not use real readers' data
for initial testing. If Render assigns a different service URL than expected,
update PUBLIC_ORIGIN and redeploy before testing account actions. A custom domain
also requires updating PUBLIC_ORIGIN to the address readers will actually use.

Use the Supabase Session pooler connection string if the hosting network needs
IPv4. Use the same project in both Supabase variables. If Supabase requires a
custom CA, download it from Supabase, add a Render Secret File named
`supabase-ca.crt`, and set SUPABASE_CA_CERT to `/etc/secrets/supabase-ca.crt`.
Never disable certificate verification. SUPABASE_PUBLISHABLE_KEY is used by the
optional local diagnostic script, not by the app's runtime database connection.

Blueprint secret prompts apply on initial creation only. Later key changes belong
in the service's Environment settings and need a deploy to take effect. Optional
SHELVES_ADMIN_IDS can also be added there for authorized administrator accounts.
Keep keys server-side; never put them in VITE_ variables.

## Verify before inviting readers

- Confirm `/api/ready` returns 200 with database `postgres`.
- Create a staging account; sign in, reload, sign out, and verify secure cookies.
- Save a book and confirm it survives a service restart.
- Check Google Books search. Opt into AI in Reading Orbit and verify Groq picks.
- Check two client connections have distinct rate-limit identities. The Blueprint
  trusts one nearest ingress hop. Verify Render's actual forwarded address chain
  before launch; adjust TRUST_PROXY_HOPS only to a verified topology. Do not set
  blanket trust or add a CDN without reviewing this setting.
- Review logs for failures without printing credentials.

The readiness endpoint checks Postgres, not third-party API availability. The
rate limiter is per process; keep a single instance until a shared limiter is
implemented. Hosted TLS, proxy behavior, API quotas and live Supabase connectivity
must be tested on Render; local test success does not verify them.

## Production and rollback

Back up Supabase and verify restore before the first production connection.
Startup automatically applies pending SQL migrations to DATABASE_SCHEMA. Switching
to the existing `shelves` schema reuses its accounts and data; it does not import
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
