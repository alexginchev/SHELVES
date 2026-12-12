import { leisureNovel } from "./book-quality.ts";
import { bookMetadata } from "./google-books.ts";
import { searchCatalog } from "./catalog-search.ts";
import { linkBookWorks } from "./work-linking.ts";
import { workIdentity } from "../shared/book-identity.ts";
import type { Store } from "./store.ts";
import type { Book } from "../shared/types.ts";

// Ordinary search stays lightweight. Discovery needs these extra facts to
// avoid presenting guides, reference works, or poorly described editions.
export const DISCOVERY_FIELDS =
  "items(id,volumeInfo(title,authors,description,imageLinks/thumbnail,categories,pageCount,publisher,publishedDate,language,industryIdentifiers))";

const subjects: Record<string, string> = {
  Fantasy: "Fantasy",
  Romance: "Romance",
  Mystery: "Mystery",
  "Science fiction": "Science Fiction",
  Classic: "Fiction",
  Literary: "Fiction",
  Fiction: "Fiction",
};

export async function discoverNovels(
  db: Store,
  genre: string,
  startIndex: number,
  language = "en",
) {
  const subject = subjects[genre] || "Fiction";
  const result = await searchCatalog(db, `subject:${subject}`, language, {
    startIndex,
    fields: DISCOVERY_FIELDS,
  });
  const linked = await linkBookWorks(db, result.items);
  const seen = new Set<string>();
  const items: Book[] = [];
  for (const book of linked) {
    const metadata = await bookMetadata(db, book.id);
    const work = workIdentity(book);
    if (!leisureNovel(book, metadata, true) || seen.has(work)) continue;
    seen.add(work);
    items.push(book);
  }
  return {
    items,
    hasMore: result.hasMore,
    source: result.source,
    warning: result.warning,
  };
}
