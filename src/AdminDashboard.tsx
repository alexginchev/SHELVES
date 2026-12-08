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
const tabs = [
  ["admin", "Overview"],
  ["moderation", "Reports"],
  ["support-inbox", "Support"],
  ["moderation-accounts", "Accounts"],
  ["admin-content", "Content"],
  ["admin-history", "Decision history"],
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
        <h2>Administrator access required</h2>
        <p>This workspace is available to the Shelves administrator.</p>
        {!user && (
          <button className="primary-btn" onClick={onAuth}>
            Sign in
          </button>
        )}
      </section>
    );
  return (
    <div className="admin-workspace">
      <header className="admin-heading">
        <div>
          <span className="section-kicker">SHELVES ADMINISTRATION</span>
          <h2>Community care</h2>
        </div>
        <p>
          @{user.username} <ShelvesBadge verified />
        </p>
      </header>
      <nav className="admin-nav" aria-label="Administration">
        {tabs.map(([route, label]) => (
          <a
            key={route}
            href={`#${route}`}
            aria-current={view === route ? "page" : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
      {view === "admin" && (
        <section className="view-panel">
          <div className="admin-section-heading">
            <h2>Needs your attention</h2>
            <button
              className="plain-link"
              onClick={() => setRevision((n) => n + 1)}
            >
              Refresh overview
            </button>
          </div>
          <ErrorMessage message={error} />
          {!overview && !error && <p role="status">Loading dashboard…</p>}
          {overview && (
            <div className="admin-overview">
              {[
                ["reports", "Open reports", "moderation"],
                ["support", "Open support requests", "support-inbox"],
                ["attention", "Emails to check", "admin-history"],
                ["accounts", "Reader accounts", "moderation-accounts"],
                ["banned", "Banned accounts", "moderation-accounts"],
              ].map(([key, label, route]) => (
                <a key={key} href={`#${route}`}>
                  <strong>{overview[key]}</strong>
                  <span>{label}</span>
                  <span aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          )}
          <p className="admin-note">
            Review each case, explain the decision, and follow its email status
            in Decision history. Bans revoke active sessions and hide public
            activity until access is restored.
          </p>
        </section>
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
