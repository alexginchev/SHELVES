const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    "C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const { spawn } = require("node:child_process");
const { mkdirSync, writeFileSync } = require("node:fs");
const { auditLayout } = require("./layout.cjs");
const bg = process.env.AUDIT_LANGUAGE === "bg";
const translations = require("../src/bg.json");
const copy = (text) => (bg ? translations[text] || text : text);
const outDir = bg ? "test-results/ui-audit-bg" : "test-results/ui-audit";
const base = "http://127.0.0.1:" + (bg ? 3127 : 3116);
const routes = [
  "home",
  "discover",
  "discover?audit=search",
  "shelves",
  "shelves?shelf=ui-shelf",
  "community",
  "journal",
  "profile",
  "reader/ui-reader",
  "book/seed-overstory",
  "book/ui-long-book",
  "notifications",
  "post/ui-post",
  "lists",
  "list/ui-list",
  "settings",
  "safety",
  "moderation",
  "moderation-accounts",
  "preferences",
  "author?name=Richard%20Powers",
  "author?name=Visual%20Fixture%20Author",
  "catalog",
  "readers",
  "about",
  "support",
  "support-inbox",
  "terms",
  "cookies",
  "home?edition=fantasy",
];
async function setTheme(page, theme) {
  const button = page.locator(".theme-switch");
  if (
    (await button.getAttribute("aria-label")) ===
    copy("Switch to " + theme + " mode")
  )
    await button.evaluate((node) => node.click());
  await page.waitForFunction(
    (t) => document.documentElement.dataset.theme === t,
    theme,
  );
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
function textContrast() {
  const pixel = document.createElement("canvas");
  pixel.width = pixel.height = 1;
  const context = pixel.getContext("2d", { willReadFrequently: true }),
    colors = new Map();
  const rgb = (color) => {
    if (!colors.has(color)) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      colors.set(color, [r, g, b, a / 255]);
    }
    return colors.get(color);
  };
  const blend = (a, b) => {
    const t = a.length > 3 ? a[3] : 1;
    return a.slice(0, 3).map((v, i) => v * t + b[i] * (1 - t));
  };
  const lum = (c) =>
    c
      .slice(0, 3)
      .map((v) => {
        v /= 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      })
      .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const failures = [];
  for (const el of document.querySelectorAll(
    ".main-content :is(h1,h2,h3,h4,p,a,span,small,label,summary,button,li,em,strong),dialog :is(h2,p,a,span,small,label,button)",
  )) {
    const r = el.getBoundingClientRect(),
      s = getComputedStyle(el);
    if (
      !r.width ||
      !r.height ||
      s.visibility === "hidden" ||
      parseFloat(s.opacity) < 0.5 ||
      el.closest(
        '.paper-cover,.featured-shelf,.cover-hidden,[aria-hidden="true"]',
      ) ||
      el.disabled ||
      !Array.from(el.childNodes).some(
        (n) => n.nodeType === 3 && n.textContent.trim(),
      )
    )
      continue;
    const chain = [];
    for (let p = el; p; p = p.parentElement) chain.push(p);
    let bg = [255, 255, 255];
    for (const p of chain.reverse())
      bg = blend(rgb(getComputedStyle(p).backgroundColor), bg);
    const fg = blend(rgb(s.color), bg),
      a = lum(fg),
      b = lum(bg),
      ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large =
      parseFloat(s.fontSize) >= 24 ||
      (parseFloat(s.fontSize) >= 18.66 && parseInt(s.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5) - 0.05)
      failures.push({
        element:
          el.tagName.toLowerCase() +
          "." +
          String(el.className).replaceAll(" ", "."),
        text: el.textContent.trim().slice(0, 75),
        ratio: +ratio.toFixed(2),
        color: s.color,
        bg: bg.map(Math.round),
      });
  }
  return [
    ...new Map(
      failures.map((f) => [f.element + "|" + f.color + "|" + f.bg, f]),
    ).values(),
  ];
}
(async () => {
  mkdirSync(outDir, { recursive: true });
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
    output = "";
  server.stdout.on("data", (x) => (output += x));
  server.stderr.on("data", (x) => (output += x));
  const checks = [],
    errors = [];
  try {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base + "/api/ready")).ok) break;
      } catch {}
      if (i === 99) throw Error(output);
      await new Promise((r) => setTimeout(r, 100));
    }
    browser = await chromium.launch({
      headless: true,
      executablePath:
        process.env.BROWSER_PATH ||
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
    });
    const context = await browser.newContext({
      locale: bg ? "bg-BG" : "en-US",
      reducedMotion: "reduce",
    });
    await context.addInitScript(() => {
      localStorage.setItem("shelvesCookieChoice", "essential");
    });
    const login = await context.request.post(base + "/api/auth/login", {
      headers: { "X-Shelves-Request": "1" },
      data: { username: "ui_owner", password: "visual-audit-password" },
    });
    if (!login.ok()) throw Error(await login.text());
    const snapshot = await (
      await context.request.get(base + "/api/snapshot")
    ).json();
    await context.route(
      (url) => url.pathname === "/api/books/discover",
      (r) =>
        r.fulfill({
          json: {
            items: snapshot.books.slice(0, 8),
            source: "Fixture",
            warning: null,
            hasMore: false,
          },
        }),
    );
    await context.route("**/api/books/search?*", (r) =>
      r.fulfill({
        json: {
          items: snapshot.books.slice(0, 8),
          source: "Google Books",
          warning: null,
          hasMore: false,
        },
      }),
    );
    await context.route("**/api/authors/profile?*", (r) =>
      r.fulfill({
        json: {
          profile: {
            name: "Richard Powers",
            bio: "A fixture biography for an author with several editions in the catalogue.",
            birthDate: null,
            topWork: "The Overstory",
            workCount: 31,
            photoUrl: null,
            sourceUrl: "https://example.test/author",
          },
        },
      }),
    );
    routes.push("book/" + snapshot.books[0].id);
    await context.route(
      (url) => url.pathname === "/api/snapshot",
      async (route) => {
        const response = await route.fetch();
        const payload = await response.json();
        if (payload.recommendations.length < 4)
          payload.recommendations = payload.books.slice(0, 4).map((book) => ({
            ...book,
            reason: "A visual fixture recommendation.",
          }));
        await route.fulfill({ response, json: payload });
      },
    );
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    if (bg) {
      const assert = require("node:assert/strict");
      await page.goto(base + "/#home");
      const choose = page.locator(".compact-language select");
      await choose.waitFor();
      assert.equal(await choose.inputValue(), "bg");
      await page.evaluate(() => localStorage.setItem("bookLanguage", "en"));
      await choose.selectOption("en");
      await page.locator("html[lang=en]").waitFor({ state: "attached" });
      await page.reload();
      await page.getByRole("heading", { name: "The reading shelf" }).waitFor();
      await choose.selectOption("bg");
      await page.getByRole("heading", { name: "Книжен рафт" }).waitFor();
      assert.equal(
        await page.evaluate(() => localStorage.getItem("bookLanguage")),
        "en",
      );
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.evaluate(() => {
        window.likeAnimations = [];
        document.addEventListener("animationstart", (e) => {
          if (e.animationName.startsWith("heart-"))
            window.likeAnimations.push(e.animationName);
        });
      });
      const heart = page.locator(".post-card .like-btn").first();
      for (const name of ["heart-pop", "heart-release"]) {
        await heart.click();
        await page.waitForFunction(
          (n) => window.likeAnimations.includes(n),
          name,
          { timeout: 5000 },
        );
        await page.waitForFunction(
          () => !document.querySelector(".like-btn[data-pulse]"),
        );
      }
      await page.emulateMedia({ reducedMotion: "reduce" });
      const count = await page.evaluate(() => window.likeAnimations.length);
      for (const pressed of ["true", "false"]) {
        await heart.click();
        await page.waitForFunction(
          (v) =>
            document
              .querySelector(".post-card .like-btn")
              ?.getAttribute("aria-pressed") === v,
          pressed,
          { timeout: 5000 },
        );
      }
      assert.equal(
        await page.evaluate(() => window.likeAnimations.length),
        count,
      );
      console.log(
        "Language switch, persistence, independent book language, like, unlike and reduced motion passed",
      );
    }
    for (const route of routes) {
      await page.goto(base + "/#" + route);
      await page.locator(".main-content").waitFor();
      if (bg && route === "home")
        await page.waitForFunction(
          () => !document.querySelector(".toast.show"),
        );
      if (route.includes("audit=search")) {
        await page.getByLabel(copy("Book title or author")).fill("Stories");
        await page.locator(".book-grid .book-tile").first().waitFor();
      }
      await page.waitForTimeout(140);
      await page.evaluate(() => document.fonts.ready);

      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
        for (const theme of ["dark", "light"]) {
          await setTheme(page, theme);
          await page.evaluate(
            () =>
              new Promise((r) =>
                requestAnimationFrame(() => requestAnimationFrame(r)),
              ),
          );
          const item = { route, width, theme, layout: [], contrast: [] };
          try {
            await auditLayout(page, route);
          } catch (e) {
            item.layout = e.actual || [e.message];
          }
          item.contrast = await page.evaluate(textContrast);
          checks.push(item);
          if (route === "notifications") {
            await page.locator(".notification-bell").click();
            const preview = page.locator("#notification-preview");
            await preview.locator(".notification-item").first().waitFor();
            await auditLayout(page, "notification preview " + width);
            checks.push({
              route: "bell",
              width,
              theme,
              layout: [],
              contrast: await page.evaluate(textContrast),
            });
            await preview.screenshot({
              path: outDir + "/bell-" + width + "-" + theme + ".png",
            });
            await page.mouse.click(2, 2);
            await preview.waitFor({ state: "hidden" });
          }
          if (width === 1440 || width === 390)
            await page.screenshot({
              path: `${outDir}/${route.replace(/[^a-z0-9]/gi, "-")}-${width}-${theme}.png`,
              fullPage: true,
              animations: "disabled",
            });
        }
      }
      writeFileSync(
        outDir + "/partial-report.json",
        JSON.stringify(
          {
            checks: checks.length,
            errors,
            failures: checks.filter(
              (c) => c.layout.length || c.contrast.length,
            ),
          },
          null,
          2,
        ),
      );
      console.log("Checked " + route);
    }
    // Stateful dialogs are checked without committing any edits.
    async function checkDialog(label) {
      await page.getByRole("dialog").waitFor();
      for (const width of [1440, 390, 320])
        for (const theme of ["dark", "light"]) {
          await page.setViewportSize({
            width,
            height: width === 320 ? 640 : 844,
          });
          await setTheme(page, theme);
          const item = { route: label, width, theme, layout: [], contrast: [] };
          try {
            await auditLayout(page, label);
          } catch (e) {
            item.layout = e.actual || [e.message];
          }
          item.contrast = await page.evaluate(textContrast);
          checks.push(item);
          if (width === 390)
            await page.getByRole("dialog").screenshot({
              path: outDir + "/" + label + "-390-" + theme + ".png",
              animations: "disabled",
            });
        }
      await page.keyboard.press("Escape");
    }
    for (const [label, route, button] of [
      ["dialog-reading", "book/seed-overstory", "Update reading"],
      ["dialog-post", "home", "Create post"],
      ["dialog-shelf", "shelves", "New shelf"],
      ["dialog-list", "list/ui-list", "Edit list"],
      ["dialog-delete", "settings", "Delete account"],
    ]) {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(base + "/?dialog=" + label + "#" + route);
      await page.waitForTimeout(120);
      await page
        .getByRole("button", {
          name: new RegExp("^" + copy(button) + "(?: ↗)?$"),
        })
        .click();
      await checkDialog(label);
    }
    // Empty/guest pages and authentication surfaces use a fresh, unsigned context.
    await context.clearCookies();
    for (const route of [
      "home",
      "profile",
      "shelves",
      "settings",
      "notifications",
    ]) {
      await page.goto(
        base + "/?guest=" + encodeURIComponent(route) + "#" + route,
      );
      await page.waitForTimeout(120);
      for (const width of [1440, 390, 320])
        for (const theme of ["dark", "light"]) {
          await page.setViewportSize({ width, height: 844 });
          await setTheme(page, theme);
          const item = {
            route: "guest-" + route,
            width,
            theme,
            layout: [],
            contrast: [],
          };
          try {
            await auditLayout(page, route);
          } catch (e) {
            item.layout = e.actual || [e.message];
          }
          item.contrast = await page.evaluate(textContrast);
          checks.push(item);
        }
    }
    for (const mode of ["login", "signup", "forgot", "reset", "verify"]) {
      await page.setViewportSize({ width: 1440, height: 1000 });
      const token = "a".repeat(64);
      await page.goto(
        base +
          "/?auth=" +
          mode +
          "#" +
          (["reset", "verify"].includes(mode)
            ? "auth/" + mode + "?token=" + token
            : "home"),
      );
      if (!["reset", "verify"].includes(mode)) {
        await page.locator(".sign-in-button").click();
        if (mode === "signup")
          await page
            .getByRole("button", { name: copy("New here? Create an account") })
            .click();
        if (mode === "forgot")
          await page
            .getByRole("button", { name: copy("Forgot your password?") })
            .click();
      }
      await checkDialog("dialog-" + mode);
    }
    const report = {
      checks: checks.length,
      errors,
      failures: checks.filter((c) => c.layout.length || c.contrast.length),
      routes,
    };
    writeFileSync(outDir + "/report.json", JSON.stringify(report, null, 2));
    console.log(
      JSON.stringify({
        checks: report.checks,
        runtimeErrors: errors,
        layoutFailures: checks.filter((c) => c.layout.length).length,
        contrastFailures: checks.filter((c) => c.contrast.length).length,
      }),
    );
    if (
      process.env.UI_AUDIT_REPORT_ONLY !== "1" &&
      (report.failures.length || errors.length)
    )
      process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
