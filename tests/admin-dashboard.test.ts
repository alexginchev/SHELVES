import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createApp } from "../server/app.ts";
import { testDatabase } from "./database.ts";
import { hashPassword } from "../server/auth.ts";
import {
  decisionEmail,
  deliverDecision,
  queueDecision,
} from "../server/admin-mail.ts";

test("administrator dashboard: sole owner, private queues, email decisions, removal, bans and safe retry", async () => {
  const db = await testDatabase();
  const originalFetch = globalThis.fetch;
  const oldKey = process.env.RESEND_API_KEY,
    oldFrom = process.env.AUTH_EMAIL_FROM,
    oldAdmins = process.env.SHELVES_ADMIN_IDS;
  process.env.RESEND_API_KEY = "fixture-key";
  process.env.AUTH_EMAIL_FROM = "Shelves <help@example.test>";
  process.env.SHELVES_ADMIN_IDS = "reader";
  const sent: { headers: Record<string, string>; body: any }[] = [];
  let fail = false;
  globalThis.fetch = (async (url, options) => {
    if (String(url) === "https://api.resend.com/emails") {
      sent.push({
        headers: options?.headers as Record<string, string>,
        body: JSON.parse(String(options?.body)),
      });
      return new Response(
        JSON.stringify(
          fail ? { error: "provider unavailable" } : { id: "email-fixture" },
        ),
        { status: fail ? 503 : 200 },
      );
    }
    return originalFetch(url, options);
  }) as typeof fetch;
  for (const name of ["alexginchev", "reader", "reporter"])
    await db.run(
      "INSERT INTO users(id,email,username,display_name,password_hash,email_verified) VALUES(?,?,?,?,?,1)",
      name,
      `${name}@example.test`,
      name,
      name,
      await hashPassword("test-password-long"),
    );
  // Re-run the new migration against pre-existing accounts, as deployment does.
  await db.exec("DROP TABLE admin_messages; DROP TABLE admin_owner;");
  await db.exec(
    readFileSync(
      new URL(
        db.kind === "postgres"
          ? "../server/postgres-migrations/017_admin_dashboard.sql"
          : "../server/migrations/018_admin_dashboard.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const server = createApp(db).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}/api`;
  async function call(
    path: string,
    method = "GET",
    body?: unknown,
    cookie = "",
  ) {
    return fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Shelves-Request": "1",
        cookie,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
  async function login(username: string) {
    const r = await call("/auth/login", "POST", {
      username,
      password: "test-password-long",
    });
    assert.equal(r.status, 200);
    return r.headers.get("set-cookie")!.split(";")[0];
  }
  try {
    const admin = await login("alexginchev"),
      reader = await login("reader"),
      reporter = await login("reporter");
    assert.equal(
      (await (await call("/auth/me", "GET", undefined, admin)).json()).user
        .isAdmin,
      true,
    );
    assert.equal(
      (await (await call("/readers/alexginchev")).json()).reader.isAdmin,
      true,
    );
    assert.equal(
      (await (await call("/auth/me", "GET", undefined, reader)).json()).user
        .isAdmin,
      false,
    );
    for (const route of [
      "/admin/overview",
      "/admin/usage",
      "/admin/messages",
      "/admin/content",
      "/admin/reports",
      "/admin/support",
      "/admin/accounts",
    ]) {
      assert.equal((await call(route)).status, 401);
      assert.equal((await call(route, "GET", undefined, reader)).status, 403);
    }
    for (const days of ["0", "8", "365", "abc"])
      assert.equal(
        (await call(`/admin/usage?days=${days}`, "GET", undefined, admin))
          .status,
        400,
      );
    for (const days of [7, 30]) {
      const usage = await call(
        `/admin/usage?days=${days}`,
        "GET",
        undefined,
        admin,
      );
      assert.equal(usage.status, 200);
      assert.equal((await usage.json()).daily.length, days);
    }
    const ticket = await (
      await call("/support", "POST", {
        name: "Guest",
        email: "guest@example.test",
        topic: "bug",
        message: "Please help me fix my reading list.",
      })
    ).json();
    const reply = {
      message: "We have corrected the reading list. Please try again.",
      status: "closed",
      requestId: randomUUID(),
    };
    assert.equal(
      (
        await call(
          `/admin/support/${ticket.reference}/reply`,
          "POST",
          reply,
          reader,
        )
      ).status,
      403,
    );
    const [first, duplicate] = await Promise.all([
      call(`/admin/support/${ticket.reference}/reply`, "POST", reply, admin),
      call(`/admin/support/${ticket.reference}/reply`, "POST", reply, admin),
    ]);
    assert.equal(first.status, 200);
    assert.equal(duplicate.status, 200);
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].body.to, ["guest@example.test"]);
    assert.match(sent[0].body.text, /corrected the reading list/);
    assert.equal(
      (await db.get<{ n: number }>("SELECT count(*) AS n FROM admin_messages"))!
        .n,
      1,
    );
    assert.equal(
      (
        await call(
          `/admin/support/${ticket.reference}/reply`,
          "POST",
          {
            ...reply,
            message: "A different message for this same identifier.",
          },
          admin,
        )
      ).status,
      409,
    );
    // Fail after committing a reply; retry only the email, with the exact payload/key.
    fail = true;
    const next = {
      ...reply,
      requestId: randomUUID(),
      message: "The update is now ready for your review.",
    };
    const failed = await (
      await call(
        `/admin/support/${ticket.reference}/reply`,
        "POST",
        next,
        admin,
      )
    ).json();
    assert.equal(failed.delivery, "failed");
    const attempt = sent.at(-1)!;
    fail = false;
    assert.equal(
      (
        await (
          await call(
            `/admin/messages/${next.requestId}/retry`,
            "POST",
            {},
            admin,
          )
        ).json()
      ).delivery,
      "sent",
    );
    assert.deepEqual(sent.at(-1), attempt);
    const count = sent.length;
    await call(`/admin/messages/${next.requestId}/retry`, "POST", {}, admin);
    assert.equal(sent.length, count);
    // Moderation notifies the reporter and author separately, preserving privacy.
    const post = await (
      await call(
        "/posts",
        "POST",
        { kind: "thought", body: "Reported fixture post" },
        reader,
      )
    ).json();
    await call(
      "/reports",
      "POST",
      {
        kind: "post",
        targetId: post.id,
        reason: "Spam",
        details: "Fixture report",
      },
      reporter,
    );
    const reports = await (
      await call("/admin/reports", "GET", undefined, admin)
    ).json();
    const report = reports.items[0];
    assert(report);
    assert.equal(
      (
        await call(
          `/admin/reports/${report.id}/resolve`,
          "POST",
          { action: "remove", message: "short" },
          admin,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await call(
          `/admin/reports/${report.id}/resolve`,
          "POST",
          {
            action: "remove",
            message: "We removed the post because it was spam.",
          },
          admin,
        )
      ).status,
      204,
    );
    assert.equal(
      await db.get("SELECT id FROM posts WHERE id=?", post.id),
      undefined,
    );
    const authorMail = sent.find(
      (x) => x.body.to[0] === "reader@example.test",
    )!;
    assert(!authorMail.body.text.includes("reporter"));
    assert(!authorMail.body.text.includes("Fixture report"));
    assert(
      sent.some(
        (x) =>
          x.body.to[0] === "reporter@example.test" &&
          x.body.text.includes("because it was spam"),
      ),
    );
    const beforeDuplicate = sent.length;
    assert.equal(
      (
        await call(
          `/admin/reports/${report.id}/resolve`,
          "POST",
          { action: "remove", message: "We removed the reported spam." },
          admin,
        )
      ).status,
      409,
    );
    assert.equal(sent.length, beforeDuplicate);
    const direct = await (
      await call(
        "/posts",
        "POST",
        { kind: "thought", body: "Another fixture post" },
        reader,
      )
    ).json();
    assert.equal(
      (
        await call(
          `/admin/content/post/${direct.id}/remove`,
          "POST",
          { message: "Removed for violating the community rules." },
          reader,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await call(
          `/admin/content/post/${direct.id}/remove`,
          "POST",
          { message: "Removed for violating the community rules." },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await call(
          "/admin/accounts/alexginchev/status",
          "POST",
          { action: "suspend", reason: "Attempt to ban the administrator." },
          admin,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await call(
          "/admin/accounts/reader/status",
          "POST",
          {
            action: "suspend",
            reason: "Repeated spam in community conversations.",
          },
          admin,
        )
      ).status,
      204,
    );
    assert.equal(
      (await (await call("/auth/me", "GET", undefined, reader)).json()).user,
      null,
    );
    assert.equal(
      (
        await call("/auth/login", "POST", {
          username: "reader",
          password: "test-password-long",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call(
          "/admin/accounts/reader/status",
          "POST",
          {
            action: "restore",
            reason: "Appeal reviewed and account access restored.",
          },
          admin,
        )
      ).status,
      204,
    );
    await login("reader");
    await call(
      "/reports",
      "POST",
      {
        kind: "reader",
        targetId: "reader",
        reason: "Spam",
        details: "A reader account report",
      },
      reporter,
    );
    const accountReports = await (
      await call("/admin/reports", "GET", undefined, admin)
    ).json();
    const accountReport = accountReports.items[0];
    assert.equal(accountReport.targetUsername, "reader");
    assert.equal(accountReport.targetUserId, "reader");
    assert.equal(
      (
        await call(
          `/admin/reports/${accountReport.id}/resolve`,
          "POST",
          {
            action: "resolve",
            message:
              "We reviewed the account and completed the appropriate action.",
          },
          admin,
        )
      ).status,
      204,
    );
    const resolvedReports = await (
      await call("/admin/reports?status=resolved", "GET", undefined, admin)
    ).json();
    assert.equal(resolvedReports.items[0].id, accountReport.id);
    // Missing config retains a retryable record; stale ambiguous attempts never resend.
    delete process.env.RESEND_API_KEY;
    const queued = await queueDecision(
      db,
      "alexginchev",
      "account",
      "reader",
      "reader@example.test",
      "A review",
      "A decision with <script>unsafe</script> markup.",
      "reviewed",
    );
    assert.equal((await deliverDecision(db, queued)).delivery, "failed");
    process.env.RESEND_API_KEY = "fixture-key";
    await db.run(
      "UPDATE admin_messages SET attempted_at=? WHERE id=?",
      new Date(Date.now() - 86400000).toISOString(),
      queued,
    );
    const staleCount = sent.length;
    assert.equal((await deliverDecision(db, queued)).delivery, "uncertain");
    assert.equal(sent.length, staleCount);
    assert(
      decisionEmail("Subject", "<script>unsafe</script>", "ref").html.includes(
        "&lt;script&gt;",
      ),
    );
    // Deleting the owner never promotes a new account or an environment-listed user.
    await db.run("DELETE FROM users WHERE id='alexginchev'");
    assert.equal(
      (
        await call("/auth/register", "POST", {
          username: "AlexGinchev",
          email: "replacement@example.test",
          displayName: "Replacement",
          password: "test-password-long",
        })
      ).status,
      409,
    );
    assert.equal(
      (await (await call("/auth/me", "GET", undefined, reporter)).json()).user
        .isAdmin,
      false,
    );
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries({
      RESEND_API_KEY: oldKey,
      AUTH_EMAIL_FROM: oldFrom,
      SHELVES_ADMIN_IDS: oldAdmins,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  }
});
