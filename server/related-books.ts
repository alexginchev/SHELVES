import type { Book } from "../shared/types.ts";
import {
  seriesPosition,
  seriesGuides,
  isGraphicEdition,
} from "../shared/book-identity.ts";
import type { Store } from "./store.ts";
import {
  identityKeys,
  seriesProgress,
  seriesReady,
} from "./recommendation-identity.ts";
import { normalizedText, isDerivativeTitle } from "./book-quality.ts";
import { themes } from "./recommendations.ts";
import { storedWorkId } from "./work-linking.ts";

export async function relatedBooks(db: Store, book: Book, userId?: string) {
  const part = seriesPosition(book);
  const guide = seriesGuides.find((g) => g.key === part?.series);
  const titles = guide ? [...guide.titles, ...guide.bg] : [];
  const [rows, history] = await Promise.all([
    db.all<Book & { details: string | null }>(
      `SELECT b.*,m.details FROM books b LEFT JOIN book_metadata m ON m.book_id=b.id
 WHERE b.id<>? AND (b.genre=? OR lower(b.author)=lower(?) OR b.title IN (${titles.map(() => "?").join(",") || "NULL"}))
 ORDER BY CASE WHEN lower(b.author)=lower(?) THEN 0 ELSE 1 END,CASE WHEN b.cover IS NULL THEN 1 ELSE 0 END,b.id LIMIT 400`,
      book.id,
      book.genre,
      book.author,
      ...titles,
      book.author,
    ),
    userId
      ? db.all<{ title: string; author: string; status: string }>(
          "SELECT b.title,b.author,r.status FROM reading r JOIN books b ON b.id=r.book_id WHERE r.user_id=?",
          userId,
        )
      : [],
  ]);
  const words = themes(book),
    progress = seriesProgress(history);
  const seen = new Set(identityKeys(book)),
    volumes: Record<number, string> = {};
  const similar: Book[] = [],
    byAuthor: Book[] = [];
  const scored = rows
    .map(({ details, ...b }) => ({
      book: { ...b, workId: storedWorkId(details) },
      score:
        [...themes(b)].filter((w) => words.has(w)).length + Number(!!b.cover),
    }))
    .sort((a, b) => b.score - a.score);
  for (const { book: b } of scored) {
    const other = seriesPosition(b);
    if (
      other &&
      part &&
      other.series === part.series &&
      isGraphicEdition(b) === isGraphicEdition(book)
    )
      volumes[other.position] ??= b.id;
    if (isDerivativeTitle(b.title) || !seriesReady(b, progress)) continue;
    const keys = identityKeys(b);
    if (keys.some((k) => seen.has(k))) continue;
    const same = normalizedText(b.author) === normalizedText(book.author);
    if (same && normalizedText(book.author) === "unknown author") continue;
    if (!same && b.genre !== book.genre) continue;
    const target = same ? byAuthor : similar;
    if (target.length >= 4) continue;
    keys.forEach((k) => seen.add(k));
    target.push(b);
  }
  return { similar, byAuthor, volumes };
}
