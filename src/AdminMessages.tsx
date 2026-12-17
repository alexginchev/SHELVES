import { t, uiLanguage } from "./i18n";
import { useEffect, useState } from "react";
import { api, json } from "./api";
import { ErrorMessage } from "./components";

type Message = {
  id: string;
  kind: string;
  caseId: string;
  actorName: string;
  recipient: string;
  subject: string;
  message: string;
  decision: string;
  delivery: string;
  createdAt: string;
};
const deliveryLabels: Record<string, string> = {
  pending: "Waiting to send",
  sending: "Sending — refresh to check",
  sent: "Accepted by email provider",
  failed: "Email failed — retry available",
  uncertain:
    "Delivery unconfirmed — check the email provider before sending another reply",
};
export function AdminMessages({
  kind,
  caseId,
  revision = 0,
}: {
  kind?: string;
  caseId?: string;
  revision?: number;
}) {
  const [data, setData] = useState<{ items: Message[]; total: number } | null>(
      null,
    ),
    [page, setPage] = useState(1),
    [refresh, setRefresh] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  useEffect(() => {
    const c = new AbortController();
    setError("");
    setData(null);
    api<{ items: Message[]; total: number }>(
      `/admin/messages?page=${page}${kind && caseId ? `&kind=${kind}&caseId=${encodeURIComponent(caseId)}` : ""}`,
      { signal: c.signal },
    )
      .then((d) => {
        if (!c.signal.aborted) setData(d);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [kind, caseId, page, refresh, revision]);
  return (
    <section
      className="admin-history"
      aria-label={t("Decision and email history")}
    >
      <div className="admin-section-heading">
        <h3>{t("Decision & email history")}</h3>
        <button className="plain-link" onClick={() => setRefresh((n) => n + 1)}>
          {t("Refresh history")}
        </button>
      </div>
      <ErrorMessage message={error} />
      {!data && !error && <p role="status">{t("Loading history…")}</p>}
      {data?.items.length === 0 && <p>{t("No decisions or replies yet.")}</p>}
      {data?.items.map((m) => (
        <article className="admin-history-entry" key={m.id}>
          <strong>{m.subject}</strong>
          <p className="admin-meta">
            {m.decision} · @{m.actorName} ·{" "}
            {new Date(m.createdAt).toLocaleString(
              uiLanguage() === "bg" ? "bg-BG" : undefined,
            )}
          </p>
          <p className="admin-meta">
            {t("To")} {m.recipient} · {m.caseId}
          </p>
          <p className="preserve-lines">{m.message}</p>
          <p role="status">{t(deliveryLabels[m.delivery] || m.delivery)}</p>
          {["pending", "failed", "sending"].includes(m.delivery) && (
            <button
              className="outline-btn"
              disabled={!!busy}
              onClick={async () => {
                setBusy(m.id);
                setError("");
                try {
                  await api(`/admin/messages/${m.id}/retry`, json("POST", {}));
                  setRefresh((n) => n + 1);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy("");
                }
              }}
            >
              {busy === m.id ? t("Checking…") : t("Retry email")}
            </button>
          )}
        </article>
      ))}
      {data && data.total > 20 && (
        <nav className="safety-actions" aria-label={t("History pages")}>
          <button
            className="outline-btn"
            disabled={page === 1}
            onClick={() => setPage((n) => n - 1)}
          >
            {t("Previous")}
          </button>
          <span>
            {t("Page")} {page}
          </span>
          <button
            className="outline-btn"
            disabled={page * 20 >= data.total}
            onClick={() => setPage((n) => n + 1)}
          >
            {t("Next")}
          </button>
        </nav>
      )}
    </section>
  );
}
