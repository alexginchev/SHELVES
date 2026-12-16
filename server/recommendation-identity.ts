import type { Book } from "../shared/types.ts";
import type { BookMetadata } from "../shared/book-metadata.ts";
import {
  seriesPosition,
  workIdentity,
  isGraphicEdition,
} from "../shared/book-identity.ts";
import { normalizedText } from "./book-quality.ts";
import { editionKeys } from "./hardcover.ts";
export function isbnIdentities(metadata: BookMetadata | null) {
  return Array.isArray(metadata?.identifiers)
    ? editionKeys({ metadata }).map((isbn) => `isbn:${isbn}`)
    : [];
}

// Fallback keys are for recommendations only. They never merge library records.
export function identityKeys(book: Book) {
  const series = seriesPosition(book);
  const format = isGraphicEdition(book) ? "graphic" : "text";
  return [
    workIdentity(book),
    format +
      "\0" +
      normalizedText(book.title) +
      "\0" +
      normalizedText(book.author),
    ...(series?.position
      ? [format + "\0series:" + series.series + ":" + series.position]
      : []),
  ];
}

export function seriesProgress(
  history: (Pick<Book, "title" | "author"> & { status: string })[],
) {
  const finished = new Map<string, Set<number>>();
  for (const book of history) {
    if (book.status !== "Finished") continue;
    const part = seriesPosition(book);
    if (!part?.position) continue;
    const volumes = finished.get(part.series) ?? new Set<number>();
    volumes.add(part.position);
    finished.set(part.series, volumes);
  }
  const progress = new Map<string, number>();
  for (const [name, volumes] of finished) {
    let through = 0;
    while (volumes.has(through + 1)) through++;
    progress.set(name, through);
  }
  return progress;
}

export function seriesReady(book: Book, completed: Map<string, number>) {
  const part = seriesPosition(book);
  return !part || part.position === (completed.get(part.series) || 0) + 1;
}
