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
async function monthlyContrast(page, selector = ".monthly-rail") {
  for (const theme of ["dark", "light"]) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      theme,
    );
    const failures = await page.locator(selector).evaluate((root) => {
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
                : `${genre} book with a remarkably long title for checking responsive editorial layouts ${i}`,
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
        json:
          mode === "empty"
            ? { month, items: [] }
            : route.request().url().includes("view=preview")
              ? {
                  ...fixture,
                  items: fixture.items.map((item) => ({
                    ...item,
                    introduction: "",
                    article: [],
                    sources: [],
                    bookCount: item.books.length,
                    books: item.books.slice(0, 3),
                  })),
                }
              : fixture,
      });
    });
    await page.goto(base + "/#home");
    let section = page.locator(".monthly-rail");
    await section.getByText("SHELVES / MONTHLY").waitFor();
    await section.locator(".monthly-rail-genre").first().waitFor();
    assert.equal(await section.locator(".monthly-rail-genre").count(), 6);
    assert(
      await section.evaluate(
        (e) =>
          e.parentElement.classList.contains("right-rail") &&
          e.previousElementSibling.classList.contains("people-card"),
      ),
    );
    assert.equal(await page.locator(".feed-column > .monthly-edit").count(), 0);
    const preview = section.locator(
      ".monthly-preview-track[aria-hidden=false] .monthly-rail-feature",
    );
    const genreLink = (genre) =>
      section.locator(`a.monthly-rail-genre[data-genre="${genre}"]`);
    async function expectPreview(genre) {
      await page.waitForFunction((genre) => {
        const previews = document.querySelectorAll(
          ".monthly-preview-track[aria-hidden=false] .monthly-rail-feature",
        );
        return previews.length === 1 && previews[0].dataset.genre === genre;
      }, genre);
      assert.equal(
        await preview.locator(".paper-cover, .real-cover").count(),
        3,
      );
      assert.equal(
        await genreLink(genre)
          .locator(
            ".monthly-preview-track[aria-hidden=false] .monthly-rail-feature",
          )
          .count(),
        1,
      );
    }
    await expectPreview("fantasy");
    assert.match(
      await preview.evaluate(
        (el) =>
          getComputedStyle(el.closest(".monthly-preview-track"))
            .transitionProperty,
      ),
      /grid-template-rows/,
    );
    for (const genre of [
      "romance",
      "mystery",
      "fantasy",
      "mystery",
      "romance",
    ]) {
      await genreLink(genre).hover({ position: { x: 16, y: 24 } });
      await expectPreview(genre);
      await page.waitForTimeout(350);
      await expectPreview(genre); // Collapsing the previous row must not trigger hover churn.
      assert.match(
        await preview.locator(".paper-cover").nth(1).innerText(),
        new RegExp(genre, "i"),
      );
    }
    await page.mouse.move(0, 0);
    await expectPreview("fantasy");
    await genreLink("romance").focus();
    await expectPreview("romance");
    await page.keyboard.press("Tab");
    await expectPreview("mystery");
    assert.equal(
      await genreLink("mystery").evaluate(
        (el) => el === document.activeElement,
      ),
      true,
    );
    await section.locator("#monthly-rail-title").focus();
    await expectPreview("fantasy");
    await genreLink("romance").hover({ position: { x: 16, y: 24 } });
    await expectPreview("romance");
    await section.screenshot({
      path: "test-results/monthly-hover-romance.png",
    });
    await page.mouse.move(0, 0);
    await expectPreview("fantasy");
    await monthlyContrast(page);
    mkdirSync("test-results", { recursive: true });
    for (const width of [
      1440, 1280, 1279, 1240, 1201, 1200, 1024, 768, 390, 320,
    ]) {
      await page.setViewportSize({ width, height: 950 });
      await section.scrollIntoViewIfNeeded();
      await auditLayout(page, `Monthly previews at ${width}`);
      assert(await section.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
      const positions = await page.locator(".right-rail").evaluate((rail) => {
        const people = rail
          .querySelector(".people-card")
          .getBoundingClientRect();
        const reading = rail
          .querySelector(".monthly-rail")
          .getBoundingClientRect();
        return {
          people: {
            left: people.left,
            right: people.right,
            bottom: people.bottom,
          },
          reading: {
            left: reading.left,
            right: reading.right,
            top: reading.top,
            width: reading.width,
          },
        };
      });
      assert(
        positions.reading.top >= positions.people.bottom,
        `Reading Edit must follow Readers at ${width}px`,
      );
      assert(
        Math.abs(positions.reading.left - positions.people.left) <= 1,
        `Sidebar panels align at ${width}px`,
      );
      assert(
        Math.abs(positions.reading.right - positions.people.right) <= 1,
        `Sidebar panels share the full width at ${width}px`,
      );
      assert(
        positions.reading.width >= 240,
        `Reading Edit stays readable at ${width}px`,
      );
      await genreLink("romance").hover({ position: { x: 16, y: 24 } });
      await expectPreview("romance");
      await page.waitForTimeout(200);
      await expectPreview("romance");
      await page.mouse.move(0, 0);
      await expectPreview("fantasy");
      if (width === 1240 || width === 390) {
        for (const theme of ["dark", "light"]) {
          await page.evaluate(
            (theme) => (document.documentElement.dataset.theme = theme),
            theme,
          );
          await page.locator(".right-rail").screenshot({
            path: `test-results/monthly-sidebar-${width}-${theme}.png`,
          });
        }
      }
      if (width === 390)
        await section.screenshot({
          path: "test-results/monthly-preview-mobile.png",
        });
      if (width === 1440)
        await page
          .locator(".right-rail")
          .screenshot({ path: "test-results/monthly-sidebar-desktop.png" });
    }
    const touchContext = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    });
    await touchContext.addInitScript(() =>
      localStorage.setItem("shelvesCookieChoice", "essential"),
    );
    const touchPage = await touchContext.newPage();
    await touchPage.route("**/api/monthly-editions*", (route) =>
      route.fulfill({ json: fixture }),
    );
    await touchPage.goto(base + "/#home");
    await touchPage.locator('.monthly-rail-genre[data-genre="romance"]').tap();
    await touchPage
      .locator(".monthly-article .monthly-edit-books > li")
      .first()
      .waitFor();
    assert.equal(
      await touchPage
        .locator(".monthly-article .monthly-edit-books > li")
        .count(),
      30,
      "A single touch opens the selected list",
    );
    await touchContext.close();
    await page.setViewportSize({ width: 1280, height: 950 });
    const open = section.getByRole("link", {
      name: "Read Fantasy: Fantasy: stories finding their readers",
      exact: true,
    });
    await open.focus();
    await page.keyboard.press("Enter");
    section = page.locator(".monthly-article");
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
      assert(
        await section
          .locator(".book-tile")
          .first()
          .evaluate(
            (tile) =>
              Math.abs(
                tile.querySelector("h3").getBoundingClientRect().left -
                  tile.querySelector(":scope > p").getBoundingClientRect().left,
              ) < 1,
          ),
        "Book author aligns with its title",
      );
      assert(await section.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    }
    await page.setViewportSize({ width: 1280, height: 950 });
    await section.screenshot({
      path: "test-results/monthly-article-desktop.png",
    });
    await page.locator("#monthly-edit-title").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: "test-results/monthly-article-viewport.png",
    });
    await section.getByText("Sources & research notes").click();
    await section
      .getByRole("link", { name: "A dated bookseller chart from the fixture" })
      .waitFor();
    await monthlyContrast(page, ".monthly-article");
    await section
      .getByRole("link", { name: `Open ${seed.title}`, exact: true })
      .click();
    await page.waitForURL(`**/#book/${seed.id}`);
    await page.goto(base + "/#home");
    section = page.locator(".monthly-rail");
    await section.getByRole("link", { name: /Read Romance/ }).click();
    section = page.locator(".monthly-article");
    await section.locator(".monthly-edit-books > li").first().waitFor();
    assert.equal(await section.locator(".monthly-edit-books > li").count(), 30);
    await section.getByRole("link", { name: "All genre editions" }).click();
    section = page.locator(".monthly-rail");
    await page.waitForFunction(
      () => document.activeElement?.id === "monthly-rail-title",
    );
    await page.goto(base + "/#home?edition=mystery&month=2020-02");
    section = page.locator(".monthly-article");
    await page.waitForFunction(
      () =>
        document
          .querySelector(".monthly-article")
          ?.getAttribute("aria-busy") === "false",
    );
    assert.equal(
      await section.locator(".monthly-edit-books > li").count(),
      0,
      "An unavailable archive month must not silently open another month's edition",
    );
    assert(
      (await section.textContent()).includes("That edition is not available"),
    );
    assert.equal(
      await page
        .locator(".monthly-rail")
        .getByRole("link", { name: /Read Fantasy/ })
        .count(),
      1,
      "An archived article must leave the current sidebar available",
    );
    await page.goto(base + "/#home");
    section = page.locator(".monthly-rail");
    mode = "empty";
    await page.reload();
    await section.getByText("First edition coming soon").first().waitFor();
    assert.equal(await section.locator("a.monthly-rail-genre").count(), 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 950 });
    await auditLayout(page, "Monthly empty state at 320px with reduced motion");
    mode = "error";
    await page.reload();
    await section.getByRole("button", { name: "Try again" }).waitFor();
    mode = "loading";
    await section.getByRole("button", { name: "Try again" }).click();
    await section.getByText("Opening this month’s editions…").waitFor();
    await section.locator(".monthly-rail-genre").first().waitFor();
    const reducedTrack = section.locator(".monthly-preview-track").first();
    assert.equal(
      await reducedTrack.evaluate(
        (el) => getComputedStyle(el).transitionDuration,
      ),
      "0s",
    );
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
