import type { Store } from "./store.ts";
const dayKey = (date: number) => new Date(date).toISOString().slice(0, 10);
export async function logProgress(
  db: Store,
  user: string,
  book: string,
  before: number,
  after: number,
  finished: boolean,
  now = Date.now(),
) {
  if (after <= before && !finished) return;
  await db.run(
    `INSERT INTO reading_days(user_id,book_id,day,start_page,peak,completed) VALUES(?,?,?,?,?,?)
 ON CONFLICT(user_id,day,book_id) DO UPDATE SET
 peak=CASE WHEN excluded.peak>reading_days.peak THEN excluded.peak ELSE reading_days.peak END,
 completed=CASE WHEN excluded.completed=1 THEN 1 ELSE reading_days.completed END`,
    user,
    book,
    dayKey(now),
    before,
    Math.max(before, after),
    Number(finished),
  );
}
export async function readingWeek(db: Store, user: string, now = Date.now()) {
  const rows = await db.all<{ day: string; pages: number; finished: number }>(
    "SELECT day,sum(peak-start_page) AS pages,sum(completed) AS finished FROM reading_days WHERE user_id=? GROUP BY day ORDER BY day DESC",
    user,
  );
  const days = new Map(rows.map((r) => [r.day, r]));
  const date = (i: number) => dayKey(now - i * 86400000);
  let streak = 0;
  const offset = days.has(date(0)) ? 0 : 1;
  while (days.has(date(streak + offset))) streak++;
  const week = Array.from(
    { length: 7 },
    (_, i) =>
      days.get(date(6 - i)) ?? { day: date(6 - i), pages: 0, finished: 0 },
  );
  return { week, streak, activeDays: rows.length };
}
