import { supabasePool } from "./supabase-config.ts";
import { schemaName } from "./postgres.ts";
import { reviewWorkIdentities } from "./work-review.ts";

// Read-only catalogue audit. It does not open the application store, run
// migrations, alter reading records, or automatically merge editions.
const schema = schemaName();
const pool = supabasePool();
try {
  const result = await pool.query<{
    id: string;
    title: string;
    author: string;
    genre: string;
    details: string | null;
  }>(
    `SELECT b.id,b.title,b.author,b.genre,m.details
     FROM "${schema}".books b
     LEFT JOIN "${schema}".book_metadata m ON m.book_id=b.id
     ORDER BY b.id LIMIT 10001`,
  );
  if (result.rows.length > 10000)
    throw new Error(
      "Catalogue exceeds the 10,000-book audit limit; no partial report was produced.",
    );
  const books = result.rows.map((row) => {
    let workId: string | null = null;
    try {
      const parsed = JSON.parse(row.details || "null") as {
        workId?: unknown;
      } | null;
      if (typeof parsed?.workId === "string" && /^OL\d+W$/.test(parsed.workId))
        workId = parsed.workId;
    } catch {
      // Bad metadata stays unlinked and remains eligible for manual review.
    }
    return {
      id: row.id,
      title: row.title,
      author: row.author,
      genre: row.genre,
      workId,
    };
  });
  console.log(JSON.stringify(reviewWorkIdentities(books), null, 2));
} finally {
  await pool.end();
}
