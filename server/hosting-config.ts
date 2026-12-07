export function proxyHops(value = process.env.TRUST_PROXY_HOPS): number {
  if (value === undefined || value === "") return 0;
  if (!/^[0-9]$/.test(value))
    throw new Error("TRUST_PROXY_HOPS must be an integer from 0 to 9.");
  return Number(value);
}

export function validateProductionConfig(env = process.env) {
  if (env.NODE_ENV !== "production") return;
  let origin: URL;
  try {
    origin = new URL(env.PUBLIC_ORIGIN || "");
  } catch {
    throw new Error("Production requires an HTTPS PUBLIC_ORIGIN.");
  }
  if (origin.protocol !== "https:" || origin.origin !== env.PUBLIC_ORIGIN)
    throw new Error(
      "PUBLIC_ORIGIN must be an HTTPS origin without a path or trailing slash.",
    );
  if (env.DATABASE_ENGINE !== "postgres")
    throw new Error(
      "Production requires DATABASE_ENGINE=postgres to preserve hosted data.",
    );
  if (!env.SUPABASE_URL || !env.SUPABASE_DATABASE_URL)
    throw new Error(
      "Production requires Supabase project and database connection settings.",
    );
  for (const key of [
    "TURNSTILE_SITE_KEY",
    "TURNSTILE_SECRET_KEY",
    "RESEND_API_KEY",
    "AUTH_EMAIL_FROM",
  ] as const)
    if (!env[key]?.trim())
      throw new Error(`Production requires ${key} for account security.`);
  proxyHops(env.TRUST_PROXY_HOPS);
}
