import { recommendationsWithStatus } from "../server/recommendation-pool.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./database.ts";
import {
  aiRecommendations,
  refreshAIRecommendations,
} from "../server/groq-recommendations.ts";

const description =
  "A complete, absorbing novel with a distinctive voice and an imaginative setting that invites readers to lose themselves in its world.";
function volume(id: string, title: string, author: string, isbn: string) {
  return {
    id,
    volumeInfo: {
      title,
      authors: [author],
      description,
      language: "en",
      pageCount: 320,
      categories: ["Fiction"],
      publisher: "A Real Publisher",
      industryIdentifiers: [{ type: "ISBN_13", identifier: isbn }],
      imageLinks: {
        thumbnail: `https://books.google.com/books/content?id=${id}`,
      },
    },
  };
}
async function reader(db: Awaited<ReturnType<typeof testDatabase>>) {
  await db.run(
    "INSERT INTO users (id,email,username,display_name,password_hash) VALUES (?,?,?,?,?)",
    "ai-reader",
    "private@example.test",
    "ai_reader",
    "AI Reader",
    "unused",
  );
  await db.run(
    "INSERT INTO reading_preferences (user_id,genres,book_ids,ai_enabled) VALUES (?,?,?,?)",
    "ai-reader",
    JSON.stringify(["Fantasy"]),
    JSON.stringify(["seed-piranesi"]),
    1,
  );
  await db.run(
    "INSERT INTO reading (user_id,book_id,status,page,rating,review) VALUES (?,?,?,?,?,?)",
    "ai-reader",
    "seed-piranesi",
    "Finished",
    272,
    5,
    "A private journal note that must never go to Groq.",
  );
}

test("Groq proposals become verified Google editions, with duplicates, later volumes and inventions removed", async () => {
  const db = await testDatabase();
  const previousFetch = globalThis.fetch;
  const previousGroq = process.env.GROQ_API_KEY;
  const previousGoogle = process.env.GOOGLE_BOOKS_API_KEY;
  let groqCalls = 0;
  let googleCalls = 0;
  try {
    await reader(db);
    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.GOOGLE_BOOKS_API_KEY = "test-google-key";
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input));
      if (url.hostname === "api.groq.com") {
        groqCalls++;
        const request = JSON.parse(String(init?.body));
        assert.equal(request.response_format.json_schema.strict, true);
        assert.equal(request.model, "openai/gpt-oss-20b");
        const prompt = JSON.stringify(request.messages);
        assert(!prompt.includes("private@example.test"));
        assert(!prompt.includes("private journal note"));
        assert(!prompt.includes("ai-reader"));
        const books =
          groqCalls === 1
            ? [
                {
                  title: "Piranesi",
                  author: "Susanna Clarke",
                  reason:
                    "The strange atmosphere may fit your interest in Piranesi.",
                },
                {
                  title: "A Court of Silver Flames",
                  author: "Sarah J. Maas",
                  reason: "A fantasy follow-up may fit your chosen genre.",
                },
                {
                  title: "The Night Circus",
                  author: "Erin Morgenstern",
                  reason:
                    "Its immersive atmosphere connects with your love of Piranesi.",
                },
                {
                  title: "A Book That Does Not Exist",
                  author: "Imaginary Author",
                  reason: "An imaginary book should never reach the reader.",
                },
              ]
            : [
                {
                  title: "The Starless Sea",
                  author: "Erin Morgenstern",
                  reason:
                    "Another imaginative setting to explore after Piranesi.",
                },
              ];
        return Response.json({
          choices: [{ message: { content: JSON.stringify({ books }) } }],
        });
      }
      if (url.hostname === "www.googleapis.com") {
        googleCalls++;
        const query = url.searchParams.get("q") || "";
        assert(url.searchParams.get("fields")?.includes("industryIdentifiers"));
        const items = query.includes("Piranesi")
          ? [
              volume(
                "piranesi-en",
                "Piranesi",
                "Susanna Clarke",
                "9780140328721",
              ),
            ]
          : query.includes("Silver Flames")
            ? [
                volume(
                  "acotar-five",
                  "A Court of Silver Flames",
                  "Sarah J. Maas",
                  "9780439554930",
                ),
              ]
            : query.includes("Night Circus")
              ? [
                  volume(
                    "night-circus",
                    "The Night Circus",
                    "Erin Morgenstern",
                    "9780140328721",
                  ),
                ]
              : query.includes("Starless Sea")
                ? [
                    volume(
                      "starless-sea",
                      "The Starless Sea",
                      "Erin Morgenstern",
                      "9780439554930",
                    ),
                  ]
                : [];
        return Response.json({ totalItems: items.length, items });
      }
      if (url.hostname === "openlibrary.org") return Response.json({});
      throw new Error(`Unexpected provider ${url.hostname}`);
    };
    const result = await refreshAIRecommendations(db, "ai-reader", "en");
    assert.equal(result?.status, "ready");
    assert.deepEqual(
      result?.items.map((book) => book.title),
      ["The Night Circus", "The Starless Sea"],
    );
    assert(result?.items.every((book) => book.cover && book.reason));
    assert.equal(groqCalls, 2);
    const cached = await aiRecommendations(db, "ai-reader", "en");
    assert.equal(cached?.status, "ready");
    assert.equal(groqCalls, 2);
    assert(googleCalls >= 4);
    const shelf = await recommendationsWithStatus(db, "ai-reader", "en");
    assert.equal(shelf.items.length, 4);
    assert.deepEqual(shelf.items.slice(0, 2), cached?.items);
    assert.equal(new Set(shelf.items.map((b) => b.title)).size, 4);
    assert(!shelf.items.some((b) => b.title === "Piranesi"));
    // The provider keeps proposing The Starless Sea. Never replace a pair
    // of verified picks with just that repeated title.
    await db.run(
      "UPDATE ai_recommendation_cache SET generated_at=? WHERE user_id=?",
      Date.now() - 25 * 3600000,
      "ai-reader",
    );
    const repeated = await refreshAIRecommendations(db, "ai-reader", "en");
    assert.equal(repeated?.status, "stale");
    assert.deepEqual(
      repeated?.items.map((b) => b.title),
      ["The Night Circus", "The Starless Sea"],
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousGroq;
    if (previousGoogle === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = previousGoogle;
    await db.close();
  }
});

test("opt-in gates provider calls and a Groq rate limit keeps verified cached picks", async () => {
  const db = await testDatabase();
  const previousFetch = globalThis.fetch;
  const previousGroq = process.env.GROQ_API_KEY;
  const previousGoogle = process.env.GOOGLE_BOOKS_API_KEY;
  try {
    await reader(db);
    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.GOOGLE_BOOKS_API_KEY = "test-google-key";
    await db.run(
      "UPDATE reading_preferences SET ai_enabled=0 WHERE user_id=?",
      "ai-reader",
    );
    globalThis.fetch = async () => {
      throw new Error("An opted-out reader must not call providers.");
    };
    assert.equal(await aiRecommendations(db, "ai-reader", "en"), null);
    await db.run(
      "UPDATE reading_preferences SET ai_enabled=1 WHERE user_id=?",
      "ai-reader",
    );
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "api.groq.com")
        return Response.json(
          { error: { code: "rate_limit_exceeded" } },
          { status: 429 },
        );
      throw new Error("Google should not be called after a Groq rate limit.");
    };
    const failed = await refreshAIRecommendations(db, "ai-reader", "en");
    assert.equal(failed?.status, "unavailable");
    await db.run(
      "INSERT INTO ai_recommendation_cache (user_id,fingerprint,items,generated_at) VALUES (?,?,?,?)",
      "ai-reader",
      "older-taste",
      JSON.stringify([
        {
          id: "seed-garden",
          reason: "A familiar classic to revisit after your favorites.",
        },
      ]),
      Date.now(),
    );
    const stale = await aiRecommendations(db, "ai-reader", "en");
    assert.equal(stale?.status, "stale");
    assert.deepEqual(
      stale?.items.map((book) => book.id),
      ["seed-garden"],
    );
  } finally {
    globalThis.fetch = previousFetch;
    if (previousGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousGroq;
    if (previousGoogle === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = previousGoogle;
    await db.close();
  }
});

test("switching AI off during generation does not restore deleted picks", async () => {
  const db = await testDatabase();
  const previousFetch = globalThis.fetch;
  const previousGroq = process.env.GROQ_API_KEY;
  const previousGoogle = process.env.GOOGLE_BOOKS_API_KEY;
  let releaseGroq: (() => void) | undefined;
  let groqStarted: (() => void) | undefined;
  const started = new Promise<void>((resolve) => {
    groqStarted = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    releaseGroq = resolve;
  });
  try {
    await reader(db);
    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.GOOGLE_BOOKS_API_KEY = "test-google-key";
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "api.groq.com") {
        groqStarted?.();
        await gate;
        return Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  books: [
                    {
                      title: "The Night Circus",
                      author: "Erin Morgenstern",
                      reason:
                        "Its immersive atmosphere connects with your love of Piranesi.",
                    },
                  ],
                }),
              },
            },
          ],
        });
      }
      if (url.hostname === "www.googleapis.com")
        return Response.json({
          totalItems: 1,
          items: [
            volume(
              "night-circus",
              "The Night Circus",
              "Erin Morgenstern",
              "9780140328721",
            ),
          ],
        });
      if (url.hostname === "openlibrary.org") return Response.json({});
      throw new Error(`Unexpected provider ${url.hostname}`);
    };
    const request = refreshAIRecommendations(db, "ai-reader", "en");
    await started;
    await db.run(
      "UPDATE reading_preferences SET ai_enabled=0 WHERE user_id=?",
      "ai-reader",
    );
    releaseGroq?.();
    assert.equal(await request, null);
    assert.equal(
      (
        await db.get<{ n: number }>(
          "SELECT count(*) AS n FROM ai_recommendation_cache WHERE user_id=?",
          "ai-reader",
        )
      )?.n,
      0,
    );
  } finally {
    releaseGroq?.();
    globalThis.fetch = previousFetch;
    if (previousGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousGroq;
    if (previousGoogle === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = previousGoogle;
    await db.close();
  }
});

test("a missing preferred-language edition falls back to a verified English book", async () => {
  const db = await testDatabase();
  const previousFetch = globalThis.fetch;
  const previousGroq = process.env.GROQ_API_KEY;
  const previousGoogle = process.env.GOOGLE_BOOKS_API_KEY;
  const requestedLanguages: string[] = [];
  try {
    await reader(db);
    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.GOOGLE_BOOKS_API_KEY = "test-google-key";
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "api.groq.com")
        return Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  books: [
                    {
                      title: "The Night Circus",
                      author: "Erin Morgenstern",
                      reason:
                        "Its immersive atmosphere connects with your love of Piranesi.",
                    },
                  ],
                }),
              },
            },
          ],
        });
      if (url.hostname === "www.googleapis.com") {
        const language = url.searchParams.get("langRestrict") || "";
        requestedLanguages.push(language);
        const items =
          language === "en"
            ? [
                volume(
                  "night-circus",
                  "The Night Circus",
                  "Erin Morgenstern",
                  "9780140328721",
                ),
              ]
            : [];
        return Response.json({ totalItems: items.length, items });
      }
      if (url.hostname === "openlibrary.org") return Response.json({});
      throw new Error(`Unexpected provider ${url.hostname}`);
    };
    const result = await refreshAIRecommendations(db, "ai-reader", "bg");
    assert.equal(result?.status, "ready");
    assert.deepEqual(
      result?.items.map((book) => book.title),
      ["The Night Circus"],
    );
    assert(requestedLanguages.includes("bg"));
    assert(requestedLanguages.includes("en"));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousGroq;
    if (previousGoogle === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = previousGoogle;
    await db.close();
  }
});
