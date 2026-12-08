import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createHash } from "node:crypto";
import { createApp } from "../server/app.ts";
import { testDatabase } from "./database.ts";
import { sendAccountEmail } from "../server/auth-security.ts";

test("account security verifies CAPTCHA and email, expires and consumes links, and revokes sessions", async () => {
  const previous = { ...process.env },
    realFetch = globalThis.fetch;
  Object.assign(process.env, {
    NODE_ENV: "test",
    REQUIRE_EMAIL_VERIFICATION: "true",
    TURNSTILE_SECRET_KEY: "test-secret",
    TURNSTILE_SITE_KEY: "test-public",
    PUBLIC_ORIGIN: "https://shelves.test",
    RESEND_API_KEY: "test-email-key",
    AUTH_EMAIL_FROM: "Shelves <accounts@shelves.test>",
  });
  const emails: { to: string[]; text: string }[] = [];
  let captchaMode = "valid",
    emailFails = false;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://challenges.cloudflare.com")) {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.secret, "test-secret");
      const action = String(body.response).split(":")[0];
      if (captchaMode === "unavailable") throw new Error("offline");
      return Response.json({
        success: captchaMode !== "invalid",
        hostname: captchaMode === "hostname" ? "attacker.test" : "shelves.test",
        action: captchaMode === "action" ? "other" : action,
      });
    }
    if (String(input) === "https://api.resend.com/emails") {
      const body = JSON.parse(String(init?.body));
      assert(!body.text.includes("undefined"));
      assert.match(body.html, /src="cid:shelves-logo"/);
      assert.equal(body.attachments[0].content_id, "shelves-logo");
      assert.equal(body.attachments[0].content_type, "image/png");
      emails.push(body);
      return Response.json({}, { status: emailFails ? 503 : 200 });
    }
    return realFetch(input, init);
  };
  const db = await testDatabase(),
    server = createApp(db).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const request = (path: string, data?: object, cookie = "") =>
    realFetch(`http://127.0.0.1:${address.port}/api${path}`, {
      method: data ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Shelves-Request": "1",
        Cookie: cookie,
      },
      body: data ? JSON.stringify(data) : undefined,
    });
  const registration = {
    email: "reader@example.test",
    username: "security_reader",
    displayName: "Reader",
    password: "first-password-long",
    captchaToken: "register:ok",
  };
  const emailToken = () => /token=([a-f0-9]{64})/.exec(emails.at(-1)!.text)![1];
  try {
    const config = await (await request("/auth/config")).json();
    assert.deepEqual(config, { captchaRequired: true, siteKey: "test-public" });
    assert.equal(
      (await request("/auth/register", { ...registration, captchaToken: "" }))
        .status,
      400,
    );
    for (const mode of ["invalid", "hostname", "action", "unavailable"]) {
      captchaMode = mode;
      assert.equal(
        (await request("/auth/register", registration)).status,
        mode === "unavailable" ? 503 : 400,
      );
    }
    captchaMode = "valid";
    const registered = await request("/auth/register", registration);
    assert.equal(registered.status, 201);
    assert.equal(registered.headers.get("set-cookie"), null);
    assert.deepEqual(await registered.json(), { verificationRequired: true });
    const user = (await db.get<{ id: string }>(
      "SELECT id FROM users WHERE email=?",
      registration.email,
    ))!;
    const verification = emailToken();
    assert(
      await db.get(
        "SELECT token_hash FROM auth_tokens WHERE token_hash=?",
        createHash("sha256").update(verification).digest("hex"),
      ),
    );
    assert.equal(
      await db.get(
        "SELECT token_hash FROM auth_tokens WHERE token_hash=?",
        verification,
      ),
      undefined,
    );
    const login = {
      email: registration.email,
      password: registration.password,
      captchaToken: "login:ok",
    };
    assert.deepEqual(await (await request("/auth/login", login)).json(), {
      verificationRequired: true,
    });
    const known = await request("/auth/resend-verification", {
      email: registration.email,
      captchaToken: "resend-verification:ok",
    });
    const unknown = await request("/auth/resend-verification", {
      email: "missing@example.test",
      captchaToken: "resend-verification:ok",
    });
    assert.deepEqual(await known.json(), await unknown.json());
    assert.equal(
      emails.length,
      1,
      "persistent cooldown prevents duplicate delivery",
    );
    assert.equal(
      (await request("/auth/verify-email", { token: verification })).status,
      200,
    );
    assert.equal(
      (await request("/auth/verify-email", { token: verification })).status,
      400,
    );
    const loggedIn = await request("/auth/login", login);
    assert.equal(loggedIn.status, 200);
    const cookie = loggedIn.headers.get("set-cookie")!.split(";")[0];
    const resetRequest = {
      email: registration.email,
      captchaToken: "forgot-password:ok",
    };
    const forgotKnown = await request("/auth/forgot-password", resetRequest);
    const forgotUnknown = await request("/auth/forgot-password", {
      ...resetRequest,
      email: "missing@example.test",
    });
    assert.deepEqual(await forgotKnown.json(), await forgotUnknown.json());
    const expired = emailToken();
    assert.equal(
      (await request("/auth/verify-email", { token: expired })).status,
      400,
      "reset token cannot verify email",
    );
    await db.run(
      "UPDATE auth_tokens SET expires_at=? WHERE user_id=? AND purpose='reset'",
      Date.now() - 1,
      user.id,
    );
    assert.equal(
      (
        await request("/auth/reset-password", {
          token: expired,
          password: "new-password-long",
        })
      ).status,
      400,
    );
    await db.run("DELETE FROM auth_mail_throttles WHERE user_id=?", user.id);
    await sendAccountEmail(db, user.id, "reset");
    const token = emailToken();
    assert.equal(
      (await request("/auth/reset-password", { token, password: "short" }))
        .status,
      400,
    );
    const attempts = await Promise.all([
      request("/auth/reset-password", { token, password: "new-password-long" }),
      request("/auth/reset-password", { token, password: "new-password-long" }),
    ]);
    assert.deepEqual(
      attempts.map((r) => r.status).sort(),
      [200, 400],
      "concurrent redemption succeeds once",
    );
    assert.deepEqual(
      await (await request("/auth/me", undefined, cookie)).json(),
      { user: null },
    );
    assert.equal((await request("/auth/login", login)).status, 401);
    assert.equal(
      (
        await request("/auth/login", {
          ...login,
          password: "new-password-long",
        })
      ).status,
      200,
    );
    await db.run("DELETE FROM auth_mail_throttles WHERE user_id=?", user.id);
    emailFails = true;
    await sendAccountEmail(db, user.id, "reset");
    assert.equal(
      await db.get(
        "SELECT token_hash FROM auth_tokens WHERE user_id=? AND purpose='reset'",
        user.id,
      ),
      undefined,
      "failed delivery leaves no usable token",
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
    globalThis.fetch = realFetch;
    for (const key of Object.keys(process.env))
      if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
