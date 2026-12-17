import { t, languageName } from "./i18n";
import { useEffect, useState, useRef } from "react";
import type { Book } from "../shared/types";
import type { BookMetadata } from "../shared/book-metadata";
import { api } from "./api";
import { ErrorMessage, Cover } from "./components";
import { LanguageSelect } from "./LanguageSelect";
export function EditionFacts({
  book,
  metadata,
}: {
  book: Book;
  metadata: BookMetadata | null;
}) {
  return (
    <dl className="edition-facts">
      <div>
        <dt>{t("Publisher")}</dt>
        <dd>{metadata?.publisher || t("Not supplied")}</dd>
      </div>
      <div>
        <dt>{t("Published")}</dt>
        <dd>{metadata?.publishedDate || book.year || t("Not supplied")}</dd>
      </div>
      <div>
        <dt>{t("Language")}</dt>
        <dd>{languageName(metadata?.language)}</dd>
      </div>
      <div>
        <dt>{t("Format")}</dt>
        <dd>
          {metadata?.format === "ebook"
            ? t("E-book")
            : t("Format not supplied")}
        </dd>
      </div>
      <div>
        <dt>{t("Length")}</dt>
        <dd>{book.pages ? book.pages + " pages" : t("Not supplied")}</dd>
      </div>
      {!metadata?.identifiers.some((i) => /^ISBN_/.test(i.type)) ? (
        <div>
          <dt>{t("ISBN")}</dt>
          <dd>{t("Not supplied")}</dd>
        </div>
      ) : null}
      {metadata?.identifiers
        .filter((i) => /^ISBN_/.test(i.type))
        .map((i) => (
          <div key={i.type + i.identifier}>
            <dt>{i.type.replaceAll("_", " ")}</dt>
            <dd>{i.identifier}</dd>
          </div>
        ))}
    </dl>
  );
}
type Result = {
  items: { book: Book; metadata: BookMetadata | null }[];
  total: number;
  page: number;
  pages: number;
};
export function BookEditions({
  book,
  metadata,
}: {
  book: Book;
  metadata: BookMetadata | null;
}) {
  const [params, setParams] = useState(location.hash.split("?")[1] || ""),
    [opened, setOpened] = useState(false),
    [result, setResult] = useState<Result | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [importing, setImporting] = useState(false),
    [notice, setNotice] = useState(""),
    [importError, setImportError] = useState(""),
    [importIndex, setImportIndex] = useState(0),
    [hasMoreSources, setHasMoreSources] = useState(true),
    [retry, setRetry] = useState(0);
  const query = new URLSearchParams(params),
    language = query.get("language") || "",
    page = query.get("editionPage") || "1";
  const importController = useRef<AbortController | null>(null);
  useEffect(() => {
    setImporting(false);
    setImportError("");
    setNotice("");
    setImportIndex(0);
    setHasMoreSources(true);
    return () => importController.current?.abort();
  }, [book.id, language]);
  useEffect(() => {
    const update = () => setParams(location.hash.split("?")[1] || "");
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    if (!opened) return;
    const c = new AbortController();
    setLoading(true);
    setError("");
    api<Result>(
      `/books/${book.id}/editions?language=${encodeURIComponent(language)}&page=${encodeURIComponent(page)}`,
      { signal: AbortSignal.any([c.signal, AbortSignal.timeout(15000)]) },
    )
      .then((r) => {
        if (!c.signal.aborted) setResult(r);
      })
      .catch((e) => {
        if (!c.signal.aborted) {
          setError(e.message);
          setResult(null);
        }
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [book.id, language, page, retry, opened]);
  function navigate(nextLanguage: string, nextPage: number) {
    const next = new URLSearchParams();
    if (nextLanguage) next.set("language", nextLanguage);
    if (nextPage > 1) next.set("editionPage", String(nextPage));
    location.hash = "book/" + book.id + (next.size ? "?" + next : "");
    setNotice("");
  }
  return (
    <details
      className="book-editions"
      onToggle={(event) => setOpened(event.currentTarget.open)}
    >
      <summary className="book-editions-toggle">
        <span className="book-editions-icon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="4" width="7" height="16" rx="1.5" />
            <rect x="10" y="4" width="7" height="16" rx="1.5" />
            <path d="M13 8h2M13 11h2M19 7v10" />
          </svg>
        </span>
        <span className="book-editions-label">
          <strong>{t("Editions")}</strong>
          <small>
            {loading
              ? t("Checking available editions")
              : result
                ? `${result.total} ${t("available")}`
                : t("Compare copies")}
          </small>
        </span>
        <span className="book-editions-chevron" aria-hidden="true" />
      </summary>
      <div className="book-editions-content">
        <div className="library-tools">
          <LanguageSelect
            label={t("Edition language")}
            value={language}
            onChange={(value) => navigate(value, 1)}
          />
        </div>
        <button
          className="outline-btn"
          disabled={importing || !hasMoreSources}
          onClick={async () => {
            importController.current?.abort();
            const controller = new AbortController();
            importController.current = controller;
            setImporting(true);
            setImportError("");
            setNotice("");
            try {
              const clean = (v: string) =>
                v
                  .replaceAll('"', " ")
                  .replaceAll(String.fromCharCode(92), " ")
                  .slice(0, 45);
              const q = `intitle:"${clean(book.title)}" inauthor:"${clean(metadata?.authors[0] || book.author)}"`;
              const r = await api<{ warning: string | null; hasMore: boolean }>(
                `/books/search?q=${encodeURIComponent(q)}&language=${encodeURIComponent(language)}&details=1&startIndex=${importIndex}`,
                {
                  signal: AbortSignal.any([
                    controller.signal,
                    AbortSignal.timeout(15000),
                  ]),
                },
              );
              if (controller.signal.aborted) return;
              setNotice(
                r.warning ||
                  "Google Books checked. Matching editions are listed below.",
              );
              if (!r.warning) {
                setImportIndex((index) => index + 10);
                setHasMoreSources(r.hasMore);
              }
              setRetry((r) => r + 1);
            } catch (e) {
              if (!controller.signal.aborted)
                setImportError(
                  e instanceof Error ? e.message : "Could not find editions.",
                );
            } finally {
              if (!controller.signal.aborted) setImporting(false);
            }
          }}
        >
          {importing
            ? t("Checking Google Books…")
            : hasMoreSources
              ? importIndex
                ? t("Check next Google results")
                : t("Find more editions")
              : t("All Google results checked")}
        </button>
        {notice ? <p role="status">{t(notice)}</p> : null}
        <ErrorMessage message={importError} />
        {importError ? (
          <p className="view-intro">
            {t(
              "Your saved editions are still below. Select Find more editions to try Google Books again.",
            )}
          </p>
        ) : null}
        <ErrorMessage message={error} />
        {error ? (
          <button className="plain-link" onClick={() => setRetry((r) => r + 1)}>
            {t("Retry editions")}
          </button>
        ) : null}
        {loading ? (
          <p role="status">{t("Loading editions…")}</p>
        ) : result ? (
          <>
            <p className="search-source">
              {result.total} {t("matching")}{" "}
              {result.total === 1 ? t("edition") : t("editions")} {t("· Page")}{" "}
              {result.page} {t("of")} {result.pages}
            </p>
            {!result.items.length ? (
              <p className="empty-state">
                {t(
                  "No matching editions in this language yet. Try another language or find more editions.",
                )}
              </p>
            ) : (
              <div className="edition-grid">
                {result.items.map((item) => (
                  <article className="edition-card" key={item.book.id}>
                    <div className="edition-card-heading">
                      <Cover book={item.book} small />
                      <div>
                        <h3>{item.book.title}</h3>
                        <p>{item.book.author}</p>
                      </div>
                    </div>
                    <p className="edition-card-brief">
                      {[
                        item.metadata?.language
                          ? languageName(item.metadata.language)
                          : null,
                        item.book.year || null,
                        item.book.pages
                          ? `${item.book.pages} ${t("pages")}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || t("Edition details")}
                    </p>
                    {item.book.id === book.id ? (
                      <span className="tag tag-sage">
                        {t("Currently viewing")}
                      </span>
                    ) : (
                      <a
                        className="outline-btn"
                        href={
                          "#book/" +
                          item.book.id +
                          (language
                            ? "?language=" + encodeURIComponent(language)
                            : "")
                        }
                      >
                        {t("Choose this edition")}
                      </a>
                    )}
                  </article>
                ))}
              </div>
            )}
            <nav className="account-actions" aria-label={t("Edition pages")}>
              <button
                className="outline-btn"
                disabled={result.page <= 1}
                onClick={() => navigate(language, result.page - 1)}
              >
                {t("Previous editions")}
              </button>
              <button
                className="outline-btn"
                disabled={result.page >= result.pages}
                onClick={() => navigate(language, result.page + 1)}
              >
                {t("Next editions")}
              </button>
            </nav>
          </>
        ) : null}
      </div>
    </details>
  );
}
