import type { Book } from "../shared/types.ts";
import { openRuntimeDatabase } from "./runtime-db.ts";
import { linkBookWorks, validIsbn } from "./work-linking.ts";
import type { BookMetadata } from "../shared/book-metadata.ts";

const requested = Number(process.argv[2] || 100);
if (!Number.isInteger(requested) || requested < 1 || requested > 1000)
  throw new Error("Pass a work lookup limit from 1 to 1000.");

const db = await openRuntimeDatabase();
try {
  const rows = await db.all<Book & { details: string }>(
    `SELECT b.*,m.details FROM books b JOIN book_metadata m ON m.book_id=b.id
     WHERE m.details LIKE '%"identifiers"%' ORDER BY b.id`,
  );
  const pending: Book[] = [];
  for (const { details, ...book } of rows) {
    try {
      const metadata = JSON.parse(details) as BookMetadata;
      if (
        !metadata.workId &&
        (!metadata.workLookupAt ||
          Date.now() - metadata.workLookupAt > 30 * 86400000) &&
        Array.isArray(metadata.identifiers) &&
        metadata.identifiers.some(
          (item) => item.type.startsWith("ISBN") && validIsbn(item.identifier),
        )
      )
        pending.push(book);
    } catch {
      // Ignore historical rows without usable metadata.
    }
  }
  const books = pending.slice(0, requested);
  let linked = 0;
  for (let offset = 0; offset < books.length; offset += 10) {
    const before = books.slice(offset, offset + 10);
    const after = await linkBookWorks(db, before, 10000);
    linked += after.filter((book) => !!book.workId).length;
    if (offset + 10 < books.length)
      await new Promise((resolve) => setTimeout(resolve, 500));
  }
  console.log(
    `Checked ${books.length} of ${pending.length} pending catalogue editions; linked ${linked} to verified works.`,
  );
} finally {
  await db.close();
}
