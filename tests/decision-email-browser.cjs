const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    "C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.BROWSER_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  try {
    const page = await browser.newPage();
    for (const motif of [
      "banned",
      "restored",
      "removed",
      "report",
      "support",
    ]) {
      await page.goto(
        pathToFileURL(resolve(`test-results/emails/${motif}.html`)).href,
      );
      for (const width of [800, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          `${motif} fits ${width}`,
        );
        assert(
          await page
            .locator("img")
            .evaluateAll((imgs) =>
              imgs.every((i) => i.complete && i.naturalWidth),
            ),
          "embedded images load",
        );
        await page.screenshot({
          path: `test-results/emails/${motif}-${width}.png`,
          fullPage: true,
        });
      }
    }
    console.log(
      "All 5 decision email designs fit desktop, 390px and 320px. Embedded artwork loads.",
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
