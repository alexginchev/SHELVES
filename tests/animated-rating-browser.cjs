const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    "C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const { spawn } = require("node:child_process");
const { mkdirSync, readFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const { auditLayout } = require("./layout.cjs");
(async () => {
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "tests/safety-server.ts"],
    {
      windowsHide: true,
      stdio: "pipe",
      env: { ...process.env, MONTHLY_EDITIONS_ENABLED: "false" },
    },
  );
  const base = "http://127.0.0.1:3102";
  let browser,
    output = "";
  server.stdout.on("data", (v) => (output += v));
  server.stderr.on("data", (v) => (output += v));
  try {
    for (let i = 0; i < 80; i++) {
      try {
        if ((await fetch(base + "/api/ready")).ok) break;
      } catch {}
      if (i === 79) throw Error(output);
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({
      headless: true,
      executablePath:
        process.env.BROWSER_PATH ||
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 950 },
      reducedMotion: "no-preference",
    });
    await context.addInitScript(() =>
      localStorage.setItem("shelvesCookieChoice", "essential"),
    );
    assert.equal(
      (
        await context.request.post(base + "/api/auth/login", {
          headers: { "X-Shelves-Request": "1" },
          data: { username: "test_admin", password: "test-password-long" },
        })
      ).status(),
      200,
    );
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/#book/seed-piranesi");
    await page.getByRole("button", { name: /Add to my library/ }).click();
    let dialog = page.getByRole("dialog");
    const control = () => dialog.locator(".animated-rating");
    assert(
      await dialog
        .getByRole("radio", { name: "No rating", exact: true })
        .isChecked(),
    );
    assert.equal(await control().locator(".is-animating").count(), 0);
    await dialog.getByLabel("Page reached").fill("19");
    await dialog
      .getByLabel("Your private review")
      .fill("Keep this private note while rating.");
    await dialog.locator('label[title="2 stars"]').click();
    await dialog.locator('label[title="5 stars"]').click();
    assert(
      await dialog
        .getByRole("radio", { name: "5 stars", exact: true })
        .isChecked(),
    );
    assert.equal(await control().locator(".is-animating").count(), 3);
    const delays = await control()
      .locator(".is-animating .shelves-rating__fill")
      .evaluateAll((nodes) =>
        nodes.map((n) => getComputedStyle(n).animationDelay),
      );
    assert.deepEqual(delays, ["0s", "0.05s", "0.1s"]);
    await dialog.locator('label[title="1 star"]').hover();
    assert(
      await dialog
        .getByRole("radio", { name: "5 stars", exact: true })
        .isChecked(),
      "Hover must not change the stored form value",
    );
    await dialog.getByLabel("Your private review").focus();
    await page.waitForFunction(
      () =>
        document.querySelectorAll(".animated-rating .is-animating").length ===
        0,
    );
    assert.equal(await control().locator(".is-filled").count(), 5);
    assert.equal(await dialog.getByLabel("Page reached").inputValue(), "19");
    assert.equal(
      await dialog.getByLabel("Your private review").inputValue(),
      "Keep this private note while rating.",
    );
    await dialog.getByRole("radio", { name: "5 stars", exact: true }).focus();
    await page.keyboard.press("ArrowLeft");
    assert(
      await dialog
        .getByRole("radio", { name: "4 stars", exact: true })
        .isChecked(),
    );
    mkdirSync("test-results", { recursive: true });
    for (const theme of ["dark", "light"]) {
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      for (const width of [1280, 390, 320]) {
        await page.setViewportSize({ width, height: 950 });
        await auditLayout(page, `Animated stars ${theme} at ${width}`);
        const sizes = await control()
          .locator(".animated-rating__label")
          .evaluateAll((nodes) =>
            nodes.map((n) => ({
              width: n.getBoundingClientRect().width,
              height: n.getBoundingClientRect().height,
              top: n.getBoundingClientRect().top,
            })),
          );
        assert(sizes.every((s) => s.width >= 44 && s.height >= 44));
        assert(
          sizes.every((s) => Math.abs(s.top - sizes[0].top) < 1),
          "All five stars stay on one row",
        );
      }
      await control().screenshot({
        path: `test-results/animated-rating-${theme}.png`,
      });
    }
    await page.route("**/api/library/seed-piranesi", async (route) => {
      if (route.request().method() === "PUT") {
        await new Promise((r) => setTimeout(r, 350));
        return route.fulfill({
          status: 503,
          json: { error: "Rating save temporarily unavailable." },
        });
      }
      return route.continue();
    });
    await dialog.getByRole("button", { name: /Save reading update/ }).click();
    assert(
      await dialog
        .getByRole("radio", { name: "4 stars", exact: true })
        .isDisabled(),
    );
    await dialog.getByText("Rating save temporarily unavailable.").waitFor();
    assert(
      await dialog
        .getByRole("radio", { name: "4 stars", exact: true })
        .isChecked(),
    );
    await page.unroute("**/api/library/seed-piranesi");
    await dialog.getByRole("button", { name: /Save reading update/ }).click();
    await dialog.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: /Update reading/ }).click();
    assert(
      await dialog
        .getByRole("radio", { name: "4 stars", exact: true })
        .isChecked(),
    );
    assert.equal(
      await control().locator(".is-animating").count(),
      0,
      "Saved values must not replay or reset",
    );
    await dialog
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Write a public review", exact: true })
      .click();
    assert.equal(
      await dialog
        .getByRole("radio", { name: "No rating", exact: true })
        .count(),
      0,
    );
    assert.equal(await control().locator("input:checked").count(), 0);
    assert.equal(await control().locator(".is-filled").count(), 0);
    assert.equal(await control().locator(".is-animating").count(), 0);
    await dialog
      .getByLabel("Public review", { exact: true })
      .fill("A deliberate rating is required.");
    let publishRequests = 0;
    page.on("request", (request) => {
      if (request.method() === "PUT" && request.url().endsWith("/review"))
        publishRequests++;
    });
    await dialog.getByRole("button", { name: /Publish review/ }).click();
    assert.equal(
      await dialog.getByRole("alert").textContent(),
      "Choose a star rating before publishing.",
    );
    assert.equal(await control().locator("input:checked").count(), 0);
    assert.equal(publishRequests, 0);
    assert(
      await dialog
        .getByRole("radio", { name: "1 star", exact: true })
        .evaluate((node) => node === document.activeElement),
    );
    const labels = ["Bad read", "Okay", "Good", "Great", "Instant classic"];
    for (let index = 0; index < labels.length; index++) {
      await dialog
        .locator(`label[title="${index + 1} ${index ? "stars" : "star"}"]`)
        .click();
      assert.equal(
        await control().locator(".animated-rating__caption span").textContent(),
        labels[index],
      );
      assert.equal(await dialog.getByRole("alert").count(), 0);
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await dialog.locator('label[title="1 star"]').click();
    await dialog.locator('label[title="3 stars"]').click();
    const motion = await control()
      .locator(".shelves-rating__fill")
      .evaluateAll((nodes) =>
        nodes.map((n) => getComputedStyle(n).animationName),
      );
    assert(motion.every((name) => name === "none"));
    await dialog
      .getByLabel("Public review", { exact: true })
      .fill("A public review with an independent animated star rating.");
    await dialog.getByRole("button", { name: /Publish review/ }).click();
    await dialog.waitFor({ state: "hidden" });
    const library = (
      await (await context.request.get(base + "/api/library")).json()
    ).items;
    assert.equal(library.find((r) => r.bookId === "seed-piranesi").rating, 4);
    await page.getByRole("button", { name: /Update reading/ }).click();
    await dialog.getByRole("radio", { name: "No rating", exact: true }).check();
    await dialog.getByRole("button", { name: /Save reading update/ }).click();
    await dialog.waitFor({ state: "hidden" });
    await page
      .getByRole("button", { name: "Edit my public review", exact: true })
      .click();
    assert(
      await dialog
        .getByRole("radio", { name: "3 stars", exact: true })
        .isChecked(),
    );
    const ids = await page
      .locator("input[id]")
      .evaluateAll((nodes) => nodes.map((n) => n.id));
    assert.equal(new Set(ids).size, ids.length);
    assert(
      readFileSync("EXTERNAL_SOURCES.md", "utf8").includes(
        "https://codepen.io/jkantner/pen/BarvVNa",
      ),
    );
    assert(
      readFileSync(
        "public/credits/animated-star-rating/LICENSE.txt",
        "utf8",
      ).includes("Jon Kantner"),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Animated rating passed: burst/stagger, hover, keyboard, 44px targets, two themes, 320px layout, persisted private/public values, clear, disabled/error/retry, reduced motion and CodePen licence.",
    );
  } finally {
    await browser?.close();
    if (server.exitCode === null) {
      const exited = new Promise((r) => server.once("exit", r));
      server.kill();
      await exited;
    }
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
