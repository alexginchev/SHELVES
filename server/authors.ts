import type { Express } from "express";
import { z } from "zod";

export type AuthorProfile = {
  name: string;
  bio: string | null;
  birthDate: string | null;
  topWork: string | null;
  workCount: number | null;
  photoUrl: string | null;
  sourceUrl: string;
};

const cache = new Map<
  string,
  { until: number; profile: AuthorProfile | null }
>();
const pending = new Map<string, Promise<AuthorProfile | null>>();
let nextOpenLibraryRequest = 0;
let scheduling = Promise.resolve();
const normalize = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
const shortText = (value: unknown, limit: number) =>
  typeof value === "string"
    ? value
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, limit)
    : null;

// Open Library asks unidentified clients to stay under one request per second.
async function openLibraryJson(url: URL): Promise<unknown> {
  const slot = scheduling.then(async () => {
    const delay = Math.max(0, nextOpenLibraryRequest - Date.now());
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    nextOpenLibraryRequest = Date.now() + 1100;
  });
  scheduling = slot.catch(() => {});
  await slot;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(4500),
    headers: {
      Accept: "application/json",
      "User-Agent": "Shelves/0.2 (author profiles)",
    },
  });
  if (!response.ok) throw new Error("Author provider unavailable");
  return response.json();
}

async function fetchAuthorProfile(name: string): Promise<AuthorProfile | null> {
  const search = new URL("https://openlibrary.org/search/authors.json");
  search.searchParams.set("q", name);
  search.searchParams.set("limit", "20");
  const result = (await openLibraryJson(search)) as {
    docs?: {
      key?: unknown;
      name?: unknown;
      top_work?: unknown;
      work_count?: unknown;
    }[];
  };
  const exact = (result.docs || []).filter(
    (doc) =>
      typeof doc.name === "string" &&
      normalize(doc.name) === normalize(name) &&
      typeof doc.key === "string" &&
      /^OL\d+A$/.test(doc.key),
  );
  // A name alone cannot identify which person is intended when it has collisions.
  if (exact.length !== 1) return null;
  const match = exact[0];
  const key = match.key as string;
  const detail = (await openLibraryJson(
    new URL(`https://openlibrary.org/authors/${key}.json`),
  )) as {
    bio?: string | { value?: string };
    birth_date?: unknown;
    photos?: unknown[];
  };
  const rawBio =
    typeof detail.bio === "string" ? detail.bio : detail.bio?.value;
  const photoId = detail.photos?.find(
    (id) => Number.isInteger(id) && Number(id) > 0,
  );
  return {
    name: match.name as string,
    bio: shortText(rawBio, 1200),
    birthDate: shortText(detail.birth_date, 100),
    topWork: shortText(match.top_work, 200),
    workCount:
      typeof match.work_count === "number" && Number.isInteger(match.work_count)
        ? match.work_count
        : null,
    photoUrl: photoId
      ? `https://covers.openlibrary.org/a/id/${photoId}-M.jpg`
      : null,
    sourceUrl: `https://openlibrary.org/authors/${key}`,
  };
}

export function authorRoutes(app: Express) {
  app.get("/api/authors/profile", async (req, res) => {
    const name = z.string().trim().min(2).max(120).parse(req.query.name);
    const key = normalize(name);
    const saved = cache.get(key);
    if (saved && saved.until > Date.now())
      return res.json({ profile: saved.profile });
    let request = pending.get(key);
    if (!request) {
      request = fetchAuthorProfile(name)
        .then((profile) => {
          cache.set(key, {
            profile,
            until: Date.now() + (profile ? 86400000 : 3600000),
          });
          if (cache.size > 200) cache.delete(cache.keys().next().value!);
          return profile;
        })
        .finally(() => pending.delete(key));
      pending.set(key, request);
    }
    try {
      res.json({ profile: await request });
    } catch {
      // The local catalogue remains usable when author reference data is unavailable.
      res.json({ profile: null });
    }
  });
}
