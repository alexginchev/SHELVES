import { reasonText, t, uiLanguage } from "./i18n";
import { AdminMessages } from "./AdminMessages";
import { useEffect, useState } from "react";
import type { User } from "../shared/types";
import { api, json } from "./api";
import { Dialog, ErrorMessage, Form, Icon } from "./components";

export function ReportButton({
  kind,
  targetId,
  compact = false,
}: {
  kind: "post" | "comment" | "reader" | "list_comment";
  targetId: string;
  compact?: boolean;
}) {
  const label = kind === "list_comment" ? "list comment" : kind;
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [sent, setSent] = useState(false);
  return (
    <>
      <button
        className="plain-link"
        aria-label={t("Report " + label)}
        title={compact ? t("Report " + label) : undefined}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        {compact ? <Icon name="flag" /> : t("Report " + label)}
      </button>
      {open ? (
        <Dialog
          title={sent ? t("Report received") : t("Report " + label)}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <h2>{sent ? t("Report received") : t("Report " + label)}</h2>
          {sent ? (
            <>
              <p role="status">
                {t(
                  "Your report was sent to the Shelves administrators. Your identity is not shared with the reported reader.",
                )}
              </p>
              <button className="outline-btn" onClick={() => setOpen(false)}>
                {t("Close")}
              </button>
            </>
          ) : (
            <Form
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const data = new FormData(e.currentTarget);
                setBusy(true);
                setError("");
                try {
                  await api(
                    "/reports",
                    json("POST", {
                      kind,
                      targetId,
                      reason: data.get("reason"),
                      details: data.get("details"),
                    }),
                  );
                  setSent(true);
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "Could not send report.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <p>
                {t(
                  "Tell us what needs review. Reporting does not automatically remove content.",
                )}
              </p>
              <label>
                {t("Reason")}
                <select name="reason" aria-label={t("Reason")} disabled={busy}>
                  {[
                    "Spam",
                    "Harassment",
                    "Hate or threats",
                    "Inappropriate content",
                    "Other",
                  ].map((r) => (
                    <option value={r} key={r}>
                      {t(r)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("Additional details (optional)")}
                <textarea
                  className="resize-none"
                  name="details"
                  maxLength={1000}
                  rows={4}
                  disabled={busy}
                />
              </label>
              <ErrorMessage message={error} />
              <button className="primary-btn" disabled={busy}>
                {busy ? t("Sending…") : t("Send report")}
              </button>
            </Form>
          )}
        </Dialog>
      ) : null}
    </>
  );
}
type Control = {
  id: string;
  kind: "block" | "mute";
  username: string;
  displayName: string;
};
function changed() {
  window.dispatchEvent(new Event("shelves-safety-changed"));
}
export function ReaderControls({ targetId }: { targetId: string }) {
  const [items, setItems] = useState<Control[] | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setItems(null);
    setError("");
    api<{ items: Control[] }>("/me/reader-controls", { signal: c.signal })
      .then((r) => {
        if (!c.signal.aborted) setItems(r.items);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [targetId, revision]);
  const blocked = items?.some((x) => x.id === targetId && x.kind === "block"),
    muted = items?.some((x) => x.id === targetId && x.kind === "mute");
  async function save(kind: "block" | "mute", remove: boolean) {
    setBusy(true);
    setError("");
    try {
      await api(`/readers/${targetId}/controls/${kind}`, {
        method: remove ? "DELETE" : "PUT",
      });
      setConfirm(false);
      setRevision((x) => x + 1);
      changed();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not update reader controls.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="reader-safety">
      <div className="safety-actions">
        <button
          className="plain-link"
          disabled={busy || !items}
          onClick={() => void save("mute", !!muted)}
        >
          {muted ? t("Unmute reader") : t("Mute reader")}
        </button>
        <button
          className="plain-link"
          disabled={busy || !items}
          onClick={() =>
            blocked ? void save("block", true) : setConfirm(true)
          }
        >
          {blocked ? t("Unblock reader") : t("Block reader")}
        </button>
        <ReportButton kind="reader" targetId={targetId} />
      </div>
      <p>
        {blocked
          ? t("You blocked this reader. Unblocking will not restore follows.")
          : muted
            ? t("This reader’s activity is hidden for you.")
            : t("Mute to hide activity, or block to stop direct interactions.")}
      </p>
      <ErrorMessage message={error} />
      {error && !items ? (
        <button
          className="plain-link"
          onClick={() => setRevision((x) => x + 1)}
        >
          {t("Try again")}
        </button>
      ) : null}
      {confirm ? (
        <Dialog
          title={t("Block this reader?")}
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        >
          <h2>{t("Block this reader?")}</h2>
          <p>
            {t(
              "This removes follows in both directions and prevents likes, comments, and new follows between your accounts. Public content can still be seen when signed out.",
            )}
          </p>
          <div className="safety-actions">
            <button
              className="outline-btn"
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              {t("Cancel")}
            </button>
            <button
              className="primary-btn"
              disabled={busy}
              onClick={() => void save("block", false)}
            >
              {t("Block reader")}
            </button>
          </div>
          <ErrorMessage message={error} />
        </Dialog>
      ) : null}
    </div>
  );
}
export function SafetySettings({ user }: { user: User | null }) {
  const [items, setItems] = useState<Control[] | null>(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState("");
  useEffect(() => {
    const c = new AbortController();
    setItems(null);
    setError("");
    if (user)
      api<{ items: Control[] }>("/me/reader-controls", { signal: c.signal })
        .then((r) => {
          if (!c.signal.aborted) setItems(r.items);
        })
        .catch((e) => {
          if (!c.signal.aborted) setError(e.message);
        });
    return () => c.abort();
  }, [user?.id, revision]);
  return (
    <section className="view-panel">
      <h2>{t("Your reading circle controls")}</h2>
      <p>
        {t(
          "Manage readers you have muted or blocked. Unblocking does not restore follows.",
        )}
      </p>
      {!user ? (
        <p>{t("Sign in to manage your controls.")}</p>
      ) : (
        <>
          <ErrorMessage message={error} />
          {error ? (
            <button
              className="outline-btn"
              onClick={() => setRevision((x) => x + 1)}
            >
              {t("Try again")}
            </button>
          ) : null}
          {!items && !error ? (
            <p role="status">{t("Loading reader controls…")}</p>
          ) : null}
          {items?.length === 0 ? (
            <div className="empty-state">
              {t(
                "No muted or blocked readers. Open a reader’s profile to manage interactions.",
              )}
            </div>
          ) : null}
          {items?.map((r) => (
            <div className="safety-entry" key={r.id + r.kind}>
              <div>
                <a href={`#reader/${r.id}`}>{r.displayName}</a>
                <p>
                  @{r.username} ·{" "}
                  {r.kind === "block" ? t("Blocked") : t("Muted")}
                </p>
              </div>
              <button
                className="outline-btn"
                disabled={!!busy}
                onClick={async () => {
                  setBusy(r.id);
                  setError("");
                  try {
                    await api(`/readers/${r.id}/controls/${r.kind}`, {
                      method: "DELETE",
                    });
                    setRevision((x) => x + 1);
                    changed();
                  } catch (e) {
                    setError(
                      e instanceof Error
                        ? e.message
                        : "Could not update controls.",
                    );
                  } finally {
                    setBusy("");
                  }
                }}
              >
                {r.kind === "block" ? t("Unblock") : t("Unmute")}
              </button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
type Report = {
  id: string;
  kind: "post" | "comment" | "reader" | "list_comment";
  targetId: string;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
  reporter: string;
  targetUserId: string | null;
  targetUsername: string | null;
  content: string;
};
export function AdminReports({ user }: { user: User | null }) {
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [data, setData] = useState<{
      items: Report[];
      pages: number;
      page: number;
      total: number;
    } | null>(null),
    [status, setStatus] = useState("open"),
    [page, setPage] = useState(1),
    [revision, setRevision] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [action, setAction] = useState<{
      report: Report;
      action: "dismiss" | "remove" | "resolve";
    } | null>(null);
  useEffect(() => {
    const c = new AbortController();
    setData(null);
    setError("");
    if (user?.isAdmin)
      api<typeof data>(`/admin/reports?status=${status}&page=${page}`, {
        signal: c.signal,
      })
        .then((r) => {
          if (!c.signal.aborted) setData(r);
        })
        .catch((e) => {
          if (!c.signal.aborted) setError(e.message);
        });
    return () => c.abort();
  }, [user?.id, user?.isAdmin, status, page, revision]);
  return (
    <section className="view-panel">
      <h2>{t("Community reports")}</h2>
      {notice && (
        <p role="status">
          {t(notice)} <a href="#admin-history">{t("Check email status")}</a>.
        </p>
      )}
      {!user?.isAdmin ? (
        <p>{t("Administrator access is required.")}</p>
      ) : (
        <>
          <p>
            {t(
              "Review reports privately. Remove posts or comments only after reviewing the content. Use account moderation to suspend or restore a reader’s access.",
            )}
          </p>
          <a className="outline-btn" href="#moderation-accounts">
            {t("Account moderation")}
          </a>
          <label>
            {t("Report status")}
            <select
              aria-label={t("Report status")}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="open">
                {uiLanguage() === "bg" ? "Отворен" : "Open"}
              </option>
              <option value="dismissed">{t("Dismissed")}</option>
              <option value="removed">{t("Removed")}</option>
              <option value="resolved">{t("Resolved")}</option>
            </select>
          </label>
          <ErrorMessage message={error} />
          {error ? (
            <button
              className="outline-btn"
              onClick={() => setRevision((x) => x + 1)}
            >
              {t("Try again")}
            </button>
          ) : null}
          {!data && !error ? (
            <p role="status">{t("Loading reports…")}</p>
          ) : null}
          {data?.items.length === 0 ? (
            <p className="empty-state">
              {t("No")} {t(status)} {t("reports.")}
            </p>
          ) : null}
          {data?.items.map((r) => (
            <article className="report-entry" key={r.id}>
              <h3>
                {reasonText(r.reason)} ·{" "}
                {r.kind === "list_comment" ? t("list comment") : r.kind}
              </h3>
              <p>
                {t("Reported by @")}
                {r.reporter} ·{" "}
                {new Date(r.createdAt).toLocaleString(
                  uiLanguage() === "bg" ? "bg-BG" : undefined,
                )}
              </p>
              {r.targetUsername && (
                <p>
                  {t("Reported account:")}{" "}
                  <a href={`#reader/${r.targetUserId}`}>@{r.targetUsername}</a>{" "}
                  ·{" "}
                  <a
                    href={`#moderation-accounts?username=${encodeURIComponent(r.targetUsername)}`}
                  >
                    {t("Review account")}
                  </a>
                </p>
              )}
              <blockquote className="preserve-lines">{r.content}</blockquote>
              {r.details ? <p className="preserve-lines">{r.details}</p> : null}
              {r.status !== "open" && (
                <details>
                  <summary>{t("Decision & email history")}</summary>
                  <AdminMessages kind="report" caseId={r.id} />
                </details>
              )}
              <div className="safety-actions">
                {r.kind !== "comment" && r.kind !== "list_comment" ? (
                  <a
                    className="plain-link"
                    href={`#${r.kind === "reader" ? "reader" : "post"}/${r.targetId}`}
                  >
                    {t("View")} {r.kind}
                  </a>
                ) : null}
                {r.status === "open" ? (
                  <>
                    <button
                      className="outline-btn"
                      onClick={() => {
                        setMessage("");
                        setAction({ report: r, action: "resolve" });
                      }}
                    >
                      {t("Resolve report")}
                    </button>
                    <button
                      className="outline-btn"
                      onClick={() => (
                        setMessage(""),
                        setAction({ report: r, action: "dismiss" })
                      )}
                    >
                      {t("Dismiss report")}
                    </button>
                    {r.kind !== "reader" ? (
                      <button
                        className="plain-link"
                        onClick={() => (
                          setMessage(""),
                          setAction({ report: r, action: "remove" })
                        )}
                      >
                        {t("Remove")}{" "}
                        {r.kind === "list_comment" ? t("list comment") : r.kind}
                      </button>
                    ) : null}
                  </>
                ) : null}
              </div>
            </article>
          ))}
          {data && data.pages > 1 ? (
            <div className="safety-actions">
              <button
                className="outline-btn"
                disabled={data.page === 1}
                onClick={() => setPage(data.page - 1)}
              >
                {t("Previous")}
              </button>
              <span>
                {t("Page")} {data.page} {t("of")} {data.pages}
              </span>
              <button
                className="outline-btn"
                disabled={data.page === data.pages}
                onClick={() => setPage(data.page + 1)}
              >
                {t("Next")}
              </button>
            </div>
          ) : null}
          {action ? (
            <Dialog
              title={
                action.action === "remove"
                  ? t("Remove reported content?")
                  : action.action === "resolve"
                    ? t("Resolve this report?")
                    : t("Dismiss this report?")
              }
              onClose={() => {
                if (!busy) setAction(null);
              }}
            >
              <h2>
                {action.action === "remove"
                  ? t("Remove reported content?")
                  : action.action === "resolve"
                    ? t("Resolve this report?")
                    : t("Dismiss this report?")}
              </h2>
              <p>
                {action.action === "remove"
                  ? "This permanently deletes the reported " +
                    (action.report.kind === "list_comment"
                      ? "list comment"
                      : action.report.kind) +
                    ". Removing a post also removes its comments and likes."
                  : action.action === "resolve"
                    ? t(
                        "Record the outcome of your review. Use account moderation first if a ban is needed; resolving this report does not change account access.",
                      )
                    : t("This closes the report without removing content.")}
              </p>
              <label>
                {t("Decision emailed to the reporter")}
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  minLength={10}
                  maxLength={4000}
                  rows={5}
                  disabled={busy}
                />
              </label>
              <p>
                {t(
                  "Explain the outcome without sharing private account details. Removed content's author receives a separate removal notice.",
                )}
              </p>
              <div className="safety-actions">
                <button
                  className="outline-btn"
                  disabled={busy}
                  onClick={() => setAction(null)}
                >
                  {t("Cancel")}
                </button>
                <button
                  className="primary-btn"
                  disabled={busy || message.trim().length < 10}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await api(
                        `/admin/reports/${action.report.id}/resolve`,
                        json("POST", { action: action.action, message }),
                      );
                      setNotice("Report decision saved.");
                      setAction(null);
                      setRevision((x) => x + 1);
                      changed();
                    } catch (e) {
                      setError(
                        e instanceof Error
                          ? e.message
                          : "Could not resolve report.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {action.action === "remove"
                    ? t("Remove content")
                    : action.action === "resolve"
                      ? t("Resolve report")
                      : t("Dismiss report")}
                </button>
              </div>
              <ErrorMessage message={error} />
            </Dialog>
          ) : null}
        </>
      )}
    </section>
  );
}
