import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./database.ts";
import { adminUsage } from "../server/admin-usage.ts";

test("usage aggregates UTC windows, distinct readers, latest reading updates and zero days without exposing identities", async () => {
  const db = await testDatabase();
  const now = new Date("2026-12-15T12:00:00Z");
  try {
    for (const [id, date, verified] of [
      ["before", "2026-12-08T23:59:59Z", 0],
      ["start", "2026-12-09T00:00:00Z", 1],
      ["offset", "2026-12-10T01:00:00+02:00", 1],
      ["space", "2026-12-15 10:00:00+00:00", 0],
      ["future", "2026-12-15T12:00:01Z", 0],
    ] as const)
      await db.run(
        "INSERT INTO users(id,email,username,display_name,password_hash,created_at,email_verified) VALUES(?,?,?,?,?,?,?)",
        id,
        `${id}@private.test`,
        id,
        id,
        "not-a-login-hash",
        date,
        verified,
      );
    await db.run(
      "INSERT INTO books(id,title,author,genre) VALUES('usage-book','Example','Author','Fiction')",
    );
    for (const [id, kind, date] of [
      ["post", "thought", "2026-12-09T00:00:00Z"],
      ["review", "review", "2026-12-10T00:00:00Z"],
      ["old", "thought", "2026-12-08T23:59:59Z"],
      ["later", "thought", "2026-12-15T12:00:01Z"],
    ])
      await db.run(
        "INSERT INTO posts(id,user_id,body,kind,created_at) VALUES(?,'start','private body',?,?)",
        id,
        kind,
        date,
      );
    await db.run(
      "INSERT INTO comments(id,user_id,post_id,body,created_at) VALUES('comment','offset','post','private comment','2026-12-11T00:00:00Z')",
    );
    await db.run(
      "INSERT INTO reading(user_id,book_id,status,updated_at) VALUES('start','usage-book','Currently reading','2026-12-10T00:00:00Z')",
    );
    await db.run(
      "UPDATE reading SET updated_at='2026-12-15T12:00:00Z' WHERE user_id='start'",
    );
    for (const [hash, user, expires] of [
      ["a", "start", now.getTime() + 1],
      ["b", "start", now.getTime() + 2],
      ["c", "offset", now.getTime() - 1],
    ] as const)
      await db.run(
        "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",
        hash,
        user,
        expires,
      );
    const data = await adminUsage(db, 7, now);
    assert.equal(data.daily.length, 7);
    assert.equal(data.from, "2026-12-09");
    assert.equal(data.to, "2026-12-15");
    assert.equal(data.timeZone, "UTC");
    assert.deepEqual(data.period, {
      newReaders: 3,
      activeReaders: 2,
      posts: 1,
      reviews: 1,
      readingUpdates: 1,
    });
    assert.deepEqual(data.daily[0], {
      date: "2026-12-09",
      readers: 2,
      posts: 1,
      reviews: 0,
      readingUpdates: 0,
    });
    assert.deepEqual(data.daily[3], {
      date: "2026-12-12",
      readers: 0,
      posts: 0,
      reviews: 0,
      readingUpdates: 0,
    });
    assert.equal(data.daily[6].readingUpdates, 1);
    assert.equal(data.totals.readers, 5);
    assert.equal(data.totals.verifiedReaders, 2);
    assert.equal(data.totals.signedInReaders, 1);
    assert.equal(data.totals.libraryEntries, 1);
    assert.equal(data.totals.posts, 3);
    assert.equal(data.totals.reviews, 1);
    assert.doesNotMatch(
      JSON.stringify(data),
      /private|password|token|user_id|username|display_name/,
    );
    const month = await adminUsage(db, 30, now);
    assert.equal(month.daily.length, 30);
    assert.equal(month.from, "2026-11-16");
    assert.equal(month.period.newReaders, 4);
    assert.equal(month.period.posts, 2);
  } finally {
    await db.close();
  }
});
