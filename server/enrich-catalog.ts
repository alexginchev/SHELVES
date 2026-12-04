import { supabasePool } from "./supabase-config.ts";
import { schemaName } from "./postgres.ts";
import { postgresStore } from "./store.ts";
import {
  applyCatalogEnrichment,
  applyCatalogEnrichmentViaWeb,
  loadCatalogEnrichmentRows,
  planCatalogEnrichment,
} from "./catalog-enrichment.ts";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const limitArg = args.find((arg) => arg.startsWith("--limit="));
const webArg = args.find((arg) => arg.startsWith("--via-web="));
if (args.some((arg) => arg !== "--apply" && arg !== limitArg && arg !== webArg))
  throw new Error(
    "Use --limit=1..50, optional --via-web=HTTPS_ORIGIN, and --apply.",
  );
const limit = limitArg ? Number(limitArg.slice("--limit=".length)) : 10;
if (!Number.isInteger(limit) || limit < 1 || limit > 50)
  throw new Error("The enrichment limit must be from 1 to 50.");
let webOrigin: string | null = null;
if (webArg) {
  const candidate = webArg.slice("--via-web=".length);
  const url = new URL(candidate);
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".onrender.com") ||
    url.origin !== candidate ||
    url.username ||
    url.password
  )
    throw new Error(
      "Use the exact HTTPS origin of the Shelves Render service.",
    );
  webOrigin = candidate;
}
if (apply && !webOrigin && !process.env.GOOGLE_BOOKS_API_KEY)
  throw new Error("Google Books key is required for --apply.");

// The dry run uses only SELECTs. No migrations, seeds, or provider calls run.
const db = postgresStore(supabasePool(schemaName()));
try {
  const rows = await loadCatalogEnrichmentRows(db);
  const plan = planCatalogEnrichment(rows, limit);
  console.log(
    JSON.stringify({
      mode: apply ? "apply" : "dry-run",
      transport: webOrigin ? "render-web" : "direct",
      ...plan,
    }),
  );
  if (apply && plan.selected.length) {
    const result = webOrigin
      ? await applyCatalogEnrichmentViaWeb(db, plan.selected, webOrigin)
      : await applyCatalogEnrichment(db, plan.selected);
    console.log(JSON.stringify({ result }));
    if (result.stopped) process.exitCode = 2;
  }
} finally {
  await db.close();
}
