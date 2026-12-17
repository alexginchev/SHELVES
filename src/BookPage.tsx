import { formatRating, t, uiLanguage } from "./i18n";
import { BookStrip } from "./BookStrip";
import { BookEditions, EditionFacts } from "./BookEditions";
import type { BookMetadata } from "../shared/book-metadata";
import { useCallback, useEffect, useState, useRef } from "react";
import { AddToList } from "./AddToList";
import { BrandLoading } from "./SiteIdentity";
import type { Book, BookSummary, Post, Reading, User } from "../shared/types";
import { api, json } from "./api";
import {
  Cover,
  Form,
  PostCard,
  Dialog,
  ErrorMessage,
  Icon,
} from "./components";
import type { FormEvent } from "react";
import { useCursorPages } from "./useCursorPages";
import { ActivityMore } from "./PagedFeed";
import {
  seriesGuides,
  seriesPosition,
  workIdentity,
} from "../shared/book-identity";
import { RatingStars, StarRatingInput } from "./StarRating";
const emptyReviews: {
  items: Post[];
  mine: Post | null;
  nextCursor: string | null;
} = { items: [], mine: null, nextCursor: null };
export function PublicReviewDialog({
  book,
  mine,
  onClose,
  onSaved,
}: {
  book: Book;
  mine: Post | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [ratingError, setRatingError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const rating = Number(data.get("rating"));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setRatingError("Choose a star rating before publishing.");
      e.currentTarget
        .querySelector<HTMLInputElement>('input[name="rating"]')
        ?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(
        `/books/${book.id}/review`,
        json("PUT", {
          body: data.get("body"),
          rating,
          containsSpoilers: data.get("spoilers") === "on",
        }),
      );
      await onSaved();
      onClose();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Your review could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={mine ? t("Edit public review") : t("Write a public review")}
      onClose={onClose}
    >
      <h2>{mine ? t("Edit review") : t("Write a review")}</h2>
      <p>
        {book.title} · {book.author}
      </p>
      <Form noValidate onSubmit={submit}>
        <StarRatingInput
          initial={mine?.rating || 0}
          label={t("Public star rating")}
          allowNone={false}
          disabled={busy}
          error={ratingError}
          onChange={() => setRatingError("")}
        />
        <label>
          {t("Public review")}
          <textarea
            className="resize-none"
            name="body"
            required
            maxLength={1200}
            defaultValue={mine?.body || ""}
            placeholder={t("Tell other readers what made this book memorable.")}
          />
        </label>
        <label className="shelf-check">
          <input
            type="checkbox"
            name="spoilers"
            defaultChecked={mine?.containsSpoilers}
          />
          {t("This review contains spoilers")}
        </label>
        <p className="local-note">
          {t("Your review and rating will be public.")}
        </p>
        <ErrorMessage message={error} />
        <button className="primary-btn" disabled={busy}>
          {busy ? (
            t("Publishing…")
          ) : mine ? (
            <>
              {t("Save public review changes")} <Icon name="arrowUpRight" />
            </>
          ) : (
            <>
              {t("Publish review")} <Icon name="arrowUpRight" />
            </>
          )}
        </button>
      </Form>
    </Dialog>
  );
}
export function BookPage({
  id,
  user,
  record: savedRecord,
  library,
  revision,
  onRead,
  onAuth,
  onChanged,
}: {
  id: string;
  user: User | null;
  record?: Reading;
  library: Reading[];
  revision: number;
  onRead: (b: Book) => void;
  onAuth: () => void;
  onChanged: () => Promise<void>;
}) {
  const [data, setData] = useState<{
      book: Book;
      summary: BookSummary;
      distribution: number[];
      metadata: BookMetadata | null;
    } | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [review, setReview] = useState(false),
    [addingToList, setAddingToList] = useState(false),
    [deletePost, setDeletePost] = useState<Post | null>(null),
    [comment, setComment] = useState<Post | null>(null),
    [busy, setBusy] = useState(false),
    [dialogError, setDialogError] = useState(""),
    [copied, setCopied] = useState(false);
  const [related, setRelated] = useState<{
    similar: Book[];
    byAuthor: Book[];
    volumes: Record<number, string>;
  }>();
  useEffect(() => {
    const c = new AbortController();
    api<NonNullable<typeof related>>("/books/" + id + "/related", {
      signal: c.signal,
    })
      .then(setRelated)
      .catch(() => {});
    return () => c.abort();
  }, [id, user?.id, revision]);
  const [params, setParams] = useState(location.hash.split("?")[1] || "");
  const [reviewRevision, setReviewRevision] = useState(0);
  useEffect(() => {
    const update = () => setParams(location.hash.split("?")[1] || "");
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const query = new URLSearchParams(params);
  const reviewSort =
    query.get("reviewSort") === "appreciated" ? "appreciated" : "recent";
  const reviewFilter =
    query.get("reviewFilter") === "following" ? "following" : "all";
  const reviews = useCursorPages(
    `/books/${id}/reviews?sort=${reviewSort}&filter=${reviewFilter}`,
    revision + reviewRevision,
    emptyReviews,
    reviewFilter !== "following" || !!user,
    user?.id,
  );
  function changeReviewFilter(name: string, value: string) {
    const next = new URLSearchParams(location.hash.split("?")[1] || "");
    next.set(name, value);
    location.hash = `book/${id}?${next}`;
  }
  const generation = useRef(0);
  const detailController = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    const version = ++generation.current;
    detailController.current?.abort();
    const controller = new AbortController();
    detailController.current = controller;
    const options = {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    };
    setError("");
    try {
      const detail = await api<{
        book: Book;
        summary: BookSummary;
        distribution: number[];
        metadata: BookMetadata | null;
      }>(`/books/${id}?cached=1`, options);
      if (version === generation.current) {
        setData(detail);
        const b = detail.book,
          m = detail.metadata;
        if (
          id.startsWith("gb_") &&
          (!b.cover ||
            !b.pages ||
            !b.year ||
            b.author === "Unknown author" ||
            b.description === "No description supplied for this edition." ||
            !m?.tags.length ||
            !m.publisher ||
            !m.language)
        ) {
          // Saved details remain usable while the provider fills missing fields.
          void api<typeof detail>(`/books/${id}`, options)
            .then((enriched) => {
              if (version === generation.current && !controller.signal.aborted)
                setData(enriched);
            })
            .catch(() => {
              /* Provider recovery is optional; keep the saved record. */
            });
        }
      }
    } catch (e) {
      if (version === generation.current)
        setError(e instanceof Error ? e.message : "Could not open this book.");
    } finally {
      if (version === generation.current) setLoading(false);
    }
  }, [id]);
  // The key on this page resets book-specific state during navigation.
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
      detailController.current?.abort();
    };
  }, [load, revision, user?.id]);
  const changed = async () => {
    await onChanged();
    await load();
  };
  async function shareStars(saved: Reading) {
    setBusy(true);
    setError("");
    try {
      await api(
        `/library/${saved.bookId}/stars`,
        json("PATCH", { rating: saved.rating, share: !saved.shareRating }),
      );
      await changed();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not change your rating visibility.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function like(post: Post) {
    if (!user) {
      onAuth();
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      await api(`/posts/${post.id}/like`, {
        method: post.liked ? "DELETE" : "PUT",
      });
      await changed();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not update appreciation.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function deleteReview() {
    if (!deletePost) return;
    setBusy(true);
    setDialogError("");
    try {
      await api(`/posts/${deletePost.id}`, { method: "DELETE" });
      await changed();
      setDeletePost(null);
    } catch (e) {
      setDialogError(
        e instanceof Error ? e.message : "Could not delete your review.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function addComment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!comment) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setDialogError("");
    try {
      await api(
        `/posts/${comment.id}/comments`,
        json("POST", { body: form.get("body") }),
      );
      await changed();
      setComment(null);
    } catch (e) {
      setDialogError(
        e instanceof Error ? e.message : "Could not add your note.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <section className="view-panel" role="status">
        <BrandLoading label={t("Opening this story…")} />
      </section>
    );
  const record =
    savedRecord ||
    (data
      ? library.find(
          (entry) => workIdentity(entry.book) === workIdentity(data.book),
        )
      : undefined);
  if (!data)
    return (
      <section className="view-panel">
        <h2>{t("A page we could not find.")}</h2>
        <ErrorMessage message={error} />
        <button className="outline-btn" onClick={() => void load()}>
          {t("Try again")}
        </button>
        <a className="plain-link" href="#discover">
          {t("Back to discovery")} <Icon name="arrowUpRight" />
        </a>
      </section>
    );
  const { book, summary } = data;
  const series = seriesPosition(book);
  const guide = seriesGuides.find((g) => g.key === series?.series);
  const stepTitles =
    data.metadata?.language === "bg" ? guide?.bg : guide?.titles;
  const progress = new Map(
    library.flatMap((row) => {
      const pos = seriesPosition(row.book);
      return pos && pos.series === series?.series
        ? [[pos.position, row] as const]
        : [];
    }),
  );
  return (
    <>
      <section className="view-panel book-page">
        <a className="plain-link book-page-back" href="#discover">
          <Icon name="back" /> {t("Discover books")}
        </a>
        <div className="book-page-hero">
          <div className="book-page-cover">
            <Cover book={book} />
          </div>
          <div className="book-page-overview">
            <div className="book-page-meta-line">
              <span>{t(book.genre)}</span>
              {book.year ? <span>{book.year}</span> : null}
            </div>
            <h2>{book.title}</h2>
            <p className="book-page-author">
              {(data.metadata?.authors.length
                ? data.metadata.authors
                : [book.author]
              ).map((name, i) => (
                <span key={name}>
                  {i ? ", " : ""}
                  <a
                    className="plain-link"
                    href={`#author?name=${encodeURIComponent(name)}`}
                  >
                    {name}
                  </a>
                </span>
              ))}
            </p>
            <p className="community-score">
              {summary.averageRating !== null ? (
                <>
                  <RatingStars rating={summary.averageRating} />
                  <strong>{formatRating(summary.averageRating)}</strong>
                  <span>
                    {summary.starTotal}{" "}
                    {summary.starTotal === 1 ? t("star") : t("stars")}{" "}
                    {t("from")} {summary.ratingCount}{" "}
                    {uiLanguage() === "bg" && summary.ratingCount === 1
                      ? "публична"
                      : t("public")}{" "}
                    {summary.ratingCount === summary.reviewCount
                      ? summary.ratingCount === 1
                        ? t("review")
                        : t("reviews")
                      : summary.ratingCount === 1
                        ? t("rating")
                        : t("ratings")}
                  </span>
                </>
              ) : (
                <span>{t("Be the first to share a public rating.")}</span>
              )}
            </p>
            {record?.rating &&
            record.bookId === book.id &&
            !reviews.mine &&
            !reviews.busy &&
            !reviews.error ? (
              <div className="saved-stars">
                <span>
                  {t("Your")} {record.rating}
                  {t("/5 rating is")}{" "}
                  {record.shareRating
                    ? t("included in the public score")
                    : t("private")}
                  .
                </span>
                <button
                  className="plain-link"
                  disabled={busy}
                  onClick={() => void shareStars(record)}
                >
                  {record.shareRating
                    ? t("Make stars private")
                    : t("Share stars only")}
                </button>
              </div>
            ) : null}
            <div className="book-page-actions">
              <button className="primary-btn" onClick={() => onRead(book)}>
                {record ? (
                  <>
                    {t("Update reading")} <Icon name="arrowUpRight" />
                  </>
                ) : (
                  <>
                    {t("Add to my library")} <Icon name="arrowUpRight" />
                  </>
                )}
              </button>
              <button
                className="book-page-icon-action"
                onClick={() => (user ? setAddingToList(true) : onAuth())}
                aria-label={t("Add to list")}
                title={t("Add to list")}
              >
                <Icon name="plus" />
              </button>
              <button
                className="book-page-icon-action"
                aria-label={copied ? t("Link copied") : t("Copy book link")}
                title={copied ? t("Link copied") : t("Copy book link")}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    setCopied(true);
                  } catch {
                    setError(
                      "Copy this page address from your browser to share it.",
                    );
                  }
                }}
              >
                <Icon name="share" />
              </button>
            </div>
          </div>
        </div>
        {guide && stepTitles && series && series.position > 0 ? (
          <section
            className="series-trail"
            aria-label={guide.name + " reading order"}
          >
            <div>
              <span className="section-kicker">{t("READING ORDER")}</span>
              <h3>{guide.name}</h3>
              <p>
                {
                  [...progress.values()].filter((r) => r.status === "Finished")
                    .length
                }{" "}
                {t("of")} {stepTitles.length} {t("finished")}
              </p>
            </div>
            <ol>
              {stepTitles.map((title, index) => {
                const number = index + 1;
                const row = progress.get(number);
                const finished = row?.status === "Finished";
                const target = row?.bookId || related?.volumes[number];
                const href = target
                  ? "#book/" + target
                  : "#catalog?q=" + encodeURIComponent(title);
                return (
                  <li
                    key={title}
                    className={`${number === series.position ? "current" : ""} ${finished ? "finished" : ""}`}
                  >
                    <span>
                      {finished ? (
                        <>
                          <Icon name="check" />
                          <span className="sr-only">{t("Finished")}</span>
                        </>
                      ) : (
                        number.toString().padStart(2, "0")
                      )}
                    </span>
                    <small>
                      {number === series.position ? (
                        <strong aria-current="step">{title}</strong>
                      ) : (
                        <a href={href}>{title}</a>
                      )}
                    </small>
                    {row?.status === "Currently reading" ? (
                      <small>
                        {t("Reading · p.")} {row.page}
                      </small>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
        <div className="book-page-body">
          <div className="book-page-description">
            <h3>{t("About this book")}</h3>
            <p className="book-description">{book.description}</p>
          </div>
          <aside className="book-page-facts" aria-label={t("Book details")}>
            {record ? (
              <p className="private-reading-status">
                <strong>{t("Your reading")}</strong>
                <span>
                  {t(record.status)}
                  {record.rating ? (
                    <RatingStars rating={record.rating} />
                  ) : null}
                  {record.page ? ` · ${t("page")} ${record.page}` : ""}
                </span>
              </p>
            ) : null}
            {book.pages ? (
              <p className="book-page-length">
                <strong>{t("Length")}</strong>
                <span>
                  {book.pages} {t("pages")}
                </span>
              </p>
            ) : null}
            {data.metadata ? (
              <details className="edition-details">
                <summary>{t("Publication details")}</summary>
                <EditionFacts book={book} metadata={data.metadata} />
                <div className="book-metadata">
                  {data.metadata.tags.map((tag) => (
                    <span className="tag tag-sage" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
                <a
                  className="plain-link"
                  href={
                    data.metadata.provider === "hardcover"
                      ? data.metadata.providerSlug
                        ? `https://hardcover.app/books/${encodeURIComponent(data.metadata.providerSlug)}`
                        : "https://hardcover.app/"
                      : `https://books.google.com/books?id=${encodeURIComponent(data.metadata.providerId)}`
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("Book data from")}{" "}
                  {data.metadata.provider === "hardcover"
                    ? t("Hardcover")
                    : t("Google Books")}{" "}
                  <Icon name="arrowUpRight" />
                </a>
                <p>
                  <a
                    className="plain-link"
                    href={`#author?name=${encodeURIComponent(data.metadata.authors[0] || book.author)}&q=${encodeURIComponent(book.title)}`}
                  >
                    {t("Explore related editions")} <Icon name="arrowUpRight" />
                  </a>
                </p>
              </details>
            ) : null}
            {/^OL\d+W$/.test(book.id) ? (
              <a
                className="plain-link"
                href={`https://openlibrary.org/works/${book.id}`}
                target="_blank"
                rel="noreferrer"
              >
                {t("Book data from Open Library")} <Icon name="arrowUpRight" />
              </a>
            ) : null}
          </aside>
        </div>
        <ErrorMessage message={error} />
      </section>
      {related ? (
        <>
          {(
            [
              [t("More from") + " " + book.author, related.byAuthor],
              [t("Similar books"), related.similar],
            ] as const
          ).map(([title, items]) =>
            items.length ? (
              <section className="view-panel companion-books" key={title}>
                <h3>{title}</h3>
                <BookStrip books={items} />
              </section>
            ) : null,
          )}
        </>
      ) : null}
      <BookEditions key={book.id} book={book} metadata={data.metadata} />
      <section
        className="view-panel book-reviews"
        aria-label={t("Public book reviews")}
      >
        <div className="book-reviews-heading">
          <h2>{t("Reader reviews")}</h2>
          <button
            className="outline-btn"
            disabled={!!user && (reviews.busy || !!reviews.error)}
            onClick={() => (user ? setReview(true) : onAuth())}
          >
            {reviews.mine
              ? t("Edit my public review")
              : t("Write a public review")}
          </button>
        </div>
        {summary.ratingCount > 0 && data.distribution ? (
          <div
            className="rating-spread"
            aria-label={t("Public rating distribution")}
          >
            <div>
              <strong>{formatRating(summary.averageRating)}</strong>
              <RatingStars rating={summary.averageRating ?? 0} />
              <small>
                {summary.ratingCount}{" "}
                {summary.ratingCount === 1 ? t("rating") : t("ratings")}
              </small>
            </div>
            <div>
              {[5, 4, 3, 2, 1].map((n) => (
                <div key={n} className="rating-bar">
                  <span>{n} ★</span>
                  <meter
                    aria-label={n + " " + t("stars")}
                    min={0}
                    max={summary.ratingCount}
                    value={data.distribution[n - 1]}
                  />
                  <b>{data.distribution[n - 1]}</b>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        <details className="review-controls">
          <summary>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 6h16M7 12h10M10 18h4" />
            </svg>
            {t("Sort and filter")}
          </summary>
          <div className="library-tools">
            <label>
              {t("Review order")}
              <select
                value={reviewSort}
                onChange={(e) =>
                  changeReviewFilter("reviewSort", e.target.value)
                }
              >
                <option value="recent">{t("Recent")}</option>
                <option value="appreciated">{t("Most appreciated")}</option>
              </select>
            </label>
            <label>
              {t("Review readers")}
              <select
                value={reviewFilter}
                onChange={(e) =>
                  changeReviewFilter("reviewFilter", e.target.value)
                }
              >
                <option value="all">{t("Everyone")}</option>
                <option value="following">{t("Following")}</option>
              </select>
            </label>
            <button
              className="outline-btn"
              disabled={reviews.busy || busy}
              onClick={() => setReviewRevision((n) => n + 1)}
            >
              {t("Refresh reviews")}
            </button>
          </div>
        </details>
        {reviewSort === "appreciated" ? (
          <p className="local-note">
            {t(
              "Appreciations can change the order. Refresh to see the latest ranking.",
            )}
          </p>
        ) : null}
        {reviewFilter === "following" && !user ? (
          <div className="empty-state">
            <p>{t("Sign in to see reviews from readers you follow.")}</p>
            <button className="outline-btn" onClick={onAuth}>
              {t("Sign in")}
            </button>
          </div>
        ) : (
          <>
            {reviews.items.length ? (
              <p className="local-note" role="status">
                {reviews.items.length}{" "}
                {reviews.items.length === 1 ? t("review") : t("reviews")}
              </p>
            ) : null}
            <div className="feed-list">
              {reviews.items.map((p) => (
                <PostCard
                  key={p.id}
                  post={p}
                  user={user}
                  onLike={(p) => void like(p)}
                  onComment={(p) => {
                    if (user) {
                      setDialogError("");
                      setComment(p);
                    } else onAuth();
                  }}
                  onDelete={(p) => {
                    setDialogError("");
                    setDeletePost(p);
                  }}
                  onEdit={() => setReview(true)}
                />
              ))}
              {!reviews.items.length && !reviews.busy && !reviews.error ? (
                <div className="empty-state">
                  <p>
                    {reviewFilter === "following"
                      ? t(
                          "No reviews from readers you follow for this book yet.",
                        )
                      : t(
                          "This conversation has room for your first impression.",
                        )}
                  </p>
                  {reviewFilter === "following" ? (
                    <a className="plain-link" href="#readers">
                      {t("Find readers")}
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
            <ActivityMore
              activity={reviews}
              moreLabel="Load more reviews"
              loadingLabel={t("Loading reviews…")}
              endLabel={t("You’ve reached the end of these reviews.")}
              disabled={busy}
            />
          </>
        )}
      </section>
      {addingToList && user ? (
        <AddToList
          key={`${book.id}-${user.id}`}
          book={book}
          onClose={() => setAddingToList(false)}
        />
      ) : null}
      {review ? (
        <PublicReviewDialog
          book={book}
          mine={reviews.mine}
          onClose={() => setReview(false)}
          onSaved={changed}
        />
      ) : null}
      {deletePost ? (
        <Dialog
          title={t("Delete public review")}
          onClose={() => setDeletePost(null)}
        >
          <h2>{t("Delete your public review?")}</h2>
          <p>
            {t(
              "This removes its public rating, likes, and conversation. Your private journal is kept.",
            )}
          </p>
          <ErrorMessage message={dialogError} />
          <button
            className="primary-btn"
            disabled={busy}
            onClick={() => void deleteReview()}
          >
            {busy ? t("Deleting…") : t("Delete public review")}
          </button>
        </Dialog>
      ) : null}
      {comment ? (
        <Dialog
          title={t("Leave a little note")}
          onClose={() => setComment(null)}
        >
          <h2>{t("Leave a little note.")}</h2>
          <Form noValidate onSubmit={addComment}>
            <label>
              {t("Your note")}
              <textarea
                className="resize-none"
                name="body"
                required
                maxLength={500}
              />
            </label>
            <p className="local-note">
              {t(
                "This note is public. Notes on spoiler reviews stay behind the spoiler reveal.",
              )}
            </p>
            <ErrorMessage message={dialogError} />
            <button className="primary-btn" disabled={busy}>
              {busy ? (
                t("Adding…")
              ) : (
                <>
                  {t("Add note")} <Icon name="arrowUpRight" />
                </>
              )}
            </button>
          </Form>
        </Dialog>
      ) : null}
    </>
  );
}
