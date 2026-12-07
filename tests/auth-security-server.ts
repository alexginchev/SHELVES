// Isolated browser-test fixture. No real provider requests or production database.
import express from "express";
import { resolve } from "node:path";
import { createApp } from "../server/app.ts";
import { openDatabase } from "../server/db.ts";
import { sqliteStore } from "../server/store.ts";
process.env.REQUIRE_EMAIL_VERIFICATION = "true";
process.env.PUBLIC_ORIGIN = "http://127.0.0.1:3103";
process.env.TURNSTILE_SITE_KEY = "fixture-site";
process.env.TURNSTILE_SECRET_KEY = "fixture-secret";
process.env.RESEND_API_KEY = "fixture-email";
process.env.AUTH_EMAIL_FROM = "accounts@shelves.test";
const emails: { text: string }[] = [];
globalThis.fetch = async (input, init) => {
  if (String(input) === "https://api.resend.com/emails") {
    emails.push(JSON.parse(String(init?.body)));
    return Response.json({ id: "fixture-email" });
  }
  if (
    String(input) ===
    "https://challenges.cloudflare.com/turnstile/v0/siteverify"
  ) {
    const body = JSON.parse(String(init?.body));
    return Response.json({
      success: true,
      hostname: "127.0.0.1",
      action: String(body.response).split(":")[0],
    });
  }
  throw new Error("Unexpected external request in security fixture");
};
const db = sqliteStore(openDatabase(":memory:"));
const app = createApp(db);
app.get("/test-only/emails", (_req, res) => res.json(emails));
app.use(express.static(resolve("dist")));
const server = app.listen(3103, "127.0.0.1", () =>
  console.log("Account security fixture ready"),
);
process.on("SIGTERM", () =>
  server.close(async () => {
    await db.close();
    process.exit(0);
  }),
);
