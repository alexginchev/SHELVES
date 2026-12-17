import "./postgres-env.ts";

// A fresh schema per test can create a separate session pool per search path.
// The full regression run must use a separate project's connection budget.
const project = process.env.TEST_SUPABASE_URL;
const connection = process.env.TEST_SUPABASE_DATABASE_URL;
const live = process.env.SUPABASE_URL;
if (
  !project ||
  !connection ||
  !live ||
  new URL(project).hostname.split(".")[0] ===
    new URL(live).hostname.split(".")[0]
) {
  throw new Error(
    "Use a separate test project for the full PostgreSQL suite. See Hosted-database checks in README.md.",
  );
}
process.env.SUPABASE_URL = project;
process.env.SUPABASE_DATABASE_URL = connection;
delete process.env.SUPABASE_CA_CERT_BASE64;
if (process.env.TEST_SUPABASE_CA_CERT)
  process.env.SUPABASE_CA_CERT = process.env.TEST_SUPABASE_CA_CERT;
else delete process.env.SUPABASE_CA_CERT;
