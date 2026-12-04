// Read-only production checks. No account is created and no data is changed.
const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");

const origin = new URL(process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000")
  .origin;
const request = async (path, options = {}) => {
  const { timeoutMs = 15000, ...fetchOptions } = options;
  const start = performance.now();
  try {
    const response = await fetch(origin + path, {
      signal: AbortSignal.timeout(timeoutMs),
      ...fetchOptions,
    });
    const body = await response.text();
    return {
      status: response.status,
      ms: Math.round(performance.now() - start),
      bytes: Buffer.byteLength(body),
      headers: response.headers,
      body,
    };
  } catch (error) {
    throw new Error(
      `${path} failed after ${Math.round(performance.now() - start)} ms: ${error.message}`,
    );
  }
};
const percentile = (values, fraction) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1];

(async () => {
  const warmup = await request("/api/ready", { timeoutMs: 60000 });
  assert.equal(warmup.status, 200, "Service and database must be ready");

  const page = await request("/");
  const api = await request("/api/health");
  for (const [label, result] of [
    ["page", page],
    ["API", api],
  ]) {
    assert.equal(
      result.headers.get("x-content-type-options"),
      "nosniff",
      label,
    );
    assert.equal(result.headers.get("x-frame-options"), "DENY", label);
    assert.equal(
      result.headers.get("referrer-policy"),
      "strict-origin-when-cross-origin",
      label,
    );
  }
  assert.equal(api.headers.get("cache-control"), "no-store");
  assert.equal((await request("/api/account")).status, 401);
  assert.equal(
    (
      await request("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: "audit", kind: "thought" }),
      })
    ).status,
    403,
    "A write without the same-site request header must be rejected",
  );
  assert.equal(
    (
      await request("/api/posts", {
        method: "POST",
        headers: {
          "X-Shelves-Request": "1",
          Origin: "https://unrelated.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ body: "audit", kind: "thought" }),
      })
    ).status,
    403,
    "A write from another origin must be rejected",
  );
  assert.equal(
    (
      await request("/api/posts", {
        method: "POST",
        headers: {
          "X-Shelves-Request": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ body: "audit", kind: "thought" }),
      })
    ).status,
    401,
    "A same-site write without a session must be rejected",
  );
  const hidden = await request("/.env.supabase");
  assert.equal(
    hidden.status,
    404,
    "Hidden file paths should not return the SPA shell",
  );
  assert(!/DATABASE_URL\s*=|SUPABASE_PASSWORD\s*=/.test(hidden.body));
  assert.equal((await request("/not-a-route")).status, 404);
  assert.equal((await request("/%2eenv.supabase")).status, 404);

  const paths = [
    "/",
    "/api/health",
    "/api/books/catalog?page=1",
    "/api/books/seed-piranesi",
    "/api/feed?filter=all",
  ];
  const timing = [];
  for (const path of paths) {
    const samples = [];
    let bytes = 0;
    for (let i = 0; i < 5; i++) {
      const result = await request(path);
      assert.equal(result.status, 200, `${path} request ${i + 1}`);
      samples.push(result.ms);
      bytes = result.bytes;
    }
    timing.push({
      path,
      p50Ms: percentile(samples, 0.5),
      p95Ms: percentile(samples, 0.95),
      bytes,
    });
  }
  const assetPaths = [
    ...page.body.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
  ].map((match) => match[1]);
  const assets = [];
  for (const path of assetPaths) {
    const result = await request(path);
    assert.equal(result.status, 200, path);
    assets.push({
      path,
      bytes: result.bytes,
      contentEncoding: result.headers.get("content-encoding"),
    });
  }
  console.log(
    JSON.stringify(
      {
        passed: true,
        checks: [
          "database ready",
          "security headers",
          "API no-store",
          "private account",
          "CSRF header",
          "cross-origin writes",
          "guest writes",
          "hidden environment file",
        ],
        hiddenPathStatus: hidden.status,
        warmupMs: warmup.ms,
        timing,
        assets,
      },
      null,
      2,
    ),
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
