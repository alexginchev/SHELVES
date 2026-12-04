import { normalizedText } from "./book-quality.ts";
import { isGraphicEdition, seriesPosition } from "../shared/book-identity.ts";

export type WorkReviewBook = {
  id: string;
  title: string;
  author: string;
  genre?: string;
  workId: string | null;
};
type ReviewGroup = { bookIds: string[]; titles: string[]; authors: string[] };
export type WorkReview = {
  scanned: number;
  conflictingWorkIds: (ReviewGroup & { workIds: string[] })[];
  missingWorkLinks: (ReviewGroup & { suggestedWorkId: string })[];
  sharedWorkDifferentCredits: (ReviewGroup & { workId: string })[];
  mixedFormatWorkIds: (ReviewGroup & { workId: string })[];
  seriesGaps: {
    series: string;
    positions: number[];
    missingEarlierPositions: number[];
    bookIds: string[];
  }[];
};

const unique = (values: string[]) => [...new Set(values)].sort();
const describe = (books: WorkReviewBook[]): ReviewGroup => ({
  bookIds: unique(books.map((book) => book.id)),
  titles: unique(books.map((book) => book.title)),
  authors: unique(books.map((book) => book.author)),
});

/** Review candidates only. Exact names never establish a work link by themselves. */
export function reviewWorkIdentities(books: WorkReviewBook[]): WorkReview {
  const byCredit = new Map<string, WorkReviewBook[]>();
  const byWork = new Map<string, WorkReviewBook[]>();
  const bySeries = new Map<string, { position: number; id: string }[]>();
  for (const book of books) {
    const credit = `${normalizedText(book.title)}\0${normalizedText(book.author)}`;
    byCredit.set(credit, [...(byCredit.get(credit) || []), book]);
    if (book.workId) {
      byWork.set(book.workId, [...(byWork.get(book.workId) || []), book]);
    }
    const position = seriesPosition(book);
    if (position && position.position > 0) {
      bySeries.set(position.series, [
        ...(bySeries.get(position.series) || []),
        { position: position.position, id: book.id },
      ]);
    }
  }
  const conflictingWorkIds: WorkReview["conflictingWorkIds"] = [];
  const missingWorkLinks: WorkReview["missingWorkLinks"] = [];
  for (const group of byCredit.values()) {
    const workIds = unique(group.flatMap((book) => book.workId || []));
    if (workIds.length > 1)
      conflictingWorkIds.push({ ...describe(group), workIds });
    if (workIds.length === 1 && group.some((book) => !book.workId))
      missingWorkLinks.push({
        ...describe(group),
        suggestedWorkId: workIds[0],
      });
  }
  const sharedWorkDifferentCredits: WorkReview["sharedWorkDifferentCredits"] =
    [];
  const mixedFormatWorkIds: WorkReview["mixedFormatWorkIds"] = [];
  for (const [workId, group] of byWork) {
    // Translations and alternate author spellings are expected. They are
    // flagged for review, never treated as proof that the provider is wrong.
    const credits = new Set(
      group.map(
        (book) =>
          `${normalizedText(book.title)}\0${normalizedText(book.author)}`,
      ),
    );
    if (credits.size > 1)
      sharedWorkDifferentCredits.push({ ...describe(group), workId });
    if (new Set(group.map(isGraphicEdition)).size > 1)
      mixedFormatWorkIds.push({ ...describe(group), workId });
  }
  const seriesGaps: WorkReview["seriesGaps"] = [];
  for (const [series, entries] of bySeries) {
    const positions = [...new Set(entries.map((entry) => entry.position))].sort(
      (a, b) => a - b,
    );
    const missingEarlierPositions = Array.from(
      { length: positions.at(-1) || 0 },
      (_, index) => index + 1,
    ).filter((position) => !positions.includes(position));
    if (missingEarlierPositions.length)
      seriesGaps.push({
        series,
        positions,
        missingEarlierPositions,
        bookIds: unique(entries.map((entry) => entry.id)),
      });
  }
  const sortByFirstId = <T extends { bookIds: string[] }>(rows: T[]) =>
    rows.sort((a, b) => a.bookIds[0].localeCompare(b.bookIds[0]));
  return {
    scanned: books.length,
    conflictingWorkIds: sortByFirstId(conflictingWorkIds),
    missingWorkLinks: sortByFirstId(missingWorkLinks),
    sharedWorkDifferentCredits: sortByFirstId(sharedWorkDifferentCredits),
    mixedFormatWorkIds: sortByFirstId(mixedFormatWorkIds),
    seriesGaps: seriesGaps.sort((a, b) => a.series.localeCompare(b.series)),
  };
}
