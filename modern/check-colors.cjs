const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const url =
  process.env.KOMISIO_STUDIO_URL ||
  pathToFileURL(path.join(__dirname, "Komisio.html")).href + "#bebas";

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
      acceptDownloads: true,
    });
    const errors = [];
    await page.addInitScript(() => {
      window.__pickResult = "#12ab34";
      window.EyeDropper = class {
        async open({ signal }) {
          window.__pickSignal = signal instanceof AbortSignal;
          if (window.__pickResult === "cancel") throw new DOMException("Cancelled", "AbortError");
          if (window.__pickResult === "error") throw new Error("Picker unavailable");
          return { sRGBHex: window.__pickResult };
        }
      };
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
        writeText: async (text) => { window.__copiedColor = text; },
      } });
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(10000);
    const op = (name) => page.locator(`[data-op="${name}"]`).first().click();
    const snapshot = () =>
      page.locator("#sheet").evaluate((c) => c.toDataURL());
    const saved = () =>
      page.waitForFunction(
        () => document.querySelector("#saving")?.textContent === "Tersimpan",
      );
    const at = async (x, y) => {
      const r = await page.locator("#sheet").boundingBox();
      return { x: r.x + (x / 1600) * r.width, y: r.y + (y / 1200) * r.height };
    };
    async function stroke(x, y, endX, endY) {
      const a = await at(x, y),
        b = await at(endX, endY);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 14 });
      await page.mouse.up();
    }
    await page.goto(url);
    await page.waitForSelector("#sheet");
    const blank = await snapshot();
    await op("protect");
    assert.match(
      await page.locator("#layer-hint").textContent(),
      /masih kosong/,
    );
    await stroke(200, 250, 500, 250);
    assert((await snapshot()) === blank);
    assert.match(
      await page.locator("#toast").textContent(),
      /Matikan Kunci transparansi/,
    );
    await op("undo"); // The rejected stroke must not add a useless undo step.
    assert.equal(
      await page.locator('[data-op="protect"]').getAttribute("aria-pressed"),
      "false",
    );
    await op("protect");
    await op("unlock-alpha");
    assert.equal(
      await page.locator('[data-op="protect"]').getAttribute("aria-pressed"),
      "false",
    );
    await op("tool:Square");
    await page.selectOption("#shape-style", "fill");
    await stroke(200, 200, 600, 500);
    await saved();
    const beforeColour = await page
      .locator("#sheet")
      .evaluate((c) =>
        Array.from(c.getContext("2d").getImageData(400, 350, 1, 1).data),
      );
    await op("protect");
    await op("tool:Brush");
    await page.locator("#hex").fill("#287d73");
    await page.locator("#hex").dispatchEvent("change");
    await page.locator("#size").fill("160");
    await page.locator("#size").dispatchEvent("input");
    await stroke(70, 350, 900, 350);
    await saved();
    const pixels = await page.locator("#sheet").evaluate((c) => {
      const g = c.getContext("2d");
      return [70, 400, 900].map((x) =>
        Array.from(g.getImageData(x, 350, 1, 1).data),
      );
    });
    assert.deepEqual(pixels[0], [255, 255, 255, 255]);
    assert.deepEqual(pixels[2], [255, 255, 255, 255]);
    assert.notDeepEqual(pixels[1], beforeColour);
    await op("unlock-alpha");
    const artwork = await snapshot();

    await op("screen-color");
    assert.equal(await page.locator("#hex").inputValue(), "#12AB34");
    assert(await page.evaluate(() => window.__pickSignal));
    await op("copy-color");
    assert.equal(await page.evaluate(() => window.__copiedColor), "#12AB34");
    for (const result of ["cancel", "error"]) {
      await page.evaluate(value => { window.__pickResult = value; }, result);
      await op("screen-color");
      await page.waitForFunction(() => !document.querySelector('[data-op="screen-color"]').disabled);
      assert.equal(await page.locator("#hex").inputValue(), "#12AB34");
    }
    assert((await snapshot()) === artwork, "screen picker must not change artwork");

    assert.equal(await page.locator('[data-op="references"], .pc-reference-panel, .pc-reference-entry').count(), 0);
    await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error("Clipboard denied"); }; });
    await op("copy-color");
    await page.waitForFunction(() => document.querySelector("#hex").selectionEnd === 7);
    assert.equal(await page.locator("#hex").inputValue(), "#12AB34");
    assert((await snapshot()) === artwork);
    for (const [width, height] of [[390, 844], [320, 640], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(120);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const sheet = await page.locator("#sheet").boundingBox();
      assert(sheet.width > 30 && sheet.height > 30);
    }
    const fallback = await browser.newPage();
    await fallback.addInitScript(() => { window.EyeDropper = undefined; });
    await fallback.goto(url);
    await fallback.waitForSelector("#sheet");
    assert(await fallback.locator('[data-op="screen-color"]').isDisabled());
    assert(await fallback.locator(".pc-screen-note").isVisible());
    await fallback.close();
    assert.deepEqual(errors, []);
    console.log("PASS: alpha-lock, screen picker integration (mock), cancel/error/unsupported browser, HEX copy/clipboard fallback, unchanged artwork, responsive layout without references");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
