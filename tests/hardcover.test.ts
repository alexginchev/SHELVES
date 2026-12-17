import { test } from "node:test";
import assert from "node:assert/strict";
import { searchCatalog, lookupCatalogISBN } from "../server/catalog-search.ts";
import { bookMetadata } from "../server/google-books.ts";
import {
  aiRecommendations,
  refreshAIRecommendations,
} from "../server/groq-recommendations.ts";
import { testDatabase } from "./database.ts";

const description =
  "A richly imagined novel about the cost of ambition and the lives that change when old friends meet again.";
const work = {
  id: 17,
  title: "The Night Circus",
  slug: "the-night-circus",
  description,
  compilation: false,
  cached_contributors: [
    { author: { name: "Erin Morgenstern" }, contribution: null },
    { author: { name: "Example Translator" }, contribution: "Translator" },
  ],
};
const edition = {
  id: 29,
  title: work.title,
  isbn_10: "0307744434",
  isbn_13: "9780307744432",
  pages: 400,
  image: { url: "https://assets.hardcover.app/edition/29/cover.jpg" },
  language: { code2: "en", code3: "eng" },
  publisher: { name: "Anchor" },
};

test("Hardcover fills catalogue and Groq gaps without duplicating matching Google ISBNs", async (t) => {
  const db = await testDatabase();
  t.after(() => db.close());
  for (const [name, value] of Object.entries({
    HARDCOVER_API_KEY: "fixture-hardcover",
    GOOGLE_BOOKS_API_KEY: "fixture-google",
    GROQ_API_KEY: "fixture-groq",
  })) {
    const old = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (old === undefined) delete process.env[name];
      else process.env[name] = old;
    });
  }
  const previous = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = previous;
  });
  let googleMatch = true;
  let hardcoverCalls = 0;
  let hardcoverDown = false;
  let quickGate: Promise<void> | undefined;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === "api.hardcover.app") {
      hardcoverCalls++;
      assert.equal(
        new Headers(init?.headers).get("authorization"),
        "Bearer fixture-hardcover",
      );
      const { query, variables } = JSON.parse(String(init?.body));
      assert(!query.includes("The Night Circus"));
      if (hardcoverDown) return Response.json({}, { status: 503 });
      if (query.includes("SearchBooks")) {
        if (variables.term === "Quick results" && quickGate) await quickGate;
        if (variables.term === "*")
          assert.equal(variables.filter, "genres:=`Fantasy`");
        return Response.json({
          data: {
            search: {
              results: {
                found: 1,
                hits: [
                  {
                    document: {
                      id: 17,
                      author_names: ["Erin Morgenstern"],
                      genres: ["Fantasy"],
                    },
                  },
                ],
              },
            },
          },
        });
      }
      if (query.includes("EditionByISBN")) {
        assert.deepEqual(variables.isbns, ["9780307744432", "0307744434"]);
        return Response.json({
          data: { editions: [{ ...edition, book: work }] },
        });
      }
      assert.deepEqual(variables.ids, [17]);
      return Response.json({
        data: { books: [{ ...work, editions: [edition] }] },
      });
    }
    if (
      url.hostname === "www.googleapis.com" &&
      url.searchParams.get("q") === "Quick results"
    )
      return Response.json({
        items: [1, 2, 3].map((n) => ({
          id: `quick-${n}`,
          volumeInfo: {
            title: `Quick results ${n}`,
            authors: ["Fixture author"],
            language: "en",
          },
        })),
      });
    if (url.hostname === "www.googleapis.com")
      return Response.json({
        items: googleMatch
          ? [
              {
                id: "fixture-google-edition",
                volumeInfo: {
                  title: work.title,
                  authors: ["Erin Morgenstern"],
                  description,
                  pageCount: 400,
                  language: "en",
                  categories: ["Fantasy"],
                  industryIdentifiers: [
                    { type: "ISBN_10", identifier: "0307744434" },
                  ],
                },
              },
            ]
          : [],
      });
    if (url.hostname === "api.groq.com")
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                books: [
                  {
                    title: work.title,
                    author: "Erin Morgenstern",
                    reason:
                      "Its magical atmosphere may suit your taste in fantasy.",
                  },
                ],
              }),
            },
          },
        ],
      });
    return Response.json({}, { status: 404 });
  };
  googleMatch = false;
  const found = await lookupCatalogISBN(db, "9780307744432");
  assert.equal(found?.id, "hc_29");
  assert.deepEqual((await bookMetadata(db, "hc_29"))?.authors, [
    "Erin Morgenstern",
  ]);
  googleMatch = true;
  const [combined, repeated] = await Promise.all([
    searchCatalog(db, work.title),
    searchCatalog(db, work.title),
  ]);
  assert.deepEqual(
    combined.items.map((b) => b.id),
    ["gb_fixture-google-edition"],
  );
  assert.deepEqual(repeated, combined);
  assert.equal(combined.items[0].cover, edition.image.url);
  assert.equal(
    (
      await db.get<{ cover: string }>(
        "SELECT cover FROM books WHERE id=?",
        combined.items[0].id,
      )
    )?.cover,
    edition.image.url,
  );
  assert.equal(
    hardcoverCalls,
    3,
    "concurrent searches share the two Hardcover requests",
  );
  hardcoverDown = true;
  assert.equal(
    (await searchCatalog(db, "Night Circus")).items[0]?.id,
    "gb_fixture-google-edition",
  );
  hardcoverDown = false;
  googleMatch = false;
  assert.equal(
    (await searchCatalog(db, "subject:Fantasy", "en")).source,
    "Hardcover",
  );
  assert.equal((await searchCatalog(db, work.title, "bg")).items.length, 0);

  await db.run(
    "INSERT INTO users (id,email,username,display_name,password_hash) VALUES (?,?,?,?,?)",
    "hardcover-reader",
    "hardcover@example.test",
    "hc_reader",
    "Reader",
    "unused",
  );
  await db.run(
    "INSERT INTO reading_preferences (user_id,genres,book_ids,ai_enabled) VALUES (?,?,?,?)",
    "hardcover-reader",
    '["Fantasy"]',
    '["seed-piranesi"]',
    1,
  );
  await refreshAIRecommendations(db, "hardcover-reader", "en");
  const picks = await aiRecommendations(db, "hardcover-reader", "en");
  assert(picks);
  assert(
    picks.items.some((book) => book.id === "hc_29"),
    "Groq accepts a verified Hardcover edition when Google has no match",
  );
  let releaseGate: () => void = () => {};
  quickGate = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });
  try {
    const quick = await searchCatalog(db, "Quick results", "", {
      responsive: true,
    });
    assert("refreshing" in quick && quick.refreshing);
    assert.equal(quick.items.length, 3);
  } finally {
    releaseGate();
  }
  const complete = await searchCatalog(db, "Quick results");
  assert.equal(complete.source, "Google Books and Hardcover");
  assert.equal(complete.items.length, 4);
});
