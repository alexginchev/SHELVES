const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    "C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const { spawn } = require("node:child_process");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { mkdirSync, writeFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const { auditLayout } = require("./layout.cjs");
const { assertSurfaceContrast } = require("./surface-contrast.cjs");
(async () => {
  mkdirSync("test-results/email-design", { recursive: true });
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "tests/auth-security-server.ts"],
    {
      env: { ...process.env, NODE_ENV: "development" },
      windowsHide: true,
      stdio: "pipe",
    },
  );
  let browser,
    output = "";
  server.stdout.on("data", (v) => (output += v));
  server.stderr.on("data", (v) => (output += v));
  const checks = [],
    errors = [],
    base = "http://127.0.0.1:3103";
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
    const context = await browser.newContext({ reducedMotion: "reduce" }),
      page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await context.addInitScript(() =>
      localStorage.setItem("shelvesCookieChoice", "essential"),
    );
    await context.route(
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
      (r) =>
        r.fulfill({
          contentType: "application/javascript",
          body: require("./turnstile-fixture.cjs"),
        }),
    );
    for (const purpose of ["verify", "reset"]) {
      await page.goto(
        pathToFileURL(resolve("test-results/emails/" + purpose + ".html")).href,
      );
      for (const width of [800, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "email has no horizontal overflow",
        );
        assert(
          await page
            .locator('img[alt="Shelves"]')
            .evaluate((img) => img.complete && img.naturalWidth > 0),
          "embedded logo renders",
        );
        if (width !== 320)
          await page.screenshot({
            path: `test-results/email-design/email-${purpose}-${width}.png`,
            fullPage: true,
          });
        checks.push(`email ${purpose} ${width}`);
      }
    }
    async function inspect(label) {
      for (const width of [800, 390, 320])
        for (const theme of ["dark", "light"]) {
          await page.setViewportSize({
            width,
            height: width === 320 ? 640 : 844,
          });
          await page.emulateMedia({
            reducedMotion: "reduce",
            colorScheme: theme,
          });
          const toggle = page.locator(".theme-switch");
          if (
            (await toggle.getAttribute("aria-label")) ===
            "Switch to " + theme + " mode"
          )
            await toggle.evaluate((node) => node.click());
          await page.waitForFunction(
            (t) => document.documentElement.dataset.theme === t,
            theme,
          );
          await auditLayout(page, label + " " + width + " " + theme);
          assert(
            await page
              .getByRole("dialog")
              .getByRole("img", { name: "Shelves", exact: true })
              .isVisible(),
          );
          if (width !== 320)
            await page.getByRole("dialog").screenshot({
              path: `test-results/email-design/${label}-${width}-${theme}.png`,
              animations: "disabled",
            });
          checks.push(`${label} ${width} ${theme}`);
        }
      await assertSurfaceContrast(page, ".auth-recovery-dialog");
    }
    await page.goto(base);
    await page.locator(".sign-in-button").click();
    await page.getByRole("button", { name: "Forgot your password?" }).click();
    await inspect("request");
    await page.getByLabel("Email", { exact: true }).fill("reader@example.test");
    await page.route("**/api/auth/forgot-password", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.continue();
    });
    const pending = page.waitForRequest((request) =>
      request.url().endsWith("/api/auth/forgot-password"),
    );
    await page
      .getByRole("button", { name: "Send reset link", exact: true })
      .click();
    await pending;
    assert(
      await page.getByLabel("Email", { exact: true }).isDisabled(),
      "address cannot change while the request is in flight",
    );
    await page
      .getByRole("heading", { name: "Check your inbox.", exact: true })
      .waitFor();
    await inspect("inbox");
    assert(await page.getByRole("button", { name: /Resend in/ }).isDisabled());
    await page.getByRole("button", { name: "Use a different email" }).click();
    assert.equal(
      await page.getByLabel("Email", { exact: true }).inputValue(),
      "",
    );
    await page.keyboard.press("Escape");
    for (const mode of ["verify", "reset"]) {
      await page.goto(
        base +
          "/?design=" +
          mode +
          "#auth/" +
          mode +
          "?token=" +
          "a".repeat(64),
      );
      await page.getByRole("dialog").waitFor();
      await inspect(mode);
    }
    assert.deepEqual(errors, []);
    writeFileSync(
      "test-results/email-design/report.json",
      JSON.stringify({ passed: true, checks, runtimeErrors: errors }, null, 2),
    );
    console.log(
      JSON.stringify({
        passed: true,
        checks: checks.length,
        runtimeErrors: errors,
      }),
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
