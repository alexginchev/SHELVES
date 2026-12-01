// Read-only checks against an already-running local app. No accounts or data are created.
const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    "C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const assert = require("node:assert/strict");
const { mkdirSync, writeFileSync } = require("node:fs");
(async () => {
  const base = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";
  const origin = new URL(base).origin;
  const health = await fetch(origin + "/api/ready");
  assert.equal(health.status, 200, "The running app must be database-ready");
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.BROWSER_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const errors = [],
    failedApi = [],
    degradedApi = [],
    responseChecks = [],
    checked = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    await page.addInitScript(() =>
      localStorage.setItem("shelvesCookieChoice", "essential"),
    );
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (
        url.origin === origin &&
        url.pathname.startsWith("/api/") &&
        response.status() >= 500
      ) {
        responseChecks.push(
          (async () => {
            const body = await response.json().catch(() => null);
            if (
              url.pathname === "/api/books/discover" &&
              response.status() === 503
            ) {
              if (
                body?.error === "Google Books search is not configured yet."
              ) {
                degradedApi.push({
                  path: url.pathname,
                  status: 503,
                  reason: "Google Books key is not configured",
                });
                return;
              }
            }
            failedApi.push({
              path: url.pathname,
              genre: url.searchParams.get("genre"),
              status: response.status(),
              reason: typeof body?.error === "string" ? body.error : null,
            });
          })(),
        );
      }
    });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 950 });
      for (const route of [
        "home",
        "discover",
        "catalog",
        "lists",
        "readers",
        "book/seed-piranesi",
        "terms",
        "cookies",
      ]) {
        await page.goto(`${origin}/#${route}`);
        await page.locator(".feed-column").waitFor();
        await page.waitForFunction(
          () => !document.querySelector('.feed-column[aria-busy="true"]'),
        );
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          `${route} overflows at ${width}px`,
        );
        checked.push({ route, width });
      }
    }
    await page.goto(`${origin}/#home`);
    await page.locator(".monthly-rail").waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector(".monthly-rail")?.getAttribute("aria-busy") ===
        "false",
    );
    assert.equal(await page.locator(".monthly-rail-genre").count(), 6);
    await Promise.all(responseChecks);
    if (degradedApi.length)
      await page
        .getByText("Could not load more books right now.", { exact: false })
        .first()
        .waitFor();
    assert(
      await page
        .locator(".monthly-rail")
        .evaluate((e) =>
          e.previousElementSibling.classList.contains("people-card"),
        ),
    );
    assert.deepEqual(errors, [], "No uncaught browser errors");
    assert.deepEqual(failedApi, [], "No server errors on public routes");
    mkdirSync("test-results", { recursive: true });
    writeFileSync(
      "test-results/live-smoke.json",
      JSON.stringify(
        {
          passed: true,
          database: (await health.json()).database,
          checked,
          errors,
          failedApi,
          degradedApi,
        },
        null,
        2,
      ),
    );
    console.log(
      `Live app smoke check passed: ${checked.length} route/viewport checks, no browser exceptions or unexpected server errors; ${degradedApi.length} handled Google Books configuration response(s).`,
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
