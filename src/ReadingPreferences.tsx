import { reasonText, t } from "./i18n";
import { BookStrip } from "./BookStrip";
import { readingGenres } from "../shared/genres";
import { useEffect, useRef, useState } from "react";
import type {
  Book,
  ReadingPreferences as Preferences,
  Reader,
  User,
} from "../shared/types";
import { api, json } from "./api";
import { Avatar, Cover, ErrorMessage, Icon } from "./components";
import { ReaderName } from "./ShelvesBadge";

type SearchResult = { items: Book[] };

function OrbitScene({ books, notice }: { books: Book[]; notice: string }) {
  const scene = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const element = scene.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting && !document.hidden),
      { threshold: 0.1 },
    );
    const onVisibility = () =>
      setVisible(
        !document.hidden && element.getBoundingClientRect().bottom > 0,
      );
    observer.observe(element);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return (
    <section
      ref={scene}
      className={`taste-orbit-scene ${visible ? "" : "is-paused"}`}
      aria-label={t("Your completed reading orbit")}
    >
      <div className="taste-orbit-motion" aria-hidden="true">
        <div className="taste-orbit-track" />
        {books.map((book, index) => (
          <div
            className={`taste-orbit-body taste-orbit-body-${index}`}
            key={book.id}
            style={{ animationDelay: `${index * -4}s` }}
          >
            <Cover book={book} />
          </div>
        ))}
        <div className="taste-orbit-core">
          <span>{t("YOUR READING ORBIT")}</span>
          <strong>
            {t("Three stories.")}
            <br />
            {t("A world of next reads.")}
          </strong>
        </div>
      </div>
      <div className="taste-orbit-caption">
        <p role="status">{t(notice)}</p>
        <span>{books.map((book) => book.title).join(" · ")}</span>
        <a href="#discover" className="outline-btn">
          {t("Explore your picks")} <Icon name="arrow" />
        </a>
      </div>
    </section>
  );
}

export function ReadingPreferences({
  user,
  onAuth,
  onSaved,
  starters,
  picks,
}: {
  user: User | null;
  onAuth: () => void;
  onSaved: () => Promise<void>;
  starters: Book[];
  picks: Book[];
}) {
  const [genres, setGenres] = useState<string[]>([]);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [chosen, setChosen] = useState<Book[]>([]);
  const [completed, setCompleted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Book[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [readerMatches, setReaderMatches] = useState<Reader[]>([]);
  const orbitAnchor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!notice) return;
    const frame = requestAnimationFrame(() =>
      orbitAnchor.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "center",
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [notice]);

  useEffect(() => {
    setLoaded(false);
    setError("");
    setChosen([]);
    setGenres([]);
    setAiEnabled(false);
    setReaderMatches([]);
    if (!user) return;
    const controller = new AbortController();
    api<Preferences>("/preferences", { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setGenres(data.genres);
        setAiEnabled(data.aiEnabled);
        setChosen(data.books);
        setCompleted(data.completed);
        setLoaded(true);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message);
      });
    return () => controller.abort();
  }, [user?.id, retry]);

  useEffect(() => {
    const value = query.trim();
    setSearchError("");
    if (value.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setResults([]);
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      api<SearchResult>(`/books/search?q=${encodeURIComponent(value)}`, {
        signal: controller.signal,
      })
        .then((data) => {
          if (!controller.signal.aborted) setResults(data.items);
        })
        .catch((cause) => {
          if (!controller.signal.aborted) setSearchError(cause.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 350);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  function toggle(book: Book) {
    setNotice("");
    setChosen((current) =>
      current.some((item) => item.id === book.id)
        ? current.filter((item) => item.id !== book.id)
        : current.length < 3
          ? [...current, book]
          : current,
    );
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(
        "/preferences",
        json("PUT", {
          genres,
          bookIds: chosen.map((book) => book.id),
          aiEnabled,
        }),
      );
      await onSaved();
      setCompleted(true);
      api<{ items: Reader[] }>("/readers")
        .then((data) =>
          setReaderMatches(
            data.items
              .filter(
                (reader) =>
                  reader.reason &&
                  reader.reason !== "Explore their reading corner",
              )
              .slice(0, 3),
          ),
        )
        .catch(() => setReaderMatches([]));
      setNotice(
        aiEnabled
          ? "Your orbit is saved. Shelves will check new picks in the background."
          : "Your reading orbit is ready. Picks, readers, and posts now follow your taste.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not save your books.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function refreshPicks() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("Checking a new set of real books…");
    try {
      const result = await api<{ items: Book[] }>(
        "/recommendations/ai/refresh",
        { method: "POST", signal: AbortSignal.timeout(60000) },
      );
      await onSaved();
      setNotice(
        result.items.length
          ? "Your new book picks are ready on Home."
          : "No new books could be verified right now. Try again shortly.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not refresh book picks.",
      );
    } finally {
      setBusy(false);
    }
  }

  const suggestions = query.trim().length >= 2 ? results : starters;
  return (
    <section className="view-panel taste-page">
      <div className="taste-intro">
        <div>
          <h2>{t("Find your people through books.")}</h2>
          {user && !completed ? (
            <a href="#home" className="plain-link">
              {t("Skip for now")}
            </a>
          ) : null}
          <p>
            {t(
              "Pick three books you love. We’ll shape your next reads, readers to know, and the conversations you see.",
            )}
          </p>
        </div>
        <div
          className="taste-progress"
          aria-label={`${chosen.length} ${t("of 3 books chosen")}`}
        >
          <strong>
            {chosen.length}
            <span>/3</span>
          </strong>
          <span>{t("books in your orbit")}</span>
        </div>
      </div>
      <ErrorMessage message={error} />
      <div ref={orbitAnchor}>
        {notice && chosen.length === 3 ? (
          <OrbitScene books={chosen} notice={notice} />
        ) : null}
      </div>
      {notice && completed && picks.length > 0 ? (
        <section className="companion-books">
          <h3>{t("Your first picks")}</h3>
          <BookStrip books={picks} />
        </section>
      ) : null}
      {notice && readerMatches.length ? (
        <section
          className="taste-reader-next"
          aria-label={t("Readers for your orbit")}
        >
          <div className="taste-reader-next-heading">
            <div>
              <span className="section-kicker">{t("NEXT IN YOUR ORBIT")}</span>
              <h3>{t("Readers who share your taste")}</h3>
            </div>
            <a href="#readers">
              {t("Explore the reading circle")} <Icon name="arrowUpRight" />
            </a>
          </div>
          <div className="taste-reader-next-track">
            {readerMatches.map((reader) => (
              <a
                href={`#reader/${reader.id}`}
                key={reader.id}
                className="taste-reader-next-card"
              >
                <Avatar
                  name={reader.displayName}
                  src={
                    reader.avatarVersion
                      ? `/api/readers/${reader.id}/images/avatar?v=${reader.avatarVersion}`
                      : undefined
                  }
                />
                <span>
                  <strong>
                    <ReaderName
                      name={reader.displayName}
                      verified={reader.isAdmin}
                    />
                  </strong>
                  <small>@{reader.username}</small>
                  <em>{reasonText(reader.reason)}</em>
                </span>
                <Icon name="arrowUpRight" />
              </a>
            ))}
          </div>
        </section>
      ) : null}
      {!user ? (
        <div className="taste-guest">
          <div className="taste-guest-covers" aria-hidden="true">
            {starters.slice(0, 3).map((book) => (
              <Cover key={book.id} book={book} />
            ))}
          </div>
          <div>
            <strong>{t("Your shelf starts here.")}</strong>
            <p>
              {t(
                "Choose the stories that stayed with you, then meet readers on the same wavelength.",
              )}
            </p>
            <button className="primary-btn" onClick={onAuth}>
              {t("Sign in to choose books")} <Icon name="arrow" />
            </button>
          </div>
        </div>
      ) : !loaded ? (
        error ? (
          <button
            className="outline-btn"
            onClick={() => setRetry((value) => value + 1)}
          >
            {t("Try again")}
          </button>
        ) : (
          <p role="status">{t("Opening your reading orbit…")}</p>
        )
      ) : (
        <>
          <div className="taste-slots" aria-live="polite">
            {[0, 1, 2].map((index) => {
              const book = chosen[index];
              return (
                <div
                  className={`taste-slot ${book ? "filled" : ""}`}
                  key={index}
                >
                  {book ? (
                    <>
                      <Cover book={book} />
                      <div className="taste-slot-caption">
                        <strong>{book.title}</strong>
                        <span>{book.author}</span>
                      </div>
                      <button
                        type="button"
                        className="taste-remove"
                        onClick={() => toggle(book)}
                        aria-label={`${t("Remove")} ${book.title}`}
                        title={`${t("Remove")} ${book.title}`}
                      >
                        <Icon name="close" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="taste-slot-number">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span>{t("One you’d recommend to a friend")}</span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <div className="taste-search">
            <label htmlFor="taste-book-search">
              {t("Find a book you love")}
            </label>
            <div className="taste-search-field">
              <Icon name="search" />
              <input
                id="taste-book-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("Title, author, or ISBN")}
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t("Clear search")}
                >
                  <Icon name="close" />
                </button>
              )}
            </div>
            {searching && <span role="status">{t("Looking for books…")}</span>}
            {searchError && (
              <p role="alert">
                {t(searchError)}{" "}
                <button
                  type="button"
                  className="plain-link"
                  onClick={() => setQuery((value) => `${value} `)}
                >
                  {t("Try again")}
                </button>
              </p>
            )}
          </div>
          <div className="taste-picks-heading">
            <h3>
              {query.trim().length >= 2
                ? t("Search results")
                : t("A few to get you started")}
            </h3>
            <span>
              {chosen.length === 3
                ? t("Your three are set")
                : t("Tap a cover to add it")}
            </span>
          </div>
          <div className="taste-book-grid">
            {suggestions.slice(0, 12).map((book) => {
              const selected = chosen.some((item) => item.id === book.id);
              return (
                <button
                  type="button"
                  key={book.id}
                  className={`taste-book ${selected ? "selected" : ""}`}
                  onClick={() => toggle(book)}
                  disabled={!selected && chosen.length === 3}
                  aria-pressed={selected}
                  aria-label={`${t(selected ? "Remove" : "Choose")} ${book.title} ${t("by")} ${book.author}`}
                >
                  <span className="taste-cover">
                    <Cover book={book} />
                    <span className="taste-select-mark">
                      <Icon name={selected ? "check" : "plus"} />
                    </span>
                  </span>
                  <strong>{book.title}</strong>
                  <small>{book.author}</small>
                </button>
              );
            })}
          </div>
          {query.trim().length >= 2 &&
            !searching &&
            !searchError &&
            !results.length && (
              <p>{t("No books found. Try a different title or author.")}</p>
            )}
          <details className="taste-genres">
            <summary>
              {t("Fine-tune with genres")}{" "}
              <span>
                {genres.length
                  ? `${genres.length} ${t("selected")}`
                  : t("Optional")}
              </span>
            </summary>
            <fieldset className="genre-options" disabled={busy}>
              <legend>{t("Choose up to five")}</legend>
              {readingGenres.map((genre) => (
                <label key={genre}>
                  <input
                    type="checkbox"
                    checked={genres.includes(genre)}
                    disabled={!genres.includes(genre) && genres.length >= 5}
                    onChange={(event) =>
                      setGenres((current) =>
                        event.target.checked
                          ? [...current, genre]
                          : current.filter((item) => item !== genre),
                      )
                    }
                  />
                  {t(genre)}
                </label>
              ))}
            </fieldset>
          </details>
          <div className="taste-ai-choice">
            <label htmlFor="taste-ai-enabled">
              <span className="taste-ai-mark">
                <Icon name="sparkles" />
              </span>
              <span>
                <strong>{t("Find books beyond this shelf")}</strong>
                <small>
                  {t(
                    "Use your Orbit to suggest real books, then check each one against book catalogues.",
                  )}
                </small>
              </span>
              <input
                id="taste-ai-enabled"
                type="checkbox"
                checked={aiEnabled}
                disabled={busy}
                onChange={(event) => setAiEnabled(event.target.checked)}
              />
            </label>
            <p>
              {t(
                "When on, Shelves sends your chosen book titles and authors, genres, ratings and More/Pass choices to Groq. Your name, email and private notes are never sent. Turn this off to remove your saved AI picks.",
              )}
            </p>
          </div>
          <div className="taste-footer">
            <p>
              {aiEnabled
                ? t(
                    "Your Orbit stays yours. You can turn these suggestions off any time.",
                  )
                : t("Your choices stay private. You can change them any time.")}
            </p>
            <div>
              <button
                type="button"
                className="primary-btn"
                disabled={busy || chosen.length < 3}
                onClick={() => void save()}
              >
                {busy
                  ? t("Saving…")
                  : completed
                    ? t("Update my orbit")
                    : t("Show my orbit")}{" "}
                <Icon name="arrow" />
              </button>
              {completed && (
                <a className="outline-btn" href="#discover">
                  {t("Explore your picks")}
                </a>
              )}
              {completed && aiEnabled && (
                <button
                  type="button"
                  className="outline-btn"
                  disabled={busy}
                  onClick={() => void refreshPicks()}
                >
                  {t("Check new book picks")} <Icon name="refresh" />
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
