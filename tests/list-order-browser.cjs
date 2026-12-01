const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    "C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const { spawn } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const assert = require("node:assert/strict");
const { auditLayout } = require("./layout.cjs");
(async () => {
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "tests/safety-server.ts"],
    {
      windowsHide: true,
      stdio: "pipe",
      env: { ...process.env, LISTS_FIXTURE: "1" },
    },
  );
  const base = "http://127.0.0.1:3102";
  let output = "",
    browser;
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
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      hasTouch: true,
    });
    await context.addInitScript(() =>
      localStorage.setItem("shelvesCookieChoice", "essential"),
    );
    const headers = { "X-Shelves-Request": "1" };
    assert.equal(
      (
        await context.request.post(base + "/api/auth/login", {
          headers,
          data: { username: "test_admin", password: "test-password-long" },
        })
      ).status(),
      200,
    );
    async function create(title, bookIds) {
      const r = await context.request.post(base + "/api/lists", {
        headers,
        data: { title, description: "", visibility: "private", bookIds },
      });
      assert.equal(r.status(), 201);
      return (await r.json()).id;
    }
    const single = await create("One good book", ["seed-piranesi"]);
    const list = await create("Books for the weekend", [
      "seed-piranesi",
      "seed-garden",
      "seed-overstory",
    ]);
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    mkdirSync("test-results", { recursive: true });
    for (const theme of ["dark", "light"]) {
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 950 });
        await page.goto(base + "/#list/" + single);
        await page
          .getByRole("heading", { name: "One good book", exact: true })
          .waitFor();
        await page.evaluate(
          (theme) => (document.documentElement.dataset.theme = theme),
          theme,
        );
        await auditLayout(page, `Single book collection ${theme} at ${width}`);
        assert.equal(
          await page.locator(".list-detail .view-intro").count(),
          0,
          "Empty descriptions must not reserve a blank row",
        );
        const sizes = await page
          .locator(".list-detail-books > li")
          .evaluate((row) => {
            const box = row.getBoundingClientRect(),
              cover = row
                .querySelector(".real-cover,.paper-cover")
                .getBoundingClientRect();
            return {
              height: box.height,
              padLeft: cover.left - box.left,
              padTop: cover.top - box.top,
            };
          });
        assert(
          sizes.height < 210,
          `Single card must be compact, got ${sizes.height}px`,
        );
        assert(
          sizes.padLeft >= 14 && sizes.padTop >= 14,
          "The cover must have inner spacing",
        );
        if (width === 1440)
          await page
            .locator(".list-detail")
            .screenshot({ path: `test-results/list-spacing-${theme}.png` });
      }
    }
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(base + "/#list/" + list);
    await page.getByRole("button", { name: "Edit list", exact: true }).click();
    const dialog = page.getByRole("dialog", {
      name: "Edit book list",
      exact: true,
    });
    const order = () =>
      dialog.locator(".sortable-book-copy strong").allTextContents();
    const initial = await order();
    assert.deepEqual(initial, [
      "Piranesi",
      "The Secret Garden",
      "The Overstory",
    ]);
    const first = dialog.getByRole("button", {
      name: "Reorder Piranesi",
      exact: true,
    });
    await first.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    assert.deepEqual(await order(), [
      "The Secret Garden",
      "The Overstory",
      "Piranesi",
    ]);
    await page.keyboard.press("Escape");
    assert.deepEqual(await order(), initial);
    assert(
      await dialog.isVisible(),
      "Escape cancels the reorder, not the editor",
    );
    await first.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    assert.deepEqual(await order(), [
      "The Secret Garden",
      "The Overstory",
      "Piranesi",
    ]);
    const last = dialog.getByRole("button", {
      name: "Reorder Piranesi",
      exact: true,
    });
    await last.scrollIntoViewIfNeeded();
    const from = await last.boundingBox(),
      to = await dialog.locator('[data-book-id="seed-garden"]').boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 10 });
    await page.waitForTimeout(100);
    assert.equal(await dialog.locator(".sortable-book.is-picked").count(), 1);
    await page.mouse.up();
    assert.deepEqual(
      await order(),
      initial,
      "Dragging restores Piranesi to the first slot",
    );
    await page.setViewportSize({ width: 390, height: 950 });
    const handle = dialog.getByRole("button", {
      name: "Reorder Piranesi",
      exact: true,
    });
    await handle.scrollIntoViewIfNeeded();
    const start = await handle.boundingBox(),
      end = await dialog
        .locator('[data-book-id="seed-overstory"]')
        .boundingBox();
    const client = await context.newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: start.x + start.width / 2, y: start.y + start.height / 2 },
      ],
    });
    for (let i = 1; i <= 8; i++) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          {
            x: start.x + start.width / 2,
            y:
              start.y +
              start.height / 2 +
              ((end.y + end.height / 2 - start.y - start.height / 2) * i) / 8,
          },
        ],
      });
    }
    await page.waitForTimeout(100);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    assert.deepEqual(
      await order(),
      ["The Secret Garden", "The Overstory", "Piranesi"],
      "Touch dragging reorders the books",
    );
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 950 });
      await auditLayout(page, `Compact drag editor at ${width}`);
      assert(
        await dialog
          .locator(".sortable-books")
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      );
    }
    await dialog
      .locator(".sortable-books")
      .screenshot({ path: "test-results/list-order-mobile.png" });
    await page.route(
      "**/api/lists/" + list,
      (route) =>
        route.request().method() === "PUT"
          ? route.fulfill({
              status: 503,
              json: { error: "Please retry saving this collection." },
            })
          : route.continue(),
      { times: 1 },
    );
    await dialog
      .getByRole("button", { name: "Save list", exact: true })
      .click();
    await dialog.getByText("Please retry saving this collection.").waitFor();
    assert.deepEqual(await order(), [
      "The Secret Garden",
      "The Overstory",
      "Piranesi",
    ]);
    await dialog
      .getByRole("button", { name: "Save list", exact: true })
      .click();
    await dialog.waitFor({ state: "hidden" });
    await page.reload();
    await page
      .getByRole("heading", { name: "Books for the weekend", exact: true })
      .waitFor();
    const saved = await (
      await context.request.get(base + "/api/lists/" + list)
    ).json();
    assert.deepEqual(
      saved.books.map((b) => b.id),
      ["seed-garden", "seed-overstory", "seed-piranesi"],
    );
    await page.getByRole("button", { name: "Edit list", exact: true }).click();
    await dialog
      .getByRole("button", { name: "Remove The Overstory", exact: true })
      .click();
    assert.deepEqual(await order(), ["The Secret Garden", "Piranesi"]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(
      await dialog
        .locator(".sortable-book")
        .first()
        .evaluate((e) => getComputedStyle(e).transitionDuration),
      "0s",
    );
    await dialog
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Discard changes", exact: true })
      .click();
    const longList = await create(
      "A longer collection",
      Array.from({ length: 15 }, (_, i) => `picker-${i}`),
    );
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto(base + "/#list/" + longList);
    await page.getByRole("button", { name: "Edit list", exact: true }).click();
    const longOrder = await order();
    const grab = dialog.getByRole("button", {
      name: "Reorder Catalogue story 000",
      exact: true,
    });
    await grab.scrollIntoViewIfNeeded();
    const grabBox = await grab.boundingBox(),
      modalBox = await dialog.boundingBox();
    const scrollBefore = await dialog.evaluate((e) => e.scrollTop);
    await page.mouse.move(
      grabBox.x + grabBox.width / 2,
      grabBox.y + grabBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      grabBox.x + grabBox.width / 2,
      Math.min(680, modalBox.y + modalBox.height - 16),
      { steps: 8 },
    );
    await page.waitForFunction(
      (before) =>
        document.querySelector("dialog[open]")?.scrollTop > before + 40,
      scrollBefore,
    );
    await page.keyboard.press("Escape");
    await page.mouse.up();
    assert.deepEqual(
      await order(),
      longOrder,
      "Cancelling after automatic scrolling keeps all original positions",
    );
    assert(await dialog.isVisible());
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("aria-label") ===
        "Reorder Catalogue story 000",
    );
    assert.deepEqual(errors, []);
    console.log(
      "Book list checks passed: compact single-book layouts, themes, 320px, keyboard pick/move/cancel/drop, mouse and touch dragging, retained order on save failure, persistence, removal and automatic scrolling with cancellation.",
    );
  } finally {
    await browser?.close();
    if (server.exitCode === null) {
      const exited = new Promise((r) => server.once("exit", r));
      server.kill();
      await exited;
    }
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
