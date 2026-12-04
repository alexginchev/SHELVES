import { test } from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "../server/db.ts";
import { sqliteStore } from "../server/store.ts";
import {
  applyCatalogEnrichment,
  applyCatalogEnrichmentViaWeb,
  loadCatalogEnrichmentRows,
  planCatalogEnrichment,
  type CatalogRow,
} from "../server/catalog-enrichment.ts";
import { bookMetadata } from "../server/google-books.ts";

const base = {
  title: "The Lantern House",
  author: "Unknown author",
  genre: "Uncategorized",
  pages: null,
  description: "No description supplied for this edition.",
  cover: null,
  color: "sage",
  year: null,
};
const metadata = {
  authors: [],
  tags: [],
  publisher: null,
  publishedDate: null,
  language: null,
  identifiers: [],
  providerId: "volume-one",
};

test("dry-run prioritizes shelved volumes and defers recently checked editions", () => {
  const now = Date.now();
  const rows: CatalogRow[] = [
    {
      ...base,
      id: "gb_unshelved",
      details: JSON.stringify(metadata),
      onShelf: 0,
    },
    {
      ...base,
      id: "gb_novel",
      author: "Mira Vale",
      genre: "Fantasy",
      details: JSON.stringify(metadata),
      onShelf: 0,
    },
    {
      ...base,
      id: "gb_bundle",
      title: "The Lantern House Two Books Set",
      author: "Mira Vale",
      genre: "Fantasy",
      details: JSON.stringify(metadata),
      onShelf: 0,
    },
    {
      ...base,
      id: "gb_criticism",
      author: "Mira Vale",
      genre: "Literary",
      details: JSON.stringify({ ...metadata, tags: ["Literary Criticism"] }),
      onShelf: 0,
    },
    {
      ...base,
      id: "gb_shelved",
      details: JSON.stringify({ ...metadata, publisher: "A Press" }),
      onShelf: 1,
    },
    {
      ...base,
      id: "gb_recent",
      details: JSON.stringify({ ...metadata, enrichmentAttemptAt: now }),
      onShelf: 1,
    },
    { ...base, id: "gb_bad", details: "{broken", onShelf: 1 },
    { ...base, id: "gb_incomplete_json", details: "{}", onShelf: 1 },
  ];
  const plan = planCatalogEnrichment(rows, 2, now);
  assert.equal(plan.scanned, 8);
  assert.equal(plan.eligible, 5);
  assert.equal(plan.shelvedEligible, 1);
  assert.equal(plan.fictionEligible, 1);
  assert.equal(plan.deferred, 1);
  assert.equal(plan.malformedMetadata, 2);
  assert.deepEqual(
    plan.selected.map((item) => item.id),
    ["gb_shelved", "gb_novel"],
  );
  assert.ok(plan.selected[0].missing.includes("isbn"));
});

test("full-volume enrichment preserves work identity and resumes without revisiting the edition", async () => {
  const db = sqliteStore(openDatabase(":memory:"));
  const oldFetch = globalThis.fetch;
  const oldKey = process.env.GOOGLE_BOOKS_API_KEY;
  try {
    await db.run(
      "INSERT INTO books VALUES (?,?,?,?,?,?,?,?,?)",
      "gb_volume-one",
      base.title,
      base.author,
      base.genre,
      base.pages,
      base.description,
      base.cover,
      base.color,
      base.year,
    );
    await db.run(
      "INSERT INTO book_metadata VALUES (?,?)",
      "gb_volume-one",
      JSON.stringify({ ...metadata, workId: "OL123W" }),
    );
    process.env.GOOGLE_BOOKS_API_KEY = "test-key";
    let requests = 0;
    globalThis.fetch = async () => {
      requests++;
      return Response.json({
        id: "volume-one",
        volumeInfo: {
          title: base.title,
          authors: ["Mira Vale"],
          description: "A novel about a house beside the sea.",
          pageCount: 312,
          publisher: "Harbor Press",
          publishedDate: "2024-06-01",
          language: "en",
          categories: ["Fiction"],
          industryIdentifiers: [
            { type: "ISBN_13", identifier: "9780061120084" },
          ],
          imageLinks: {
            thumbnail: "https://books.google.com/books/content?id=volume-one",
          },
        },
      });
    };
    const before = planCatalogEnrichment(
      await loadCatalogEnrichmentRows(db),
      10,
    );
    const result = await applyCatalogEnrichment(db, before.selected, 0);
    assert.equal(requests, 1);
    assert.equal(result.stopped, null);
    assert.equal(result.saved, 1);
    assert.deepEqual(result.improved[0].fields.sort(), [
      "author",
      "cover",
      "description",
      "isbn",
      "language",
      "pages",
      "publisher",
      "year",
    ]);
    const updated = await bookMetadata(db, "gb_volume-one");
    assert.equal(updated?.workId, "OL123W");
    assert.equal(updated?.enrichmentStatus, "ok");
    assert.ok(updated?.enrichmentAttemptAt);
    assert.equal(
      planCatalogEnrichment(await loadCatalogEnrichmentRows(db), 10).selected
        .length,
      0,
    );
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = oldKey;
    await db.close();
  }
});

test("rate limiting stops a batch without marking the volume complete", async () => {
  const db = sqliteStore(openDatabase(":memory:"));
  const oldFetch = globalThis.fetch;
  const oldKey = process.env.GOOGLE_BOOKS_API_KEY;
  try {
    await db.run(
      "INSERT INTO books VALUES (?,?,?,?,?,?,?,?,?)",
      "gb_volume-one",
      base.title,
      base.author,
      base.genre,
      base.pages,
      base.description,
      base.cover,
      base.color,
      base.year,
    );
    await db.run(
      "INSERT INTO book_metadata VALUES (?,?)",
      "gb_volume-one",
      JSON.stringify(metadata),
    );
    process.env.GOOGLE_BOOKS_API_KEY = "test-key";
    globalThis.fetch = async () => new Response(null, { status: 429 });
    const plan = planCatalogEnrichment(await loadCatalogEnrichmentRows(db), 10);
    const result = await applyCatalogEnrichment(db, plan.selected, 0);
    assert.equal(result.stopped, "rate_limited");
    assert.equal(result.saved, 0);
    assert.equal(
      (await bookMetadata(db, "gb_volume-one"))?.enrichmentAttemptAt,
      undefined,
    );
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = oldKey;
    await db.close();
  }
});

test("web fallback records confirmed improvements and defers unchanged volumes briefly", async () => {
  const db = sqliteStore(openDatabase(":memory:"));
  const oldFetch = globalThis.fetch;
  try {
    for (const id of ["gb_improved", "gb_unchanged"]) {
      await db.run(
        "INSERT INTO books VALUES (?,?,?,?,?,?,?,?,?)",
        id,
        base.title,
        base.author,
        base.genre,
        base.pages,
        base.description,
        base.cover,
        base.color,
        base.year,
      );
      await db.run(
        "INSERT INTO book_metadata VALUES (?,?)",
        id,
        JSON.stringify(metadata),
      );
    }
    globalThis.fetch = async (input) => {
      const id = new URL(String(input)).pathname.split("/").at(-1)!;
      if (id === "gb_improved")
        await db.run("UPDATE books SET pages=? WHERE id=?", 240, id);
      return Response.json({ book: { id } });
    };
    const plan = planCatalogEnrichment(await loadCatalogEnrichmentRows(db), 2);
    const result = await applyCatalogEnrichmentViaWeb(
      db,
      plan.selected,
      "https://shelves.example.com",
      0,
    );
    assert.equal(result.refreshed, 1);
    assert.equal(result.unchanged, 1);
    assert.equal(result.stopped, null);
    assert.deepEqual(result.improved[0], {
      id: "gb_improved",
      fields: ["pages"],
    });
    assert.equal(
      (await bookMetadata(db, "gb_unchanged"))?.enrichmentStatus,
      "unverified",
    );
    assert.equal(
      planCatalogEnrichment(await loadCatalogEnrichmentRows(db), 2).selected
        .length,
      0,
    );
    assert.equal(
      planCatalogEnrichment(
        await loadCatalogEnrichmentRows(db),
        2,
        Date.now() + 86400001,
      ).selected.some((item) => item.id === "gb_unchanged"),
      true,
    );
  } finally {
    globalThis.fetch = oldFetch;
    await db.close();
  }
});
