import { t, uiLanguage } from "./i18n";
import { AdminMessages } from "./AdminMessages";
import { useEffect, useState, useRef } from "react";
import type { User } from "../shared/types";
import { api, json } from "./api";
import { Dialog, ErrorMessage, Form } from "./components";
type Account = {
  id: string;
  username: string;
  displayName: string;
  reason: string | null;
  createdAt: string | null;
  protected: boolean;
};
type History = {
  action: string;
  reason: string;
  actorName: string;
  createdAt: string;
};
export function AdminAccounts({ user }: { user: User | null }) {
  const [notice, setNotice] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(
      () =>
        new URLSearchParams(location.hash.split("?")[1]).get("username") || "",
    ),
    [page, setPage] = useState(1),
    [data, setData] = useState<{
      items: Account[];
      pages: number;
      page: number;
    } | null>(null),
    [revision, setRevision] = useState(0),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<Account | null>(null),
    [history, setHistory] = useState<History[] | null>(null),
    [busy, setBusy] = useState(false),
    [actionError, setActionError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    setData(null);
    setError("");
    if (!user?.isAdmin) return;
    const timer = setTimeout(
      () => {
        api<typeof data>(
          `/admin/accounts?q=${encodeURIComponent(query)}&page=${page}`,
          { signal: c.signal },
        )
          .then((r) => {
            if (!c.signal.aborted) setData(r);
          })
          .catch((e) => {
            if (!c.signal.aborted) setError(e.message);
          });
      },
      query ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [user?.id, user?.isAdmin, query, page, revision]);
  useEffect(() => {
    setHistory(null);
    setActionError("");
    if (!selected) return;
    const c = new AbortController();
    api<{ items: History[] }>(`/admin/accounts/${selected.id}/history`, {
      signal: c.signal,
    })
      .then((r) => {
        if (!c.signal.aborted) setHistory(r.items);
      })
      .catch((e) => {
        if (!c.signal.aborted) setActionError(e.message);
      });
    return () => c.abort();
  }, [selected]);
  if (!user?.isAdmin)
    return (
      <section className="view-panel">
        <h2>{t("Account moderation")}</h2>
        <p>{t("Administrator access required.")}</p>
      </section>
    );
  return (
    <section className="view-panel">
      <h2>{t("Account moderation")}</h2>
      <p>
        {t(
          "A ban signs a reader out and hides their public activity. Restoring access preserves their books and requires a new sign-in. Administrator accounts are protected.",
        )}
      </p>
      <a className="plain-link" href="#moderation">
        {t("Back to reports")}
      </a>
      <label>
        {t("Find a username")}
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
      </label>
      {query ? (
        <button
          className="plain-link"
          onClick={() => {
            setQuery("");
            setPage(1);
            searchRef.current?.focus();
          }}
        >
          {t("Clear search")}
        </button>
      ) : null}
      {notice && (
        <p role="status">
          {t(notice)} <a href="#admin-history">{t("Check email status")}</a>.
        </p>
      )}
      <ErrorMessage message={error} />
      {error ? (
        <button
          className="outline-btn"
          onClick={() => setRevision((x) => x + 1)}
        >
          {t("Try again")}
        </button>
      ) : null}
      {!data && !error ? <p role="status">{t("Loading accounts…")}</p> : null}
      {data?.items.length === 0 ? (
        <p>{t("No accounts match this username.")}</p>
      ) : null}
      {data?.items.map((a) => (
        <article className="safety-entry" key={a.id}>
          <div>
            <a href={`#reader/${a.id}`}>{a.displayName}</a>
            <p>
              @{a.username} ·{" "}
              {a.reason
                ? t("Banned")
                : a.protected
                  ? t("Administrator")
                  : t("Active")}
            </p>
            {a.reason ? <p className="preserve-lines">{a.reason}</p> : null}
          </div>
          <button className="outline-btn" onClick={() => setSelected(a)}>
            {t("Review account")}
          </button>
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
      {selected ? (
        <Dialog
          title={"Review @" + selected.username}
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <h2>
            {t("Review @")}
            {selected.username}
          </h2>
          <h3>{t("Action history")}</h3>
          {!history && !actionError ? (
            <p role="status">{t("Loading history…")}</p>
          ) : null}
          {history?.length === 0 ? (
            <p>{t("No previous account actions.")}</p>
          ) : null}
          <div className="moderation-history">
            {history?.map((h, i) => (
              <div className="report-entry" key={i}>
                <strong>
                  {h.action === "suspend" ? t("Banned") : t("Restored")}
                </strong>
                <p>
                  @{h.actorName} ·{" "}
                  {new Date(h.createdAt).toLocaleString(
                    uiLanguage() === "bg" ? "bg-BG" : undefined,
                  )}
                </p>
                <p className="preserve-lines">{h.reason}</p>
              </div>
            ))}
          </div>
          {!selected.protected ? (
            <Form
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const reason = String(
                  new FormData(e.currentTarget).get("reason") || "",
                );
                setBusy(true);
                setActionError("");
                try {
                  await api(
                    `/admin/accounts/${selected.id}/status`,
                    json("POST", {
                      action: selected.reason ? "restore" : "suspend",
                      reason,
                    }),
                  );
                  setNotice("Account decision saved.");
                  setSelected(null);
                  setRevision((x) => x + 1);
                  window.dispatchEvent(new Event("shelves-safety-changed"));
                } catch (e) {
                  setActionError(
                    e instanceof Error
                      ? e.message
                      : "Could not update account.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <p>
                {selected.reason
                  ? t(
                      "Restore this reader’s ability to sign in and make their activity visible again.",
                    )
                  : t(
                      "Ban this account, revoke its sessions, and hide its public activity until restored. The reason is emailed to the reader.",
                    )}
              </p>
              <label>
                {t("Reason emailed to the reader")}
                <textarea
                  className="resize-none"
                  name="reason"
                  required
                  minLength={10}
                  maxLength={1000}
                  rows={4}
                  disabled={busy}
                />
              </label>
              <div className="safety-actions">
                <button
                  type="button"
                  className="outline-btn"
                  disabled={busy}
                  onClick={() => setSelected(null)}
                >
                  {t("Cancel")}
                </button>
                <button className="primary-btn" disabled={busy || !history}>
                  {busy
                    ? t("Saving…")
                    : selected.reason
                      ? t("Restore account")
                      : t("Ban account")}
                </button>
              </div>
            </Form>
          ) : (
            <p>{t("Administrator accounts cannot be suspended here.")}</p>
          )}
          <AdminMessages kind="account" caseId={selected.id} />
          <ErrorMessage message={actionError} />
        </Dialog>
      ) : null}
    </section>
  );
}
