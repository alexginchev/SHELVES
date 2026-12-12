import { z } from "zod";
import { normalizeGoogleVolume, saveVolume } from "./google-books.ts";
import { validIsbn } from "./work-linking.ts";
import type { Store } from "./store.ts";

type Imported = NonNullable<ReturnType<typeof normalizeGoogleVolume>>;
const pageSize = 10;
const editionFields = `
  id title isbn_10 isbn_13 pages release_date
  audio_seconds image { url } publisher { name } language { code2 code3 }
`;
const workFields = `id title slug description compilation cached_contributors`;
const optionalText = z.string().nullish();
const workSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().trim().min(1),
  slug: optionalText,
  description: optionalText,
  compilation: z.boolean().optional(),
  cached_contributors: z.unknown(),
});
const editionSchema = z.object({
  id: z.number().int().positive(),
  title: optionalText,
  isbn_10: optionalText,
  isbn_13: optionalText,
  pages: z.number().int().min(1).max(50000).nullish(),
  release_date: optionalText,
  audio_seconds: z.number().nullish(),
  image: z.object({ url: optionalText }).nullish(),
  publisher: z.object({ name: optionalText }).nullish(),
  language: z.object({ code2: optionalText, code3: optionalText }).nullish(),
});
const hitSchema = z.object({
  id: z.coerce.number().int().positive(),
  author_names: z.array(z.string()).optional(),
  genres: z.array(z.string()).optional(),
});
type Hit = z.infer<typeof hitSchema>;

export const hardcoverConfigured = () =>
  !!process.env.HARDCOVER_API_KEY?.trim();
const requestTimes: number[] = [];
let retryAt = 0;
async function graphql(query: string, variables: object, signal: AbortSignal) {
  const token = process.env.HARDCOVER_API_KEY?.trim();
  const now = Date.now();
  while (requestTimes.length && requestTimes[0] <= now - 60_000)
    requestTimes.shift();
  if (!token || now < retryAt || requestTimes.length >= 50)
    throw new Error("Hardcover is temporarily unavailable.");
  requestTimes.push(now);
  const response = await fetch("https://api.hardcover.app/v1/graphql", {
    method: "POST",
    redirect: "error",
    signal,
    headers: {
      Authorization: `Bearer ${token.replace(/^Bearer\s+/i, "")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) {
    if (response.status === 429) {
      const value = response.headers.get("retry-after");
      const seconds = Number(value);
      const delay =
        value && Number.isFinite(seconds)
          ? seconds * 1000
          : Date.parse(value || "") - Date.now();
      retryAt = Date.now() + Math.max(60_000, Math.min(600_000, delay || 0));
    }
    await response.body?.cancel();
    throw new Error("Hardcover request failed.");
  }
  const result = (await response.json()) as {
    data?: unknown;
    errors?: unknown[];
  };
  if (result.errors?.length || !result.data)
    throw new Error("Hardcover returned an incomplete response.");
  return result.data;
}

function coverUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.origin === "https://assets.hardcover.app" &&
      !url.username &&
      !url.password
    ) {
      url.search = "";
      url.hash = "";
      return url.href;
    }
  } catch {
    /* Missing or invalid cover. */
  }
  return null;
}

function importedEdition(
  workValue: unknown,
  editionValue: unknown,
  hit?: Hit,
): Imported | null {
  const work = workSchema.safeParse(workValue);
  const edition = editionSchema.safeParse(editionValue);
  if (!work.success || !edition.success || edition.data.audio_seconds)
    return null;
  const w = work.data,
    e = edition.data;
  const contributors = z
    .array(
      z.object({
        author: z.object({ name: z.string() }).nullish(),
        contribution: z.string().nullish(),
      }),
    )
    .safeParse(w.cached_contributors);
  const credited = contributors.success
    ? contributors.data
        .filter((c) => !c.contribution || /^author$/i.test(c.contribution))
        .flatMap((c) => c.author?.name?.trim() || [])
    : [];
  const authors = credited.length ? credited : hit?.author_names || [];
  if (!authors.length) return null;
  const identifiers = [e.isbn_10, e.isbn_13].flatMap((value) => {
    const isbn = value && validIsbn(value);
    return isbn ? [{ type: `ISBN_${isbn.length}`, identifier: isbn }] : [];
  });
  const normalized = normalizeGoogleVolume({
    id: String(e.id),
    volumeInfo: {
      title: e.title?.trim() || w.title,
      authors,
      categories: hit?.genres,
      description: w.description || undefined,
      pageCount: e.pages || undefined,
      publishedDate: e.release_date || undefined,
      publisher: e.publisher?.name || undefined,
      language: e.language?.code2 || e.language?.code3 || undefined,
      industryIdentifiers: identifiers,
    },
  });
  if (!normalized) return null;
  normalized.book.id = `hc_${e.id}`;
  normalized.book.cover = coverUrl(e.image?.url);
  normalized.metadata.provider = "hardcover";
  normalized.metadata.providerSlug = w.slug || undefined;
  normalized.metadata.compilation = w.compilation;
  return normalized;
}

function isbnForms(isbn: string) {
  const stem =
    isbn.length === 10 ? `978${isbn.slice(0, 9)}` : isbn.slice(0, 12);
  const forms = [isbn];
  if (isbn.length === 10) {
    const sum = [...stem].reduce(
      (n, d, i) => n + Number(d) * (i % 2 ? 3 : 1),
      0,
    );
    forms.push(stem + ((10 - (sum % 10)) % 10));
  } else if (isbn.startsWith("978")) {
    const base = isbn.slice(3, 12);
    const sum = [...base].reduce((n, d, i) => n + Number(d) * (10 - i), 0);
    const check = (11 - (sum % 11)) % 11;
    forms.push(base + (check === 10 ? "X" : check));
  }
  return forms;
}

export function editionKeys(item: {
  metadata: Pick<Imported["metadata"], "identifiers">;
}) {
  return item.metadata.identifiers.flatMap(({ type, identifier }) => {
    const isbn = /^ISBN_(10|13)$/.test(type) && validIsbn(identifier);
    return isbn
      ? [isbnForms(isbn).find((value) => value.length === 13) || isbn]
      : [];
  });
}

async function fetchPage(query: string, language: string, startIndex: number) {
  const signal = AbortSignal.timeout(4500);
  const isbnQuery = /^isbn:(.+)$/i.exec(query);
  if (isbnQuery) {
    const isbn = validIsbn(isbnQuery[1]);
    if (!isbn || startIndex) return { items: [], hasMore: false };
    const data = await graphql(
      `query EditionByISBN($isbns:[String!]!) {
      editions(limit: 5, where: {_or: [{isbn_10: {_in: $isbns}}, {isbn_13: {_in: $isbns}}]}) {
        ${editionFields} book { ${workFields} }
      }
    }`,
      { isbns: isbnForms(isbn) },
      signal,
    );
    const { editions } = z
      .object({
        editions: z.array(z.object({ book: z.unknown() }).passthrough()),
      })
      .parse(data);
    return {
      items: editions.flatMap((e) => {
        const item = importedEdition(e.book, e);
        return item &&
          (!language || item.metadata.language === language) &&
          editionKeys(item).some((key) => isbnForms(isbn).includes(key))
          ? [item]
          : [];
      }),
      hasMore: false,
    };
  }
  const subject = /^subject:/i.test(query);
  const term = query
    .replace(/\b(?:intitle|inauthor|subject):/gi, "")
    .replace(/"/g, "")
    .trim();
  if (!term) return { items: [], hasMore: false };
  // Typesense exposes genres as a filter, not a text search field.
  const genreFilter =
    subject && /^[\p{L}\p{N} -]+$/u.test(term) ? `genres:=\`${term}\`` : null;
  const search = await graphql(
    `
      query SearchBooks($term: String!, $page: Int!, $filter: String) {
        search(
          query: $term
          query_type: "Book"
          per_page: 10
          page: $page
          filter_by: $filter
        ) {
          results
        }
      }
    `,
    {
      term: genreFilter ? "*" : term,
      page: Math.floor(startIndex / pageSize) + 1,
      filter: genreFilter,
    },
    signal,
  );
  const {
    search: { results },
  } = z
    .object({
      search: z.object({
        results: z.object({
          found: z.number().optional(),
          hits: z.array(z.object({ document: z.unknown() })),
        }),
      }),
    })
    .parse(search);
  const hits = results.hits.slice(0, pageSize).flatMap(({ document }) => {
    const hit = hitSchema.safeParse(document);
    return hit.success ? [hit.data] : [];
  });
  const hasMore =
    results.found === undefined
      ? results.hits.length === pageSize
      : startIndex + pageSize < results.found;
  if (!hits.length) return { items: [], hasMore };
  const data = await graphql(
    `query BookEditions($ids:[Int!]!, $filter: editions_bool_exp!) {
    books(where: {id: {_in: $ids}}) {
      ${workFields}
      editions(where: $filter, limit: 5, order_by: [{users_count: desc_nulls_last}, {id: asc}]) { ${editionFields} }
    }
  }`,
    {
      ids: hits.map((hit) => hit.id),
      filter: language
        ? {
            language: {
              _or: [{ code2: { _eq: language } }, { code3: { _eq: language } }],
            },
          }
        : {},
    },
    signal,
  );
  const { books } = z
    .object({
      books: z.array(
        z
          .object({ id: z.number(), editions: z.array(z.unknown()) })
          .passthrough(),
      ),
    })
    .parse(data);
  const byId = new Map(books.map((book) => [book.id, book]));
  const items = hits.flatMap((hit) => {
    const work = byId.get(hit.id);
    if (!work) return [];
    const choices = work.editions.flatMap((edition) => {
      const item = importedEdition(work, edition, hit);
      return item && (!language || item.metadata.language === language)
        ? [item]
        : [];
    });
    const quality = (item: Imported) =>
      Number(!!item.book.cover) * 4 +
      Number(!!item.book.pages) * 2 +
      Number(editionKeys(item).length > 0);
    return choices.sort((a, b) => quality(b) - quality(a)).slice(0, 1);
  });
  return { items, hasMore };
}

const pending = new WeakMap<Store, Map<string, ReturnType<typeof loadPage>>>();
export function searchHardcover(
  db: Store,
  query: string,
  language = "",
  startIndex = 0,
) {
  const cacheKey = JSON.stringify([
    "hardcover-v1",
    query.trim().replace(/\s+/g, " "),
    language,
    startIndex,
  ]);
  let requests = pending.get(db);
  if (!requests) pending.set(db, (requests = new Map()));
  const outstanding = requests.get(cacheKey);
  if (outstanding) return outstanding;
  const request = loadPage(db, cacheKey, query, language, startIndex).finally(
    () => requests.delete(cacheKey),
  );
  requests.set(cacheKey, request);
  return request;
}

async function loadPage(
  db: Store,
  key: string,
  query: string,
  language: string,
  startIndex: number,
) {
  const cached = await db.get<{ items: string; fetched_at: number | string }>(
    "SELECT items,fetched_at FROM book_search_cache WHERE query=?",
    key,
  );
  const page = cached
    ? (JSON.parse(cached.items) as { items: Imported[]; hasMore: boolean })
    : null;
  if (page && Date.now() - Number(cached!.fetched_at) < 86400000) return page;
  let fresh;
  try {
    fresh = await fetchPage(query, language, startIndex);
  } catch (error) {
    if (page && Date.now() - Number(cached!.fetched_at) < 7 * 86400000)
      return page;
    throw error;
  }
  return db.transaction(async (tx) => {
    // Acquire edition locks in the same order across overlapping search pages.
    const saved = new Map<string, Imported>();
    for (const item of [...fresh.items].sort((a, b) =>
      a.book.id.localeCompare(b.book.id),
    )) {
      saved.set(item.book.id, await saveVolume(tx, item));
    }
    const result = {
      ...fresh,
      items: fresh.items.map((item) => saved.get(item.book.id)!),
    };
    await tx.run(
      "INSERT INTO book_search_cache VALUES (?,?,?) ON CONFLICT(query) DO UPDATE SET items=excluded.items,fetched_at=excluded.fetched_at",
      key,
      JSON.stringify(result),
      Date.now(),
    );
    return result;
  });
}
