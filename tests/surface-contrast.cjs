const assert = require("node:assert/strict");

function luminance(color) {
  const channels = color
    .match(/[\d.]+/g)
    ?.slice(0, 3)
    .map(Number);
  assert(channels?.length === 3, `Expected a computed RGB color, got ${color}`);
  const linear = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrast(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Check the actual rendered colors, including nested links, in both themes. */
async function assertSurfaceContrast(page, selector, minRatio = 4.5) {
  const previous = await page.evaluate(
    () => document.documentElement.dataset.theme,
  );
  try {
    for (const theme of ["dark", "light"]) {
      await page.evaluate((value) => {
        document.documentElement.dataset.theme = value;
      }, theme);
      const surfaces = await page.locator(selector).evaluateAll((elements) =>
        elements.map((element) => ({
          background: getComputedStyle(element).backgroundColor,
          foregrounds: [
            element,
            ...element.querySelectorAll("a, strong, small"),
          ].map((node) => getComputedStyle(node).color),
        })),
      );
      assert(surfaces.length, `${selector} must exist for the contrast check`);
      for (const surface of surfaces) {
        assert(
          surface.background.startsWith("rgb("),
          `${selector} must own an opaque surface in ${theme} mode`,
        );
        for (const foreground of surface.foregrounds)
          assert(
            contrast(foreground, surface.background) >= minRatio,
            `${selector} ${theme} text ${foreground} on ${surface.background} must reach ${minRatio}:1`,
          );
      }
    }
  } finally {
    await page.evaluate((value) => {
      if (value) document.documentElement.dataset.theme = value;
      else delete document.documentElement.dataset.theme;
    }, previous);
  }
}

module.exports = { assertSurfaceContrast, contrast };
