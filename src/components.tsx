import { reasonText, t, uiLanguage } from "./i18n";
import { PublicScore } from "./StarRating";
import "./icons.css";
import { api } from "./api";
import { RatingStars } from "./StarRating";
import { CommentActions } from "./CommentActions";
import { createPortal } from "react-dom";
import { ReportButton } from "./SocialSafety";
import { ReaderName } from "./ShelvesBadge";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormHTMLAttributes,
  type ReactNode,
} from "react";
import type { Book, Post, User, Comment } from "../shared/types";
export function Icon({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    chart: (
      <>
        <path d="M4 3v17h17M8 16v-5m5 5V7m5 9v-9" />
      </>
    ),
    shield: (
      <>
        <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    target: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1" />
      </>
    ),
    globe: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a17 17 0 0 1 0 18 17 17 0 0 1 0-18Z" />
      </>
    ),
    monitor: (
      <>
        <rect x="3" y="4" width="18" height="13" rx="2" />
        <path d="M8 21h8m-4-4v4" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2" />
      </>
    ),
    flower: (
      <>
        <path d="M12 9c-6-10-12 0-4 3-10 5 0 12 4 3 5 9 14 2 4-3 8-4 1-13-4-3Z" />
        <circle cx="12" cy="12" r="2" />
      </>
    ),
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 6 9 7 9-7" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      </>
    ),
    home: <path d="m3 10 9-7 9 7v10H15v-7H9v7H3Z" />,
    search: (
      <>
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 5 5" />
      </>
    ),
    shelves: (
      <>
        <path d="M5 3h14v18H7a2 2 0 0 1-2-2zM5 18h14M9 7h6M9 10h6" />
      </>
    ),
    journal: (
      <>
        <path d="m4 16-.8 5 5-1L21 7l-4-4zM14 6l4 4" />
      </>
    ),
    community: (
      <>
        <circle cx="9" cy="7" r="3" />
        <path d="M3 20v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6M19 20v-3a6 6 0 0 0-2-4" />
      </>
    ),
    profile: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M4 21c0-9 16-9 16 0" />
      </>
    ),
    leaf: (
      <>
        <path d="M4 21C12 15 18 9 20 3M8 17C3 11 7 6 12 7c0 5-1 8-4 10ZM13 12C11 5 17 2 21 3c0 5-3 8-8 9Z" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    more: (
      <>
        <circle cx="5" cy="12" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
        <circle cx="19" cy="12" r="1.5" />
      </>
    ),
    close: <path d="M5 5l14 14M19 5 5 19" />,
    camera: (
      <>
        <path d="M3 7h4l2-3h6l2 3h4v13H3Z" />
        <circle cx="12" cy="13" r="3.5" />
      </>
    ),
    expand: <path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6" />,
    check: <path d="m4 12 5 5L20 6" />,
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    arrowUp: <path d="M12 20V4m-6 6 6-6 6 6" />,
    arrowUpRight: <path d="M6 18 18 6M8 6h10v10" />,
    moon: <path d="M20.9 13.2A9 9 0 0 1 10.8 3.1 9 9 0 1 0 20.9 13.2Z" />,
    sun: (
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />
    ),
    back: <path d="m10 5-7 7 7 7M3 12h18" />,
    lock: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
      </>
    ),
    share: (
      <>
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="5" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m9 10 6-3M9 14l6 3" />
      </>
    ),
    trash: <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />,
    flag: <path d="M5 21V3c5-3 9 3 14 0v10c-5 3-9-3-14 0" />,
    chevron: <path d="m8 10 4 4 4-4" />,
    comment: <path d="M21 11a9 9 0 0 1-9 9H4l-2 2V11a9 9 0 0 1 19 0Z" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5M20 12a8 8 0 0 0-14-5M4 12a8 8 0 0 0 14 5" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7h.01" />
      </>
    ),
    star: (
      <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" />
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M10 2h4l.7 2.4 1.4.6 2.2-1.2 2.8 2.8-1.2 2.2.6 1.4L22 10v4l-2.4.7-.6 1.4 1.2 2.2-2.8 2.8-2.2-1.2-1.4.6L14 22h-4l-.7-2.4-1.4-.6-2.2 1.2-2.8-2.8 1.2-2.2-.6-1.4L2 14v-4l2.4-.7.6-1.4-1.2-2.2 2.8-2.8 2.2 1.2 1.4-.6Z" />
      </>
    ),
    sparkles: (
      <path d="m10 3 2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4ZM20 2v5M17.5 4.5h5" />
    ),
    heart: <path d="M20 5c-4-4-8 1-8 1S8 1 4 5c-5 5 8 15 8 15s13-10 8-15Z" />,
  };
  return (
    <svg
      className="shelves-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name] || paths.shelves}
    </svg>
  );
}
export function Avatar({ name, src }: { name: string; src?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (src && !failed)
    return (
      <img
        className="avatar avatar-you avatar-image"
        src={src}
        alt=""
        onError={() => setFailed(true)}
      />
    );
  return (
    <span
      className={`avatar avatar-you avatar-tone-${Array.from(name).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 5}`}
      aria-hidden="true"
    >
      {name[0]?.toUpperCase() || t("R")}
    </span>
  );
}
export function Dialog({
  title,
  onClose,
  children,
  dirty = false,
  className,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  dirty?: boolean;
  className?: string;
}) {
  const [confirmClose, setConfirmClose] = useState(false);
  const requestClose = () => (dirty ? setConfirmClose(true) : onClose());
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = requestClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current!;
    dialog.showModal();
    return () => {
      dialog.close();
      previous?.focus();
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      className={className ? `book-dialog ${className}` : "book-dialog"}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        closeRef.current();
      }}
    >
      <div className="dialog-topline">
        <button
          className="app-dialog-close"
          onClick={requestClose}
          aria-label={t("Close dialog")}
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
      {confirmClose && (
        <Dialog
          title={t("Discard changes?")}
          onClose={() => setConfirmClose(false)}
        >
          <h2>{t("Discard changes?")}</h2>
          <p>{t("Your unsaved changes will be lost.")}</p>
          <div className="list-actions">
            <button
              className="outline-btn"
              autoFocus
              onClick={() => setConfirmClose(false)}
            >
              {t("Keep editing")}
            </button>
            <button className="primary-btn" onClick={onClose}>
              {t("Discard changes")}
            </button>
          </div>
        </Dialog>
      )}
    </dialog>,
    document.body,
  );
}
export function Cover({
  book,
  small = false,
}: {
  book: Book;
  small?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [book.cover]);
  return book.cover && !failed ? (
    <img
      className={small ? "real-cover small-cover" : "real-cover"}
      src={book.cover}
      alt={`${book.title} ${t("cover")}`}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : (
    <PaperCover book={book} small={small} />
  );
}
export function PaperCover({
  book,
  small = false,
  hidden = false,
}: {
  book: Book;
  small?: boolean;
  hidden?: boolean;
}) {
  return (
    <div
      className={`${small ? "mini-cover" : "large-cover"} paper-cover color-${book.color} ${hidden ? "cover-hidden" : ""}`}
      aria-hidden="true"
    >
      <span className="cover-small">{t("A SHELVES PICK")}</span>
      <strong title={book.title}>{book.title.toUpperCase()}</strong>
      <span className="cover-flower">
        <Icon name="flower" />
      </span>
      <small>{book.author.toUpperCase()}</small>
    </div>
  );
}
export function BookCard({
  book,
  reason,
  onOpen,
  onFeedback,
  feedbackBusy,
}: {
  book: Book;
  reason?: string;
  onOpen: (b: Book) => void;
  onFeedback?: (b: Book, signal: "more" | "less") => void;
  feedbackBusy?: boolean;
}) {
  return (
    <article className="book-tile">
      <a
        className="book-open"
        href={`#book/${book.id}`}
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
          onOpen(book);
        }}
        aria-label={`${t("Open")} ${book.title}`}
      >
        <Cover book={book} />
        <h3>{book.title}</h3>
      </a>
      <p>{book.author}</p>
      <PublicScore score={book.publicScore} />
      <span className="tag tag-sage">{t(book.genre)}</span>
      {reason ? (
        <p className="recommendation-reason">
          <Icon name="sparkles" /> {reasonText(reason)}
        </p>
      ) : null}
      {onFeedback ? (
        <RecommendationActions
          book={book}
          onFeedback={onFeedback}
          disabled={feedbackBusy}
        />
      ) : null}
    </article>
  );
}
export function RecommendationActions({
  book,
  onFeedback,
  disabled,
}: {
  book: Book;
  onFeedback: (book: Book, signal: "more" | "less") => void;
  disabled?: boolean;
}) {
  return (
    <div
      className="recommendation-actions"
      aria-label={`${t("Tune picks like")} ${book.title}`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onFeedback(book, "more")}
        aria-label={`${t("More like")} ${book.title}`}
        title={`${t("More like")} ${book.title}`}
      >
        <Icon name="sparkles" /> <span>{t("More")}</span>
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onFeedback(book, "less")}
        aria-label={`${t("Not for me:")} ${book.title}`}
        title={`${t("Not for me:")} ${book.title}`}
      >
        <Icon name="close" /> <span>{t("Pass")}</span>
      </button>
    </div>
  );
}
export function PostCard({
  post,
  user,
  onLike,
  onComment,
  onDelete,
  onEdit,
  compact = false,
}: {
  post: Post;
  user: User | null;
  onLike: (p: Post) => void;
  onComment: (p: Post) => void;
  onDelete: (p: Post) => void;
  onEdit?: (p: Post) => void;
  compact?: boolean;
}) {
  const intent = useRef<boolean | null>(null);
  const [pulse, setPulse] = useState<"like" | "unlike" | undefined>();
  useEffect(() => {
    if (intent.current === post.liked) {
      setPulse(post.liked ? "like" : "unlike");
      intent.current = null;
    }
  }, [post.liked]);
  const [comments, setComments] = useState(post.comments);
  const [nextComments, setNextComments] = useState(post.commentsCursor),
    [commentCount, setCommentCount] = useState(
      post.commentCount ?? post.comments.length,
    ),
    [commentsBusy, setCommentsBusy] = useState(false),
    [commentsError, setCommentsError] = useState("");
  const commentsRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    commentsRequest.current?.abort();
    commentsRequest.current = null;
    setComments(post.comments);
    setNextComments(post.commentsCursor);
    setCommentCount(post.commentCount ?? post.comments.length);
    setCommentsBusy(false);
    setCommentsError("");
    return () => commentsRequest.current?.abort();
  }, [post.comments, post.commentsCursor, post.commentCount, user?.id]);
  async function olderComments() {
    if (!nextComments || commentsRequest.current) return;
    const controller = new AbortController();
    commentsRequest.current = controller;
    setCommentsBusy(true);
    setCommentsError("");
    try {
      const page = await api<{
        items: Comment[];
        nextCursor: string | null;
        total: number;
      }>(
        `/posts/${post.id}/comments?before=${encodeURIComponent(nextComments)}`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        },
      );
      if (!controller.signal.aborted) {
        setComments((old) => [
          ...old,
          ...page.items.filter((c) => !old.some((x) => x.id === c.id)),
        ]);
        setNextComments(page.nextCursor);
        setCommentCount(page.total);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setCommentsError(
          e instanceof Error ? e.message : "Could not load older notes.",
        );
    } finally {
      if (!controller.signal.aborted) {
        setCommentsBusy(false);
        commentsRequest.current = null;
      }
    }
  }
  const conversation = (
    <>
      {[...comments].reverse().map((c) => (
        <div className="comment-line" key={c.id}>
          <strong>{c.displayName}</strong> <span>{c.body}</span>
          {user?.id === c.userId ? (
            <CommentActions
              comment={c}
              onSaved={(body) => {
                if (body === null) setCommentCount((n) => Math.max(0, n - 1));
                setComments((old) =>
                  body === null
                    ? old.filter((x) => x.id !== c.id)
                    : old.map((x) => (x.id === c.id ? { ...x, body } : x)),
                );
              }}
            />
          ) : null}
          {user && user.id !== c.userId ? (
            <ReportButton kind="comment" targetId={c.id} />
          ) : null}
        </div>
      ))}
      <ErrorMessage message={commentsError} />
      {commentsBusy ? (
        <p role="status">{t("Loading older notes…")}</p>
      ) : nextComments ? (
        <button className="outline-btn" onClick={() => void olderComments()}>
          {commentsError ? t("Try again") : t("Load older notes")}
        </button>
      ) : null}
    </>
  );
  const content = (
    <>
      <p className={`post-copy ${post.kind === "quote" ? "quote-copy" : ""}`}>
        {post.body}
      </p>
      {compact ? (
        commentCount > 0 ? (
          <details className="post-conversation">
            <summary>
              {commentCount} {commentCount === 1 ? t("note") : t("notes")}{" "}
              {t("in this conversation")}
            </summary>
            {conversation}
          </details>
        ) : null
      ) : (
        conversation
      )}
    </>
  );
  return (
    <article className={`post-card ${compact ? "social-post" : ""}`}>
      {compact && post.feedReason ? (
        <p className="post-feed-reason">
          <Icon name="sparkles" />
          {t(post.feedReason)}
        </p>
      ) : null}
      <div className="post-head">
        <Avatar
          name={post.displayName}
          src={
            post.avatarVersion
              ? `/api/readers/${post.userId}/images/avatar?v=${post.avatarVersion}`
              : undefined
          }
        />
        <div className="post-author">
          <a className="reader-link" href={`#reader/${post.userId}`}>
            <strong>
              <ReaderName name={post.displayName} verified={post.isAdmin} />
            </strong>
          </a>
          <small>
            @{post.username} ·{" "}
            {new Date(post.createdAt).toLocaleDateString(
              uiLanguage() === "bg" ? "bg-BG" : undefined,
            )}
          </small>
        </div>
        <span className="tag tag-sage">{t(post.kind)}</span>
      </div>
      {post.rating > 0 ? (
        <p
          className="review-rating"
          aria-label={`${post.rating} ${t("out of 5 stars")}`}
        >
          <RatingStars rating={post.rating} />{" "}
          <span>
            {post.rating}/5{post.editedAt ? t(" · edited") : ""}
          </span>
        </p>
      ) : null}
      {post.containsSpoilers ? (
        <details className="spoiler-review">
          <summary>{t("Contains spoilers — reveal review and notes")}</summary>
          {content}
        </details>
      ) : (
        content
      )}
      {post.bookTitle ? (
        <div className={`post-book-chip ${compact ? "post-book-preview" : ""}`}>
          {compact ? null : <>{t("Reading alongside:")} </>}
          {post.bookId ? (
            <a href={`#book/${post.bookId}`}>
              {compact && post.bookCover ? (
                <img
                  src={post.bookCover}
                  alt=""
                  loading="lazy"
                  width="52"
                  height="78"
                  onError={(e) => {
                    e.currentTarget.hidden = true;
                  }}
                />
              ) : null}
              <span>
                <strong>{post.bookTitle}</strong>
                {compact && post.bookAuthor ? (
                  <small>{post.bookAuthor}</small>
                ) : null}
              </span>
            </a>
          ) : (
            <strong>{post.bookTitle}</strong>
          )}
        </div>
      ) : null}
      <div className="post-actions">
        <button
          className={`like-btn ${post.liked ? "liked" : ""}`}
          data-pulse={pulse}
          onClick={() => {
            if (
              user &&
              !window.matchMedia("(prefers-reduced-motion: reduce)").matches
            )
              intent.current = !post.liked;
            onLike(post);
          }}
          onAnimationEnd={(event) => {
            if (
              event.animationName === "heart-pop" ||
              event.animationName === "heart-release"
            )
              setPulse(undefined);
          }}
          aria-pressed={post.liked}
          aria-label={
            compact
              ? `${t(post.liked ? "Remove appreciation" : "Appreciate post")} (${post.likes})`
              : undefined
          }
          title={t(post.liked ? "Remove appreciation" : "Appreciate post")}
        >
          <span className="like-mark" aria-hidden="true">
            <Icon name="heart" />
            <i />
          </span>
          <b>{post.likes}</b> {compact ? null : t("appreciations")}
        </button>
        <button
          className="comment-btn"
          onClick={() => onComment(post)}
          aria-label={
            compact ? `${t("Add a note")} (${commentCount})` : undefined
          }
          title={compact ? t("Add a note") : undefined}
        >
          {compact ? <Icon name="comment" /> : null}
          {commentCount} {compact ? null : t("notes")}
        </button>
        {user && user.id !== post.userId ? (
          <ReportButton kind="post" targetId={post.id} compact={compact} />
        ) : null}
        {user?.id === post.userId ? (
          <>
            {post.kind === "review" && post.bookId && onEdit ? (
              <button className="edit-review" onClick={() => onEdit(post)}>
                {t("Edit review")}
              </button>
            ) : null}
            <button className="delete-post" onClick={() => onDelete(post)}>
              {t("Delete post")}
            </button>
          </>
        ) : null}
      </div>
    </article>
  );
}
export function ErrorMessage({ message }: { message: string }) {
  return message ? (
    <p className="form-error" role="alert">
      {t(message)}
    </p>
  ) : null;
}
// Keep platform constraints, but present errors inside the application.
export function Form({
  onSubmit,
  children,
  ...props
}: FormHTMLAttributes<HTMLFormElement>) {
  const errorId = useId();
  const [message, setMessage] = useState("");
  function clear(form: HTMLFormElement) {
    for (const field of Array.from(form.elements)) {
      if (field.getAttribute("aria-describedby") === errorId) {
        field.removeAttribute("aria-invalid");
        field.removeAttribute("aria-describedby");
      }
    }
  }
  return (
    <form
      {...props}
      noValidate
      onInput={(e) => {
        clear(e.currentTarget);
        setMessage("");
      }}
      onSubmit={(e) => {
        clear(e.currentTarget);
        const invalid = Array.from(e.currentTarget.elements).find(
          (
            field,
          ): field is
            HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
            (field instanceof HTMLInputElement ||
              field instanceof HTMLTextAreaElement ||
              field instanceof HTMLSelectElement) &&
            !field.validity.valid,
        );
        if (invalid) {
          e.preventDefault();
          invalid.setAttribute("aria-invalid", "true");
          invalid.setAttribute("aria-describedby", errorId);
          setMessage(
            uiLanguage() === "bg"
              ? invalid.validity.valueMissing
                ? "Попълни това поле."
                : invalid.type === "email"
                  ? "Въведи валиден имейл адрес."
                  : invalid.validity.rangeOverflow ||
                      invalid.validity.rangeUnderflow
                    ? "Стойността е извън допустимите граници."
                    : "Провери въведената стойност."
              : invalid.validationMessage,
          );
          invalid.focus();
          invalid.scrollIntoView({ block: "center" });
        } else {
          setMessage("");
          onSubmit?.(e);
        }
      }}
    >
      {message ? (
        <p id={errorId} className="form-error" role="alert">
          {t(message)}
        </p>
      ) : null}
      {children}
    </form>
  );
}
