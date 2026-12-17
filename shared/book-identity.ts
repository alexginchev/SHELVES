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
export const seriesGuides = [
  {
    key: "acotar",
    name: "A Court of Thorns and Roses",
    author: maas,
    titles: acotarOrder,
    bg: [
      "Двор от рози и бодли",
      "Двор от мъгла и ярост",
      "Двор от крила и разруха",
      "Двор от скреж и звездна светлина",
      "Двор от сребърни пламъци",
    ],
  },
  {
    key: "potter",
    name: "Harry Potter",
    author: /rowling|роулинг/i,
    titles: [
      "Philosopher's Stone",
      "Chamber of Secrets",
      "Prisoner of Azkaban",
      "Goblet of Fire",
      "Order of the Phoenix",
      "Half-Blood Prince",
      "Deathly Hallows",
    ].map((t) => "Harry Potter and the " + t),
    bg: [
      "Философският камък",
      "Стаята на тайните",
      "Затворникът от Азкабан",
      "Огненият бокал",
      "Орденът на феникса",
      "Нечистокръвният принц",
      "Даровете на Смъртта",
    ].map((t) => "Хари Потър и " + t),
  },
  {
    key: "dune",
    name: "Dune",
    author: /frank herbert|франк хърбърт/i,
    titles: [
      "Dune",
      "Dune Messiah",
      "Children of Dune",
      "God Emperor of Dune",
      "Heretics of Dune",
      "Chapterhouse: Dune",
    ],
    bg: [
      "Дюн",
      "Месията на Дюн",
      "Децата на Дюн",
      "Бог-император на Дюн",
      "Еретиците на Дюн",
      "Домът на ордена",
    ],
  },
  {
    key: "throne",
    name: "Throne of Glass",
    author: maas,
    titles: [
      "Throne of Glass",
      "Crown of Midnight",
      "Heir of Fire",
      "Queen of Shadows",
      "Empire of Storms",
      "Tower of Dawn",
      "Kingdom of Ash",
    ],
    bg: [
      "Стъкленият трон",
      "Среднощна корона",
      "Огнената наследница",
      "Кралица на сенките",
      "Империя на бури",
      "Кулата на зората",
      "Кралство на пепелта",
    ],
  },
];
export function seriesTitles(key: string, position: number) {
  const guide = seriesGuides.find((g) => g.key === key);
  if (!guide || !guide.titles[position - 1]) return [];
  return [
    guide.titles[position - 1],
    guide.bg[position - 1],
    ...(key === "potter" && position === 1
      ? ["Harry Potter and the Sorcerer's Stone"]
      : []),
  ];
}
const knownTitles = seriesGuides.flatMap((g) =>
  g.titles.flatMap((_, i) =>
    seriesTitles(g.key, i + 1).map((title) => ({
      title: clean(title),
      author: g.author,
      series: g.key,
      position: i + 1,
    })),
  ),
);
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
  const name = clean(
    book.title.replace(
      /\s*[(\[][^)\]]*(?:book|volume|книга|#)\s*\d+[^)\]]*[)\]]$/iu,
      "",
    ),
  );
  const known = knownTitles.find(
    (t) => t.title === name && t.author.test(book.author),
  );
  if (known) return { series: known.series, position: known.position };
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
  if (
    series &&
    series.position > 0 &&
    seriesGuides.some((g) => g.key === series.series)
  )
    return series.series + ":" + series.position;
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
