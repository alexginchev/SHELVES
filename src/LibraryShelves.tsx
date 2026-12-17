import { reasonText, t, uiLanguage } from "./i18n";
import { useEffect, useRef, useState } from "react";
import type {
  Book,
  Reading,
  ReadingStatus,
  Recommendation,
} from "../shared/types";
import { api } from "./api";
import { Cover, Icon } from "./components";
import { RatingStars } from "./StarRating";

const sections: { status: ReadingStatus; title: string }[] = [
  { status: "Currently reading", title: "Currently reading" },
  { status: "Want to read", title: "Up next" },
  { status: "Finished", title: "Finished" },
  { status: "Did not finish", title: "Set aside" },
];
type DiscoveryPage = {
  items: Book[];
  hasMore: boolean;
  error: string;
  until: number;
};
const discoveryCache = new Map<string, DiscoveryPage>();
const discoveryRequests = new Map<string, Promise<DiscoveryPage>>();

function discoveryPage(subject: string, page: number, refresh = false) {
  const key = `${subject}:${page}`;
  const cached = discoveryCache.get(key);
  if (!refresh && cached && cached.until > Date.now())
    return Promise.resolve(cached);
  const pending = discoveryRequests.get(key);
  if (pending) return pending;
  const request = api<{ items: Book[]; hasMore: boolean }>(
    `/books/discover?genre=${encodeURIComponent(subject)}&startIndex=${page * 10}`,
    { signal: AbortSignal.timeout(12000) },
  )
    .then((result): DiscoveryPage => ({
      items: result.items,
      hasMore: result.hasMore,
      error: "",
      until: Date.now() + 300000,
    }))
    .catch((): DiscoveryPage => ({
      items: [],
      hasMore: false,
      error: "Could not load more books right now.",
      until: Date.now() + 60000,
    }))
    .then((result) => {
      discoveryCache.set(key, result);
      if (discoveryCache.size > 30)
        discoveryCache.delete(discoveryCache.keys().next().value!);
      return result;
    })
    .finally(() => discoveryRequests.delete(key));
  discoveryRequests.set(key, request);
  return request;
}

function ShelfBook({
  record,
  onBook,
  showStatus,
}: {
  record: Reading;
  onBook: (book: Book) => void;
  showStatus: boolean;
}) {
  const { book, status, rating, page } = record;
  const progress = book.pages
    ? Math.min(100, Math.round((page / book.pages) * 100))
    : 0;
  return (
    <article className="book-tile shelf-book">
      <a
        className="shelf-book-link"
        href={`#book/${book.id}`}
        aria-label={`${t("Open")} ${book.title}`}
        onClick={(event) => {
          if (
            event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          event.preventDefault();
          onBook(book);
        }}
      >
        <span className="shelf-book-cover">
          <Cover book={book} />
        </span>
        <strong>{book.title}</strong>
        <small>{book.author}</small>
      </a>
      {rating > 0 ? (
        <RatingStars rating={rating} className="shelf-rating" />
      ) : status === "Currently reading" && page > 0 ? (
        <span
          className="shelf-book-progress"
          aria-label={`${t("Page")} ${page}${book.pages ? ` ${t("of")} ${book.pages}` : ""}`}
        >
          <span style={{ width: `${progress}%` }} />
          <small>
            {t("Page")} {page}
            {book.pages ? ` of ${book.pages}` : ""}
          </small>
        </span>
      ) : showStatus ? (
        <small className="shelf-book-state">{t(status)}</small>
      ) : null}
    </article>
  );
}

export function LibraryShelf({
  title,
  records,
  onBook,
  onViewAll,
  showStatus = false,
}: {
  title: string;
  records: Reading[];
  onBook: (book: Book) => void;
  onViewAll?: () => void;
  showStatus?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  if (!records.length) return null;
  const move = (direction: number) =>
    track.current?.scrollBy({
      left: direction * Math.max(300, track.current.clientWidth * 0.75),
      behavior: "smooth",
    });
  return (
    <section
      className="library-shelf"
      aria-label={uiLanguage() === "bg" ? "Рафт " + title : `${title} shelf`}
    >
      <div className="library-shelf-heading">
        <h3>
          {title} <span>{records.length}</span>
        </h3>
        <div className="library-shelf-controls">
          {onViewAll ? (
            <button type="button" className="plain-link" onClick={onViewAll}>
              {t("Full shelf")} <Icon name="arrowUpRight" />
            </button>
          ) : null}
          {records.length > 4 ? (
            <>
              <button
                type="button"
                onClick={() => move(-1)}
                aria-label={
                  uiLanguage() === "bg"
                    ? "Превърти наляво " + title
                    : `Scroll ${title} left`
                }
              >
                <Icon name="back" />
              </button>
              <button
                type="button"
                onClick={() => move(1)}
                aria-label={
                  uiLanguage() === "bg"
                    ? "Превърти надясно " + title
                    : `Scroll ${title} right`
                }
              >
                <Icon name="arrow" />
              </button>
            </>
          ) : null}
        </div>
      </div>
      <div className="library-shelf-track" ref={track}>
        {records.map((record) => (
          <ShelfBook
            record={record}
            onBook={onBook}
            showStatus={showStatus}
            key={record.bookId}
          />
        ))}
      </div>
      <div className="library-shelf-ledge" aria-hidden="true" />
    </section>
  );
}

export function LibraryShelves({
  records,
  selected,
  customName,
  onBook,
  onStatus,
}: {
  records: Reading[];
  selected: string;
  customName?: string;
  onBook: (book: Book) => void;
  onStatus: (status: ReadingStatus) => void;
}) {
  if (selected && customName)
    return (
      <LibraryShelf
        title={customName}
        records={records}
        onBook={onBook}
        showStatus
      />
    );
  return (
    <div className="library-shelves">
      {sections
        .filter((section) => !selected || selected === section.status)
        .map((section) => (
          <LibraryShelf
            key={section.status}
            title={t(section.title)}
            records={records.filter(
              (record) => record.status === section.status,
            )}
            onBook={onBook}
            onViewAll={!selected ? () => onStatus(section.status) : undefined}
          />
        ))}
    </div>
  );
}

export function ExploreShelf({
  genre,
  savedIds,
  fallback,
  onBook,
  title = "Beyond your shelf",
}: {
  genre: string;
  savedIds: string[];
  fallback: Recommendation[];
  onBook: (book: Book) => void;
  title?: string;
}) {
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Book[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const lastRetry = useRef(0);
  const subject = /^[\p{L} ]{2,40}$/u.test(genre) ? genre : "fiction";
  useEffect(() => {
    let active = true;
    const refresh = retry !== lastRetry.current;
    lastRetry.current = retry;
    setBusy(true);
    setError("");
    discoveryPage(subject, page, refresh).then((result) => {
      if (!active) return;
      setItems(result.items);
      setHasMore(result.hasMore);
      setError(result.error);
      setBusy(false);
    });
    return () => {
      active = false;
    };
  }, [subject, page, retry]);
  const seen = new Set<string>();
  // The reader's ranked picks lead; the provider catalogue extends the shelf.
  const visible = (
    page === 0 ? [...fallback, ...items] : error ? fallback : items
  )
    .filter((book) => !savedIds.includes(book.id))
    .filter((book) => {
      const work = `${book.title.toLowerCase().trim()}\0${book.author.toLowerCase().trim()}`;
      if (seen.has(work)) return false;
      seen.add(work);
      return true;
    });
  return (
    <section className="explore-shelf" aria-label={t("Discover more books")}>
      <div className="library-shelf-heading">
        <h3>{t(title)}</h3>
        <a href="#discover" className="plain-link">
          {t("Explore books")} <Icon name="arrowUpRight" />
        </a>
      </div>
      {busy ? (
        <p role="status" className="shelf-loading">
          {t("Finding books for your next chapter…")}
        </p>
      ) : null}
      {error ? (
        <p role="status" className="shelf-loading">
          {t(error)}{" "}
          <button
            type="button"
            className="plain-link"
            onClick={() => setRetry((value) => value + 1)}
          >
            {t("Retry")}
          </button>
        </p>
      ) : null}
      <div className="explore-shelf-track">
        {visible.map((book) => (
          <a
            href={`#book/${book.id}`}
            key={book.id}
            className="explore-shelf-book"
            aria-label={`${t("Open")} ${book.title}`}
            onClick={(event) => {
              if (
                event.button !== 0 ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              event.preventDefault();
              onBook(book);
            }}
          >
            <Cover book={book} />
            <strong>{book.title}</strong>
            <small>{book.author}</small>
            {"reason" in book && typeof book.reason === "string" ? (
              <em className="explore-shelf-reason">
                {reasonText(book.reason)}
              </em>
            ) : null}
          </a>
        ))}
      </div>
      {!busy && !error && items.length === 0 && !visible.length ? (
        <p className="shelf-loading">
          {t("No suitable novels on this page. Try another page.")}
        </p>
      ) : null}
      {!busy && !error && (page > 0 || hasMore) ? (
        <div className="explore-shelf-pages">
          <button
            type="button"
            className="outline-btn"
            disabled={page === 0}
            onClick={() => setPage((value) => value - 1)}
          >
            {t("Previous")}
          </button>
          <span>
            {t("Page")} {page + 1}
          </span>
          <button
            type="button"
            className="outline-btn"
            disabled={!hasMore}
            onClick={() => setPage((value) => value + 1)}
          >
            {t("More books")} <Icon name="arrow" />
          </button>
        </div>
      ) : null}
    </section>
  );
}
