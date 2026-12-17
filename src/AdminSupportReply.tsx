import { t } from "./i18n";
import { useState } from "react";
import type { SupportRequest } from "../shared/support";
import { api, json } from "./api";
import { Dialog, ErrorMessage, Form } from "./components";
import { AdminMessages } from "./AdminMessages";

export function AdminSupportReply({
  item,
  onClose,
  onSaved,
}: {
  item: SupportRequest;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [message, setMessage] = useState(""),
    [status, setStatus] = useState(item.status),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  return (
    <Dialog
      title={`${t("Reply to")} ${item.name}`}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <h2>
        {t("Reply to")} {item.name}
      </h2>
      <p>
        {item.id} · {item.email}
      </p>
      <blockquote className="preserve-lines">{item.message}</blockquote>
      <Form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          setNotice("");
          try {
            const result = await api<{ delivery: string }>(
              `/admin/support/${item.id}/reply`,
              json("POST", { message, status, requestId }),
            );
            setNotice(
              result.delivery === "sent"
                ? "Reply saved and accepted by the email provider."
                : "Reply saved. Email needs attention in the history below.",
            );
            setMessage("");
            setRequestId(crypto.randomUUID());
            setRevision((n) => n + 1);
            onSaved();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {t("Reply by email")}
          <textarea
            required
            minLength={10}
            maxLength={4000}
            rows={6}
            value={message}
            disabled={busy}
            onChange={(e) => {
              setMessage(e.target.value);
              setRequestId(crypto.randomUUID());
            }}
          />
        </label>
        <label>
          {t("Request status")}
          <select
            value={status}
            disabled={busy}
            onChange={(e) => {
              setStatus(e.target.value as "open" | "closed");
              setRequestId(crypto.randomUUID());
            }}
          >
            <option value="open">{t("Keep open")}</option>
            <option value="closed">{t("Resolve request")}</option>
          </select>
        </label>
        <p>
          {t("This message will be emailed to")} {item.email}.
        </p>
        <ErrorMessage message={error} />
        {notice && <p role="status">{t(notice)}</p>}
        <div className="safety-actions">
          <button
            className="outline-btn"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            {t("Close")}
          </button>
          <button className="primary-btn" disabled={busy}>
            {busy ? t("Sending…") : t("Send reply")}
          </button>
        </div>
      </Form>
      <AdminMessages kind="support" caseId={item.id} revision={revision} />
    </Dialog>
  );
}
