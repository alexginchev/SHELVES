import { randomUUID } from "node:crypto";
import type { Store } from "./store.ts";
import { ApiError } from "./services.ts";

export type CaseKind = "support" | "report" | "account" | "content";
import { decisionEmail } from "./decision-email.ts";
export { decisionEmail } from "./decision-email.ts";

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
  case_kind: CaseKind;
  decision: string;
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
        ...decisionEmail(row.subject, row.message, row.case_id, {
          kind: row.case_kind,
          decision: row.decision,
        }),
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
