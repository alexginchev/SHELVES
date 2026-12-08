import { useEffect, useState } from "react";
import { api, json } from "./api";
import { Dialog, ErrorMessage, Form } from "./components";
type Entry = {
  id: string;
  body: string;
  userId: string;
  username: string;
  createdAt: string;
};
export function AdminContent() {
  const [kind, setKind] = useState("post"),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(1),
    [revision, setRevision] = useState(0),
    [data, setData] = useState<{ items: Entry[]; total: number } | null>(null),
    [selected, setSelected] = useState<Entry | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  useEffect(() => {
    const c = new AbortController();
    setData(null);
    setError("");
    const timer = setTimeout(() => {
      api<typeof data>(
        `/admin/content?kind=${kind}&q=${encodeURIComponent(query)}&page=${page}`,
        { signal: c.signal },
      )
        .then((d) => {
          if (!c.signal.aborted) setData(d);
        })
        .catch((e) => {
          if (!c.signal.aborted) setError(e.message);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [kind, query, page, revision]);
  return (
    <section className="view-panel">
      <h2>Community content</h2>
      <p>
        Review public posts, reviews and comments. Removing a post also removes
        its comments and likes.
      </p>
      <div className="admin-filters">
        <label>
          Content type
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setPage(1);
            }}
          >
            <option value="post">Posts & reviews</option>
            <option value="comment">Post comments</option>
            <option value="list_comment">Public collection comments</option>
          </select>
        </label>
        <label>
          Find content or username
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>
      <ErrorMessage message={error} />
      {error && (
        <button
          className="outline-btn"
          onClick={() => setRevision((n) => n + 1)}
        >
          Try again
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Loading content…</p>}
      {data?.items.length === 0 && <p>No matching content.</p>}
      {data?.items.map((item) => (
        <article className="report-entry" key={item.id}>
          <a href={`#reader/${item.userId}`}>@{item.username}</a>
          <p className="admin-meta">
            {new Date(item.createdAt).toLocaleString()}
          </p>
          <p className="preserve-lines">{item.body}</p>
          <button
            className="outline-btn"
            onClick={() => {
              setSelected(item);
              setError("");
            }}
          >
            Review removal
          </button>
        </article>
      ))}
      {data && data.total > 20 && (
        <nav className="safety-actions" aria-label="Content pages">
          <button
            className="outline-btn"
            disabled={page === 1}
            onClick={() => setPage((n) => n - 1)}
          >
            Previous
          </button>
          <span>Page {page}</span>
          <button
            className="outline-btn"
            disabled={page * 20 >= data.total}
            onClick={() => setPage((n) => n + 1)}
          >
            Next
          </button>
        </nav>
      )}
      {selected && (
        <Dialog
          title="Remove community content?"
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <h2>Remove community content?</h2>
          <blockquote className="preserve-lines">{selected.body}</blockquote>
          <p>
            This permanently removes the content. The author will receive your
            explanation by email.
          </p>
          <Form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const message = String(
                new FormData(e.currentTarget).get("message"),
              );
              setBusy(true);
              setError("");
              try {
                const result = await api<{ delivery: string }>(
                  `/admin/content/${kind}/${selected.id}/remove`,
                  json("POST", { message }),
                );
                setSelected(null);
                setRevision((n) => n + 1);
                setNotice(
                  result.delivery === "sent"
                    ? "Content removed. Decision accepted by the email provider."
                    : "Content removed. Check email delivery in Decision history.",
                );
                window.dispatchEvent(new Event("shelves-safety-changed"));
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Explanation to the author
              <textarea
                name="message"
                required
                minLength={10}
                maxLength={4000}
                rows={5}
                disabled={busy}
              />
            </label>
            <ErrorMessage message={error} />
            <div className="safety-actions">
              <button
                type="button"
                className="outline-btn"
                disabled={busy}
                onClick={() => setSelected(null)}
              >
                Cancel
              </button>
              <button className="primary-btn" disabled={busy}>
                {busy ? "Removing…" : "Remove and email author"}
              </button>
            </div>
          </Form>
        </Dialog>
      )}
    </section>
  );
}
