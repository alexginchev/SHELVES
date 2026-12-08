import { randomBytes } from "node:crypto";
import type { Express, Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import type { SupportRequest } from "../shared/support.ts";
import { registerSchema } from "../shared/types.ts";
import { appVersion } from "../shared/version.ts";
import type { User } from "../shared/types.ts";
import type { Store } from "./store.ts";
import { verifyCaptcha } from "./auth-security.ts";
import { isAdmin } from "./admin.ts";
import { ApiError } from "./services.ts";

const supportSchema = z.object({
  name: z.string().trim().min(1).max(60),
  email: registerSchema.shape.email,
  topic: z.enum(["account", "library", "discovery", "bug", "feedback"]),
  message: z
    .string()
    .trim()
    .min(
      20,
      "Please include at least 20 characters so we can understand the issue.",
    )
    .max(4000),
  context: z.string().trim().max(500).default(""),
  website: z.string().max(0).optional(),
});

export function supportRoutes(app: Express, db: Store) {
  const limiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error:
        "You’ve sent several support requests. Please wait 15 minutes before trying again.",
    },
  });
  app.post("/api/support", limiter, async (req, res) => {
    const data = supportSchema.parse(req.body);
    await verifyCaptcha(req, "support");
    const id = `SH-${randomBytes(8).toString("hex").toUpperCase()}`;
    const now = new Date().toISOString();
    await db.run(
      "INSERT INTO support_requests(id,user_id,name,email,topic,message,context,app_version,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
      id,
      (res.locals.user as User | undefined)?.id || null,
      data.name,
      data.email,
      data.topic,
      data.message,
      data.context,
      appVersion,
      now,
      now,
    );
    res.status(201).json({ reference: id });
  });
  async function admin(res: Response) {
    const user = res.locals.user as User | undefined;
    if (!user) throw new ApiError(401, "Sign in to view support requests.");
    if (!(await isAdmin(db, user.id)))
      throw new ApiError(403, "Administrator access required.");
    return user;
  }
  app.get("/api/admin/support", async (req, res) => {
    await admin(res);
    const status = z
      .enum(["open", "closed", "all"])
      .default("open")
      .parse(req.query.status);
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .default(1)
      .parse(req.query.page);
    const where = status === "all" ? "" : " WHERE status=?";
    const values = status === "all" ? [] : [status];
    const count = await db.get<{ total: number }>(
      `SELECT count(*) AS total FROM support_requests${where}`,
      ...values,
    );
    const items = await db.all<SupportRequest>(
      `SELECT id,name,email,topic,message,context,app_version AS "appVersion",status,created_at AS "createdAt",updated_at AS "updatedAt" FROM support_requests${where} ORDER BY created_at DESC,id DESC LIMIT 20 OFFSET ?`,
      ...values,
      (page - 1) * 20,
    );
    res.json({ items, total: Number(count?.total || 0), page, pageSize: 20 });
  });
  app.patch("/api/admin/support/:id", async (req, res) => {
    const user = await admin(res);
    const id = z
      .string()
      .regex(/^SH-[A-F0-9]{16}$/)
      .parse(req.params.id);
    const { status } = z
      .object({ status: z.enum(["open", "closed"]) })
      .parse(req.body);
    const result = await db.run(
      "UPDATE support_requests SET status=?,updated_at=?,updated_by=? WHERE id=?",
      status,
      new Date().toISOString(),
      user.id,
      id,
    );
    if (!result.changes) throw new ApiError(404, "Support request not found.");
    res.status(204).end();
  });
}
