import type { Express, Response } from "express";
import { z } from "zod";
import type { User } from "../shared/types.ts";
import type { Store } from "./store.ts";
import { isAdmin } from "./admin.ts";
import { ApiError } from "./services.ts";
import { deliverDecision, queueDecision } from "./admin-mail.ts";
import { adminUsage } from "./admin-usage.ts";

export const decisionSchema = z
  .string()
  .trim()
  .min(10, "Write at least 10 characters explaining the decision.")
  .max(4000);
export function adminDashboardRoutes(app: Express, db: Store) {
  async function admin(res: Response) {
    const user = res.locals.user as User | undefined;
    if (!user) throw new ApiError(401, "Sign in to administer Shelves.");
    if (!(await isAdmin(db, user.id)))
      throw new ApiError(403, "Administrator access required.");
    return user;
  }
  app.get("/api/admin/overview", async (_req, res) => {
    await admin(res);
    res.json(
      await db.get(`SELECT
      (SELECT count(*) FROM reports WHERE status='open') AS reports,
      (SELECT count(*) FROM support_requests WHERE status='open') AS support,
      (SELECT count(*) FROM users) AS accounts,
      (SELECT count(*) FROM account_suspensions) AS banned,
      (SELECT count(*) FROM admin_messages WHERE delivery!='sent') AS attention`),
    );
  });
  app.get("/api/admin/usage", async (req, res) => {
    await admin(res);
    const days = z.coerce
      .number()
      .default(7)
      .refine((n) => n === 7 || n === 30, "Choose 7 or 30 days.")
      .parse(req.query.days) as 7 | 30;
    res.json(await adminUsage(db, days));
  });
  app.get("/api/admin/messages", async (req, res) => {
    await admin(res);
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .default(1)
      .parse(req.query.page);
    const kind = z
      .enum(["support", "report", "account", "content"])
      .optional()
      .parse(req.query.kind);
    const caseId = z.string().max(100).optional().parse(req.query.caseId);
    const where = kind && caseId ? " WHERE case_kind=? AND case_id=?" : "";
    const values = kind && caseId ? [kind, caseId] : [];
    const total = await db.get<{ n: number }>(
      `SELECT count(*) AS n FROM admin_messages${where}`,
      ...values,
    );
    const items = await db.all(
      `SELECT id,case_kind AS kind,case_id AS "caseId",actor_name AS "actorName",recipient,subject,message,decision,delivery,created_at AS "createdAt",attempted_at AS "attemptedAt" FROM admin_messages${where} ORDER BY created_at DESC,id DESC LIMIT 20 OFFSET ?`,
      ...values,
      (page - 1) * 20,
    );
    res.json({ items, total: Number(total?.n || 0), page });
  });
  app.post("/api/admin/messages/:id/retry", async (req, res) => {
    await admin(res);
    res.json(await deliverDecision(db, z.string().uuid().parse(req.params.id)));
  });
  app.post("/api/admin/support/:id/reply", async (req, res) => {
    const actor = await admin(res);
    const draft = z
      .object({
        message: decisionSchema,
        status: z.enum(["open", "closed"]),
        requestId: z.string().uuid(),
      })
      .parse(req.body);
    const caseId = z
      .string()
      .regex(/^SH-[A-F0-9]{16}$/)
      .parse(req.params.id);
    await db.transaction(async (tx) => {
      const ticket = await tx.get<{ email: string }>(
        `SELECT email FROM support_requests WHERE id=?${tx.kind === "postgres" ? " FOR UPDATE" : ""}`,
        caseId,
      );
      if (!ticket) throw new ApiError(404, "Support request not found.");
      const existing = await tx.get<{
        case_id: string;
        message: string;
        decision: string;
      }>(
        "SELECT case_id,message,decision FROM admin_messages WHERE id=?",
        draft.requestId,
      );
      if (existing) {
        if (
          existing.case_id !== caseId ||
          existing.message !== draft.message ||
          existing.decision !== draft.status
        )
          throw new ApiError(
            409,
            "This reply was already saved. Refresh the request.",
          );
        return;
      }
      await queueDecision(
        tx,
        actor.id,
        "support",
        caseId,
        ticket.email,
        `Shelves support · ${caseId}`,
        draft.message,
        draft.status,
        draft.requestId,
      );
      await tx.run(
        "UPDATE support_requests SET status=?,updated_at=?,updated_by=? WHERE id=?",
        draft.status,
        new Date().toISOString(),
        actor.id,
        caseId,
      );
    });
    res.json(await deliverDecision(db, draft.requestId));
  });
  app.get("/api/admin/content", async (req, res) => {
    await admin(res);
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .default(1)
      .parse(req.query.page);
    const kind = z
      .enum(["post", "comment", "list_comment"])
      .default("post")
      .parse(req.query.kind);
    const q = z.string().trim().max(100).default("").parse(req.query.q);
    const table = {
      post: "posts",
      comment: "comments",
      list_comment: "list_comments",
    }[kind];
    const pattern = "%" + q.toLowerCase().replace(/[!%_]/g, "!$&") + "%";
    // Private collection discussions remain private; reports already contain
    // the specific content submitted for review.
    const publicOnly =
      kind === "list_comment"
        ? " AND EXISTS(SELECT 1 FROM lists l WHERE l.id=c.list_id AND l.visibility='public')"
        : "";
    const where = `(lower(c.body) LIKE ? ESCAPE '!' OR lower(u.username) LIKE ? ESCAPE '!')${publicOnly}`;
    const total = await db.get<{ n: number }>(
      `SELECT count(*) AS n FROM ${table} c JOIN users u ON u.id=c.user_id WHERE ${where}`,
      pattern,
      pattern,
    );
    const items = await db.all(
      `SELECT c.id,c.body,c.user_id AS "userId",u.username,c.created_at AS "createdAt" FROM ${table} c JOIN users u ON u.id=c.user_id WHERE ${where} ORDER BY c.created_at DESC,c.id DESC LIMIT 20 OFFSET ?`,
      pattern,
      pattern,
      (page - 1) * 20,
    );
    res.json({ items, total: Number(total?.n || 0), page });
  });
  app.post("/api/admin/content/:kind/:id/remove", async (req, res) => {
    const actor = await admin(res);
    const kind = z
      .enum(["post", "comment", "list_comment"])
      .parse(req.params.kind);
    const target = z.string().min(1).max(80).parse(req.params.id);
    const { message } = z.object({ message: decisionSchema }).parse(req.body);
    const table = {
      post: "posts",
      comment: "comments",
      list_comment: "list_comments",
    }[kind];
    const mail = await db.transaction(async (tx) => {
      const row = await tx.get<{ email: string }>(
        `SELECT u.email FROM ${table} c JOIN users u ON u.id=c.user_id WHERE c.id=?${kind === "list_comment" ? " AND EXISTS(SELECT 1 FROM lists l WHERE l.id=c.list_id AND l.visibility='public')" : ""}${tx.kind === "postgres" ? " FOR UPDATE OF c" : ""}`,
        target,
      );
      if (!row) throw new ApiError(404, "Content is no longer available.");
      await tx.run(`DELETE FROM ${table} WHERE id=?`, target);
      return queueDecision(
        tx,
        actor.id,
        "content",
        `${kind}:${target}`,
        row.email,
        "Your Shelves content was removed",
        message,
        "removed",
      );
    });
    res.json(await deliverDecision(db, mail));
  });
}
