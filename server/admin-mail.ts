import { randomUUID } from "node:crypto";
import type { Store } from "./store.ts";
import { ApiError } from "./services.ts";

export type CaseKind = "support" | "report" | "account" | "content";
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function decisionEmail(
  subject: string,
  message: string,
  reference: string,
) {
  return {
    subject,
    text: `${subject}\n\n${message}\n\nReference: ${reference}\n\nShelves administration\nNeed another review? https://shelves.world/#support`,
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#eeece6;color:#242b28;font-family:Arial,sans-serif"><table role="presentation" width="100%"><tr><td style="padding:32px 16px"><table role="presentation" style="max-width:580px;width:100%;margin:auto;background:#faf8f3;border:1px solid #dcded5"><tr><td style="padding:32px"><a href="https://shelves.world" style="color:#874020;font-size:26px;font-weight:bold">Shelves</a><h1 style="font-size:28px;line-height:1.2">${escape(subject)}</h1><p style="line-height:1.7;overflow-wrap:anywhere">${escape(message).replace(/\n/g, "<br>")}</p><p style="font-size:13px">Reference: ${escape(reference)}</p><hr style="border:0;border-top:1px solid #dcded5"><p style="line-height:1.6">Shelves administration<br>Need another review? <a href="https://shelves.world/#support" style="color:#874020">Contact support</a>.</p></td></tr></table></td></tr></table></body></html>`,
  };
}

// Insert inside the same transaction as the decision. A committed moderation
// action remains recorded even when the mail provider is unavailable.
export async function queueDecision(
  db: Store,
  actor: string,
  kind: CaseKind,
  caseId: string,
  recipient: string,
  subject: string,
  message: string,
  decision: string,
  id: string = randomUUID(),
) {
  const owner = await db.get<{ username: string }>(
    "SELECT username FROM users WHERE id=?",
    actor,
  );
  await db.run(
    "INSERT INTO admin_messages(id,case_kind,case_id,actor_id,actor_name,recipient,subject,message,decision,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
    id,
    kind,
    caseId,
    actor,
    owner!.username,
    recipient,
    subject,
    message,
    decision,
    new Date().toISOString(),
  );
  return id;
}

type Mail = {
  id: string;
  delivery: string;
  recipient: string;
  subject: string;
  message: string;
  case_id: string;
  payload: string | null;
  attempted_at: string | null;
  lease_until: number;
};
export async function deliverDecision(db: Store, id: string) {
  const claim = await db.transaction(async (tx) => {
    const row = await tx.get<Mail>(
      `SELECT * FROM admin_messages WHERE id=?${tx.kind === "postgres" ? " FOR UPDATE" : ""}`,
      id,
    );
    if (!row) throw new ApiError(404, "Decision not found.");
    if (row.delivery === "sent" || Number(row.lease_until) > Date.now())
      return { delivery: row.delivery };
    // Resend retains idempotency keys for 24 hours. Never blindly resend an
    // ambiguous attempt after that window: an administrator must reconcile it.
    if (
      row.attempted_at &&
      Date.now() - Date.parse(row.attempted_at) >= 23 * 3600000
    ) {
      await tx.run(
        "UPDATE admin_messages SET delivery='uncertain' WHERE id=?",
        id,
      );
      return { delivery: "uncertain" };
    }
    if (!process.env.RESEND_API_KEY || !process.env.AUTH_EMAIL_FROM) {
      await tx.run(
        "UPDATE admin_messages SET delivery='failed' WHERE id=?",
        id,
      );
      return { delivery: "failed" };
    }
    const payload =
      row.payload ||
      JSON.stringify({
        from: process.env.AUTH_EMAIL_FROM,
        to: [row.recipient],
        ...decisionEmail(row.subject, row.message, row.case_id),
      });
    await tx.run(
      "UPDATE admin_messages SET delivery='sending',payload=?,attempted_at=coalesce(attempted_at,?),lease_until=? WHERE id=?",
      payload,
      new Date().toISOString(),
      Date.now() + 60000,
      id,
    );
    return { payload };
  });
  if (!claim.payload) return { delivery: claim.delivery };
  let delivery = "failed",
    providerId: string | null = null;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `admin-${id}`,
      },
      body: claim.payload,
    });
    if (response.ok) {
      const body = (await response.json()) as { id?: string };
      if (body.id) {
        delivery = "sent";
        providerId = body.id;
      }
    }
  } catch {
    /* No provider payload, private message, or credentials in logs. */
  }
  await db.run(
    "UPDATE admin_messages SET delivery=?,provider_id=?,lease_until=0 WHERE id=?",
    delivery,
    providerId,
    id,
  );
  return { delivery };
}
