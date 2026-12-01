const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    "C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const { spawn } = require("node:child_process");
const { mkdtempSync, rmSync, mkdirSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const assert = require("node:assert/strict");
const { auditLayout } = require("./layout.cjs");
async function monthlyContrast(page) {
  for (const theme of ["dark", "light"]) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      theme,
    );
    const failures = await page.locator(".monthly-edit").evaluate((root) => {
      const luminance = (color) => {
        const c = color
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number)
          .map((v) => {
            v /= 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          });
        return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
      };
      return [...root.querySelectorAll("h2,h3,p,a,span,small,summary,time")]
        .filter((el) => {
          return (
            el.getClientRects().length &&
            !el.closest(".paper-cover") &&
            [...el.childNodes].some(
              (n) => n.nodeType === 3 && n.textContent.trim(),
            )
          );
        })
        .flatMap((el) => {
          let surface = el;
          while (
            surface.parentElement &&
            getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)"
          )
            surface = surface.parentElement;
          const a = luminance(getComputedStyle(el).color),
            b = luminance(getComputedStyle(surface).backgroundColor);
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          return ratio < 4.5
            ? [`${el.className || el.tagName}: ${ratio.toFixed(2)}`]
            : [];
        });
    });
    assert.deepEqual(failures, [], `Monthly text contrast in ${theme}`);
  }
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
}
(async () => {
  const dir = mkdtempSync(join(tmpdir(), "shelves-monthly-"));
  const base = "http://127.0.0.1:3114";
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "server/start.ts"],
    {
      windowsHide: true,
      stdio: "pipe",
      env: {
        ...process.env,
        NODE_ENV: "test",
        HOST: "127.0.0.1",
        PORT: "3114",
        DATABASE_ENGINE: "sqlite",
        DATABASE_PATH: join(dir, "test.db"),
        MONTHLY_EDITIONS_ENABLED: "false",
      },
    },
  );
  let browser,
    output = "";
  server.stdout.on("data", (v) => (output += v));
  server.stderr.on("data", (v) => (output += v));
  try {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base + "/api/ready")).ok) break;
      } catch {}
      if (i === 99) throw Error(output);
      await new Promise((r) => setTimeout(r, 100));
    }
    const snapshot = await (await fetch(base + "/api/snapshot")).json();
    const seed = snapshot.books[0];
    assert(seed);
    const month = new Date().toISOString().slice(0, 7);
    const fixture = {
      month,
      items: ["fantasy", "romance", "mystery"].map((genre, n) => ({
        genre,
        month: n === 2 ? "2020-01" : month,
        title: `${["Fantasy", "Romance", "Mystery"][n]}: stories finding their readers`,
        introduction:
          "An editorial test fixture with a deliberately long introduction to check readable wrapping on narrow screens.",
        article: [
          "This browser fixture exercises the complete article and list experience. It does not claim that these books are currently trending.",
        ],
        publishedAt: Date.now(),
        sources: [
          {
            title: "A dated bookseller chart from the fixture",
            url: "https://first.example/chart",
            date: month + "-01",
          },
        ],
        books: Array.from({ length: n === 1 ? 30 : 20 }, (_, i) => ({
          book: {
            ...seed,
            id: i === 0 ? seed.id : `fixture-${i}`,
            title:
              i === 0
                ? seed.title
                : `A remarkably long book title for checking responsive editorial layouts ${i}`,
            cover: null,
          },
          reason:
            "The source discusses this book in its monthly reading coverage.",
          sourceUrl: "https://first.example/chart",
        })),
      })),
    };
    browser = await chromium.launch({
      headless: true,
      executablePath:
        process.env.BROWSER_PATH ||
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
    });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
    });
    await page.addInitScript(() =>
      localStorage.setItem("shelvesCookieChoice", "essential"),
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let mode = "ready";
    await page.route("**/api/monthly-editions*", async (route) => {
      if (mode === "error")
        return route.fulfill({
          status: 503,
          json: { error: "The monthly editions are unavailable. Try again." },
        });
      if (mode === "loading") await new Promise((r) => setTimeout(r, 800));
      return route.fulfill({
        json: mode === "empty" ? { month, items: [] } : fixture,
      });
    });
    await page.goto(base + "/#home");
    const section = page.locator(".monthly-edit");
    await section.getByText("THE SHELVES MONTHLY").waitFor();
    await section.locator(".monthly-genre").first().waitFor();
    assert.equal(await section.locator(".monthly-genre").count(), 6);
    await monthlyContrast(page);
    mkdirSync("test-results", { recursive: true });
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 950 });
      await section.scrollIntoViewIfNeeded();
      await auditLayout(page, `Monthly previews at ${width}`);
      const overlap = await section
        .locator(".monthly-genre.is-published")
        .evaluateAll((rows) =>
          rows
            .map((row) => {
              const copy = row
                .querySelector(".monthly-genre-copy")
                .getBoundingClientRect();
              const jacketLeft = Math.min(
                ...[...row.querySelectorAll(".monthly-genre-covers > *")].map(
                  (e) => e.getBoundingClientRect().left,
                ),
              );
              return { copyRight: copy.right, jacketLeft };
            })
            .filter((row) => row.copyRight > row.jacketLeft),
        );
      assert.deepEqual(
        overlap,
        [],
        `Monthly jackets must not overlap copy at ${width}`,
      );
      assert(await section.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
      if (width === 390)
        await section.screenshot({
          path: "test-results/monthly-preview-mobile.png",
        });
    }
    await page.setViewportSize({ width: 1280, height: 950 });
    const open = section.getByRole("link", { name: /Fantasy: stories/ });
    await open.focus();
    await page.keyboard.press("Enter");
    await section.locator(".monthly-edit-books > li").first().waitFor();
    assert.equal(await section.locator(".monthly-edit-books > li").count(), 20);
    assert.equal(
      await page
        .locator("#monthly-edit-title")
        .evaluate((e) => e === document.activeElement),
      true,
    );
    await page.reload();
    await section.locator(".monthly-edit-books > li").first().waitFor();
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 950 });
      await auditLayout(page, `Monthly article at ${width}`);
      assert(await section.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    }
    await page.setViewportSize({ width: 1280, height: 950 });
    await section.screenshot({
      path: "test-results/monthly-article-desktop.png",
    });
    await section.getByText("Sources & research notes").click();
    await section
      .getByRole("link", { name: "A dated bookseller chart from the fixture" })
      .waitFor();
    await monthlyContrast(page);
    await section
      .getByRole("link", { name: `Open ${seed.title}`, exact: true })
      .click();
    await page.waitForURL(`**/#book/${seed.id}`);
    await page.goto(base + "/#home");
    await section.getByRole("link", { name: /Romance: stories/ }).click();
    await section.locator(".monthly-edit-books > li").first().waitFor();
    assert.equal(await section.locator(".monthly-edit-books > li").count(), 30);
    await section.getByRole("link", { name: "← All genre editions" }).click();
    mode = "empty";
    await page.reload();
    await section.getByText("First edition coming soon").first().waitFor();
    assert.equal(await section.locator(".monthly-genre-read").count(), 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 950 });
    await auditLayout(page, "Monthly empty state at 320px with reduced motion");
    mode = "error";
    await page.reload();
    await section.getByRole("button", { name: "Try again" }).waitFor();
    mode = "loading";
    await section.getByRole("button", { name: "Try again" }).click();
    await section.getByText("Opening the monthly editions…").waitFor();
    await section.locator(".monthly-genre").first().waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Monthly browser checks passed: previews, 20/30-book articles, links, reload, keyboard, themes, narrow layout, empty/error/loading/retry and reduced motion.",
    );
  } finally {
    if (browser) await browser.close();
    if (server.exitCode === null) {
      const exited = new Promise((r) => server.once("exit", r));
      server.kill();
      await exited;
    }
    rmSync(dir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
