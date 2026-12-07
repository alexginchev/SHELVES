import { createHash, randomBytes } from "node:crypto";
import type { Express, Request } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import type { Store } from "./store.ts";
import { ApiError } from "./services.ts";
import { hashPassword, endSession } from "./auth.ts";
import { registerSchema } from "../shared/types.ts";

export const verificationRequired = () =>
  process.env.REQUIRE_EMAIL_VERIFICATION === "true" ||
  process.env.NODE_ENV === "production";
const captchaRequired = () =>
  !!process.env.TURNSTILE_SECRET_KEY || process.env.NODE_ENV === "production";
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const emailSchema = registerSchema.shape.email;
const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
type Purpose = "verify" | "reset";

function emailConfig() {
  const origin = process.env.PUBLIC_ORIGIN;
  if (!process.env.RESEND_API_KEY || !process.env.AUTH_EMAIL_FROM || !origin)
    throw new ApiError(
      503,
      "Account email is temporarily unavailable. Please try again later.",
    );
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    (url.protocol !== "https:" &&
      !(process.env.NODE_ENV !== "production" && url.protocol === "http:"))
  )
    throw new ApiError(
      503,
      "Account email is temporarily unavailable. Please try again later.",
    );
  return {
    origin,
    from: process.env.AUTH_EMAIL_FROM,
    key: process.env.RESEND_API_KEY,
  };
}
export function assertEmailConfigured() {
  emailConfig();
}

export async function verifyCaptcha(req: Request, action: string) {
  if (!captchaRequired()) return;
  const token = z.string().min(1).max(2048).safeParse(req.body?.captchaToken);
  if (
    !process.env.TURNSTILE_SECRET_KEY ||
    !process.env.TURNSTILE_SITE_KEY ||
    !process.env.PUBLIC_ORIGIN
  )
    throw new ApiError(
      503,
      "Security verification is temporarily unavailable. Please try again later.",
    );
  if (!token.success)
    throw new ApiError(400, "Complete the security check and try again.");
  let response;
  try {
    response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: process.env.TURNSTILE_SECRET_KEY,
          response: token.data,
          remoteip: req.ip,
        }),
      },
    );
    if (!response.ok) throw new Error();
  } catch {
    throw new ApiError(
      503,
      "Security verification is temporarily unavailable. Please try again later.",
    );
  }
  const result = (await response.json()) as {
    success?: boolean;
    hostname?: string;
    action?: string;
  };
  if (
    !result.success ||
    result.hostname !== new URL(process.env.PUBLIC_ORIGIN).hostname ||
    result.action !== action
  )
    throw new ApiError(
      400,
      "Security check expired or failed. Please try again.",
    );
}

// A persistent cooldown supplements the per-IP limiter, including across instances.
export async function sendAccountEmail(
  db: Store,
  userId: string,
  purpose: Purpose,
) {
  const config = emailConfig();
  const token = randomBytes(32).toString("hex"),
    hash = digest(token),
    now = Date.now();
  const recipient = await db.transaction(async (tx) => {
    const user = await tx.get<{ email: string; email_verified: number }>(
      `SELECT email,email_verified FROM users WHERE id=?${tx.kind === "postgres" ? " FOR UPDATE" : ""}`,
      userId,
    );
    if (!user || (purpose === "verify" && user.email_verified)) return;
    const claimed = await tx.run(
      "INSERT INTO auth_mail_throttles (user_id,purpose,sent_at) VALUES (?,?,?) ON CONFLICT(user_id,purpose) DO UPDATE SET sent_at=excluded.sent_at WHERE auth_mail_throttles.sent_at<?",
      userId,
      purpose,
      now,
      now - 60000,
    );
    if (!claimed.changes) return;
    await tx.run(
      "DELETE FROM auth_tokens WHERE expires_at<? OR (user_id=? AND purpose=?)",
      now,
      userId,
      purpose,
    );
    await tx.run(
      "INSERT INTO auth_tokens (token_hash,user_id,purpose,expires_at) VALUES (?,?,?,?)",
      hash,
      userId,
      purpose,
      now + (purpose === "verify" ? 86400000 : 1800000),
    );
    return user.email;
  });
  if (!recipient) return;
  const url = `${config.origin}/#auth/${purpose}?token=${token}`;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `auth-${hash}`,
      },
      body: JSON.stringify({
        from: config.from,
        to: [recipient],
        subject:
          purpose === "verify"
            ? "Verify your Shelves email"
            : "Reset your Shelves password",
        text: `${purpose === "verify" ? "Confirm your email to start using Shelves" : "Choose a new password for Shelves"}:\n\n${url}\n\nThis link expires in ${purpose === "verify" ? "24 hours" : "30 minutes"} and can be used once. If you did not request it, you can ignore this email.`,
      }),
    });
    if (!response.ok) throw new Error();
  } catch {
    // Never log provider payloads, recipient addresses, credentials or links.
    console.error("Account email delivery failed.");
    await db.run("DELETE FROM auth_tokens WHERE token_hash=?", hash);
  }
}

export function authSecurityRoutes(app: Express, db: Store) {
  const limiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many account requests. Please try again later." },
  });
  app.get("/api/auth/config", (_req, res) =>
    res.json({
      captchaRequired: captchaRequired(),
      siteKey: captchaRequired() ? process.env.TURNSTILE_SITE_KEY || "" : "",
    }),
  );
  for (const [path, purpose] of [
    ["resend-verification", "verify"],
    ["forgot-password", "reset"],
  ] as const) {
    app.post(`/api/auth/${path}`, limiter, async (req, res) => {
      const email = emailSchema.parse(req.body.email);
      await verifyCaptcha(req, path);
      assertEmailConfigured();
      const user = await db.get<{ id: string }>(
        "SELECT id FROM users WHERE email=?",
        email,
      );
      if (user) await sendAccountEmail(db, user.id, purpose);
      res.json({
        message:
          purpose === "verify"
            ? "If this address needs verification, an email is on its way. Check your spam folder too."
            : "If an account uses this address, a reset link is on its way. Check your spam folder too.",
      });
    });
  }
  for (const purpose of ["verify", "reset"] as const) {
    app.post(
      `/api/auth/${purpose === "verify" ? "verify-email" : "reset-password"}`,
      limiter,
      async (req, res) => {
        const token = tokenSchema.parse(req.body.token);
        const passwordHash =
          purpose === "reset"
            ? await hashPassword(
                registerSchema.shape.password.parse(req.body.password),
              )
            : undefined;
        await db.transaction(async (tx) => {
          const found = await tx.get<{ user_id: string }>(
            "SELECT user_id FROM auth_tokens WHERE token_hash=? AND purpose=? AND expires_at>?",
            digest(token),
            purpose,
            Date.now(),
          );
          if (!found)
            throw new ApiError(
              400,
              "This link has expired or was already used. Request a new email.",
            );
          await tx.get(
            `SELECT id FROM users WHERE id=?${tx.kind === "postgres" ? " FOR UPDATE" : ""}`,
            found.user_id,
          );
          const consumed = await tx.run(
            "DELETE FROM auth_tokens WHERE token_hash=? AND purpose=? AND expires_at>?",
            digest(token),
            purpose,
            Date.now(),
          );
          if (!consumed.changes)
            throw new ApiError(
              400,
              "This link has expired or was already used. Request a new email.",
            );
          if (purpose === "verify")
            await tx.run(
              "UPDATE users SET email_verified=1 WHERE id=?",
              found.user_id,
            );
          else {
            await tx.run(
              "UPDATE users SET password_hash=? WHERE id=?",
              passwordHash!,
              found.user_id,
            );
            await tx.run("DELETE FROM sessions WHERE user_id=?", found.user_id);
          }
          await tx.run(
            "DELETE FROM auth_tokens WHERE user_id=? AND purpose=?",
            found.user_id,
            purpose,
          );
        });
        if (purpose === "reset") await endSession(db, req, res);
        res.json({
          message:
            purpose === "verify"
              ? "Email verified. You can now sign in."
              : "Password updated. Sign in with your new password.",
        });
      },
    );
  }
}
