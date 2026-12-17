import { t } from "./i18n";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import type { Book } from "../shared/types";
import { Cover, Icon } from "./components";

type Drag = {
  id: string;
  from: number;
  to: number;
  dy: number;
  height: number;
};
type PointerDrag = Drag & {
  pointer: number;
  startY: number;
  y: number;
  offset: number;
  rootTop: number;
  rows: { top: number; height: number }[];
  handle: HTMLButtonElement;
  moved: boolean;
};
function reorder(books: Book[], id: string, to: number) {
  const from = books.findIndex((book) => book.id === id);
  if (from < 0 || from === to || to < 0 || to >= books.length) return books;
  const next = [...books];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

export function SortableBooks({
  books,
  onChange,
  disabled = false,
}: {
  books: Book[];
  onChange: (books: Book[]) => void;
  disabled?: boolean;
}) {
  const root = useRef<HTMLOListElement>(null);
  const pointer = useRef<PointerDrag | null>(null);
  const keyboard = useRef<{ id: string; original: Book[] } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const frame = useRef(0);
  const instructions = useId();
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function focus(id: string) {
    requestAnimationFrame(() => {
      const row = [
        ...(root.current?.querySelectorAll<HTMLElement>("[data-book-id]") ||
          []),
      ].find((row) => row.dataset.bookId === id);
      row
        ?.querySelector<HTMLButtonElement>(".book-drag-handle")
        ?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }
  function finish(cancel = false) {
    const active = pointer.current;
    if (!active) return;
    pointer.current = null;
    cancelAnimationFrame(frame.current);
    setDrag(null);
    if (active.handle.hasPointerCapture(active.pointer))
      active.handle.releasePointerCapture(active.pointer);
    if (!cancel && active.moved) {
      onChange(reorder(books, active.id, active.to));
      const book = books.find((book) => book.id === active.id)!;
      setNotice(
        `Moved ${book.title} to position ${active.to + 1} of ${books.length}.`,
      );
    } else if (cancel) setNotice("Reordering cancelled. Book order unchanged.");
    focus(active.id);
  }
  function tick() {
    const active = pointer.current;
    if (!active || !root.current) return;
    if (!active.moved) {
      frame.current = requestAnimationFrame(tick);
      return;
    }
    const scroller = root.current.closest("dialog");
    if (scroller) {
      const bounds = scroller.getBoundingClientRect();
      const speed =
        active.y < bounds.top + 60
          ? -12
          : active.y > bounds.bottom - 60
            ? 12
            : 0;
      if (speed) scroller.scrollTop += speed;
    }
    const shift = root.current.getBoundingClientRect().top - active.rootTop;
    const center = active.y - active.offset + active.height / 2;
    let distance = Infinity,
      target = active.from;
    active.rows.forEach((row, index) => {
      const next = Math.abs(center - (row.top + shift + row.height / 2));
      if (next < distance) {
        distance = next;
        target = index;
      }
    });
    active.to = target;
    active.dy = active.y - active.startY - shift;
    setDrag((old) =>
      old && old.to === active.to && Math.abs(old.dy - active.dy) < 0.5
        ? old
        : {
            id: active.id,
            from: active.from,
            to: active.to,
            dy: active.dy,
            height: active.height,
          },
    );
    frame.current = requestAnimationFrame(tick);
  }
  function start(
    event: PointerEvent<HTMLButtonElement>,
    book: Book,
    index: number,
  ) {
    if (
      disabled ||
      books.length < 2 ||
      event.button !== 0 ||
      !event.isPrimary ||
      pointer.current
    )
      return;
    event.preventDefault();
    keyboard.current = null;
    setPicked(null);
    const handle = event.currentTarget;
    handle.focus({ preventScroll: true });
    const rows = [...root.current!.children].map((row) =>
      row.getBoundingClientRect(),
    );
    pointer.current = {
      id: book.id,
      from: index,
      to: index,
      dy: 0,
      height: rows[index].height,
      pointer: event.pointerId,
      startY: event.clientY,
      y: event.clientY,
      offset: event.clientY - rows[index].top,
      rootTop: root.current!.getBoundingClientRect().top,
      rows,
      handle,
      moved: false,
    };
    handle.setPointerCapture(event.pointerId);
    setDrag({
      id: book.id,
      from: index,
      to: index,
      dy: 0,
      height: rows[index].height,
    });
    frame.current = requestAnimationFrame(tick);
  }
  return (
    <>
      <p className="list-order-hint" id={instructions}>
        {t("Drag to reorder.")}
        <span className="sortable-books-sr">
          {" "}
          {t(
            "Keyboard: press Space to pick up, use arrow keys to move, Enter to drop, or Escape to cancel.",
          )}
        </span>
      </p>
      <ol
        className={`list-editor-books sortable-books ${drag ? "is-dragging" : ""}`}
        ref={root}
        aria-label={t("Books in order")}
      >
        {books.map((book, index) => {
          const active = drag?.id === book.id;
          const shift =
            !drag || active
              ? 0
              : drag.from < drag.to && index > drag.from && index <= drag.to
                ? -(drag.height + 8)
                : drag.from > drag.to && index >= drag.to && index < drag.from
                  ? drag.height + 8
                  : 0;
          return (
            <li
              key={book.id}
              data-book-id={book.id}
              className={`sortable-book ${active || picked === book.id ? "is-picked" : ""}`}
              style={
                {
                  transform: `translateY(${active ? drag.dy : shift}px)`,
                  zIndex: active ? 2 : undefined,
                } as CSSProperties
              }
            >
              <button
                type="button"
                className="book-drag-handle"
                aria-label={`${t("Reorder")} ${book.title}`}
                aria-describedby={instructions}
                aria-pressed={active || picked === book.id}
                disabled={disabled || books.length < 2}
                title={t("Drag to reorder · Space and arrow keys for keyboard")}
                onPointerDown={(event) => start(event, book, index)}
                onPointerMove={(event) => {
                  if (pointer.current?.pointer === event.pointerId) {
                    pointer.current.y = event.clientY;
                    if (Math.abs(event.clientY - pointer.current.startY) > 4)
                      pointer.current.moved = true;
                  }
                }}
                onPointerUp={(event) => {
                  if (pointer.current?.pointer === event.pointerId) finish();
                }}
                onPointerCancel={() => finish(true)}
                onLostPointerCapture={() => {
                  if (pointer.current) finish(true);
                }}
                onBlur={(event) => {
                  const handle = event.currentTarget;
                  requestAnimationFrame(() => {
                    if (
                      document.activeElement !== handle &&
                      keyboard.current?.id === book.id
                    ) {
                      keyboard.current = null;
                      setPicked(null);
                      setNotice(
                        `Order updated. ${book.title} is at position ${index + 1}.`,
                      );
                    }
                  });
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && pointer.current) {
                    event.preventDefault();
                    event.stopPropagation();
                    finish(true);
                    return;
                  }
                  if ([" ", "Enter"].includes(event.key)) {
                    event.preventDefault();
                    if (keyboard.current?.id === book.id) {
                      keyboard.current = null;
                      setPicked(null);
                      setNotice(
                        `Placed ${book.title} at position ${index + 1}.`,
                      );
                    } else {
                      keyboard.current = { id: book.id, original: [...books] };
                      setPicked(book.id);
                      setNotice(
                        `Picked up ${book.title}. Use arrow keys to move.`,
                      );
                    }
                  }
                  if (keyboard.current?.id !== book.id) return;
                  if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    onChange(keyboard.current.original);
                    keyboard.current = null;
                    setPicked(null);
                    setNotice("Reordering cancelled.");
                    focus(book.id);
                  }
                  if (
                    ["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)
                  ) {
                    event.preventDefault();
                    const to =
                      event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? books.length - 1
                          : Math.max(
                              0,
                              Math.min(
                                books.length - 1,
                                index + (event.key === "ArrowUp" ? -1 : 1),
                              ),
                            );
                    onChange(reorder(books, book.id, to));
                    focus(book.id);
                    setNotice(
                      `${book.title}, position ${to + 1} of ${books.length}.`,
                    );
                  }
                }}
              >
                <svg
                  viewBox="0 0 16 24"
                  width="16"
                  height="24"
                  aria-hidden="true"
                >
                  {[6, 12, 18].flatMap((y) =>
                    [5, 11].map((x) => (
                      <circle
                        key={`${x}-${y}`}
                        cx={x}
                        cy={y}
                        r="1.4"
                        fill="currentColor"
                      />
                    )),
                  )}
                </svg>
              </button>
              <span className="sortable-book-cover" aria-hidden="true">
                <Cover book={book} small />
              </span>
              <span className="sortable-book-copy">
                <strong>{book.title}</strong>
                <small>{book.author}</small>
              </span>
              <span
                className="sortable-book-position"
                aria-label={`${t("Position")} ${index + 1}`}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <button
                type="button"
                className="sortable-book-remove"
                aria-label={`${t("Remove")} ${book.title}`}
                title={t("Remove book")}
                disabled={disabled || Boolean(drag) || Boolean(picked)}
                onClick={() =>
                  onChange(books.filter((entry) => entry.id !== book.id))
                }
              >
                <Icon name="close" />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="sortable-books-sr" role="status" aria-live="polite">
        {t(notice)}
      </p>
    </>
  );
}
