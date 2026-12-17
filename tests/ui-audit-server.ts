// Populated, isolated visual fixture. Never opens a production database.
import express from "express";
import { resolve } from "node:path";
import { openDatabase } from "../server/db.ts";
import { sqliteStore } from "../server/store.ts";
import { hashPassword } from "../server/auth.ts";
import { createApp } from "../server/app.ts";
import type { Book } from "../shared/types.ts";
const db = sqliteStore(openDatabase(":memory:"));
process.env.SHELVES_ADMIN_IDS = "ui-owner";
const password = await hashPassword("visual-audit-password");
for (const [id, name] of [
  ["ui-owner", "ReaderWithAVeryLongUnbrokenNameToExerciseEveryContainerAtOnce"],
  ["ui-reader", "Alexandra Reader and the extraordinarily long reading name"],
])
  await db.run(
    "INSERT INTO users(id,email,username,display_name,password_hash,bio) VALUES(?,?,?,?,?,?)",
    id,
    `${id}@example.test`,
    id.replace("-", "_"),
    name,
    password,
    "Reading across languages and editions. A long biography that should wrap naturally on phones and stay readable in both themes.",
  );
await db.run(
  "INSERT INTO books(id,title,author,genre,pages,description,color,year) VALUES(?,?,?,?,?,?,?,?)",
  "ui-long-book",
  "AnExtraordinarilyLongUnbrokenBookTitleThatMustNeverEscapeItsContainer",
  "AnAuthorWithAVeryLongUnbrokenNameAndMoreWords",
  "Fiction",
  400,
  "A fixture for testing narrow layouts and long edition metadata.",
  "sage",
  2025,
);
for (let i = 0; i < 12; i++) {
  const cover =
    i % 3 === 0
      ? null
      : "data:image/svg+xml;base64," +
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="270"><rect width="180" height="270" fill="#526b63"/><text x="12" y="40" fill="white" font-size="16">A visual fixture</text></svg>',
        ).toString("base64");
  await db.run(
    "INSERT INTO books(id,title,author,genre,pages,description,cover,color,year) VALUES(?,?,?,?,?,?,?,?,?)",
    "zz-ui-" + i,
    "Stories Beyond the Coast " + (i + 1),
    "Visual Fixture Author",
    "Fiction",
    260,
    "A novel fixture for visual catalogue checks.",
    cover,
    "sage",
    2025,
  );
}
const books = await db.all<Book>("SELECT * FROM books ORDER BY id LIMIT 12");
for (const [i, book] of books.entries()) {
  await db.run(
    "INSERT INTO reading(user_id,book_id,status,page,rating,review) VALUES(?,?,?,?,?,?)",
    "ui-owner",
    book.id,
    ["Currently reading", "Want to read", "Finished", "Did not finish"][i % 4],
    i * 5,
    i % 6,
    "A private reading note about character, place, and the pleasure of returning to a book.",
  );
}
await db.run(
  "INSERT INTO shelves VALUES(?,?,?)",
  "ui-shelf",
  "ui-owner",
  "BooksWithAnUnusuallyLongUnbrokenShelfNameToCheckWrapping",
);
for (const book of books.slice(0, 5))
  await db.run("INSERT INTO shelf_books VALUES(?,?)", "ui-shelf", book.id);
await db.run(
  "INSERT INTO reading_preferences(user_id,genres,book_ids) VALUES(?,?,?)",
  "ui-owner",
  '["Fantasy","Classic"]',
  JSON.stringify(books.slice(0, 3).map((b) => b.id)),
);
await db.run(
  "INSERT INTO lists(id,user_id,title,description,visibility) VALUES(?,?,?,?,?)",
  "ui-list",
  "ui-owner",
  "ACollectionWithAVeryLongUnbrokenTitleThatNeedsToWrap",
  "Stories about extraordinary places, with a longer description to check the list header on small screens.",
  "public",
);
for (const [i, b] of books.slice(0, 6).entries())
  await db.run("INSERT INTO list_books VALUES(?,?,?)", "ui-list", b.id, i);
for (const [id, kind, owner, body, rating] of [
  [
    "ui-post",
    "thought",
    "ui-reader",
    "A reading note with a link-like string: https://example.test/averylongunbrokenpaththatmustwrapwithoutmovingthepageorcoveringcontrols",
    0,
  ],
  [
    "ui-review",
    "review",
    "ui-reader",
    "A public review of this book, including a long title and a reader name to test the shared review card.",
    4,
  ],
] as const)
  await db.run(
    "INSERT INTO posts(id,user_id,book_id,body,kind,rating) VALUES(?,?,?,?,?,?)",
    id,
    owner,
    books[0].id,
    body,
    kind,
    rating,
  );
await db.run(
  "INSERT INTO comments(id,user_id,post_id,body) VALUES(?,?,?,?)",
  "ui-comment",
  "ui-owner",
  "ui-post",
  "A reply with a long uninterrupted word: AntidisestablishmentarianismRepeatedToCheckTheConversationWidth",
);
await db.run("INSERT INTO follows VALUES(?,?)", "ui-owner", "ui-reader");
await db.run(
  "INSERT INTO notifications(id,recipient_id,actor_id,kind,post_id,event_key) VALUES(?,?,?,?,?,?)",
  "ui-notice",
  "ui-owner",
  "ui-reader",
  "comment",
  "ui-post",
  "ui-event",
);
await db.run(
  "INSERT INTO reports(id,reporter_id,target_kind,target_id,reason,details,created_at) VALUES(?,?,?,?,?,?,?)",
  "ui-report",
  "ui-owner",
  "post",
  "ui-post",
  "spam",
  "Disposable report fixture for visual checks only.",
  new Date().toISOString(),
);
const month = new Date().toISOString().slice(0, 7);
const edition = {
  month,
  genre: "fantasy",
  title: "Fantasy: stories finding their readers",
  introduction:
    "An editorial fixture for checking spacing, jackets and source links across screen sizes.",
  article: [
    "This test edition exercises the layout using existing catalogue books. It makes no claim about current trends.",
  ],
  publishedAt: Date.now(),
  sources: [
    {
      title: "Editorial fixture source",
      url: "https://example.test/reading",
      date: `${month}-01`,
    },
  ],
  books: books.map((book) => ({
    book,
    reason: "A fixture selection for checking the monthly reading list.",
    sourceUrl: "https://example.test/reading",
  })),
};
await db.run(
  "INSERT INTO monthly_editions VALUES(?,?,?,?)",
  month,
  "fantasy",
  JSON.stringify(edition),
  Date.now(),
);
await db.run("INSERT INTO admin_owner VALUES(1,?)", "ui-owner");
if (process.env.ADMIN_MAIL_FIXTURE === "true") {
  process.env.RESEND_API_KEY = "fixture-only";
  process.env.AUTH_EMAIL_FROM = "Shelves <help@example.test>";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url, options) => {
    if (String(url) === "https://api.resend.com/emails")
      return new Response(JSON.stringify({ id: "fixture-message" }), {
        status: 200,
      });
    return originalFetch(url, options);
  }) as typeof fetch;
  await db.run(
    "INSERT INTO support_requests(id,name,email,topic,message,app_version,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
    "SH-0123456789ABCDEF",
    "A reader",
    "reader@example.test",
    "bug",
    "My saved book shows the wrong cover. Please help me update it.",
    "0.3.2",
    new Date().toISOString(),
    new Date().toISOString(),
  );
}
const app = createApp(db);
app.use(express.static(resolve("dist")));
const server = app.listen(
  process.env.AUDIT_LANGUAGE === "bg" ? 3127 : 3116,
  "127.0.0.1",
  () => console.log("UI audit fixture ready"),
);
process.on("SIGTERM", () =>
  server.close(async () => {
    await db.close();
    process.exit(0);
  }),
);
