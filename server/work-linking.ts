import type { BookMetadata } from "../shared/book-metadata.ts";
import type { Book } from "../shared/types.ts";
import type { Store } from "./store.ts";

const workPattern = /^OL\d+W$/;
const retryAfter = 30 * 86400000;

export function validIsbn(value: string) {
  const isbn = value.replace(/[\s-]/g, "").toUpperCase();
  if (!/^(?:\d{9}[\dX]|\d{13})$/.test(isbn)) return null;
  const sum = [...isbn].reduce(
    (total, digit, index) =>
      total +
      (digit === "X" ? 10 : Number(digit)) *
        (isbn.length === 10 ? 10 - index : index % 2 ? 3 : 1),
    0,
  );
  return sum % (isbn.length === 10 ? 11 : 10) === 0 ? isbn : null;
}

type Lookup = { details?: { works?: { key?: string }[] } };

/** A bounded, best-effort lookup. ISBN evidence is required; title-only matches
 * never merge two books. Provider errors leave the existing catalogue intact.
 */
export async function linkBookWorks(
  db: Store,
  books: Book[],
  timeoutMs = 4500,
): Promise<Book[]> {
  if (!books.length) return books;
  const ids = [...new Set(books.map((book) => book.id))];
  const rows = await db.all<{ book_id: string; details: string }>(
    `SELECT book_id,details FROM book_metadata WHERE book_id IN (${ids.map(() => "?").join(",")})`,
    ...ids,
  );
  const metadata = new Map<string, BookMetadata>();
  for (const row of rows) {
    try {
      metadata.set(row.book_id, JSON.parse(row.details));
    } catch {
      // Malformed historical metadata cannot establish work equivalence.
    }
  }
  const pending = ids.filter((id) => {
    const entry = metadata.get(id);
    return (
      entry &&
      !workPattern.test(entry.workId || "") &&
      (!entry.workLookupAt || Date.now() - entry.workLookupAt > retryAfter) &&
      Array.isArray(entry.identifiers) &&
      entry.identifiers.some(
        (identifier) =>
          identifier.type.startsWith("ISBN") &&
          validIsbn(identifier.identifier),
      )
    );
  });
  // One request can resolve several editions without adding a provider call
  // for every search result. Bound the call to ten ISBNs and a short timeout.
  const isbnByBook = new Map<string, string>();
  for (const id of pending.slice(0, 10)) {
    const isbn = metadata
      .get(id)!
      .identifiers.find(
        (identifier) =>
          identifier.type.startsWith("ISBN") &&
          validIsbn(identifier.identifier),
      );
    if (isbn) isbnByBook.set(id, validIsbn(isbn.identifier)!);
  }
  if (isbnByBook.size) {
    try {
      const url = new URL("https://openlibrary.org/api/books");
      url.searchParams.set(
        "bibkeys",
        [...new Set(isbnByBook.values())]
          .map((isbn) => `ISBN:${isbn}`)
          .join(","),
      );
      url.searchParams.set("jscmd", "details");
      url.searchParams.set("format", "json");
      const response = await fetch(url, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: { Accept: "application/json", "User-Agent": "Shelves/0.2" },
      });
      if (response.ok) {
        const result = (await response.json()) as Record<string, Lookup>;
        const now = Date.now();
        for (const [id, isbn] of isbnByBook) {
          const entry = metadata.get(id)!;
          const works = result[`ISBN:${isbn}`]?.details?.works;
          const key = works?.length === 1 ? works[0]?.key : undefined;
          const workId = key?.match(/^\/works\/(OL\d+W)$/)?.[1] || null;
          const updated = { ...entry, workId, workLookupAt: now };
          await db.run(
            "UPDATE book_metadata SET details=? WHERE book_id=?",
            JSON.stringify(updated),
            id,
          );
          metadata.set(id, updated);
        }
      }
    } catch {
      // Timeouts and rate limits do not block books, reading, or discovery.
    }
  }
  return books.map((book) => ({
    ...book,
    workId: metadata.get(book.id)?.workId || book.workId || null,
  }));
}

export function storedWorkId(details: string | null | undefined) {
  if (!details) return null;
  try {
    const workId = (JSON.parse(details) as BookMetadata).workId;
    return workPattern.test(workId || "") ? workId! : null;
  } catch {
    return null;
  }
}
