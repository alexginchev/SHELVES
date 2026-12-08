import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../server/app.ts";
import { openDatabase } from "../server/db.ts";
import { sqliteStore } from "../server/store.ts";
import { hashPassword } from "../server/auth.ts";
import { appVersion } from "../shared/version.ts";

const draft = {
  name: "Reader",
  email: "reader@example.test",
  topic: "bug",
  message: "My book cover belongs to a different edition.",
  context: "ISBN 9781234567897",
};
async function fixture() {
  const db = sqliteStore(openDatabase(":memory:"));
  const server = createApp(db).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}`;
  const request = (path: string, method = "GET", body?: unknown, cookie = "") =>
    fetch(url + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Shelves-Request": "1",
        Cookie: cookie,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return {
    db,
    request,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await db.close();
    },
  };
}
test("support saves private requests and restricts paginated inbox/status changes to administrators", async () => {
  const before = process.env.SHELVES_ADMIN_IDS;
  process.env.SHELVES_ADMIN_IDS = "support-admin";
  const f = await fixture();
  try {
    for (const id of ["support-admin", "support-reader"])
      await f.db.run(
        "INSERT INTO users(id,email,username,display_name,password_hash,email_verified) VALUES(?,?,?,?,?,1)",
        id,
        `${id}@example.test`,
        id.replaceAll("-", "_"),
        "Reader",
        await hashPassword("test-password-long"),
      );
    await f.db.run("INSERT INTO admin_owner VALUES(1,?)", "support-admin");
    const login = async (username: string) => {
      const r = await f.request("/api/auth/login", "POST", {
        username,
        password: "test-password-long",
      });
      assert.equal(r.status, 200);
      return r.headers.get("set-cookie")!.split(";")[0];
    };
    const admin = await login("support_admin"),
      reader = await login("support_reader");
    const created = await f.request("/api/support", "POST", draft);
    assert.equal(created.status, 201);
    const { reference } = await created.json();
    assert.match(reference, /^SH-[A-F0-9]{16}$/);
    const stored = await f.db.get<{
      user_id: string | null;
      app_version: string;
      email: string;
    }>("SELECT * FROM support_requests WHERE id=?", reference);
    assert.equal(stored?.user_id, null);
    assert.equal(stored?.app_version, appVersion);
    assert.equal((await f.request("/api/admin/support")).status, 401);
    assert.equal(
      (await f.request("/api/admin/support", "GET", undefined, reader)).status,
      403,
    );
    assert.equal(
      (
        await f.request(
          `/api/admin/support/${reference}`,
          "PATCH",
          { status: "closed" },
          reader,
        )
      ).status,
      403,
    );
    const inbox = await (
      await f.request("/api/admin/support", "GET", undefined, admin)
    ).json();
    assert.equal(inbox.total, 1);
    assert.equal(inbox.items[0].email, draft.email);
    assert.equal(inbox.items[0].message, draft.message);
    assert.equal(
      (
        await f.request(
          `/api/admin/support/${reference}`,
          "PATCH",
          { status: "closed" },
          admin,
        )
      ).status,
      204,
    );
    assert.equal(
      (
        await (
          await f.request("/api/admin/support", "GET", undefined, admin)
        ).json()
      ).total,
      0,
    );
    assert.equal(
      (
        await (
          await f.request(
            "/api/admin/support?status=closed",
            "GET",
            undefined,
            admin,
          )
        ).json()
      ).total,
      1,
    );
    assert.equal(
      (
        await f.request(
          `/api/admin/support/${reference}`,
          "PATCH",
          { status: "open" },
          admin,
        )
      ).status,
      204,
    );
    assert.equal(
      (await f.request("/api/admin/support?page=0", "GET", undefined, admin))
        .status,
      400,
    );
    assert.equal(
      (await f.request("/api/support", "POST", { ...draft, topic: "invalid" }))
        .status,
      400,
    );
    assert.equal(
      (
        await f.request("/api/support", "POST", {
          ...draft,
          website: "bot.example",
        })
      ).status,
      400,
    );
    assert.equal(
      (await f.request("/api/support", "POST", { ...draft, message: "short" }))
        .status,
      400,
    );
    const signedIn = await f.request("/api/support", "POST", draft, reader);
    assert.equal(signedIn.status, 201);
    assert.equal(
      (
        await f.db.get<{ user_id: string }>(
          "SELECT user_id FROM support_requests WHERE id=?",
          (await signedIn.json()).reference,
        )
      )?.user_id,
      "support-reader",
    );
    assert.equal((await f.request("/api/support", "POST", draft)).status, 429);
  } finally {
    if (before === undefined) delete process.env.SHELVES_ADMIN_IDS;
    else process.env.SHELVES_ADMIN_IDS = before;
    await f.close();
  }
});

test("support requires a server-verified CAPTCHA for the support action", async () => {
  const previous = { ...process.env },
    realFetch = globalThis.fetch;
  Object.assign(process.env, {
    TURNSTILE_SECRET_KEY: "test-secret",
    TURNSTILE_SITE_KEY: "test-site",
    PUBLIC_ORIGIN: "https://shelves.test",
  });
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://challenges.cloudflare.com/"))
      return Response.json({
        success: true,
        hostname: "shelves.test",
        action: String(JSON.parse(String(init?.body)).response).split(":")[0],
      });
    return realFetch(input, init);
  };
  const f = await fixture();
  try {
    assert.equal((await f.request("/api/support", "POST", draft)).status, 400);
    assert.equal(
      (
        await f.request("/api/support", "POST", {
          ...draft,
          captchaToken: "login:ok",
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await f.request("/api/support", "POST", {
          ...draft,
          captchaToken: "support:ok",
        })
      ).status,
      201,
    );
    const count = await f.db.get<{ n: number }>(
      "SELECT count(*) AS n FROM support_requests",
    );
    assert.equal(count?.n, 1);
  } finally {
    globalThis.fetch = realFetch;
    for (const key of Object.keys(process.env))
      if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
    await f.close();
  }
});
