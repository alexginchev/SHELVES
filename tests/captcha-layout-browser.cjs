const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    "C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const { spawn } = require("node:child_process");
const { mkdirSync, writeFileSync } = require("node:fs");
const assert = require("node:assert/strict");
(async () => {
  const base = "http://127.0.0.1:3103",
    checks = [];
  mkdirSync("test-results/captcha", { recursive: true });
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
    await page.goto(base);
    await page.locator(".sign-in-button").click();
    async function inspect(form) {
      for (const width of [1440, 1024, 768, 620, 390, 360, 320])
        for (const theme of ["dark", "light"]) {
          await page.setViewportSize({ width, height: 900 });
          const toggle = page.locator(".theme-switch");
          if (
            (await toggle.getAttribute("aria-label")) ===
            "Switch to " + theme + " mode"
          )
            await toggle.evaluate((el) => el.click());
          await page.waitForFunction(() => {
            const host = document.querySelector(".auth-captcha-host"),
              widget = host?.querySelector("iframe");
            return (
              host &&
              widget &&
              widget.dataset.testWidget ===
                (host.clientWidth < 300 ? "compact" : "flexible")
            );
          });
          const g = await page
            .locator(".auth-captcha-host")
            .evaluate((host) => {
              const frame = host.querySelector("iframe"),
                a = host.getBoundingClientRect(),
                b = frame.getBoundingClientRect();
              return {
                hostWidth: a.width,
                widgetWidth: b.width,
                left: b.left - a.left,
                right: b.right - a.right,
                size: frame.dataset.testWidget,
              };
            });
          assert(g.left >= -1 && g.right <= 1, form + " CAPTCHA fits " + width);
          assert(g.widgetWidth <= g.hostWidth + 1);
          assert.equal(g.size, g.hostWidth < 300 ? "compact" : "flexible");
          assert(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            "no page overflow",
          );
          checks.push({ form, width, theme, ...g });
          if (width === 320 || width === 1440)
            await page
              .getByRole("dialog")
              .screenshot({
                path: `test-results/captcha/${form}-${width}-${theme}.png`,
                animations: "disabled",
              });
        }
    }
    await inspect("login");
    await page
      .getByRole("button", { name: "New here? Create an account" })
      .click();
    await inspect("signup");
    await page
      .getByRole("button", { name: "Already a reader? Sign in" })
      .click();
    await page.getByRole("button", { name: "Forgot your password?" }).click();
    await inspect("reset-request");
    await page.keyboard.press("Escape");
    await page.goto(base + "/#auth/verify?token=" + "a".repeat(64));
    await page
      .getByRole("button", { name: "Verify email", exact: true })
      .click();
    await page.getByRole("button", { name: "Request a new link" }).click();
    await inspect("verification-request");
    writeFileSync(
      "test-results/captcha/report.json",
      JSON.stringify({ passed: true, checks }, null, 2),
    );
    console.log(JSON.stringify({ passed: true, checks: checks.length }));
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
