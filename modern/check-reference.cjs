const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const url =
  process.env.KOMISIO_STUDIO_URL ||
  pathToFileURL(path.join(__dirname, "Komisio.html")).href + "#bebas";
const evidence =
  process.env.STUDIO_EVIDENCE || path.join(__dirname, ".studio-evidence");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await fs.mkdir(evidence, { recursive: true });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
      acceptDownloads: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(10000);
    const op = (name) => page.locator(`[data-op="${name}"]`).first().click();
    const snapshot = () =>
      page.locator("#sheet").evaluate((c) => c.toDataURL());
    const saved = () =>
      page.waitForFunction(
        () => document.querySelector("#saving")?.textContent === "Tersimpan",
      );
    const refSaved = () =>
      page.waitForFunction(
        () =>
          document.querySelector(".pc-ref-feedback")?.textContent ===
          "Referensi tersimpan di browser.",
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

    await op("references");
    assert(await page.locator(".pc-reference-panel").isVisible());
    const fixture = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 300;
      c.height = 220;
      const g = c.getContext("2d");
      g.fillStyle = "#e9dfff";
      g.fillRect(0, 0, 300, 220);
      g.fillStyle = "#287d73";
      g.beginPath();
      g.arc(150, 110, 70, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#fff";
      g.fillRect(110, 90, 20, 20);
      g.fillRect(170, 90, 20, 20);
      return c.toDataURL().split(",")[1];
    });
    const input = page.locator('.pc-reference-panel input[type="file"]');
    await input.setInputFiles({
      name: "acuan <script>.png",
      mimeType: "image/png",
      buffer: Buffer.from(fixture, "base64"),
    });
    await page.waitForFunction(
      () =>
        document.querySelector(".pc-ref-view img")?.complete &&
        document.querySelector(".pc-ref-view img")?.naturalWidth > 0,
    );
    await refSaved();
    assert(
      (await snapshot()) === artwork,
      "importing a reference must not paint a layer",
    );
    assert.equal(await page.locator("#layers .pc-layer").count(), 1);
    assert.equal(
      await page.locator(".pc-ref-name").textContent(),
      "acuan <script>.png",
    );
    assert.equal(await page.locator(".pc-reference-panel script").count(), 0);
    await page.getByLabel("Zoom referensi").fill("220");
    await page.locator(".pc-ref-grey input").check();
    await refSaved();
    const viewport = await page.locator(".pc-ref-view").boundingBox();
    await page.mouse.move(viewport.x + 60, viewport.y + 60);
    await page.mouse.down();
    await page.mouse.move(viewport.x + 95, viewport.y + 85, { steps: 8 });
    await page.mouse.up();
    assert(
      (await snapshot()) === artwork,
      "reference gestures must not reach the canvas",
    );
    assert.match(
      await page.locator(".pc-ref-view img").getAttribute("style"),
      /grayscale\(1\)/,
    );
    await page.getByRole("button", { name: "Pas", exact: true }).click();
    assert.equal(await page.getByLabel("Zoom referensi").inputValue(), "100");
    const originalPanel = await page
      .locator(".pc-reference-panel")
      .boundingBox();
    const handle = await page.locator(".pc-ref-drag").boundingBox();
    await page.mouse.move(handle.x + 50, handle.y + 15);
    await page.mouse.down();
    await page.mouse.move(handle.x + 10, handle.y + 35, { steps: 6 });
    await page.mouse.up();
    const movedPanel = await page.locator(".pc-reference-panel").boundingBox();
    assert.notEqual(movedPanel.x, originalPanel.x);
    assert((await snapshot()) === artwork);
    await page.reload();
    await page.waitForSelector("#sheet");
    assert(await page.locator(".pc-reference-panel").isVisible());
    assert(await page.locator(".pc-ref-grey input").isChecked());
    assert.equal(await page.locator(".pc-ref-thumbs button").count(), 1);
    assert((await snapshot()) === artwork);
    await page.locator('[data-ref="close"]').click();
    await refSaved();

    await op("download");
    const exported = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Unduh gambar", exact: true })
      .click();
    const file = await (await exported).path(),
      bytes = await fs.readFile(file);
    const exportedPixels = await page.evaluate(async (b64) => {
      const bitmap = await createImageBitmap(
        await (await fetch("data:image/png;base64," + b64)).blob(),
      );
      const c = document.createElement("canvas");
      c.width = 1600;
      c.height = 1200;
      c.getContext("2d").drawImage(bitmap, 0, 0);
      bitmap.close();
      return c.toDataURL();
    }, bytes.toString("base64"));
    assert(
      exportedPixels === artwork,
      "references must be absent from exported pixels",
    );
    await page.locator("dialog [data-close]").click();
    await op("references");
    await page
      .locator('.pc-reference-panel input[type="file"]')
      .setInputFiles({
        name: "wrong.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("no image"),
      });
    assert.match(
      await page.locator(".pc-ref-feedback").textContent(),
      /PNG, JPG, atau WebP/,
    );
    assert.equal(await page.locator(".pc-ref-thumbs button").count(), 1);
    for (let i = 2; i <= 6; i++) {
      await page
        .locator('.pc-reference-panel input[type="file"]')
        .setInputFiles({
          name: `ref-${i}.png`,
          mimeType: "image/png",
          buffer: Buffer.from(fixture, "base64"),
        });
      await page.waitForFunction(
        (n) => document.querySelectorAll(".pc-ref-thumbs button").length === n,
        i,
      );
      await refSaved();
    }
    assert(await page.locator('[data-ref="add"]').isDisabled());
    await page.locator('[data-ref="remove"]').click();
    await refSaved();
    assert.equal(await page.locator(".pc-ref-thumbs button").count(), 5);
    assert(await page.locator('[data-ref="add"]').isEnabled());
    await page.mouse.move(700, 140);
    await page.screenshot({
      path: path.join(evidence, "studio-references.png"),
      animations: "disabled",
    });
    for (const [width, height] of [
      [390, 844],
      [320, 640],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(120);
      const panel = await page.locator(".pc-reference-panel").boundingBox();
      const space = await page.locator(".pc-space").boundingBox();
      assert(
        panel.x >= space.x &&
          panel.x + panel.width <= space.x + space.width + 1,
      );
      assert(
        panel.y >= space.y &&
          panel.y + panel.height <= space.y + space.height + 1,
      );
      if (width === 390)
        await page.screenshot({
          path: path.join(evidence, "studio-references-mobile.png"),
          animations: "disabled",
        });
    }
    assert((await snapshot()) === artwork);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: empty alpha-lock guidance, unlock action, alpha boundaries, reference import, pan/zoom/greyscale, drag, persistence, export isolation, invalid files, limits, deletion, responsive bounds",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
