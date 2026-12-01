import { useEffect, useRef, useState } from "react";
import {
  editorialGenres,
  editionMonth,
  editionLabel,
  type MonthlyEditions as EditionResponse,
} from "../shared/monthly-editions";
import { api } from "./api";
import { BookCard, Cover, ErrorMessage, Icon } from "./components";
import type { Book } from "../shared/types";
import "./monthly-editions.css";

export function MonthlyEditions({ onBook }: { onBook: (book: Book) => void }) {
  const [data, setData] = useState<EditionResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [revision, setRevision] = useState(0);
  const [params, setParams] = useState(() => location.hash.split("?")[1] || "");
  const heading = useRef<HTMLHeadingElement>(null);
  const previousSelection = useRef<string | null>(null);
  const filters = new URLSearchParams(params);
  const selected = filters.get("edition");
  const requestedMonth = filters.get("month");
  useEffect(() => {
    const update = () => setParams(location.hash.split("?")[1] || "");
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    api<EditionResponse>(
      `/monthly-editions${requestedMonth ? `?month=${encodeURIComponent(requestedMonth)}` : ""}`,
      {
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(15000),
        ]),
      },
    )
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [requestedMonth, revision]);
  const edition = data?.items.find((item) => item.genre === selected);
  useEffect(() => {
    if (!busy && (selected || previousSelection.current))
      heading.current?.focus();
    if (!busy) previousSelection.current = selected;
  }, [selected, busy]);

  return (
    <section
      className="monthly-edit"
      aria-labelledby="monthly-edit-title"
      aria-busy={busy}
    >
      <header className="monthly-edit-heading">
        <div>
          <p className="monthly-edit-eyebrow">THE SHELVES MONTHLY</p>
          <h2 id="monthly-edit-title" ref={heading} tabIndex={-1}>
            {edition ? edition.title : "What’s finding its readers"}
          </h2>
        </div>
        {data && (
          <span className="monthly-edit-date">
            {editionLabel(edition?.month || data.month)}
          </span>
        )}
      </header>
      <p className="monthly-edit-intro">
        {edition
          ? edition.introduction
          : "A monthly reading edit: the books gathering attention, one genre at a time."}
      </p>
      {busy && !data && <p role="status">Opening the monthly editions…</p>}
      {error && (
        <div className="monthly-edit-error">
          <ErrorMessage message={error} />
          <button
            type="button"
            className="text-button"
            onClick={() => setRevision((n) => n + 1)}
            disabled={busy}
          >
            {busy ? "Trying again…" : "Try again"}
          </button>
        </div>
      )}
      {edition ? (
        <>
          <a className="monthly-edit-back" href="#home">
            ← All genre editions
          </a>
          <div className="monthly-edit-byline">
            Researched with Groq · Editions verified with Google Books ·{" "}
            {edition.books.length} books
          </div>
          {edition.month !== editionMonth() && (
            <p className="monthly-edit-archive" role="status">
              From {editionLabel(edition.month)}. The new edition has not been
              published yet.
            </p>
          )}
          <div className="monthly-edit-article">
            {edition.article.map((paragraph, i) => (
              <p key={i}>{paragraph}</p>
            ))}
          </div>
          <p className="monthly-edit-method">
            Selections reflect interest in the cited sources, rather than a
            universal sales ranking. Read the sources for their dates and
            markets.
          </p>
          <ol
            className="monthly-edit-books"
            aria-label={`${edition.books.length} ${editorialGenres.find((g) => g.id === edition.genre)?.name} books`}
          >
            {edition.books.map(({ book, reason, sourceUrl }) => (
              <li key={book.id}>
                <BookCard book={book} reason={reason} onOpen={onBook} />
                <a
                  className="monthly-edit-evidence"
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Why it’s in this edition <Icon name="arrowUpRight" />
                </a>
              </li>
            ))}
          </ol>
          <details className="monthly-edit-sources">
            <summary>Sources & research notes</summary>
            <p>
              AI-researched and written, with linked reporting. Book details are
              matched to Google Books. Published{" "}
              {new Date(edition.publishedAt).toLocaleDateString("en")}.
            </p>
            <ul>
              {edition.sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {source.title}
                  </a>
                  <time dateTime={source.date}>{source.date}</time>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : data ? (
        <>
          {selected && (
            <p role="status">
              That edition is not available. Explore the genres below.
            </p>
          )}
          <div className="monthly-edit-genres">
            {editorialGenres.map((genre) => {
              const item = data.items.find(
                (edition) => edition.genre === genre.id,
              );
              return (
                <article
                  className={`monthly-genre ${item ? "is-published" : ""}`}
                  key={genre.id}
                >
                  <div className="monthly-genre-copy">
                    <span className="monthly-genre-name">{genre.name}</span>
                    <h3>
                      {item ? (
                        <a
                          href={`#home?edition=${genre.id}&month=${item.month}`}
                        >
                          {item.title}
                        </a>
                      ) : (
                        genre.line
                      )}
                    </h3>
                    {item ? (
                      <>
                        <p>{item.introduction}</p>
                        <a
                          className="monthly-genre-read"
                          href={`#home?edition=${genre.id}&month=${item.month}`}
                        >
                          Read the edit · {item.books.length} books{" "}
                          <Icon name="arrowUpRight" />
                        </a>
                        {item.month !== data.month && (
                          <small className="monthly-genre-status">
                            {editionLabel(item.month)} edition · New edition
                            coming soon
                          </small>
                        )}
                      </>
                    ) : (
                      <p className="monthly-genre-status">
                        First edition coming soon
                      </p>
                    )}
                  </div>
                  {item && (
                    <div className="monthly-genre-covers" aria-hidden="true">
                      {item.books.slice(0, 3).map(({ book }) => (
                        <Cover key={book.id} book={book} />
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          <p className="monthly-edit-method">
            New editions each month, with 20–30 books, a short read and sources
            to explore. Published editions stay available while the next is
            being researched.
          </p>
        </>
      ) : null}
    </section>
  );
}
