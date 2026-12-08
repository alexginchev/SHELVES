const {
  chromium,
} = require("C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const { spawn } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const assert = require("node:assert/strict");
(async () => {
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "tests/auth-security-server.ts"],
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
  const base = "http://127.0.0.1:3103";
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
      executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    await context.route(
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
      (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body: require("./turnstile-fixture.cjs"),
        }),
    );
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base);
    await page
      .getByRole("button", { name: "English by default", exact: true })
      .click();
    await page.locator(".sign-in-button").click();
    await page
      .getByRole("button", { name: "New here? Create an account" })
      .click();
    await page.getByLabel("Your name", { exact: true }).fill("Security Reader");
    const usernameField = page.getByLabel("Username", { exact: true });
    await usernameField.fill("sеcure_reader");
    assert.equal(
      await usernameField.evaluate((input) => input.checkValidity()),
      false,
    );
    assert.match(
      await usernameField.evaluate((input) => input.validationMessage),
      /English/,
    );
    await usernameField.fill("secure_reader");
    assert.equal(
      await usernameField.evaluate((input) => input.checkValidity()),
      true,
    );
    const emailField = page.getByLabel("Email", { exact: true });
    await emailField.fill("sеcure@example.test");
    assert.equal(
      await emailField.evaluate((input) => input.checkValidity()),
      false,
    );
    assert.match(
      await emailField.evaluate((input) => input.validationMessage),
      /English/,
    );
    await emailField.fill("secure@example.test");
    assert.equal(
      await emailField.evaluate((input) => input.checkValidity()),
      true,
    );
    await page
      .getByLabel("Password", { exact: true })
      .fill("first-password-long");
    mkdirSync("test-results", { recursive: true });
    await page.screenshot({
      path: "test-results/auth-security-desktop.png",
      fullPage: true,
    });
    await page.locator(".auth-submit").click();
    await page
      .getByRole("heading", { name: "Check your inbox.", exact: true })
      .waitFor();
    assert(
      await page
        .getByRole("dialog")
        .getByRole("img", { name: "Shelves", exact: true })
        .isVisible(),
    );
    assert(await page.getByRole("button", { name: /Resend in/ }).isDisabled());
    let mails = await (await fetch(base + "/test-only/emails")).json();
    const verifyToken = /token=([a-f0-9]{64})/.exec(mails.at(-1).text)[1];
    await page.goto(base + "/#auth/verify?token=" + verifyToken);
    await page
      .getByRole("button", { name: "Verify email", exact: true })
      .click();
    await page
      .getByText("Email verified. You can now sign in.", { exact: true })
      .waitFor();
    assert(
      !page.url().includes(verifyToken),
      "token is scrubbed from the address bar",
    );
    await page.getByRole("button", { name: "Back to sign in" }).click();
    await page
      .getByLabel("Email or username", { exact: true })
      .fill("secure_reader");
    await page
      .getByLabel("Password", { exact: true })
      .fill("first-password-long");
    await page.locator(".auth-submit").click();
    await page
      .getByRole("button", { name: "Continue reading", exact: true })
      .click();
    // Open recovery in a fresh visitor context, as a locked-out reader would.
    await context.clearCookies();
    await page.reload();
    await page.locator(".sign-in-button").click();
    await page.getByRole("button", { name: "Forgot your password?" }).click();
    await page.getByLabel("Email", { exact: true }).fill("secure@example.test");
    await page
      .getByRole("button", { name: "Send reset link", exact: true })
      .click();
    await page
      .getByText(
        "If an account uses this address, a reset link is on its way.",
        { exact: false },
      )
      .waitFor();
    mails = await (await fetch(base + "/test-only/emails")).json();
    const resetToken = /token=([a-f0-9]{64})/.exec(mails.at(-1).text)[1];
    await page.goto(base + "/#auth/reset?token=" + resetToken);
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByLabel("New password", { exact: true })
      .fill("second-password-long");
    await page
      .getByLabel("Confirm new password", { exact: true })
      .fill("different-password-long");
    await page.getByRole("button", { name: "Save new password" }).click();
    await page.getByText("Passwords do not match.", { exact: true }).waitFor();
    await page
      .getByLabel("Confirm new password", { exact: true })
      .fill("second-password-long");
    await page.screenshot({
      path: "test-results/auth-security-mobile.png",
      fullPage: true,
    });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "mobile has no horizontal overflow",
    );
    await page.getByRole("button", { name: "Save new password" }).click();
    await page
      .getByText("Password updated. Sign in with your new password.", {
        exact: true,
      })
      .waitFor();
    await page.getByRole("button", { name: "Back to sign in" }).click();
    await page
      .getByLabel("Email or username", { exact: true })
      .fill("secure@example.test");
    await page
      .getByLabel("Password", { exact: true })
      .fill("second-password-long");
    await page.locator(".auth-submit").click();
    await page
      .getByRole("button", { name: "Continue reading", exact: true })
      .click();
    assert.deepEqual(errors, []);
    console.log(
      "Account security browser flow passed: CAPTCHA, verification, login, reset, and mobile layout.",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
