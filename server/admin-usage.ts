import type { Store } from "./store.ts";
import type { AdminUsage } from "../shared/admin-usage.ts";

/** Aggregate recorded app activity only. No visitor tracking or reader-level data. */
export async function adminUsage(
  db: Store,
  days: 7 | 30,
  now = new Date(),
): Promise<AdminUsage> {
  const to = now.toISOString().slice(0, 10);
  const start = new Date(to + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - days + 1);
  const from = start.toISOString().slice(0, 10);
  const date = (column: string) =>
    db.kind === "postgres"
      ? `to_char(${column} AT TIME ZONE 'UTC','YYYY-MM-DD')`
      : `strftime('%Y-%m-%d',${column})`;
  const range = (column: string) =>
    db.kind === "postgres"
      ? `${column}>=? AND ${column}<=?`
      : `julianday(${column})>=julianday(?) AND julianday(${column})<=julianday(?)`;
  const bounds = [start.toISOString(), now.toISOString()];
  const [totals, signups, posts, reading, activity] = await Promise.all([
    db.get<AdminUsage["totals"]>(
      `SELECT (SELECT count(*) FROM users) AS readers,(SELECT count(*) FROM users WHERE email_verified=1) AS "verifiedReaders",(SELECT count(*) FROM books) AS "catalogBooks",(SELECT count(*) FROM reading) AS "libraryEntries",(SELECT count(*) FROM posts WHERE kind!='review') AS posts,(SELECT count(*) FROM posts WHERE kind='review') AS reviews,(SELECT count(DISTINCT user_id) FROM sessions WHERE expires_at>?) AS "signedInReaders"`,
      now.getTime(),
    ),
    db.all<{ date: string; n: number }>(
      `SELECT ${date("created_at")} AS date,count(*) AS n FROM users WHERE ${range("created_at")} GROUP BY ${date("created_at")}`,
      ...bounds,
    ),
    db.all<{ date: string; posts: number; reviews: number }>(
      `SELECT ${date("created_at")} AS date,sum(CASE WHEN kind='review' THEN 0 ELSE 1 END) AS posts,sum(CASE WHEN kind='review' THEN 1 ELSE 0 END) AS reviews FROM posts WHERE ${range("created_at")} GROUP BY ${date("created_at")}`,
      ...bounds,
    ),
    db.all<{ date: string; n: number }>(
      `SELECT ${date("updated_at")} AS date,count(*) AS n FROM reading WHERE ${range("updated_at")} GROUP BY ${date("updated_at")}`,
      ...bounds,
    ),
    db.get<{ n: number }>(
      `SELECT count(DISTINCT user_id) AS n FROM (SELECT user_id FROM posts WHERE ${range("created_at")} UNION SELECT user_id FROM comments WHERE ${range("created_at")} UNION SELECT user_id FROM reading WHERE ${range("updated_at")}) recorded_activity`,
      ...bounds,
      ...bounds,
      ...bounds,
    ),
  ]);
  const daily: AdminUsage["daily"] = Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + i);
    const day = d.toISOString().slice(0, 10);
    const p = posts.find((row) => row.date === day);
    return {
      date: day,
      readers: Number(signups.find((row) => row.date === day)?.n || 0),
      posts: Number(p?.posts || 0),
      reviews: Number(p?.reviews || 0),
      readingUpdates: Number(reading.find((row) => row.date === day)?.n || 0),
    };
  });
  if (!totals) throw new Error("Usage summary unavailable.");
  return {
    days,
    timeZone: "UTC",
    from,
    to,
    generatedAt: now.toISOString(),
    totals: Object.fromEntries(
      Object.entries(totals).map(([key, value]) => [key, Number(value)]),
    ) as AdminUsage["totals"],
    period: {
      newReaders: daily.reduce((n, d) => n + d.readers, 0),
      activeReaders: Number(activity?.n || 0),
      posts: daily.reduce((n, d) => n + d.posts, 0),
      reviews: daily.reduce((n, d) => n + d.reviews, 0),
      readingUpdates: daily.reduce((n, d) => n + d.readingUpdates, 0),
    },
    daily,
  };
}
