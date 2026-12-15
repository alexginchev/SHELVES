import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { testDatabase } from "./database.ts";
import {
  monthlyEditions,
  refreshMonthlyEditions,
  startMonthlyEditor,
  type EditorialDraft,
} from "../server/monthly-editions.ts";
import type { Book } from "../shared/types.ts";
import { createApp } from "../server/app.ts";
import {
  publishCuratedIssue,
  type CuratedIssue,
} from "../server/publish-reading-edit.ts";
import decemberIssue from "../server/editorial/2026-12.json" with { type: "json" };

test("the December issue installs all six editions and serves a small homepage preview", async (t) => {
  const db = await testDatabase();
  t.after(() => db.close());
  const issue = decemberIssue as CuratedIssue;
  await publishCuratedIssue(db, issue);
  const all = await monthlyEditions(db, issue.month);
  assert.equal(all.items.length, 6);
  assert(all.items.every((edition) => edition.books.length === 20));
  const ids = new Set(
    all.items.flatMap((edition) => edition.books.map(({ book }) => book.id)),
  );
  assert.equal(ids.size, 120);
  const preview = await monthlyEditions(db, issue.month, { preview: true });
  assert(preview.items.every((edition) => edition.bookCount === 20));
  assert.equal(preview.items.flatMap((edition) => edition.books).length, 18);
  for (const edition of preview.items) {
    const full = all.items.find((item) => item.genre === edition.genre)!;
    assert.deepEqual(
      edition.books.map(({ book }) => book.id),
      full.books.slice(0, 3).map(({ book }) => book.id),
    );
    assert(
      edition.books.every(
        ({ book, reason, sourceUrl }) =>
          book.description === "" && reason === "" && sourceUrl === "",
      ),
    );
    assert.deepEqual(edition.article, []);
    assert.deepEqual(edition.sources, []);
  }
  assert(JSON.stringify(preview).length < JSON.stringify(all).length / 10);
  const romance = await monthlyEditions(db, issue.month, { genre: "romance" });
  assert.deepEqual(
    romance.items.map((item) => item.genre),
    ["romance"],
  );
  const first = romance.items[0].books[0].book;
  await db.run(
    "UPDATE books SET description=? WHERE id=?",
    "Locally enriched description",
    first.id,
  );
  await publishCuratedIssue(db, issue);
  assert.equal(
    (
      await db.get<{ description: string }>(
        "SELECT description FROM books WHERE id=?",
        first.id,
      )
    )?.description,
    "Locally enriched description",
  );
  assert.deepEqual(await monthlyEditions(db, issue.month), all);
});

const month = "2020-01";
function draft(count = 30): EditorialDraft {
  return {
    title: "Fantasy: the January reading edit",
    introduction:
      "A synthetic research fixture for testing monthly publications and citation handling.",
    article: [
      "These original editorial notes belong to an isolated test fixture, not a real trend report.",
    ],
    sources: [
      {
        title: "First test chart",
        url: "https://first.example/chart",
        date: `${month}-01`,
      },
      {
        title: "Second test chart",
        url: "https://second.example/chart",
        date: `${month}-02`,
      },
    ],
    books: Array.from({ length: count }, (_, i) => ({
      title: `Fixture book ${i}`,
      author: "Test Author",
      reason: "Mentioned by this fixture’s monthly book chart.",
      sourceUrl:
        i % 2 ? "https://first.example/chart" : "https://second.example/chart",
    })),
  };
}
function book(title: string): Book {
  return {
    id: title.replaceAll(" ", "-"),
    title,
    author: "Test Author",
    pages: 250,
    description: "Test book",
    genre: "Fantasy",
    cover: null,
    color: "sage",
    year: 2019,
  };
}
const options = { month, genres: ["fantasy"] as "fantasy"[] };

test("monthly publication requires source diversity among the books actually selected", async () => {
  const db = await testDatabase();
  try {
    const report = await refreshMonthlyEditions(db, {
      ...options,
      dependencies: {
        research: async () => ({
          ...draft(),
          books: draft().books.map((p) => ({
            ...p,
            sourceUrl: "https://first.example/chart",
          })),
        }),
        resolve: async (_db, p) => book(p.title),
      },
    });
    assert.equal(report[0].status, "retry-later");
    assert.deepEqual((await monthlyEditions(db, month)).items, []);
  } finally {
    await db.close();
  }
});

test("monthly citations are deduplicated before publication", async () => {
  const db = await testDatabase();
  try {
    const report = await refreshMonthlyEditions(db, {
      ...options,
      dependencies: {
        research: async () => ({
          ...draft(),
          sources: [...draft().sources, draft().sources[0]],
        }),
        resolve: async (_db, p) => book(p.title),
      },
    });
    assert.equal(report[0].status, "published");
    const sources = (await monthlyEditions(db, month)).items[0].sources;
    assert.equal(sources.length, 2);
    assert.equal(new Set(sources.map((s) => s.url)).size, sources.length);
  } finally {
    await db.close();
  }
});

test("a monthly job that loses its lease cannot publish over its successor", async () => {
  const db = await testDatabase();
  let stolen = false;
  const successorLease = Date.now() + 60 * 60 * 1000;
  try {
    const report = await refreshMonthlyEditions(db, {
      ...options,
      dependencies: {
        research: async () => draft(),
        resolve: async (_db, p) => {
          if (!stolen) {
            stolen = true;
            await db.run(
              "UPDATE monthly_editorial_jobs SET lease_until=? WHERE month=? AND genre=?",
              successorLease,
              month,
              "fantasy",
            );
          }
          return book(p.title);
        },
      },
    });
    assert.equal(report[0].status, "lease-lost");
    assert.deepEqual((await monthlyEditions(db, month)).items, []);
    assert.equal(
      Number(
        (
          await db.get<{ lease_until: number }>(
            "SELECT lease_until FROM monthly_editorial_jobs WHERE month=? AND genre=?",
            month,
            "fantasy",
          )
        )?.lease_until,
      ),
      successorLease,
    );
  } finally {
    await db.close();
  }
});

test("monthly editions never publish a partial 30-book selection", async () => {
  const db = await testDatabase();
  try {
    const report = await refreshMonthlyEditions(db, {
      ...options,
      count: 30,
      dependencies: {
        research: async () => draft(),
        resolve: async (_db, p) =>
          p.title.endsWith("29") ? null : book(p.title),
      },
    });
    assert.equal(report[0].status, "retry-later");
    assert.deepEqual((await monthlyEditions(db, month)).items, []);
  } finally {
    await db.close();
  }
});

test("an expired monthly lease cannot publish even if no successor has started", async () => {
  const db = await testDatabase();
  let expired = false;
  try {
    const report = await refreshMonthlyEditions(db, {
      ...options,
      dependencies: {
        research: async () => draft(),
        resolve: async (_db, p) => {
          if (!expired) {
            expired = true;
            await db.run(
              "UPDATE monthly_editorial_jobs SET lease_until=? WHERE month=? AND genre=?",
              Date.now() - 1,
              month,
              "fantasy",
            );
          }
          return book(p.title);
        },
      },
    });
    assert.equal(report[0].status, "lease-lost");
    assert.deepEqual((await monthlyEditions(db, month)).items, []);
  } finally {
    await db.close();
  }
});

test("Groq rate limits back off without calling Google or publishing an empty edition", async () => {
  const db = await testDatabase();
  const previousFetch = globalThis.fetch;
  const previousGroq = process.env.GROQ_API_KEY,
    previousGoogle = process.env.GOOGLE_BOOKS_API_KEY;
  let requests = 0;
  try {
    process.env.GROQ_API_KEY = "fixture-groq";
    process.env.GOOGLE_BOOKS_API_KEY = "fixture-google";
    globalThis.fetch = async (input) => {
      requests++;
      assert.equal(new URL(String(input)).hostname, "api.groq.com");
      return Response.json({ error: "Provider rate limit" }, { status: 429 });
    };
    assert.equal(
      (await refreshMonthlyEditions(db, options))[0].status,
      "retry-later",
    );
    assert.equal(
      (await refreshMonthlyEditions(db, options))[0].status,
      "waiting",
    );
    assert.equal(requests, 1);
    assert.deepEqual((await monthlyEditions(db, month)).items, []);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousGroq;
    if (previousGoogle === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = previousGoogle;
    await db.close();
  }
});

for (const [label, date, url] of [
  ["impossible calendar dates", "2020-01-99", "https://first.example/chart"],
  ["future source dates", "2099-01-01", "https://first.example/chart"],
  ["unencrypted source links", "2020-01-01", "http://first.example/chart"],
  [
    "credentials embedded in source links",
    "2020-01-01",
    "https://user:password@first.example/chart",
  ],
])
  test(`monthly research rejects ${label} before any Google verification`, async () => {
    const db = await testDatabase();
    let verifications = 0;
    try {
      const report = await refreshMonthlyEditions(db, {
        ...options,
        dependencies: {
          research: async () => ({
            ...draft(),
            sources: [
              { ...draft().sources[0], date, url },
              { ...draft().sources[1], date },
            ],
          }),
          resolve: async (_db, p) => {
            verifications++;
            return book(p.title);
          },
        },
      });
      assert.equal(report[0].status, "retry-later");
      assert.equal(verifications, 0);
      assert.deepEqual((await monthlyEditions(db, month)).items, []);
    } finally {
      await db.close();
    }
  });

test("the monthly scheduler stays idle without its explicit opt-in and both keys", async () => {
  const db = await testDatabase();
  const previous = {
    enabled: process.env.MONTHLY_EDITIONS_ENABLED,
    groq: process.env.GROQ_API_KEY,
    google: process.env.GOOGLE_BOOKS_API_KEY,
  };
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw Error("No network expected");
  };
  try {
    for (const [enabled, groq, google] of [
      ["false", "key", "key"],
      ["true", "", "key"],
      ["true", "key", ""],
    ]) {
      process.env.MONTHLY_EDITIONS_ENABLED = enabled;
      process.env.GROQ_API_KEY = groq;
      process.env.GOOGLE_BOOKS_API_KEY = google;
      await startMonthlyEditor(db)();
    }
    assert.equal(calls, 0);
    assert.deepEqual((await monthlyEditions(db)).items, []);
  } finally {
    for (const [name, value] of [
      ["MONTHLY_EDITIONS_ENABLED", previous.enabled],
      ["GROQ_API_KEY", previous.groq],
      ["GOOGLE_BOOKS_API_KEY", previous.google],
    ]) {
      if (value === undefined) delete process.env[name!];
      else process.env[name!] = value;
    }
    globalThis.fetch = previousFetch;
    await db.close();
  }
});

test("monthly provider flow requires browser search, then verifies each title with Google", async () => {
  const db = await testDatabase();
  const previousFetch = globalThis.fetch;
  const previousGroq = process.env.GROQ_API_KEY,
    previousGoogle = process.env.GOOGLE_BOOKS_API_KEY;
  let groqCalls = 0,
    googleCalls = 0;
  try {
    process.env.GROQ_API_KEY = "fixture-groq";
    process.env.GOOGLE_BOOKS_API_KEY = "fixture-google";
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input));
      if (url.hostname === "api.groq.com") {
        const request = JSON.parse(String(init?.body));
        groqCalls++;
        if (groqCalls === 1) {
          assert.deepEqual(request.tools, [{ type: "browser_search" }]);
          assert.equal(request.tool_choice, "required");
          assert.equal(request.response_format, undefined);
          return Response.json({
            choices: [
              {
                message: {
                  content:
                    "Fixture search notes: https://first.example/chart and https://second.example/chart",
                },
              },
            ],
          });
        }
        assert.deepEqual(request.response_format, { type: "json_object" });
        return Response.json({
          choices: [{ message: { content: JSON.stringify(draft()) } }],
        });
      }
      assert.equal(url.hostname, "www.googleapis.com");
      assert(url.searchParams.get("fields")?.includes("language"));
      googleCalls++;
      const title = /intitle:"([^"]+)"/.exec(
        url.searchParams.get("q") || "",
      )?.[1];
      assert(title);
      return Response.json({
        items: [
          {
            id: `edition-${googleCalls}`,
            volumeInfo: {
              title,
              authors: ["Test Author"],
              language: "en",
              pageCount: 320,
              categories: ["Fiction / Fantasy"],
              publisher: "Fixture Press",
              description:
                "A complete imaginative novel with a distinctive narrative voice, layered characters and an absorbing setting. This synthetic description tests catalogue verification.",
              imageLinks: {
                thumbnail: `https://books.google.com/books/content?id=edition-${googleCalls}`,
              },
            },
          },
        ],
      });
    };
    const report = await refreshMonthlyEditions(db, options);
    assert.equal(report[0].status, "published");
    assert.equal(groqCalls, 2);
    assert.equal(googleCalls, 20);
    assert.equal((await monthlyEditions(db, month)).items[0].books.length, 20);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousGroq;
    if (previousGoogle === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = previousGoogle;
    await db.close();
  }
});

test("monthly editions publish 20/30 verified books once and serve without provider calls", async () => {
  const db = await testDatabase();
  let researchCalls = 0;
  const dependencies = {
    research: async () => {
      researchCalls++;
      return draft();
    },
    resolve: async (_db: unknown, p: { title: string }) => book(p.title),
  };
  try {
    assert.deepEqual((await monthlyEditions(db, month)).items, []);
    assert.equal(
      (
        await refreshMonthlyEditions(db, {
          ...options,
          count: 30,
          dependencies,
        })
      )[0].status,
      "published",
    );
    const stored = await monthlyEditions(db, month);
    assert.equal(stored.items[0].books.length, 30);
    assert.equal(stored.items[0].sources.length, 2);
    assert.equal(
      (await refreshMonthlyEditions(db, { ...options, dependencies }))[0]
        .status,
      "already-published",
    );
    assert.equal(researchCalls, 1);
    const server = createApp(db).listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address === "object");
    try {
      const response = await fetch(
        `http://127.0.0.1:${address.port}/api/monthly-editions?month=${month}`,
      );
      assert.equal(response.status, 200);
      const payload = (await response.json()) as typeof stored;
      assert.equal(payload.items[0].books.length, 30);
      assert.equal(researchCalls, 1);
      assert.equal(
        (
          await fetch(
            `http://127.0.0.1:${address.port}/api/monthly-editions?month=invalid`,
          )
        ).status,
        400,
      );
    } finally {
      await new Promise<void>((done) => server.close(() => done()));
    }
  } finally {
    await db.close();
  }
});

test("thin, duplicate or unverified research retains the earlier month and backs off", async () => {
  const db = await testDatabase();
  try {
    const dependencies = {
      research: async () => draft(),
      resolve: async (_db: unknown, p: { title: string }) => book(p.title),
    };
    await refreshMonthlyEditions(db, { ...options, dependencies });
    let attempts = 0;
    const incomplete = {
      research: async () => {
        attempts++;
        return {
          ...draft(),
          sources: draft().sources.map((s) => ({ ...s, date: "2020-02-01" })),
        };
      },
      resolve: async () => book("Only one repeated title"),
    };
    const next = { ...options, month: "2020-02", dependencies: incomplete };
    assert.equal(
      (await refreshMonthlyEditions(db, next))[0].status,
      "retry-later",
    );
    assert.equal((await monthlyEditions(db, "2020-02")).items[0].month, month);
    assert.equal((await refreshMonthlyEditions(db, next))[0].status, "waiting");
    assert.equal(attempts, 1);
    for (const [id, mutate] of [
      [
        "mystery",
        () => ({
          ...draft(),
          sources: draft().sources.map((s) => ({ ...s, date: "2019-12-01" })),
        }),
      ],
      [
        "romance",
        () => ({
          ...draft(),
          sources: [
            draft().sources[0],
            { ...draft().sources[1], url: "https://first.example/other" },
          ],
        }),
      ],
      [
        "nonfiction",
        () => ({
          ...draft(),
          books: draft().books.map((p) => ({
            ...p,
            sourceUrl: "https://uncited.example/",
          })),
        }),
      ],
    ] as const) {
      const report = await refreshMonthlyEditions(db, {
        month,
        genres: [id],
        dependencies: { ...dependencies, research: async () => mutate() },
      });
      assert.equal(report[0].status, "retry-later");
    }
    assert.equal((await monthlyEditions(db, month)).items.length, 1);
  } finally {
    await db.close();
  }
});

test("durable monthly lease prevents concurrent paid research", async () => {
  const db = await testDatabase();
  let release!: () => void, entered!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const started = new Promise<void>((r) => {
    entered = r;
  });
  let calls = 0;
  const dependencies = {
    research: async () => {
      calls++;
      entered();
      await gate;
      return draft();
    },
    resolve: async (_db: unknown, p: { title: string }) => book(p.title),
  };
  try {
    const first = refreshMonthlyEditions(db, { ...options, dependencies });
    await started;
    const second = await refreshMonthlyEditions(db, {
      ...options,
      dependencies,
    });
    assert.equal(second[0].status, "waiting");
    release();
    assert.equal((await first)[0].status, "published");
    assert.equal(calls, 1);
  } finally {
    release();
    await db.close();
  }
});
