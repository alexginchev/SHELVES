import { z } from "zod";
import type { Store, Value } from "./store.ts";
import { editorialDraftSchema } from "./monthly-editions.ts";
import {
  editorialGenres,
  type MonthlyEdition,
} from "../shared/monthly-editions.ts";
import type { Book } from "../shared/types.ts";
import type { BookMetadata } from "../shared/book-metadata.ts";

export type CuratedIssue = {
  month: string;
  editions: Omit<MonthlyEdition, "publishedAt">[];
  metadata: Record<string, BookMetadata>;
};

/** Install the reviewed issue once. Every book can be opened or saved immediately. */
export async function publishCuratedIssue(db: Store, issue: CuratedIssue) {
  const { month, editions, metadata } = issue;
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    editions.length !== editorialGenres.length ||
    editorialGenres.some(
      (genre) => !editions.some((edition) => edition.genre === genre.id),
    )
  ) {
    throw new Error("The Reading Edit issue must contain all six genres.");
  }
  const books = new Map<string, Book>();
  const today = new Date().toISOString().slice(0, 10);
  for (const edition of editions) {
    editorialDraftSchema.parse({
      ...edition,
      books: edition.books.map(({ book, reason, sourceUrl }) => ({
        title: book.title,
        author: book.author,
        reason,
        sourceUrl,
      })),
    });
    const sources = new Set(edition.sources.map((source) => source.url));
    if (
      edition.month !== month ||
      ![20, 30].includes(edition.books.length) ||
      new Set(edition.books.map((item) => item.book.id)).size !==
        edition.books.length ||
      edition.sources.some(
        (source) => !source.date.startsWith(month + "-") || source.date > today,
      ) ||
      new Set(
        edition.books.map((item) =>
          new URL(item.sourceUrl).hostname.replace(/^www\./, ""),
        ),
      ).size < 2
    ) {
      throw new Error(`Invalid Reading Edit: ${edition.genre}.`);
    }
    for (const { book, sourceUrl } of edition.books) {
      if (
        !sources.has(sourceUrl) ||
        !/^hc_\d+$/.test(book.id) ||
        !book.cover ||
        new URL(book.cover).origin !== "https://assets.hardcover.app" ||
        !book.pages ||
        metadata[book.id]?.provider !== "hardcover" ||
        metadata[book.id]?.language !== "en" ||
        !metadata[book.id]?.authors.length
      ) {
        throw new Error(
          `The Reading Edit is missing verified metadata for ${book.id}.`,
        );
      }
      books.set(book.id, book);
    }
  }

  const existing = z.coerce
    .number()
    .parse(
      (
        await db.get<{ n: number }>(
          "SELECT COUNT(*) AS n FROM monthly_editions WHERE month=?",
          month,
        )
      )?.n,
    );
  if (existing >= editions.length) return;

  await db.transaction(async (tx) => {
    if (tx.kind === "postgres")
      await tx.get(
        "SELECT pg_advisory_xact_lock(hashtext(?))",
        `reading-edit:${month}`,
      );
    // Keep reader-owned references and any richer metadata already in the catalogue.
    const ordered = [...books.values()].sort((a, b) =>
      a.id.localeCompare(b.id),
    );
    for (let start = 0; start < ordered.length; start += 40) {
      const batch = ordered.slice(start, start + 40);
      const insert = async (target: string, rows: Value[][]) => {
        const values = rows
          .map((row) => `(${row.map(() => "?").join(",")})`)
          .join(",");
        await tx.run(
          `INSERT INTO ${target} VALUES ${values} ON CONFLICT DO NOTHING`,
          ...rows.flat(),
        );
      };
      await insert(
        "books (id,title,author,genre,pages,description,cover,color,year)",
        batch.map((book) => [
          book.id,
          book.title,
          book.author,
          book.genre,
          book.pages,
          book.description,
          book.cover,
          book.color,
          book.year,
        ]),
      );
      await insert(
        "book_metadata (book_id,details)",
        batch.map((book) => [book.id, JSON.stringify(metadata[book.id])]),
      );
      await insert(
        "book_authors (book_id,name)",
        batch.flatMap((book) =>
          metadata[book.id].authors.map((name) => [book.id, name]),
        ),
      );
    }
    const publishedAt = Date.now();
    for (const edition of editions) {
      await tx.run(
        "INSERT INTO monthly_editions (month,genre,payload,published_at) VALUES (?,?,?,?) ON CONFLICT DO NOTHING",
        month,
        edition.genre,
        JSON.stringify({ ...edition, publishedAt }),
        publishedAt,
      );
    }
  });
}
