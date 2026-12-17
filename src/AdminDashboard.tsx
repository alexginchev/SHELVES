import { t } from "./i18n";
import { Icon } from "./components";
import { useEffect, useState } from "react";
import type { User } from "../shared/types";
import { api } from "./api";
import { ErrorMessage } from "./components";
import { AdminReports } from "./SocialSafety";
import { AdminAccounts } from "./AdminAccounts";
import { SupportInbox } from "./SupportInbox";
import { AdminContent } from "./AdminContent";
import { AdminMessages } from "./AdminMessages";
import { ShelvesBadge } from "./ShelvesBadge";
import "./admin.css";
import { AdminUsagePanel } from "./AdminUsage";
const tabs = [
  ["admin", "Overview", "chart"],
  ["moderation", "Reports", "flag"],
  ["support-inbox", "Support", "mail"],
  ["moderation-accounts", "Accounts", "community"],
  ["admin-content", "Content", "comment"],
  ["admin-history", "Decision history", "clock"],
];
export function AdminDashboard({
  user,
  view,
  onAuth,
}: {
  user: User | null;
  view: string;
  onAuth: () => void;
}) {
  const [overview, setOverview] = useState<Record<string, number> | null>(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!user?.isAdmin) return;
    const c = new AbortController();
    setError("");
    api<Record<string, number>>("/admin/overview", { signal: c.signal })
      .then((d) => {
        if (!c.signal.aborted) setOverview(d);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [user?.id, user?.isAdmin, view, revision]);
  if (!user?.isAdmin)
    return (
      <section className="view-panel">
        <h2>{t("Administrator access required")}</h2>
        <p>{t("This workspace is available to the Shelves administrator.")}</p>
        {!user && (
          <button className="primary-btn" onClick={onAuth}>
            {t("Sign in")}
          </button>
        )}
      </section>
    );
  return (
    <div className="admin-workspace">
      <header className="admin-heading">
        <div>
          <Icon name="shield" />
          <h2>{t("Community care")}</h2>
        </div>
        <p>
          @{user.username} <ShelvesBadge verified />
        </p>
      </header>
      <nav className="admin-nav" aria-label={t("Administration")}>
        {tabs.map(([route, label, icon]) => (
          <a
            key={route}
            href={`#${route}`}
            aria-current={view === route ? "page" : undefined}
          >
            <Icon name={icon} />
            {t(label)}
          </a>
        ))}
      </nav>
      {view === "admin" && (
        <>
          <section className="view-panel">
            <div className="admin-section-heading">
              <h2>{t("Needs your attention")}</h2>
              <button
                className="plain-link"
                onClick={() => setRevision((n) => n + 1)}
              >
                {t("Refresh overview")}
              </button>
            </div>
            <ErrorMessage message={error} />
            {!overview && !error && (
              <p role="status">{t("Loading dashboard…")}</p>
            )}
            {overview && (
              <div className="admin-overview">
                {[
                  ["reports", "Open reports", "moderation", "flag"],
                  ["support", "Open support requests", "support-inbox", "mail"],
                  ["attention", "Emails to check", "admin-history", "clock"],
                  [
                    "accounts",
                    "Reader accounts",
                    "moderation-accounts",
                    "community",
                  ],
                  [
                    "banned",
                    "Banned accounts",
                    "moderation-accounts",
                    "shield",
                  ],
                ].map(([key, label, route, icon]) => (
                  <a key={key} href={`#${route}`}>
                    <Icon name={icon} />
                    <strong>{overview[key]}</strong>
                    <span>{t(label)}</span>
                    <span aria-hidden="true">
                      <Icon name="arrowUpRight" />
                    </span>
                  </a>
                ))}
              </div>
            )}
            <p className="admin-note">
              {t(
                "Review each case, explain the decision, and follow its email status in Decision history. Bans revoke active sessions and hide public activity until access is restored.",
              )}
            </p>
          </section>
          <AdminUsagePanel revision={revision} />
        </>
      )}
      {view === "moderation" && <AdminReports user={user} />}
      {view === "support-inbox" && <SupportInbox user={user} onAuth={onAuth} />}
      {view === "moderation-accounts" && <AdminAccounts user={user} />}
      {view === "admin-content" && <AdminContent />}
      {view === "admin-history" && (
        <section className="view-panel">
          <AdminMessages />
        </section>
      )}
    </div>
  );
}
