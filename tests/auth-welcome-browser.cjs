const {
  chromium,
} = require("C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const { spawn } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const assert = require("node:assert/strict");
(async () => {
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "tests/safety-server.ts"],
    {
      env: { ...process.env, NODE_ENV: "development" },
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "",
    browser;
  server.stdout.on("data", (x) => (output += x));
  server.stderr.on("data", (x) => (output += x));
  const base = "http://127.0.0.1:3102",
    headers = { "X-Shelves-Request": "1" };
  try {
    for (let i = 0; i < 80; i++) {
      try {
        if ((await fetch(base + "/api/health")).ok) break;
      } catch {}
      if (i === 79) throw Error(output);
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({
      headless: true,
      executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    });
    const context = await browser.newContext({
        viewport: { width: 939, height: 613 },
      }),
      page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/#profile");
    await page
      .getByRole("button", { name: "English by default", exact: true })
      .click();
    await page.locator(".sign-in-button").click();
    await page
      .getByRole("button", { name: "New here? Create an account" })
      .click();
    await page.getByLabel("Your name", { exact: true }).fill("Alex Reader");
    await page.getByLabel("Username", { exact: true }).fill("welcome_reader");
    await page
      .getByLabel("Email", { exact: true })
      .fill("welcome@example.test");
    await page
      .getByLabel("Password", { exact: true })
      .fill("welcome-test-password");
    await page.locator(".auth-submit").click();
    const welcome = page.locator(".auth-welcome-dialog");
    await welcome
      .getByRole("heading", { name: "Welcome to Shelves, Alex Reader." })
      .waitFor();
    await welcome.getByRole("button", { name: "Continue reading" }).click();
    await welcome.waitFor({ state: "hidden" });
    assert(
      page.url().endsWith("#profile"),
      "authentication preserves the route",
    );
    mkdirSync("test-results", { recursive: true });
    const filters = page.locator(".profile-wall .feed-filters");
    function contrast(a, b) {
      const lum = (c) => {
        const rgb = c
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number)
          .map((x) => {
            x /= 255;
            return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          });
        return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
      };
      const x = lum(a),
        y = lum(b);
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    }
    for (const theme of ["dark", "light"]) {
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      for (const label of ["All posts", "Reviews"]) {
        await filters.getByRole("button", { name: label, exact: true }).click();
        const colors = await filters.evaluate((e) =>
          [...e.querySelectorAll("button")].map((b) => {
            const s = getComputedStyle(b),
              g = getComputedStyle(e);
            return {
              text: s.color,
              bg:
                s.backgroundColor === "rgba(0, 0, 0, 0)"
                  ? g.backgroundColor
                  : s.backgroundColor,
            };
          }),
        );
        for (const c of colors)
          assert(
            contrast(c.text, c.bg) >= 4.5,
            `${theme} filter text meets 4.5:1 contrast`,
          );
      }
      await filters.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `test-results/profile-filters-${theme}.png`,
      });
    }
    const login = async () => {
      await context.request.post(base + "/api/auth/logout", { headers });
      await page.reload();
      await page.locator(".sign-in-button").click();
      await page.getByLabel("Email or username").fill("welcome_reader");
      await page
        .getByLabel("Password", { exact: true })
        .fill("welcome-test-password");
      await page.locator(".auth-submit").click();
      await welcome
        .getByRole("heading", { name: "Welcome back, Alex Reader." })
        .waitFor();
    };
    for (const [width, theme] of [
      [939, "dark"],
      [320, "light"],
    ]) {
      await page.setViewportSize({ width, height: 613 });
      await login();
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      await page.waitForTimeout(700);
      const continueColors = await welcome
        .getByRole("button", { name: "Continue reading" })
        .evaluate((e) => ({
          text: getComputedStyle(e).color,
          bg: getComputedStyle(e).backgroundColor,
        }));
      assert(
        contrast(continueColors.text, continueColors.bg) >= 4.5,
        `${theme} welcome button meets 4.5:1 contrast: ${JSON.stringify(continueColors)}`,
      );
      assert(await welcome.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
      await page.screenshot({
        path: `test-results/welcome-${theme}-${width}.png`,
      });
      if (width === 939) {
        await page.keyboard.press("Escape");
        await welcome.waitFor({ state: "hidden" });
      } else await welcome.waitFor({ state: "hidden", timeout: 5000 });
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await login();
    assert.equal(
      await page
        .locator(".auth-welcome-books span")
        .first()
        .evaluate((e) => getComputedStyle(e).animationName),
      "none",
    );
    await welcome.waitFor({ state: "hidden", timeout: 3000 });
    await context.request.post(base + "/api/auth/logout", { headers });
    await page.reload();
    await page.locator(".sign-in-button").click();
    await page.getByLabel("Email or username").fill("welcome_reader");
    await page
      .getByLabel("Password", { exact: true })
      .fill("incorrect-password");
    await page.locator(".auth-submit").click();
    await page.locator(".auth-dialog").getByRole("alert").waitFor();
    assert.equal(
      await welcome.count(),
      0,
      "failed sign-in never shows a success greeting",
    );
    assert.deepEqual(errors, []);
    console.log(
      "Welcome and filter checks passed: real registration/login, immediate continue, auto-dismiss, Escape, reduced motion, failed login, preserved route, mobile containment and both-theme filter contrast.",
    );
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
