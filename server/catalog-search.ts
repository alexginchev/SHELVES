import { rankSearch, normalizedText } from "./book-quality.ts";
import {
  bookMetadata,
  getBookByISBN,
  GOOGLE_REFERENCE_FIELDS,
  searchGoogleBooks,
} from "./google-books.ts";
import type { GoogleSearchOptions } from "./google-books.ts";
import {
  editionKeys,
  hardcoverConfigured,
  searchHardcover,
} from "./hardcover.ts";
import { ApiError } from "./services.ts";
import type { Store } from "./store.ts";

export async function searchCatalog(
  db: Store,
  query: string,
  language = "",
  options: GoogleSearchOptions & { responsive?: boolean } = {},
) {
  if (!hardcoverConfigured())
    return searchGoogleBooks(db, query, language, options);
  const googleRequest = searchGoogleBooks(db, query, language, {
    ...options,
    fields: options.fields ?? GOOGLE_REFERENCE_FIELDS,
  });
  const hardcoverRequest = searchHardcover(
    db,
    query,
    language,
    options.startIndex,
  );
  const both = Promise.allSettled([googleRequest, hardcoverRequest] as const);
  if (
    options.responsive &&
    !options.startIndex &&
    !options.fields &&
    !query.includes(":")
  ) {
    // Once we have useful results, allow a short window for the other catalogue.
    // Its in-flight request can still warm the cache for the next search.
    const first = await Promise.race([
      googleRequest.then(
        (page) => ({ kind: "google" as const, page }),
        () => null,
      ),
      hardcoverRequest.then(
        (page) => ({ kind: "hardcover" as const, page }),
        () => null,
      ),
    ]);
    if (
      first &&
      first.page.items.length >= 3 &&
      (first.kind === "hardcover" || !first.page.warning)
    ) {
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        const complete = await Promise.race([
          both,
          new Promise<null>((resolve) => {
            timeout = setTimeout(() => resolve(null), 650);
          }),
        ]);
        if (!complete) {
          if (first.kind === "google")
            return { ...first.page, refreshing: true };
          return {
            items: rankSearch(
              first.page.items.map((item) => item.book),
              query,
            ),
            source: "Hardcover",
            warning: null,
            hasMore: first.page.hasMore,
            refreshing: true,
          };
        }
      } finally {
        clearTimeout(timeout);
      }
    }
  }
  const [google, hardcover] = await both;
  if (hardcover.status === "rejected") {
    if (google.status === "fulfilled") return google.value;
    throw google.reason;
  }
  const googlePage = google.status === "fulfilled" ? google.value : null;
  if (!hardcover.value.items.length && googlePage)
    return {
      ...googlePage,
      hasMore: googlePage.hasMore || hardcover.value.hasMore,
    };
  if (!hardcover.value.items.length && google.status === "rejected")
    throw google.reason;
  const seen = new Set<string>();
  const googleBooks = googlePage?.items || [];
  const hasGoogleResults =
    !!googleBooks.length &&
    (googlePage?.source === "Google Books" ||
      googlePage?.source === "Saved Google Books results");
  for (const book of googleBooks) {
    const metadata = await bookMetadata(db, book.id);
    if (metadata) editionKeys({ metadata }).forEach((key) => seen.add(key));
  }
  const fields = [
    ...query.matchAll(/\b(intitle|inauthor):(?:"([^"]+)"|(\S+))/gi),
  ];
  const extra = hardcover.value.items
    .filter(({ book, metadata }) => {
      if (
        !fields.every(([, field, quoted, word]) => {
          const actual = normalizedText(
            field.toLowerCase() === "intitle" ? book.title : book.author,
          ).split(" ");
          return normalizedText(quoted || word)
            .split(" ")
            .every((part) => actual.includes(part));
        })
      )
        return false;
      const keys = editionKeys({ metadata });
      if (keys.some((key) => seen.has(key))) return false;
      keys.forEach((key) => seen.add(key));
      return true;
    })
    .map((item) => item.book);
  return {
    items: rankSearch([...googleBooks, ...extra], query),
    source: extra.length
      ? hasGoogleResults
        ? "Google Books and Hardcover"
        : "Hardcover"
      : googlePage?.source || "Hardcover",
    warning: extra.length ? null : googlePage?.warning || null,
    hasMore: !!googlePage?.hasMore || hardcover.value.hasMore,
  };
}

export async function lookupCatalogISBN(db: Store, input: string) {
  try {
    const book = await getBookByISBN(db, input);
    if (book || !hardcoverConfigured()) return book;
  } catch (error) {
    if (
      !hardcoverConfigured() ||
      !(error instanceof ApiError) ||
      error.status < 500
    )
      throw error;
    const fallback = await searchHardcover(db, `isbn:${input}`).catch(
      () => null,
    );
    if (!fallback) throw error;
    return fallback.items[0]?.book || null;
  }
  const result = await searchHardcover(db, `isbn:${input}`).catch(() => null);
  if (!result)
    throw new ApiError(503, "Book lookup is temporarily unavailable.");
  return result.items[0]?.book || null;
}
