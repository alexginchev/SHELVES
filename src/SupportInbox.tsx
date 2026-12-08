import { AdminSupportReply } from "./AdminSupportReply";
import { useEffect, useState } from "react";
import type { User } from "../shared/types";
import { supportTopics, type SupportRequest } from "../shared/support";
import { api, json } from "./api";
import { ErrorMessage } from "./components";
import "./support.css";

type Inbox = {
  items: SupportRequest[];
  total: number;
  page: number;
  pageSize: number;
};
export function SupportInbox({
  user,
  onAuth,
}: {
  user: User | null;
  onAuth: () => void;
}) {
  const [selected, setSelected] = useState<SupportRequest | null>(null);
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Inbox | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user?.isAdmin) return;
    const controller = new AbortController();
    setData(null);
    setError("");
    api<Inbox>(`/admin/support?status=${status}&page=${page}`, {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [user?.id, user?.isAdmin, status, page, revision]);
  async function update(item: SupportRequest) {
    setBusy(true);
    setError("");
    try {
      await api(
        `/admin/support/${item.id}`,
        json("PATCH", { status: item.status === "open" ? "closed" : "open" }),
      );
      if (data?.items.length === 1 && page > 1) setPage((n) => n - 1);
      else setRevision((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="view-panel support-inbox">
      <h2>Support inbox</h2>
      {selected && (
        <AdminSupportReply
          item={selected}
          onClose={() => setSelected(null)}
          onSaved={() => setRevision((n) => n + 1)}
        />
      )}
      {!user ? (
        <>
          <p>
            Sign in with an administrator account to review support requests.
          </p>
          <button className="primary-btn" onClick={onAuth}>
            Sign in
          </button>
        </>
      ) : !user.isAdmin ? (
        <p>Support requests are only available to Shelves administrators.</p>
      ) : (
        <>
          <p>
            Review private requests and send a reply directly to the reader's
            email.
          </p>
          <label className="support-inbox-filter">
            <span id="support-filter-label">Show</span>
            <select
              aria-labelledby="support-filter-label"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="open">Open requests</option>
              <option value="closed">Resolved requests</option>
              <option value="all">All requests</option>
            </select>
          </label>
          <ErrorMessage message={error} />
          {error && !data ? (
            <button
              className="outline-btn"
              onClick={() => setRevision((n) => n + 1)}
            >
              Try again
            </button>
          ) : null}
          {!data && !error ? (
            <p role="status">Loading support requests…</p>
          ) : null}
          {data && (
            <>
              <p>
                {data.total} {data.total === 1 ? "request" : "requests"} · Page{" "}
                {data.page}
              </p>
              {!data.items.length ? (
                <p>
                  No {status === "open" ? "open " : ""}support requests here.
                </p>
              ) : null}
              <div className="support-request-list">
                {data.items.map((item) => (
                  <article key={item.id} className="support-request">
                    <div className="support-request-heading">
                      <h3>{supportTopics[item.topic]}</h3>
                      <span>
                        {item.status === "open" ? "Open" : "Resolved"}
                      </span>
                    </div>
                    <p>
                      <strong>{item.name}</strong> ·{" "}
                      <a href={`mailto:${encodeURIComponent(item.email)}`}>
                        {item.email}
                      </a>
                    </p>
                    <p className="support-request-meta">
                      {item.id} · {new Date(item.createdAt).toLocaleString()} ·
                      v{item.appVersion}
                    </p>
                    <p className="support-request-message">{item.message}</p>
                    {item.context ? (
                      <p className="support-request-message">
                        <strong>Book or page:</strong> {item.context}
                      </p>
                    ) : null}
                    <button
                      className="primary-btn"
                      onClick={() => setSelected(item)}
                    >
                      Review & reply
                    </button>
                    <button
                      className="outline-btn"
                      disabled={busy}
                      onClick={() => void update(item)}
                    >
                      {item.status === "open"
                        ? "Mark as resolved"
                        : "Reopen request"}
                    </button>
                  </article>
                ))}
              </div>
              <nav
                className="support-pagination"
                aria-label="Support inbox pages"
              >
                <button
                  className="outline-btn"
                  disabled={busy || page <= 1}
                  onClick={() => setPage((n) => n - 1)}
                >
                  Previous
                </button>
                <button
                  className="outline-btn"
                  disabled={busy || page * data.pageSize >= data.total}
                  onClick={() => setPage((n) => n + 1)}
                >
                  Next
                </button>
              </nav>
            </>
          )}
        </>
      )}
    </section>
  );
}
