import type { Book } from "./types.ts";

export const editorialGenres = [
  { id: "fantasy", name: "Fantasy", line: "Other worlds, new obsessions." },
  {
    id: "romance",
    name: "Romance",
    line: "The love stories readers are talking about.",
  },
  {
    id: "mystery",
    name: "Mystery & thriller",
    line: "One more chapter. One more suspect.",
  },
  {
    id: "science-fiction",
    name: "Science fiction",
    line: "Big ideas beyond the familiar.",
  },
  {
    id: "literary-fiction",
    name: "Literary fiction",
    line: "Stories that stay with you.",
  },
  {
    id: "nonfiction",
    name: "Nonfiction",
    line: "True stories and fresh perspectives.",
  },
] as const;
export type EditorialGenre = (typeof editorialGenres)[number]["id"];
export type EditorialSource = { title: string; url: string; date: string };
export type MonthlyEdition = {
  month: string;
  genre: EditorialGenre;
  title: string;
  introduction: string;
  article: string[];
  publishedAt: number;
  sources: EditorialSource[];
  books: { book: Book; reason: string; sourceUrl: string }[];
  /** Total when the homepage response includes only three cover previews per genre. */
  bookCount?: number;
};
export type MonthlyEditions = {
  month: string;
  items: MonthlyEdition[];
};
export function editionMonth(date = new Date()) {
  return date.toISOString().slice(0, 7);
}
export function editionLabel(month: string) {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
