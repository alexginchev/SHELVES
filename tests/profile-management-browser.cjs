const {
  chromium,
} = require("C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const { spawn } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const assert = require("node:assert/strict");
const { auditLayout } = require("./layout.cjs");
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
  let browser,
    output = "";
  server.stdout.on("data", (x) => (output += x));
  server.stderr.on("data", (x) => (output += x));
  const base = "http://127.0.0.1:3102";
  try {
    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch(base + "/api/health")).ok) break;
      } catch {}
      if (i === 49) throw Error(output);
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({
      headless: true,
      executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    });
    const context = await browser.newContext(),
      page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    assert.equal(
      (
        await context.request.post(base + "/api/auth/login", {
          headers: { "X-Shelves-Request": "1" },
          data: {
            email: "admin@example.test",
            password: "test-password-long",
          },
        })
      ).status(),
      200,
    );

    await page.goto(base + "/#settings");
    const panel = page.getByRole("region", {
      name: "Community controls",
      exact: true,
    });
    await panel.waitFor();
    assert.equal(
      await panel.getByRole("link", { name: /Community reports/ }).count(),
      1,
    );
    assert.equal(await page.locator(".profile-management").count(), 1);
    assert.equal(
      await panel.getByRole("link", { name: /Account settings/ }).count(),
      0,
    );
    assert.equal(await page.locator(".profile-image-editor").count(), 0);
    await page
      .getByRole("heading", { name: "Keep your reading life secure." })
      .waitFor();
    assert.equal(await page.locator(".profile-edit[open]").count(), 0);
    const image = await require("sharp")({
      create: { width: 800, height: 500, channels: 3, background: "#8d9f87" },
    })
      .png()
      .toBuffer();
    await page.goto(base + "/#profile");
    await page.getByLabel("Upload new profile picture").setInputFiles({
      name: "portrait.png",
      mimeType: "image/png",
      buffer: image,
    });
    await page.locator(".profile-portrait img").waitFor();
    await page.getByLabel("Upload new banner").setInputFiles({
      name: "banner.png",
      mimeType: "image/png",
      buffer: image,
    });
    await page.locator(".profile-banner img").waitFor();
    await page.reload();
    await page.locator(".profile-banner img").waitFor();
    mkdirSync("test-results", { recursive: true });
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await auditLayout(page, "profile media " + width);
      await page.screenshot({
        path: "test-results/profile-media-" + width + ".png",
      });
    }
    await page.getByLabel("Upload new profile picture").setInputFiles({
      name: "bad.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("invalid"),
    });
    await page.locator(".profile-identity").getByRole("alert").waitFor();
    assert.equal(await page.locator(".profile-portrait img").count(), 1);
    await page.goto(base + "/#settings");
    await panel
      .getByRole("link", { name: /Muted and blocked readers/ })
      .click();
    assert(page.url().endsWith("#safety"));
    await page.goto(base + "/#settings");
    await panel.getByRole("link", { name: /Community reports/ }).click();
    assert(page.url().endsWith("#moderation"));
    await page.goto(base + "/#settings");
    assert.equal(
      await panel.getByRole("link", { name: /Account settings/ }).count(),
      0,
    );
    const other = await browser.newContext();
    assert.equal(
      (
        await other.request.post(base + "/api/auth/register", {
          headers: { "X-Shelves-Request": "1" },
          data: {
            username: "ordinary_reader",
            displayName: "Ordinary Reader",
            email: "ordinary@example.test",
            password: "test-password-long",
          },
        })
      ).status(),
      201,
    );
    const otherPage = await other.newPage();
    await otherPage.goto(base + "/#settings");
    await otherPage
      .getByRole("heading", { name: "Community controls", exact: true })
      .waitFor();
    assert.equal(
      await otherPage
        .locator(".profile-management")
        .getByRole("link", { name: /Community reports/ })
        .count(),
      0,
    );
    await page.goto(base + "/#home");
    await page.locator(".profile-management").waitFor({ state: "hidden" });
    assert.equal(await page.locator(".profile-management").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        passed: true,
        checks: [
          "community controls without a self-link",
          "admin report visibility",
          "profile-only photo and banner uploads",
          "reload persistence",
          "invalid upload retains photo",
          "desktop/mobile layout",
          "profile-only controls",
        ],
        runtimeErrors: errors,
      }),
    );
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
