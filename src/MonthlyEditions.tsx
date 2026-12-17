import { t, uiLanguage } from "./i18n";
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

function monthText(month: string) {
  return uiLanguage() === "en"
    ? editionLabel(month)
    : new Date(month + "-01T12:00Z").toLocaleDateString("bg-BG", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
}
export function MonthlyEditions({
  onBook,
  variant = "article",
}: {
  onBook: (book: Book) => void;
  variant?: "rail" | "article";
}) {
  const [data, setData] = useState<EditionResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [revision, setRevision] = useState(0);
  const [hoveredGenre, setHoveredGenre] = useState<string | null>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  function queuePreview(genre: string | null) {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(
      () => {
        setHoveredGenre(genre);
        setPreviewInput("pointer");
      },
      genre ? 75 : 120,
    );
  }
  const [focusedGenre, setFocusedGenre] = useState<string | null>(null);
  const [previewInput, setPreviewInput] = useState<"pointer" | "focus">(
    "pointer",
  );
  const [params, setParams] = useState(() => location.hash.split("?")[1] || "");
  const heading = useRef<HTMLHeadingElement>(null);
  const previousSelection = useRef<string | null>(null);
  const filters = new URLSearchParams(params);
  const selected = filters.get("edition");
  const requestedMonth = filters.get("month");
  const queryMonth = variant === "article" ? requestedMonth : null;
  const active = variant === "rail" || Boolean(selected);
  useEffect(() => {
    const update = () => setParams(location.hash.split("?")[1] || "");
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const search = new URLSearchParams();
    if (variant === "rail") search.set("view", "preview");
    if (variant === "article" && selected) search.set("genre", selected);
    if (queryMonth) search.set("month", queryMonth);
    setBusy(true);
    setError("");
    api<EditionResponse>(`/monthly-editions?${search}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    })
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
  }, [queryMonth, revision, active, selected, variant]);
  const edition = data?.items.find(
    (item) =>
      item.genre === selected &&
      (!requestedMonth || item.month === requestedMonth),
  );
  useEffect(() => {
    if (
      variant === "article" &&
      !busy &&
      (selected || previousSelection.current)
    )
      (selected
        ? heading.current
        : document.getElementById("monthly-rail-title")
      )?.focus();
    if (!busy) previousSelection.current = selected;
  }, [selected, busy, variant]);

  if (!active) return null;
  const retry = error ? (
    <div className="monthly-edit-error">
      <ErrorMessage message={error} />
      <button
        type="button"
        className="text-button"
        onClick={() => setRevision((n) => n + 1)}
        disabled={busy}
      >
        {busy ? t("Trying again…") : t("Try again")}
      </button>
    </div>
  ) : null;

  if (variant === "rail") {
    const firstPublished = editorialGenres.find((genre) =>
      data?.items.some((item) => item.genre === genre.id),
    )?.id;
    const preferred =
      previewInput === "focus"
        ? focusedGenre || hoveredGenre
        : hoveredGenre || focusedGenre;
    const previewGenre = data?.items.some((item) => item.genre === preferred)
      ? preferred
      : firstPublished;
    return (
      <section
        className="monthly-rail"
        aria-labelledby="monthly-rail-title"
        aria-busy={busy}
      >
        <header className="monthly-rail-masthead">
          <span>{t("SHELVES / MONTHLY")}</span>
          <span>
            {data
              ? new Date(`${data.month}-01T12:00:00Z`).toLocaleDateString(
                  uiLanguage() === "bg" ? "bg-BG" : "en",
                  { month: "short", year: "numeric", timeZone: "UTC" },
                )
              : t("THE NEXT ISSUE")}
          </span>
        </header>
        <div className="monthly-rail-heading">
          <h2 id="monthly-rail-title" tabIndex={-1}>
            {t("The reading")}
            <br />
            {t("edit")}
            <span>.</span>
          </h2>
          <p>
            {t("Good books.")}
            <br />
            {t("A fresh perspective.")}
          </p>
        </div>
        {busy && !data && (
          <p className="monthly-rail-status" role="status">
            {t("Opening this month’s editions…")}
          </p>
        )}
        {retry}
        {data && (
          <div
            className="monthly-rail-genres"
            onPointerLeave={() => queuePreview(null)}
            onBlur={(event) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null,
                )
              )
                setFocusedGenre(null);
            }}
          >
            {editorialGenres.map((genre) => {
              const item = data.items.find(
                (edition) => edition.genre === genre.id,
              );
              const content = (
                <span className="monthly-rail-genre-heading">
                  <span className="monthly-rail-genre-copy">
                    <strong>{t(genre.name)}</strong>
                    <small>
                      {item
                        ? `${item.bookCount ?? item.books.length} ${t("books")} · ${monthText(item.month)}`
                        : t("First edition coming soon")}
                    </small>
                  </span>
                  {item ? (
                    <Icon name="arrowUpRight" />
                  ) : (
                    <span className="monthly-rail-wait" aria-hidden="true">
                      —
                    </span>
                  )}
                </span>
              );
              return item ? (
                <a
                  key={genre.id}
                  className="monthly-rail-genre"
                  data-genre={genre.id}
                  data-preview-active={previewGenre === genre.id || undefined}
                  href={`#home?edition=${genre.id}&month=${item.month}`}
                  aria-label={`${t("Read")} ${t(genre.name)}: ${item.title}`}
                  onPointerEnter={(event) => {
                    if (
                      event.pointerType === "mouse" ||
                      event.pointerType === "pen"
                    ) {
                      queuePreview(genre.id);
                    }
                  }}
                  onFocus={() => {
                    window.clearTimeout(hoverTimer.current);
                    setFocusedGenre(genre.id);
                    setPreviewInput("focus");
                  }}
                >
                  {content}
                  <div
                    className="monthly-preview-track"
                    aria-hidden={previewGenre !== genre.id}
                  >
                    <div className="monthly-preview-clip">
                      <div
                        className="monthly-rail-feature"
                        data-genre={genre.id}
                      >
                        <div
                          className="monthly-rail-feature-art"
                          aria-hidden="true"
                        >
                          {item.books.slice(0, 3).map(({ book }) => (
                            <Cover key={book.id} book={book} />
                          ))}
                        </div>
                        <div className="monthly-rail-feature-copy">
                          <h3>{item.title}</h3>
                          <span className="monthly-rail-feature-foot">
                            {item.bookCount ?? item.books.length}{" "}
                            {t("books to explore")}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </a>
              ) : (
                <div
                  key={genre.id}
                  className="monthly-rail-genre is-pending"
                  onPointerEnter={() => queuePreview(null)}
                >
                  {content}
                </div>
              );
            })}
          </div>
        )}
        <footer className="monthly-rail-footer">
          <span className="monthly-rail-colophon" aria-hidden="true">
            {t("S.")}
          </span>
          <p>
            {t("A new month. A new shelf.")}
            <br />
            <span>{t("20–30 books in every genre edit.")}</span>
          </p>
        </footer>
      </section>
    );
  }

  return (
    <section
      className="monthly-edit monthly-article"
      aria-labelledby="monthly-edit-title"
      aria-busy={busy}
    >
      <header className="monthly-edit-heading">
        <div>
          <p className="monthly-edit-eyebrow">
            {t("THE SHELVES MONTHLY /")}{" "}
            {editorialGenres.find((g) => g.id === selected)?.name ||
              t("READING EDITIONS")}
          </p>
          <h2 id="monthly-edit-title" ref={heading} tabIndex={-1}>
            {edition ? edition.title : t("Opening the reading edit")}
          </h2>
        </div>
        {data && (
          <span className="monthly-edit-date">
            {monthText(edition?.month || data.month)}
          </span>
        )}
      </header>
      <p className="monthly-edit-intro">
        {edition
          ? edition.introduction
          : t(
              "A monthly reading edit: the books gathering attention, one genre at a time.",
            )}
      </p>
      {busy && !data && (
        <p role="status">{t("Opening the monthly editions…")}</p>
      )}
      {retry}
      {edition ? (
        <>
          <a className="monthly-edit-back" href="#home">
            <Icon name="back" /> {t("All genre editions")}
          </a>
          <div className="monthly-edit-byline">
            {t("A Shelves reading edit ·")} {edition.books.length}{" "}
            {t("books · Refreshed monthly")}
          </div>
          {edition.month !== editionMonth() && (
            <p className="monthly-edit-archive" role="status">
              {t("From")} {monthText(edition.month)}
              {t(". The new edition has not been published yet.")}
            </p>
          )}
          <div className="monthly-edit-article">
            {edition.article.map((paragraph, i) => (
              <p key={i}>{paragraph}</p>
            ))}
          </div>
          <ol
            className="monthly-edit-books"
            aria-label={`${edition.books.length} ${t(editorialGenres.find((g) => g.id === edition.genre)?.name || "")} ${t("books")}`}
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
                  {t("Why it’s in this edition")} <Icon name="arrowUpRight" />
                </a>
              </li>
            ))}
          </ol>
          <details className="monthly-edit-sources">
            <summary>{t("Sources & research notes")}</summary>
            <p>
              {t(
                "Selections reflect interest in the linked reporting. Each source supplies its own dates and market.",
              )}
            </p>
            <p>
              {t(
                "Book details are checked against the catalogue, and selections link to dated reporting. Reading notes are AI-assisted. Published",
              )}{" "}
              {new Date(edition.publishedAt).toLocaleDateString(
                uiLanguage() === "bg" ? "bg-BG" : "en",
              )}
              .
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
      ) : data && !busy && !error ? (
        <p role="status">
          {t(
            "That edition is not available yet. Choose a published genre from the reading edit.",
          )}
        </p>
      ) : null}
    </section>
  );
}
