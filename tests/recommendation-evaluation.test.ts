import { test } from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "../server/db.ts";
import { recommendations } from "../server/recommendations.ts";
import { sqliteStore, type Store } from "../server/store.ts";
import { workIdentity, seriesPosition } from "../shared/book-identity.ts";
import type { Book, Recommendation } from "../shared/types.ts";

// Synthetic reading tastes are intentionally independent of real accounts.
// The labels below are editorial judgments, not inferred from the algorithm.
type FixtureBook = Book & { language: string; workId?: string };
type Scenario = {
  name: string;
  language: string;
  favorite: FixtureBook;
  candidates: FixtureBook[];
  relevantWorks: string[];
  excludedWorks: string[];
};

const cover = "https://books.google.com/books/content?id=fixture";
function book(
  id: string,
  title: string,
  author: string,
  genre: string,
  description: string,
  options: { language?: string; workId?: string } = {},
): FixtureBook {
  return {
    id,
    title,
    author,
    genre,
    description,
    pages: 300,
    cover,
    color: "sage",
    year: 2024,
    language: options.language || "en",
    workId: options.workId,
  };
}

const scenarios: Scenario[] = [
  {
    name: "fantasy reader who likes archives and coastal mysteries",
    language: "en",
    favorite: book(
      "fixture-archive",
      "The House of Tides",
      "Mara Vale",
      "Fantasy",
      "An archivist reaches a coastal house and discovers family letters, hidden rooms and a mystery left by the sea.",
      { workId: "OL10001W" },
    ),
    candidates: [
      book(
        "fixture-salt",
        "The Salt Archive",
        "Iris Gray",
        "Fantasy",
        "A coastal archivist searches a house of hidden letters and uncovers family secrets buried beneath the shoreline.",
        { workId: "OL10002W" },
      ),
      book(
        "fixture-salt-alt",
        "The Salt Archive",
        "Iris Gray",
        "Fantasy",
        "A coastal archivist searches a house of hidden letters and uncovers family secrets buried beneath the shoreline.",
        { workId: "OL10002W" },
      ),
      book(
        "fixture-dragon",
        "The Dragon Throne",
        "Owen Finch",
        "Fantasy",
        "A warrior travels across a kingdom to challenge a dragon ruler and defend the people of a distant city.",
      ),
      book(
        "fixture-third",
        "Tidebound Book 3",
        "Iris Gray",
        "Fantasy",
        "The coastal archivist returns to the house of hidden letters for a third adventure with her family.",
      ),
      book(
        "fixture-guide",
        "The House of Tides Study Guide",
        "Cora Stone",
        "Fantasy",
        "A detailed guide to the characters, themes and study questions for a popular fantasy novel.",
      ),
      book(
        "fixture-favorite-alt",
        "The House of Tides",
        "Mara Vale",
        "Fantasy",
        "An archivist reaches a coastal house and discovers family letters, hidden rooms and a mystery left by the sea.",
        { workId: "OL10001W" },
      ),
    ],
    relevantWorks: ["openlibrary:OL10002W"],
    excludedWorks: ["openlibrary:OL10001W"],
  },
  {
    name: "Bulgarian reader with a preferred language and a finished work",
    language: "bg",
    favorite: book(
      "fixture-garden-en",
      "The Night Garden",
      "Elena Marsh",
      "Literary",
      "A family returns to a mountain garden and finds the letters that preserve generations of memory and loss.",
      { workId: "OL20001W" },
    ),
    candidates: [
      book(
        "fixture-garden-bg",
        "Нощната градина",
        "Елена Марш",
        "Literary",
        "Едно семейство се завръща в планинска градина и открива писма, които пазят спомени от поколения.",
        { language: "bg", workId: "OL20001W" },
      ),
      book(
        "fixture-river-bg",
        "Писма край реката",
        "Мира Стоянова",
        "Literary",
        "Семейство се завръща при реката и открива скрити писма за миналото, спомените и изгубената любов.",
        { language: "bg", workId: "OL20002W" },
      ),
      book(
        "fixture-river-en",
        "Letters by the River",
        "Mira Stoyanova",
        "Literary",
        "A family returns to the river and discovers hidden letters about the past, memory and lost love.",
        { workId: "OL20002W" },
      ),
    ],
    relevantWorks: ["openlibrary:OL20002W"],
    excludedWorks: ["openlibrary:OL20001W"],
  },
];

async function insertBook(db: Store, item: FixtureBook) {
  await db.run(
    "INSERT INTO books VALUES (?,?,?,?,?,?,?,?,?)",
    item.id,
    item.title,
    item.author,
    item.genre,
    item.pages,
    item.description,
    item.cover,
    item.color,
    item.year,
  );
  await db.run(
    "INSERT INTO book_metadata VALUES (?,?)",
    item.id,
    JSON.stringify({
      language: item.language,
      workId: item.workId,
      authors: [item.author],
      tags: [item.genre],
      identifiers: [],
      publisher: "Fixture Press",
    }),
  );
}

function evaluate(
  scenario: Scenario,
  picks: Recommendation[],
  previous: Recommendation[],
) {
  const top = picks.slice(0, 5);
  const keys = top.map(workIdentity);
  const relevant = new Set(scenario.relevantWorks);
  const excluded = new Set(scenario.excludedWorks);
  const candidateLanguage = new Map(
    scenario.candidates.map((item) => [item.id, item.language]),
  );
  const previousKeys = new Set(previous.slice(0, 5).map(workIdentity));
  const relevantCount = top.filter((item) =>
    relevant.has(workIdentity(item)),
  ).length;
  return {
    shownAt5: top.length,
    precisionAt5: relevantCount / 5,
    relevantShareOfShown: top.length ? relevantCount / top.length : 0,
    duplicateWorks: keys.length - new Set(keys).size,
    alreadyReadWorks: keys.filter((key) => excluded.has(key)).length,
    wrongLanguage: top.filter(
      (item) => candidateLanguage.get(item.id) !== scenario.language,
    ).length,
    laterVolumes: top.filter(
      (item) => (seriesPosition(item)?.position || 0) > 1,
    ).length,
    newWorksNextDay:
      top.length === 5 && previous.length >= 5
        ? keys.filter((key) => !previousKeys.has(key)).length
        : null,
  };
}

for (const scenario of scenarios) {
  test(`recommendation evaluation: ${scenario.name}`, async () => {
    const db = sqliteStore(openDatabase(":memory:"));
    const originalNow = Date.now;
    try {
      // Remove starter titles so a fixed fixture measures this taste, not seed order.
      await db.run("DELETE FROM books");
      await db.run(
        "INSERT INTO users (id,email,username,display_name,password_hash) VALUES (?,?,?,?,?)",
        "evaluation-reader",
        "evaluation@example.test",
        "evaluation_reader",
        "Evaluation Reader",
        "unused",
      );
      await insertBook(db, scenario.favorite);
      for (const candidate of scenario.candidates)
        await insertBook(db, candidate);
      await db.run(
        "INSERT INTO reading_preferences (user_id,genres,book_ids) VALUES (?,?,?)",
        "evaluation-reader",
        JSON.stringify([scenario.favorite.genre]),
        JSON.stringify([scenario.favorite.id]),
      );
      await db.run(
        "INSERT INTO reading (user_id,book_id,status,page,rating,review) VALUES (?,?,?,?,?,?)",
        "evaluation-reader",
        scenario.favorite.id,
        "Finished",
        scenario.favorite.pages,
        5,
        "",
      );
      Date.now = () => Date.UTC(2026, 11, 1);
      const first = await recommendations(
        db,
        "evaluation-reader",
        scenario.language,
      );
      Date.now = () => Date.UTC(2026, 11, 2);
      const next = await recommendations(
        db,
        "evaluation-reader",
        scenario.language,
      );
      const metrics = evaluate(scenario, first, next);
      assert.equal(metrics.duplicateWorks, 0, JSON.stringify(metrics));
      assert.equal(metrics.alreadyReadWorks, 0, JSON.stringify(metrics));
      assert.equal(metrics.wrongLanguage, 0, JSON.stringify(metrics));
      assert.equal(metrics.laterVolumes, 0, JSON.stringify(metrics));
      assert(
        first
          .slice(0, 3)
          .some((item) => scenario.relevantWorks.includes(workIdentity(item))),
        `Expected a relevant work near the top: ${JSON.stringify(first.map((item) => item.title))}`,
      );
      console.info(
        JSON.stringify({
          scenario: scenario.name,
          first: first.slice(0, 5).map((item) => item.title),
          metrics,
        }),
      );
    } finally {
      Date.now = originalNow;
      await db.close();
    }
  });
}
