import type { Book } from "../shared/types.ts";
import type { BookMetadata } from "../shared/book-metadata.ts";
import type { Store } from "./store.ts";
import { bookMetadata, enrichGoogleBook } from "./google-books.ts";
import { validIsbn } from "./work-linking.ts";
import { isDerivativeTitle, isNonLeisureCategory } from "./book-quality.ts";

export type CatalogRow = Book & {
  details: string | null;
  onShelf: number | boolean;
};
export type EnrichmentCandidate = {
  id: string;
  title: string;
  onShelf: boolean;
  missing: string[];
  priority: "shelved" | "fiction" | "other";
};

const retryIntervalMs = 30 * 86400000;
const unverifiedRetryMs = 86400000;
const fictionGenres = new Set([
  "Classic",
  "Literary",
  "Fantasy",
  "Fiction",
  "Romance",
  "Mystery",
  "Science fiction",
]);
const collectionTitle = /\b(?:trilogy|duology|series collection)\b/i;

function parsedMetadata(details: string | null): BookMetadata | null {
  if (!details) return null;
  try {
    const value = JSON.parse(details);
    return value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Array.isArray(value.authors) &&
      Array.isArray(value.tags) &&
      Array.isArray(value.identifiers) &&
      typeof value.providerId === "string"
      ? (value as BookMetadata)
      : null;
  } catch {
    return null;
  }
}

export function missingEditionFields(
  book: Book,
  metadata: BookMetadata | null,
): string[] {
  const missing: string[] = [];
  if (
    !Array.isArray(metadata?.identifiers) ||
    !metadata.identifiers.some(
      (item) =>
        typeof item?.type === "string" &&
        item.type.startsWith("ISBN") &&
        typeof item.identifier === "string" &&
        validIsbn(item.identifier),
    )
  )
    missing.push("isbn");
  if (!book.author || book.author === "Unknown author") missing.push("author");
  if (
    !book.description ||
    book.description === "No description supplied for this edition."
  )
    missing.push("description");
  if (!book.cover) missing.push("cover");
  if (!book.pages) missing.push("pages");
  if (!book.year) missing.push("year");
  if (!metadata?.publisher) missing.push("publisher");
  if (!metadata?.language) missing.push("language");
  return missing;
}

/** Planning is pure and makes no provider requests or database changes. */
export function planCatalogEnrichment(
  rows: CatalogRow[],
  limit: number,
  now = Date.now(),
) {
  let deferred = 0;
  let malformedMetadata = 0;
  let shelvedEligible = 0;
  let fictionEligible = 0;
  const eligible: EnrichmentCandidate[] = [];
  for (const row of rows) {
    if (!/^gb_[a-zA-Z0-9_-]{1,70}$/.test(row.id)) continue;
    const metadata = parsedMetadata(row.details);
    if (row.details && !metadata) {
      malformedMetadata++;
      continue;
    }
    const missing = missingEditionFields(row, metadata);
    if (!missing.length) continue;
    if (
      metadata?.enrichmentAttemptAt &&
      now - metadata.enrichmentAttemptAt <
        (metadata.enrichmentStatus === "unverified"
          ? unverifiedRetryMs
          : retryIntervalMs)
    ) {
      deferred++;
      continue;
    }
    const onShelf = Boolean(row.onShelf);
    const priority = onShelf
      ? "shelved"
      : fictionGenres.has(row.genre) &&
          row.author !== "Unknown author" &&
          !isDerivativeTitle(row.title) &&
          !isNonLeisureCategory(metadata) &&
          !collectionTitle.test(row.title)
        ? "fiction"
        : "other";
    if (onShelf) shelvedEligible++;
    if (priority === "fiction") fictionEligible++;
    eligible.push({
      id: row.id,
      title: row.title,
      onShelf,
      missing,
      priority,
    });
  }
  const priorityOrder = { shelved: 0, fiction: 1, other: 2 };
  eligible.sort(
    (a, b) =>
      priorityOrder[a.priority] - priorityOrder[b.priority] ||
      b.missing.length - a.missing.length ||
      a.id.localeCompare(b.id),
  );
  return {
    scanned: rows.length,
    eligible: eligible.length,
    shelvedEligible,
    fictionEligible,
    deferred,
    malformedMetadata,
    selected: eligible.slice(0, limit),
  };
}

export async function loadCatalogEnrichmentRows(db: Store) {
  const rows = await db.all<CatalogRow>(
    `SELECT b.*,m.details,
       CASE WHEN EXISTS (SELECT 1 FROM reading r WHERE r.book_id=b.id)
         OR EXISTS (SELECT 1 FROM shelf_books sb WHERE sb.book_id=b.id)
         THEN 1 ELSE 0 END AS "onShelf"
     FROM books b LEFT JOIN book_metadata m ON m.book_id=b.id
     WHERE b.id LIKE 'gb_%' ORDER BY b.id LIMIT 10001`,
  );
  if (rows.length > 10000)
    throw new Error("Catalogue exceeds the 10,000-volume repair limit.");
  return rows;
}

export async function applyCatalogEnrichment(
  db: Store,
  selected: EnrichmentCandidate[],
  delayMs = 1200,
) {
  const improved: { id: string; fields: string[] }[] = [];
  let saved = 0;
  let notFound = 0;
  let stopped: string | null = null;
  for (const [index, candidate] of selected.entries()) {
    if (index && delayMs)
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    const result = await enrichGoogleBook(db, candidate.id);
    if (result === "saved") {
      saved++;
      const after = await db.get<Book>(
        "SELECT * FROM books WHERE id=?",
        candidate.id,
      );
      const metadata = await bookMetadata(db, candidate.id);
      const stillMissing = new Set(
        after ? missingEditionFields(after, metadata) : candidate.missing,
      );
      improved.push({
        id: candidate.id,
        fields: candidate.missing.filter((field) => !stillMissing.has(field)),
      });
    } else if (result === "not_found") {
      notFound++;
    } else {
      stopped = result;
      break;
    }
  }
  return { saved, notFound, stopped, improved };
}

/** Use the existing deployed book-detail refresh when a Free Render service
 * cannot run one-off jobs. The database is checked after every HTTP response.
 * An unchanged response is only deferred for a day because provider success
 * cannot be inferred from the public page response. */
export async function applyCatalogEnrichmentViaWeb(
  db: Store,
  selected: EnrichmentCandidate[],
  origin: string,
  delayMs = 1200,
) {
  const improved: { id: string; fields: string[] }[] = [];
  let unchanged = 0;
  let stopped: string | null = null;
  for (const [index, candidate] of selected.entries()) {
    if (index && delayMs)
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    let response: Response;
    try {
      response = await fetch(
        `${origin}/api/books/${encodeURIComponent(candidate.id)}`,
        { signal: AbortSignal.timeout(30000) },
      );
    } catch {
      stopped = "web_unavailable";
      break;
    }
    if (!response.ok) {
      await response.body?.cancel();
      stopped = `web_http_${response.status}`;
      break;
    }
    const body = (await response.json().catch(() => null)) as {
      book?: { id?: string };
    } | null;
    if (body?.book?.id !== candidate.id) {
      stopped = "web_response_invalid";
      break;
    }
    const after = await db.get<Book>(
      "SELECT * FROM books WHERE id=?",
      candidate.id,
    );
    const metadata = await bookMetadata(db, candidate.id);
    const stillMissing = new Set(
      after ? missingEditionFields(after, metadata) : candidate.missing,
    );
    const fields = candidate.missing.filter(
      (field) => !stillMissing.has(field),
    );
    if (fields.length) improved.push({ id: candidate.id, fields });
    else unchanged++;
    // The page route has completed its own database write before responding.
    // Lock the same volume before recording progress to avoid lost metadata.
    await db.transaction(async (tx) => {
      if (tx.kind === "postgres")
        await tx.get("SELECT pg_advisory_xact_lock(hashtext(?))", candidate.id);
      const current = await bookMetadata(tx, candidate.id);
      if (current)
        await tx.run(
          "UPDATE book_metadata SET details=? WHERE book_id=?",
          JSON.stringify({
            ...current,
            enrichmentAttemptAt: Date.now(),
            enrichmentStatus: fields.length ? "ok" : "unverified",
          }),
          candidate.id,
        );
    });
  }
  return { refreshed: improved.length, unchanged, stopped, improved };
}
