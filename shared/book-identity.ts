import type { Book } from "./types.ts";

const clean = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const maas = /\bmaas\b|маас/i;
const acotar: [number, RegExp][] = [
  [1, /^(?:a court of thorns and roses|двор от рози и бодли)(?=$|[^\p{L}])/iu],
  [2, /^(?:a court of mist and fury|двор от мъгла и ярост)(?=$|[^\p{L}])/iu],
  [3, /^(?:a court of wings and ruin|двор от крила и разруха)(?=$|[^\p{L}])/iu],
  [
    4,
    /^(?:a court of frost and starlight|двор от скреж и звездна светлина)(?=$|[^\p{L}])/iu,
  ],
  [5, /^(?:a court of silver flames|двор от сребърни пламъци)(?=$|[^\p{L}])/iu],
];
export const acotarOrder = [
  "A Court of Thorns and Roses",
  "A Court of Mist and Fury",
  "A Court of Wings and Ruin",
  "A Court of Frost and Starlight",
  "A Court of Silver Flames",
];
/** A graphic adaptation is a different reading experience even when a
 * provider attaches the original novel's work ID to it. */
export function isGraphicEdition(
  book: Pick<Book, "title"> & { genre?: string },
) {
  return (
    /\b(?:graphic novel|manga)\b/i.test(book.title) ||
    /\b(?:comics?|graphic novels?|manga)\b/i.test(book.genre || "")
  );
}
export function seriesPosition(book: Pick<Book, "title" | "author">) {
  if (maas.test(book.author)) {
    const match = acotar.find(([, pattern]) => pattern.test(book.title));
    if (match) return { series: "acotar", position: match[0] };
    // Do not surface unverified "A Court of ..." derivatives as series reads.
    if (/^a court of /i.test(book.title))
      return { series: "acotar", position: 0 };
  }
  // Only use explicit numbering; inferring order from a shared author is unsafe.
  // Catalogue titles may put the series in brackets after an individual title.
  const title = book.title.normalize("NFKC").trim();
  const numbered =
    /(?:^|[(\[])([^()[\]]+?)[\s,:–-]+(?:book|volume|vol\.?|книга|том|#)\s*#?\s*(\d{1,2})(?![\p{L}\d]|[.,]\d)/iu.exec(
      title,
    );
  if (!numbered) return null;
  return {
    series: clean(numbered[1]) + "\0" + clean(book.author),
    position: Number(numbered[2]),
  };
}
export function workIdentity(
  book: Pick<Book, "title" | "author" | "workId"> & {
    id?: string;
    genre?: string;
  },
) {
  if (isGraphicEdition(book))
    return /^OL\d+W$/.test(String(book.workId))
      ? `openlibrary:${book.workId}:graphic`
      : `graphic:${clean(book.title)}\0${clean(book.author)}`;
  // The exact 2019 Immortal Books volume is Wilde's novel with footnotes and
  // images. Open Library assigns its ISBN 9780359788330 to OL24596091W, a
  // mixed work that also contains an excerpt and an adaptation. Alias this
  // volume only; never merge that entire provider work with the main novel.
  if (
    book.id === "gb_6vGiDwAAQBAJ" &&
    book.workId === "OL24596091W" &&
    clean(book.title) === "the picture of dorian gray" &&
    clean(book.author) === "oscar wilde"
  )
    return "openlibrary:OL8193416W";
  const series = seriesPosition(book);
  if (series?.series === "acotar" && series.position > 0)
    return `acotar:${series.position}`;
  if (/^OL\d+W$/.test(String(book.workId))) return `openlibrary:${book.workId}`;
  // Verified against Open Library's Piranesi work and Susanna Clarke author records.
  if (
    book.id === "seed-piranesi" &&
    clean(book.title) === "piranesi" &&
    clean(book.author) === "susanna clarke"
  )
    return "openlibrary:OL20893680W";
  return `${clean(book.title)}\0${clean(book.author)}`;
}
