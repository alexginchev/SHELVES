const assert = require("node:assert/strict");
// Inspect populated screens, not just the document width: a narrow card can clip
// content while the overall page still fits. Cover typography is intentionally
// abbreviated; the full book title is always rendered beside/below it.
async function auditLayout(page, label) {
  await page.evaluate(() => document.fonts.ready);
  const findings = await page.evaluate(() => {
    const issues = [];
    const visible = (e) =>
      e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
    const name = (e) =>
      e.tagName.toLowerCase() + "." + String(e.className).replaceAll(" ", ".");
    if (document.documentElement.scrollWidth > innerWidth + 1)
      issues.push("page overflows viewport");
    const boxes =
      ".notification-preview,.preview-body,.notification-item,.view-panel,.post-card,.book-tile,.rail-card,.compose-card,.book-dialog,.library-tabs,.post-actions,.person-info,.profile-hero,.post-author,.shelf-link,.compose-placeholder,.mobile-nav,.list-summary,.list-fields,.list-picker,.list-actions";
    for (const e of document.querySelectorAll(boxes)) {
      if (!visible(e)) continue;
      if (e.scrollWidth > e.clientWidth + 2)
        issues.push(name(e) + " has horizontal clipping");
    }
    for (const card of document.querySelectorAll(
      ".book-tile,.post-card,.rail-card,.view-panel,.compose-card",
    )) {
      const r = card.getBoundingClientRect(),
        s = getComputedStyle(card);
      const left = r.left + parseFloat(s.paddingLeft),
        right = r.right - parseFloat(s.paddingRight);
      for (const el of card.querySelectorAll(
        "h2,h3,h4,p,button,input,textarea,select,.real-cover,.paper-cover",
      )) {
        if (!visible(el)) continue;
        if (el.closest(".explore-shelf-track,.library-shelf-track")) continue;
        const b = el.getBoundingClientRect();
        if (b.left < left - 2 || b.right > right + 2)
          issues.push(name(el) + " escapes card padding");
      }
    }
    for (const group of document.querySelectorAll(
      ".preview-heading,.notification-item,.book-grid,.library-tabs,.post-actions,.post-head,.compose-top,.compose-bottom,.profile-hero,.topbar,.top-actions,.mobile-nav",
    )) {
      // Native popovers occupy the top layer and float over normal-flow siblings.
      const children = [...group.children].filter(
        (e) => visible(e) && !e.matches(":popover-open"),
      );
      for (let i = 0; i < children.length; i++)
        for (let j = i + 1; j < children.length; j++) {
          const a = children[i].getBoundingClientRect(),
            b = children[j].getBoundingClientRect();
          if (
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
          )
            issues.push(name(children[i]) + " overlaps " + name(children[j]));
        }
    }
    const preview = document.querySelector(
      ".notification-preview:popover-open",
    );
    if (preview) {
      const rect = preview.getBoundingClientRect();
      const bell = document
        .querySelector(".notification-bell")
        .getBoundingClientRect();
      const footer = preview
        .querySelector(".preview-all")
        .getBoundingClientRect();
      if (
        rect.left < 0 ||
        rect.right > innerWidth ||
        rect.top < bell.bottom ||
        rect.bottom > innerHeight ||
        footer.bottom > rect.bottom + 1
      )
        issues.push("notification preview or footer outside available space");
    }
    const dialog = document.querySelector("dialog[open]");
    if (dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        r.left < 0 ||
        r.right > innerWidth + 1 ||
        r.top < 0 ||
        r.bottom > innerHeight + 1
      )
        issues.push("dialog escapes viewport");
      const close = dialog
          .querySelector(".app-dialog-close")
          .getBoundingClientRect(),
        heading = dialog.querySelector("h2");
      if (heading) {
        const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
        let text;
        while ((text = walker.nextNode())) {
          if (!text.textContent.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(text);
          if (
            [...range.getClientRects()].some(
              (rect) =>
                Math.min(close.right, rect.right) -
                  Math.max(close.left, rect.left) >
                  1 &&
                Math.min(close.bottom, rect.bottom) -
                  Math.max(close.top, rect.top) >
                  1,
            )
          ) {
            issues.push("dialog close overlaps title");
            break;
          }
        }
      }
    }
    const nav = document.querySelector(".mobile-nav");
    if (
      visible(nav) &&
      parseFloat(
        getComputedStyle(document.querySelector(".main-content")).paddingBottom,
      ) <
        nav.clientHeight + 16
    )
      issues.push("missing bottom navigation clearance");
    return [...new Set(issues)];
  });
  assert.deepEqual(findings, [], label);
}
module.exports = { auditLayout };
