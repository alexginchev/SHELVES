import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./database.ts";
import { logProgress, readingWeek } from "../server/reading-days.ts";
import {
  seriesPosition,
  seriesGuides,
  workIdentity,
} from "../shared/book-identity.ts";

import {
  bookById,
  saveReading,
  removeReading,
  library,
} from "../server/services.ts";
import { relatedBooks } from "../server/related-books.ts";
import { recommendations } from "../server/recommendations.ts";
import { createApp } from "../server/app.ts";
import { once } from "node:events";

const authors: Record<string, string[]> = {
  acotar: ["Sarah J. Maas", "Сара Дж. Маас"],
  potter: ["J. K. Rowling", "Дж. К. Роулинг"],
  dune: ["Frank Herbert", "Франк Хърбърт"],
  throne: ["Sarah J. Maas", "Сара Дж. Маас"],
};
for (const guide of seriesGuides)
  test("English and Bulgarian series order: " + guide.name, () => {
    for (const [i, title] of guide.titles.entries()) {
      const en = { title, author: authors[guide.key][0] },
        bg = { title: guide.bg[i], author: authors[guide.key][1] };
      assert.deepEqual(seriesPosition(en), {
        series: guide.key,
        position: i + 1,
      });
      assert.equal(workIdentity(en), workIdentity(bg));
      assert.notEqual(
        workIdentity(en),
        workIdentity({ ...bg, genre: "Graphic Novels" }),
      );
      assert.equal(
        seriesPosition({ ...en, author: "An unrelated writer" }),
        null,
      );
    }
  });
test("private reading days count peak progress once, break on gaps, and expire from weekly totals", async (t) => {
  const db = await testDatabase();
  t.after(() => db.close());
  await db.run(
    "INSERT INTO users(id,email,username,display_name,password_hash) VALUES('daily','daily@example.test','daily','Test','unused')",
  );
  const day = 86400000,
    now = Date.UTC(2026, 11, 17, 5);
  for (const offset of [9, 4, 2, 1])
    await logProgress(
      db,
      "daily",
      "seed-garden",
      0,
      10,
      false,
      now - day * offset,
    );
  assert.equal((await readingWeek(db, "daily", now)).streak, 2);
  await logProgress(db, "daily", "seed-garden", 10, 40, false, now);
  await logProgress(db, "daily", "seed-garden", 40, 30, false, now);
  await logProgress(db, "daily", "seed-garden", 30, 45, true, now);
  const data = await readingWeek(db, "daily", now);
  assert.equal(data.streak, 3);
  assert.equal(data.activeDays, 5);
  assert.equal(
    data.week.reduce((n, d) => n + d.pages, 0),
    65,
  );
  assert.equal(data.week.at(-1)?.finished, 1);
  assert.equal((await readingWeek(db, "daily", now + day * 2)).streak, 0);
  assert.equal((await readingWeek(db, "someone-else", now)).activeDays, 0);
});
test("translated progress unlocks only the next Dune novel and refresh excludes recent picks", async (t) => {
  const db = await testDatabase();
  t.after(() => db.close());
  await db.run(
    "INSERT INTO users(id,email,username,display_name,password_hash) VALUES('test','a@example.test','test','Test','unused')",
  );
  for (const [id, title, author] of [
    ["one", "Dune", "Frank Herbert"],
    ["bg", "Дюн", "Франк Хърбърт"],
    ["two", "Dune Messiah", "Frank Herbert"],
    ["three", "Children of Dune", "Frank Herbert"],
    ["other", "A desert journey", "C. Green"],
  ])
    await db.run(
      "INSERT INTO books VALUES(?,?,?,?,?,?,?,?,?)",
      "seed-" + id,
      title,
      author,
      "Science fiction",
      350,
      "An adventure on an uncharted desert planet where families compete for resources.",
      null,
      "sage",
      2020,
    );
  const first = await bookById(db, "seed-one"),
    second = await bookById(db, "seed-two");
  const related = await relatedBooks(db, first, "test");
  assert.equal(related.volumes[2], second.id);
  assert(!related.byAuthor.length);
  assert(related.similar.some((b) => b.id === "seed-other"));
  await saveReading(db, "test", "seed-bg", {
    status: "Finished",
    page: 350,
    rating: 5,
    review: "private",
    shelfIds: [],
  });
  assert.equal((await library(db, "test")).length, 1);
  const items = await recommendations(db, "test", "en");
  assert(items.some((b) => b.id === second.id));
  assert(!items.some((b) => ["seed-one", "seed-three"].includes(b.id)));
  assert(
    !(await recommendations(db, "test", "en", [], [second])).some(
      (b) => b.id === second.id,
    ),
  );
  assert.equal((await readingWeek(db, "test")).streak, 1);
  await saveReading(db, "test", "seed-one", {
    status: "Finished",
    page: 350,
    rating: 5,
    review: "private",
    shelfIds: [],
  });
  assert.equal(
    (await readingWeek(db, "test")).week.reduce((n, d) => n + d.finished, 0),
    1,
  );
  await removeReading(db, "test", "seed-one");
  assert.equal((await readingWeek(db, "test")).streak, 0);
});
test("weekly summaries, friend posts and manual refresh require a session", async (t) => {
  const db = await testDatabase();
  const app = createApp(db).listen(0, "127.0.0.1");
  await once(app, "listening");
  t.after(async () => {
    app.close();
    await db.close();
  });
  const addr = app.address();
  assert(addr && typeof addr === "object");
  for (const path of [
    "reading-week",
    "feed?filter=friends",
    "recommendations/refresh",
  ]) {
    const r: Response = await fetch(
      "http://127.0.0.1:" + addr.port + "/api/" + path,
      {
        method: path.includes("refresh") ? "POST" : "GET",
        headers: { "X-Shelves-Request": "1" },
      },
    );
    assert.equal(r.status, 401, path);
  }
});
