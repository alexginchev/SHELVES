import { z } from "zod";
import type { Store } from "./store.ts";
export const languageSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?:[a-z]{2,3})?$/)
  .default("");
export function languageExpression(db: Store, table: "books" | "b" = "books") {
  const value =
    db.kind === "postgres"
      ? "details::jsonb->>'language'"
      : "CASE WHEN json_valid(details) THEN json_extract(details,'$.language') END";
  return `(SELECT lower(${value}) FROM book_metadata WHERE book_id=${table}.id)`;
}
