const {
  chromium,
} = require("C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { auditLayout } = require("./layout.cjs");
const { assertSurfaceContrast } = require("./surface-contrast.cjs");
(async () => {
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "tests/ui-audit-server.ts"],
    {
      env: { ...process.env, NODE_ENV: "test" },
      windowsHide: true,
      stdio: "pipe",
    },
  );
  let browser,
    logs = "";
  server.stdout.on("data", (x) => (logs += x));
  server.stderr.on("data", (x) => (logs += x));
  const base = "http://127.0.0.1:3116";
  fs.mkdirSync("test-results/support", { recursive: true });
  try {
    for (let i = 0; i < 80; i++) {
      try {
        if ((await fetch(base + "/api/ready")).ok) break;
      } catch {}
      if (i === 79) throw Error(logs);
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({
      executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
      headless: true,
    });
    const context = await browser.newContext({ reducedMotion: "reduce" });
    await context.addInitScript(() =>
      localStorage.setItem("shelvesCookieChoice", "essential"),
    );
    await context.route("**/api/auth/config", (r) =>
      r.fulfill({ json: { captchaRequired: true, siteKey: "fixture-site" } }),
    );
    await context.route(
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
      (r) =>
        r.fulfill({
          contentType: "application/javascript",
          body: require("./turnstile-fixture.cjs"),
        }),
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/#about");
    await page.locator('.site-footer a[href="#support"]').click();
    await page.locator("#support-title").waitFor();
    let checks = 0;
    async function inspect(label) {
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ["dark", "light"]) {
          if ((await page.locator("html").getAttribute("data-theme")) !== theme)
            await page.locator(".theme-switch").click();
          await page.waitForFunction(
            (t) => document.documentElement.dataset.theme === t,
            theme,
          );
          await page.waitForTimeout(80);
          await auditLayout(page, label);
          checks++;
          if (width === 1440 || width === 390)
            await page.screenshot({
              path: `test-results/support/${label}-${width}-${theme}.png`,
              fullPage: true,
            });
        }
      }
    }
    await page
      .getByRole("button", { name: "Send support request", exact: true })
      .waitFor();
    await inspect("form");
    await assertSurfaceContrast(page, ".support-form-panel");
    await page.getByLabel("Your name", { exact: true }).fill("A reader");
    await page
      .getByLabel("Email for a reply", { exact: true })
      .fill("reader@example.test");
    await page
      .getByLabel("What can we help with?", { exact: true })
      .selectOption("bug");
    await page
      .getByLabel("Tell us a little more", { exact: true })
      .fill("short");
    await page
      .getByRole("button", { name: "Send support request", exact: true })
      .click();
    await page.locator('.support-form [aria-invalid="true"]').waitFor();
    const message =
      "The cover shown for this book belongs to another edition. Please help me find the right book.\n<test> Reader text is displayed safely.";
    await page
      .getByLabel("Tell us a little more", { exact: true })
      .fill(message);
    await page
      .getByLabel("Book or page link (optional)", { exact: true })
      .fill("#book/seed-overstory");
    let fail = true;
    await page.route("**/api/support", async (r) => {
      if (fail) {
        fail = false;
        await r.fulfill({
          status: 503,
          json: {
            error: "Support is temporarily unavailable. Please try again.",
          },
        });
      } else await r.continue();
    });
    await page
      .getByRole("button", { name: "Send support request", exact: true })
      .click();
    await page
      .getByRole("alert")
      .getByText("Support is temporarily unavailable. Please try again.")
      .waitFor();
    assert.equal(
      await page
        .getByLabel("Tell us a little more", { exact: true })
        .inputValue(),
      message,
    );
    await page
      .getByRole("button", { name: "Send support request", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Your request is on our shelf." })
      .waitFor();
    const reference = await page.locator(".support-reference").innerText();
    assert.match(reference, /^SH-[A-F0-9]{16}$/);
    await inspect("success");
    const login = await context.request.post(base + "/api/auth/login", {
      headers: { "X-Shelves-Request": "1" },
      data: { username: "ui_owner", password: "visual-audit-password" },
    });
    assert.equal(login.status(), 200);
    await page.goto(base + "/?support-audit=admin#support-inbox");
    await page.locator(".support-request").waitFor();
    assert.match(
      await page.locator(".support-request").innerText(),
      new RegExp(reference),
    );
    assert(await page.getByText(message, { exact: true }).isVisible());
    await inspect("inbox");
    await page
      .getByRole("button", { name: "Mark as resolved", exact: true })
      .click();
    await page
      .getByText("No open support requests here.", { exact: true })
      .waitFor();
    await page.getByLabel("Show", { exact: true }).selectOption("closed");
    await page
      .getByRole("button", { name: "Reopen request", exact: true })
      .waitFor();
    await page.reload();
    await page.getByLabel("Show", { exact: true }).selectOption("closed");
    await page
      .getByRole("button", { name: "Reopen request", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Reopen request", exact: true })
      .click();
    await page
      .getByText("No support requests here.", { exact: true })
      .waitFor();
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        checks,
        flow: "footer, validation, recoverable error, stored request, admin inbox, resolve, reload, reopen",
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
