import { t, uiLanguage } from "./i18n";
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
      <h2>{t("Support inbox")}</h2>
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
            {t(
              "Sign in with an administrator account to review support requests.",
            )}
          </p>
          <button className="primary-btn" onClick={onAuth}>
            {t("Sign in")}
          </button>
        </>
      ) : !user.isAdmin ? (
        <p>
          {t("Support requests are only available to Shelves administrators.")}
        </p>
      ) : (
        <>
          <p>
            {t(
              "Review private requests and send a reply directly to the reader's email.",
            )}
          </p>
          <label className="support-inbox-filter">
            <span id="support-filter-label">{t("Show")}</span>
            <select
              aria-labelledby="support-filter-label"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="open">{t("Open requests")}</option>
              <option value="closed">{t("Resolved requests")}</option>
              <option value="all">{t("All requests")}</option>
            </select>
          </label>
          <ErrorMessage message={error} />
          {error && !data ? (
            <button
              className="outline-btn"
              onClick={() => setRevision((n) => n + 1)}
            >
              {t("Try again")}
            </button>
          ) : null}
          {!data && !error ? (
            <p role="status">{t("Loading support requests…")}</p>
          ) : null}
          {data && (
            <>
              <p>
                {data.total} {data.total === 1 ? t("request") : t("requests")}{" "}
                {t("· Page")} {data.page}
              </p>
              {!data.items.length ? (
                <p>
                  {t("No")} {status === "open" ? t("open ") : ""}
                  {t("support requests here.")}
                </p>
              ) : null}
              <div className="support-request-list">
                {data.items.map((item) => (
                  <article key={item.id} className="support-request">
                    <div className="support-request-heading">
                      <h3>{t(supportTopics[item.topic])}</h3>
                      <span>
                        {item.status === "open"
                          ? uiLanguage() === "bg"
                            ? "Отворен"
                            : "Open"
                          : t("Resolved")}
                      </span>
                    </div>
                    <p>
                      <strong>{item.name}</strong> ·{" "}
                      <a href={`mailto:${encodeURIComponent(item.email)}`}>
                        {item.email}
                      </a>
                    </p>
                    <p className="support-request-meta">
                      {item.id} ·{" "}
                      {new Date(item.createdAt).toLocaleString(
                        uiLanguage() === "bg" ? "bg-BG" : undefined,
                      )}{" "}
                      {t("· v")}
                      {item.appVersion}
                    </p>
                    <p className="support-request-message">{item.message}</p>
                    {item.context ? (
                      <p className="support-request-message">
                        <strong>{t("Book or page:")}</strong> {item.context}
                      </p>
                    ) : null}
                    <button
                      className="primary-btn"
                      onClick={() => setSelected(item)}
                    >
                      {t("Review & reply")}
                    </button>
                    <button
                      className="outline-btn"
                      disabled={busy}
                      onClick={() => void update(item)}
                    >
                      {item.status === "open"
                        ? t("Mark as resolved")
                        : t("Reopen request")}
                    </button>
                  </article>
                ))}
              </div>
              <nav
                className="support-pagination"
                aria-label={t("Support inbox pages")}
              >
                <button
                  className="outline-btn"
                  disabled={busy || page <= 1}
                  onClick={() => setPage((n) => n - 1)}
                >
                  {t("Previous")}
                </button>
                <button
                  className="outline-btn"
                  disabled={busy || page * data.pageSize >= data.total}
                  onClick={() => setPage((n) => n + 1)}
                >
                  {t("Next")}
                </button>
              </nav>
            </>
          )}
        </>
      )}
    </section>
  );
}
