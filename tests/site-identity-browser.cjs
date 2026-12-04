const {
  chromium,
} = require("C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const { auditLayout } = require("./layout.cjs");
(async () => {
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "tests/safety-server.ts"],
    { windowsHide: true, stdio: "pipe" },
  );
  let browser,
    output = "";
  server.stdout.on("data", (x) => (output += x));
  server.stderr.on("data", (x) => (output += x));
  const base = "http://127.0.0.1:3102";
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
    const page = await browser.newPage(),
      errors = [];
    await page.addInitScript(() =>
      localStorage.setItem("shelvesCookieChoice", "essential"),
    );
    page.on("pageerror", (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(base + "/#home");
    const shelf = page.frameLocator(".featured-shelf iframe");
    await shelf.locator(".books__image img[src]").first().waitFor();
    assert.equal(await page.locator(".sidebar-note,.rail-footer").count(), 0);
    // The monthly edition has its own editorial footer; the old rail-wide
    // site footer must remain absent.
    assert.equal(await page.locator(".right-rail > footer").count(), 0);
    for (const width of [1477, 390, 320]) {
      await page.setViewportSize({
        width,
        height: width === 1477 ? 1244 : 900,
      });
      await page.locator(".site-footer").scrollIntoViewIfNeeded();
      await shelf.locator(".books__image img[src]").first().waitFor();
      await page.waitForFunction(() =>
        [
          ...(document
            .querySelector(".featured-shelf iframe")
            ?.contentDocument?.querySelectorAll(".books__image img[src]") ||
            []),
        ].every((img) => img.complete && img.naturalWidth > 100),
      );
      await auditLayout(page, "home identity " + width);
      await page.screenshot({
        path: `test-results/site-home-${width}.png`,
        fullPage: true,
      });
      await page.goto(base + "/#discover");
      await page.locator(".discover-page .book-tile").first().waitFor();
      assert.equal(await page.locator(".right-rail").isVisible(), false);
      await auditLayout(page, "discover collection " + width);
      await page.screenshot({
        path: `test-results/site-discover-${width}.png`,
        fullPage: true,
      });
      await page.goto(base + "/#home");
      await shelf.locator(".books__image img[src]").first().waitFor();
      for (const label of ["Terms of use", "Cookies"]) {
        await page
          .locator(".site-footer")
          .getByRole("link", { name: label, exact: true })
          .click();
        await page.locator(".site-information").waitFor();
        await auditLayout(page, label + " " + width);
        await page.reload();
        await page.locator(".site-information").waitFor();
        await page
          .getByRole("link", { name: "Back to Home", exact: true })
          .click();
        await shelf.locator(".books__image img[src]").first().waitFor();
      }
    }
    await page.setViewportSize({ width: 1477, height: 1244 });
    await page.locator(".brand").focus();
    await page.keyboard.press("Enter");
    assert(page.url().endsWith("#home"));
    await page.route("**/*", (route) =>
      route.request().resourceType() === "image"
        ? route.abort()
        : route.continue(),
    );
    await page.reload();
    await shelf
      .locator(".books__image img:not([src])")
      .first()
      .waitFor({ state: "attached" });
    assert(await shelf.locator(".shelf-jacket-fallback").first().isVisible());
    assert.deepEqual(errors, []);
    console.log(
      "Site identity passed: real covers, image-failure fallback, footer links/reload, keyboard logo and desktop/mobile layouts.",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
