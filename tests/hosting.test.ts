import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../server/app.ts";
import {
  proxyHops,
  validateProductionConfig,
} from "../server/hosting-config.ts";
import { openDatabase } from "../server/db.ts";
import { sqliteStore } from "../server/store.ts";

test("production refuses missing cloud settings and malformed public origins", () => {
  const env = {
    NODE_ENV: "production",
    PUBLIC_ORIGIN: "https://shelves.example",
    DATABASE_ENGINE: "postgres",
    SUPABASE_URL: "https://project.supabase.co",
    SUPABASE_DATABASE_URL: "postgres://placeholder",
    TRUST_PROXY_HOPS: "1",
    TURNSTILE_SITE_KEY: "test-site",
    TURNSTILE_SECRET_KEY: "test-secret",
    RESEND_API_KEY: "test-email",
    AUTH_EMAIL_FROM: "accounts@shelves.test",
  };
  assert.doesNotThrow(() => validateProductionConfig(env));
  for (const key of [
    "TURNSTILE_SITE_KEY",
    "TURNSTILE_SECRET_KEY",
    "RESEND_API_KEY",
    "AUTH_EMAIL_FROM",
  ])
    assert.throws(() => validateProductionConfig({ ...env, [key]: "" }));
  for (const PUBLIC_ORIGIN of [
    "",
    "http://shelves.example",
    "https://shelves.example/",
    "https://shelves.example/path",
  ])
    assert.throws(() => validateProductionConfig({ ...env, PUBLIC_ORIGIN }));
  assert.throws(() =>
    validateProductionConfig({ ...env, DATABASE_ENGINE: "sqlite" }),
  );
  assert.throws(() =>
    validateProductionConfig({ ...env, SUPABASE_DATABASE_URL: "" }),
  );
  assert.doesNotThrow(() =>
    validateProductionConfig({ NODE_ENV: "development" }),
  );
  assert.equal(proxyHops(""), 0);
  for (const value of ["true", "-1", "1.5", "10"])
    assert.throws(() => proxyHops(value));
});

test("readiness queries the database and hides connection failure details", async () => {
  const db = sqliteStore(openDatabase(":memory:"));
  let unavailable = false;
  const app = createApp({
    ...db,
    async get<T>(sql: string) {
      assert.equal(sql, "SELECT 1 AS ready");
      if (unavailable) throw new Error("private database credential");
      return { ready: 1 } as T;
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  try {
    const url = `http://127.0.0.1:${address.port}/api/ready`;
    const healthy = await fetch(url);
    assert.equal(healthy.status, 200);
    assert.deepEqual(await healthy.json(), {
      status: "ok",
      database: "sqlite",
    });
    unavailable = true;
    const failed = await fetch(url);
    assert.equal(failed.status, 503);
    assert.deepEqual(await failed.json(), { status: "unavailable" });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  }
});

test("proxy configuration uses only the configured nearest hop", async () => {
  const previous = process.env.TRUST_PROXY_HOPS;
  process.env.TRUST_PROXY_HOPS = "1";
  const db = sqliteStore(openDatabase(":memory:"));
  const app = createApp(db);
  if (previous === undefined) delete process.env.TRUST_PROXY_HOPS;
  else process.env.TRUST_PROXY_HOPS = previous;
  app.get("/proxy-test", (req, res) =>
    res.json({ ip: req.ip, protocol: req.protocol }),
  );
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  try {
    const response = await fetch(
      `http://127.0.0.1:${address.port}/proxy-test`,
      {
        headers: {
          "X-Forwarded-For": "198.51.100.99, 203.0.113.8",
          "X-Forwarded-Proto": "https",
        },
      },
    );
    assert.deepEqual(await response.json(), {
      ip: "203.0.113.8",
      protocol: "https",
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  }
});
