export type BookMetadata = {
  format?: "ebook" | null;
  authors: string[];
  tags: string[];
  publisher: string | null;
  publishedDate: string | null;
  language: string | null;
  identifiers: { type: string; identifier: string }[];
  providerId: string;
  provider?: "hardcover";
  providerSlug?: string;
  compilation?: boolean;
  /** Verified Open Library work key, shared by translations and editions. */
  workId?: string | null;
  workLookupAt?: number;
  /** Last bounded full-volume repair attempt, retained across lightweight searches. */
  enrichmentAttemptAt?: number;
  enrichmentStatus?: "ok" | "not_found" | "unverified";
};
