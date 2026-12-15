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
      env: { ...process.env, NODE_ENV: "test", ADMIN_MAIL_FIXTURE: "true" },
      windowsHide: true,
      stdio: "pipe",
    },
  );
  let logs = "",
    browser;
  server.stdout.on("data", (x) => (logs += x));
  server.stderr.on("data", (x) => (logs += x));
  const base = "http://127.0.0.1:3116";
  fs.mkdirSync("test-results/admin", { recursive: true });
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
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/#admin");
    await page
      .getByRole("heading", { name: "Administrator access required" })
      .waitFor();
    const response = await context.request.post(base + "/api/auth/login", {
      headers: { "X-Shelves-Request": "1" },
      data: { username: "ui_owner", password: "visual-audit-password" },
    });
    assert.equal(response.status(), 200);
    await page.reload();
    await page.getByRole("heading", { name: "Needs your attention" }).waitFor();
    await page.locator(".usage-chart").waitFor();
    const usage = await (
      await context.request.get(base + "/api/admin/usage?days=7")
    ).json();
    assert.equal(
      await page.locator(".usage-reader-total strong").textContent(),
      usage.totals.readers.toLocaleString(),
    );
    await page.getByRole("button", { name: "30 days", exact: true }).click();
    await page.locator(".usage-chart").waitFor();
    await page.locator(".usage-table summary").click();
    assert.equal(await page.locator(".usage-table tbody tr").count(), 30);
    await page.getByRole("button", { name: /^Reading updates/ }).click();
    await page
      .getByRole("heading", { name: "Reading updates per day" })
      .waitFor();
    await page.locator(".usage-table summary").click();
    let checks = 0;
    async function inspect(label) {
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const theme of ["dark", "light"]) {
          if ((await page.locator("html").getAttribute("data-theme")) !== theme)
            await page
              .locator(".theme-switch")
              .evaluate((button) => button.click());
          await page.waitForTimeout(70);
          await auditLayout(page, label + " " + width + " " + theme);
          checks++;
          if (width === 1440 || width === 390)
            await page.screenshot({
              path: `test-results/admin/${label}-${width}-${theme}.png`,
              fullPage: true,
            });
        }
      }
    }
    await inspect("overview");
    await assertSurfaceContrast(page, ".admin-workspace .view-panel");
    await page.route(
      "**/api/admin/usage?days=7",
      (r) =>
        r.fulfill({
          status: 503,
          json: { error: "Statistics fixture unavailable" },
        }),
      { times: 1 },
    );
    await page.getByRole("button", { name: "7 days", exact: true }).click();
    await page
      .getByText("Statistics fixture unavailable", { exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Retry statistics", exact: true })
      .click();
    await page.locator(".usage-chart").waitFor();
    await page.goto(base + "/#settings");
    await page.locator(".profile-editor-preview").waitFor();
    await inspect("settings");
    await assertSurfaceContrast(page, ".settings-workspace .view-panel");
    await page
      .getByLabel("Your name", { exact: true })
      .fill("A new reading name");
    assert.equal(
      await page.locator(".profile-editor-person h3").textContent(),
      "A new reading name",
    );
    await page.getByRole("button", { name: "52 books", exact: true }).click();
    assert.equal(await page.locator('input[name="goal"]').inputValue(), "52");
    assert.equal(
      await page
        .getByRole("progressbar", { name: "Annual reading goal preview" })
        .getAttribute("max"),
      "52",
    );
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await page
      .getByText("Your profile and goal are saved.", { exact: true })
      .waitFor();
    await page.goto(base + "/#admin");
    await page.getByRole("heading", { name: "Needs your attention" }).waitFor();
    assert(
      await page
        .getByRole("img", { name: "Verified Shelves administrator" })
        .isVisible(),
    );
    await page
      .getByRole("navigation", { name: "Administration", exact: true })
      .getByRole("link", { name: "Support", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Review & reply", exact: true })
      .waitFor();
    await inspect("support");
    await page
      .getByRole("button", { name: "Review & reply", exact: true })
      .click();
    await page
      .getByLabel("Reply by email")
      .fill(
        "We have fixed the cover for your saved edition. Thank you for reporting it.",
      );
    await inspect("reply");
    await page.getByLabel("Request status").selectOption("closed");
    await page.route(
      "**/api/admin/support/*/reply",
      (r) =>
        r.fulfill({
          status: 503,
          json: { error: "Temporary fixture failure" },
        }),
      { times: 1 },
    );
    await page.getByRole("button", { name: "Send reply", exact: true }).click();
    await page
      .getByText("Temporary fixture failure", { exact: true })
      .waitFor();
    assert.match(
      await page.getByLabel("Reply by email").inputValue(),
      /fixed the cover/,
    );
    await page.getByRole("button", { name: "Send reply", exact: true }).click();
    await page
      .getByText("Reply saved and accepted by the email provider.", {
        exact: true,
      })
      .waitFor();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await page
      .getByRole("navigation", { name: "Administration", exact: true })
      .getByRole("link", { name: "Reports", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Dismiss report", exact: true })
      .click();
    await page
      .getByLabel("Decision emailed to the reporter")
      .fill(
        "We reviewed this report and found that the post follows our community rules.",
      );
    await inspect("report-decision");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Dismiss report", exact: true })
      .click();
    await page.getByText("No open reports.", { exact: true }).waitFor();
    await page
      .getByRole("navigation", { name: "Administration", exact: true })
      .getByRole("link", { name: "Content", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Review removal", exact: true })
      .first()
      .waitFor();
    await inspect("content");
    await page
      .getByRole("button", { name: "Review removal", exact: true })
      .first()
      .click();
    await page
      .getByLabel("Explanation to the author")
      .fill("This post was removed for repeated unwanted advertising.");
    await page
      .getByRole("button", { name: "Remove and email author", exact: true })
      .click();
    await page
      .getByText("Content removed. Decision accepted by the email provider.", {
        exact: true,
      })
      .waitFor();
    await page
      .getByRole("navigation", { name: "Administration", exact: true })
      .getByRole("link", { name: "Accounts", exact: true })
      .click();
    await page.getByLabel("Find a username").fill("ui_reader");
    await page
      .getByRole("button", { name: "Review account", exact: true })
      .click();
    await page
      .getByLabel("Reason emailed to the reader")
      .fill("Repeated community spam despite previous review.");
    await inspect("account");
    await page
      .getByRole("button", { name: "Ban account", exact: true })
      .click();
    await page.getByText("@ui_reader · Banned", { exact: true }).waitFor();
    await page
      .getByRole("button", { name: "Review account", exact: true })
      .click();
    await page
      .getByLabel("Reason emailed to the reader")
      .fill("The appeal was accepted and your access has been restored.");
    await page
      .getByRole("button", { name: "Restore account", exact: true })
      .click();
    await page.getByText("@ui_reader · Active", { exact: true }).waitFor();
    const accountReport = await context.request.post(base + "/api/reports", {
      headers: { "X-Shelves-Request": "1" },
      data: {
        kind: "reader",
        targetId: "ui-reader",
        reason: "Spam",
        details: "A fixture account report",
      },
    });
    assert.equal(accountReport.status(), 201);
    await page
      .getByRole("navigation", { name: "Administration", exact: true })
      .getByRole("link", { name: "Reports", exact: true })
      .click();
    await page
      .getByRole("link", { name: "Review account", exact: true })
      .click();
    assert.equal(
      await page.getByLabel("Find a username").inputValue(),
      "ui_reader",
    );
    await page
      .getByRole("navigation", { name: "Administration", exact: true })
      .getByRole("link", { name: "Reports", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Resolve report", exact: true })
      .click();
    await page
      .getByLabel("Decision emailed to the reporter")
      .fill("We completed the account review and took the appropriate action.");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Resolve report", exact: true })
      .click();
    await page.getByText("No open reports.", { exact: true }).waitFor();

    await page
      .getByRole("navigation", { name: "Administration", exact: true })
      .getByRole("link", { name: "Decision history", exact: true })
      .click();
    await page.locator(".admin-history-entry").first().waitFor();
    assert.equal(await page.locator(".admin-history-entry").count(), 6);
    await inspect("history");
    await page.reload();
    await page.locator(".admin-history-entry").first().waitFor();
    assert.equal(await page.locator(".admin-history-entry").count(), 6);
    // Keyboard reaches the administration tabs and leaves a visible focus target.
    await page
      .getByRole("navigation", { name: "Administration", exact: true })
      .getByRole("link", { name: "Overview", exact: true })
      .focus();
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(() => document.activeElement.textContent),
      "Reports",
    );
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        checks,
        flow: "permission guard, dashboard, support reply, report decision, content removal, ban, restore, durable history, keyboard",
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
