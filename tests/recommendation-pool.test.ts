import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./database.ts";
import { recommendations } from "../server/recommendations.ts";
import { library, saveReading, stats } from "../server/services.ts";
import { workIdentity } from "../shared/book-identity.ts";
import { linkBookWorks } from "../server/work-linking.ts";
import type { Book } from "../shared/types.ts";
import {
  recommendationSubjects,
  refreshRecommendationPool,
  recommendationsWithRefresh,
} from "../server/recommendation-pool.ts";

test("book language selects matching editions and falls back to English", async () => {
  const db = await testDatabase();
  try {
    const english = await recommendationsWithRefresh(db, "", "en");
    const fallback = await recommendationsWithRefresh(db, "", "bg");
    assert(english.length > 0);
    assert.deepEqual(fallback, english);
    await db.run(
      "INSERT INTO books VALUES (?,?,?,?,?,?,?,?,?)",
      "gb_bg_novel",
      "The Blue Orchard",
      "N. Writer",
      "Fiction",
      280,
      "A family returns to an old orchard and discovers the letters hidden in its walls across many generations.",
      "https://books.google.com/books/content?id=bg_novel",
      "sage",
      2024,
    );
    await db.run(
      "INSERT INTO book_metadata VALUES (?,?)",
      "gb_bg_novel",
      JSON.stringify({
        language: "bg",
        tags: ["Fiction"],
        identifiers: [{ type: "ISBN_13", identifier: "9780000000130" }],
        publisher: "Story Press",
      }),
    );
    // An English-heavy catalogue must not exhaust the candidate limit
    // before Cyrillic titles or lower-ranked translated editions are seen.
    await db.run(`WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<505)
      INSERT INTO books SELECT 'seed-crowd-'||i,'A novel '||i,'Author '||i,'Fiction',250,'A complete novel',NULL,'sage',2024 FROM seq`);
    const bulgarian = await recommendationsWithRefresh(db, "", "bg");
    assert.deepEqual(
      bulgarian.map((book) => book.id),
      ["gb_bg_novel"],
    );
  } finally {
    await db.close();
  }
});

test("translated editions share a reading state and series picks follow order", async () => {
  const db = await testDatabase();
  try {
    await db.run(
      "INSERT INTO users (id,email,username,display_name,password_hash) VALUES (?,?,?,?,?)",
      "series-reader",
      "series@example.test",
      "series_reader",
      "Reader",
      "unused",
    );
    const entries = [
      ["seed-acotar-bg", "Двор от рози и бодли", "Сара Дж. Маас"],
      ["seed-acotar-en", "A Court of Thorns and Roses", "Sarah J. Maas"],
      ["seed-acotar-two", "A Court of Mist and Fury", "Sarah J. Maas"],
      ["seed-acotar-five", "A Court of Silver Flames", "Sarah J. Maas"],
    ];
    for (const [id, title, author] of entries)
      await db.run(
        "INSERT INTO books VALUES (?,?,?,?,?,?,?,?,?)",
        id,
        title,
        author,
        "Fantasy",
        300,
        "A complete fantasy story with a rich world and characters facing peril across the realm.",
        "https://books.google.com/books/content?id=series",
        "sage",
        2020,
      );
    const input = {
      status: "Finished" as const,
      page: 300,
      rating: 5,
      review: "",
      shelfIds: [],
    };
    await saveReading(db, "series-reader", "seed-acotar-bg", input);
    assert.equal(
      workIdentity({ title: entries[0][1], author: entries[0][2] }),
      workIdentity({ title: entries[1][1], author: entries[1][2] }),
    );
    const picks = await recommendations(db, "series-reader");
    assert(
      !picks.some((book) =>
        ["seed-acotar-en", "seed-acotar-five"].includes(book.id),
      ),
    );
    assert(picks.some((book) => book.id === "seed-acotar-two"));
    await saveReading(db, "series-reader", "seed-acotar-en", input);
    assert.equal((await library(db, "series-reader")).length, 1);
    assert.equal((await stats(db, "series-reader")).finished, 1);
    // Existing accounts may already have conflicting edition rows. A later
    // want-to-read entry must not make a finished work look unread again.
    await db.run(
      "INSERT INTO reading (user_id,book_id,status,page,rating,review) VALUES (?,?,?,?,?,?)",
      "series-reader",
      "seed-acotar-bg",
      "Want to read",
      0,
      0,
      "",
    );
    await db.run(
      "UPDATE reading SET updated_at=? WHERE user_id=? AND book_id=?",
      "2099-01-01 00:00:00",
      "series-reader",
      "seed-acotar-bg",
    );
    assert.equal((await library(db, "series-reader"))[0].status, "Finished");
    assert.equal((await stats(db, "series-reader")).finished, 1);
  } finally {
    await db.close();
  }
});

test("verified ISBN work links connect different-language editions", async () => {
  const db = await testDatabase();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  try {
    await db.run(
      "INSERT INTO users (id,email,username,display_name,password_hash) VALUES (?,?,?,?,?)",
      "work-reader",
      "work@example.test",
      "work_reader",
      "Reader",
      "unused",
    );
    const editions = [
      ["gb_english", "The Night Garden", "M. Vale", "9780140328721", "en"],
      ["gb_bulgarian", "Нощната градина", "М. Вейл", "9780439554930", "bg"],
    ];
    for (const [id, title, author, isbn, language] of editions) {
      await db.run(
        "INSERT INTO books VALUES (?,?,?,?,?,?,?,?,?)",
        id,
        title,
        author,
        "Fantasy",
        300,
        "A magical garden changes the lives of three friends in an old city.",
        `https://books.google.com/books/content?id=${id}`,
        "sage",
        2024,
      );
      await db.run(
        "INSERT INTO book_metadata VALUES (?,?)",
        id,
        JSON.stringify({
          authors: [author],
          tags: ["Fantasy"],
          publisher: "Story Press",
          publishedDate: "2024",
          language,
          identifiers: [{ type: "ISBN_13", identifier: isbn }],
          providerId: id,
        }),
      );
    }
    globalThis.fetch = async (input) => {
      calls++;
      assert.equal(new URL(String(input)).hostname, "openlibrary.org");
      return new Response(
        JSON.stringify(
          Object.fromEntries(
            editions.map(([, , , isbn]) => [
              `ISBN:${isbn}`,
              { details: { works: [{ key: "/works/OL12345W" }] } },
            ]),
          ),
        ),
      );
    };
    const books = await db.all<Book>(
      "SELECT * FROM books WHERE id IN (?,?) ORDER BY id",
      "gb_english",
      "gb_bulgarian",
    );
    const linked = await linkBookWorks(db, books);
    assert.equal(calls, 1);
    assert.equal(workIdentity(linked[0]), workIdentity(linked[1]));
    await linkBookWorks(db, books);
    assert.equal(calls, 1, "successful work lookups are cached");
    await saveReading(db, "work-reader", "gb_english", {
      status: "Finished",
      page: 300,
      rating: 5,
      review: "",
      shelfIds: [],
    });
    assert.equal((await library(db, "work-reader")).length, 1);
    assert.equal((await library(db, "work-reader"))[0].book.workId, "OL12345W");
    assert(
      !(await recommendations(db, "work-reader")).some(
        (book) => book.id === "gb_bulgarian",
      ),
    );
  } finally {
    globalThis.fetch = originalFetch;
    await db.close();
  }
});

test("missing work evidence keeps editions separate and provider errors do not block reading", async () => {
  const db = await testDatabase();
  const originalFetch = globalThis.fetch;
  try {
    await db.run(
      "INSERT INTO users (id,email,username,display_name,password_hash) VALUES (?,?,?,?,?)",
      "uncertain-reader",
      "uncertain@example.test",
      "uncertain_reader",
      "Reader",
      "unused",
    );
    for (const [id, title, isbn] of [
      ["gb_odd_one", "The Mirror House", "9780140328721"],
      ["gb_odd_two", "Къщата с огледала", "9780439554930"],
    ]) {
      await db.run(
        "INSERT INTO books VALUES (?,?,?,?,?,?,?,?,?)",
        id,
        title,
        "Unknown author",
        "Fiction",
        220,
        "An old house holds a secret that changes the lives of its visitors.",
        null,
        "sage",
        2020,
      );
      await db.run(
        "INSERT INTO book_metadata VALUES (?,?)",
        id,
        JSON.stringify({
          identifiers: [{ type: "ISBN_13", identifier: isbn }],
          providerId: id,
        }),
      );
    }
    globalThis.fetch = async () =>
      new Response("rate limited", { status: 429 });
    const first = await db.all<Book>(
      "SELECT * FROM books WHERE id IN (?,?)",
      "gb_odd_one",
      "gb_odd_two",
    );
    const linked = await linkBookWorks(db, first);
    assert.notEqual(workIdentity(linked[0]), workIdentity(linked[1]));
    await saveReading(db, "uncertain-reader", "gb_odd_one", {
      status: "Finished",
      page: 220,
      rating: 4,
      review: "",
      shelfIds: [],
    });
    assert.equal((await library(db, "uncertain-reader")).length, 1);
  } finally {
    globalThis.fetch = originalFetch;
    await db.close();
  }
});

test("nearby recommendations rotate across days without changing a daily page", async () => {
  const db = await testDatabase();
  const realNow = Date.now;
  try {
    await db.run(
      "INSERT INTO users (id,email,username,display_name,password_hash) VALUES (?,?,?,?,?)",
      "rotation-reader",
      "rotation@example.test",
      "rotation_reader",
      "Reader",
      "unused",
    );
    await db.run(
      "INSERT INTO reading_preferences (user_id,genres) VALUES (?,?)",
      "rotation-reader",
      JSON.stringify(["Fantasy"]),
    );
    for (let index = 0; index < 9; index++) {
      const id = `gb_rotation_${index}`;
      await db.run(
        "INSERT INTO books VALUES (?,?,?,?,?,?,?,?,?)",
        id,
        `The Lantern Path ${index}`,
        `Writer ${index}`,
        "Fantasy",
        320,
        "In a mountain village, an old map sends friends across a hidden valley to find a missing library and uncover the truth about their families.",
        `https://books.google.com/books/content?id=${id}`,
        "sage",
        2024,
      );
      await db.run(
        "INSERT INTO book_metadata VALUES (?,?)",
        id,
        JSON.stringify({
          language: "en",
          tags: ["Fiction / Fantasy"],
          publisher: "Story Press",
          identifiers: [],
        }),
      );
    }
    const day = Math.floor(realNow() / 86400000);
    const heads: string[] = [];
    for (let offset = 0; offset < 7; offset++) {
      Date.now = () => (day + offset) * 86400000;
      const first = (await recommendations(db, "rotation-reader", "en"))
        .slice(0, 3)
        .map((book) => book.id)
        .join(",");
      if (offset === 0)
        assert.equal(
          (await recommendations(db, "rotation-reader", "en"))
            .slice(0, 3)
            .map((book) => book.id)
            .join(","),
          first,
        );
      heads.push(first);
    }
    assert(
      new Set(heads).size > 1,
      "nearby picks should not stay fixed all week",
    );
  } finally {
    Date.now = realNow;
    await db.close();
  }
});

test("recommendations expand from credible novels and reuse the shared refresh", async () => {
  const db = await testDatabase();
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GOOGLE_BOOKS_API_KEY;
  let calls = 0;
  try {
    process.env.GOOGLE_BOOKS_API_KEY = "test-key";
    await db.run(
      "INSERT INTO users (id,email,username,display_name,password_hash) VALUES (?,?,?,?,?)",
      "pool-reader",
      "pool@example.test",
      "pool_reader",
      "Pool Reader",
      "unused",
    );
    await db.run(
      "INSERT INTO reading_preferences (user_id,genres) VALUES (?,?)",
      "pool-reader",
      JSON.stringify(["Fantasy"]),
    );
    assert.equal(
      (await recommendationSubjects(db, "pool-reader"))[0],
      "Fantasy",
    );
    await db.run(
      "UPDATE reading_preferences SET genres=? WHERE user_id=?",
      JSON.stringify(["Literary", "Fiction"]),
      "pool-reader",
    );
    const relatedSubjects = await recommendationSubjects(db, "pool-reader");
    assert.equal(
      relatedSubjects.filter((genre) =>
        ["Literary", "Classic", "Fiction"].includes(genre),
      ).length,
      1,
      "equivalent provider subjects are fetched once",
    );
    await db.run(
      "UPDATE reading_preferences SET genres=? WHERE user_id=?",
      JSON.stringify(["Fantasy"]),
      "pool-reader",
    );
    globalThis.fetch = async (input) => {
      calls++;
      const query = new URL(String(input)).searchParams.get("q");
      if (query !== "subject:Fantasy")
        return new Response(JSON.stringify({ totalItems: 0, items: [] }));
      const details = {
        authors: ["M. Vale"],
        categories: ["Fiction / Fantasy"],
        description:
          "A magical city hides its old maps until a young traveler discovers the paths that disappeared from every atlas.",
        pageCount: 310,
        publisher: "Story Press",
        language: "en",
        imageLinks: {
          thumbnail: "https://books.google.com/books/content?id=lantern",
        },
        industryIdentifiers: [{ type: "ISBN_13", identifier: "9780000000123" }],
      };
      return new Response(
        JSON.stringify({
          totalItems: 3,
          items: [
            {
              id: "pool_lantern",
              volumeInfo: { ...details, title: "The Lantern of Winter" },
            },
            {
              id: "pool_bundle",
              volumeInfo: {
                ...details,
                title: "The Lantern of Winter Boxed Set",
              },
            },
            {
              id: "pool_guide",
              volumeInfo: {
                ...details,
                title: "Study Guide to The Lantern of Winter",
              },
            },
          ],
        }),
      );
    };
    await refreshRecommendationPool(db, "pool-reader");
    const firstCalls = calls;
    assert(firstCalls >= 1 && firstCalls <= 3);
    await refreshRecommendationPool(db, "pool-reader");
    assert.equal(
      calls,
      firstCalls,
      "daily marker prevents repeat provider requests",
    );
    const picks = await recommendations(db, "pool-reader");
    assert(picks.some((book) => book.title === "The Lantern of Winter"));
    assert(!picks.some((book) => /Boxed Set|Study Guide/.test(book.title)));
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = originalKey;
    await db.close();
  }
});

test("catalogue rate limits back off without breaking saved recommendations", async () => {
  const db = await testDatabase();
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GOOGLE_BOOKS_API_KEY;
  let calls = 0;
  try {
    process.env.GOOGLE_BOOKS_API_KEY = "test-key";
    globalThis.fetch = async () => {
      calls++;
      return new Response("", { status: 429 });
    };
    await refreshRecommendationPool(db);
    const firstCalls = calls;
    assert(firstCalls > 0);
    await refreshRecommendationPool(db);
    assert.equal(calls, firstCalls, "rate limit uses a backoff marker");
    assert((await recommendations(db)).length > 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = originalKey;
    await db.close();
  }
});
