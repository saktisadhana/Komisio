// Build with node modern/bundle.cjs first. Chrome is required.
// Optionally set KOMISIO_STUDIO_URL=http://127.0.0.1:5178/studio to check React.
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
      page.waitForFunction(() =>
        /Tersimpan|Draf lokal tersimpan/.test(
          document.querySelector("#saving")?.textContent,
        ),
      );
    async function color(value) {
      await page.locator("#hex").fill(value);
      await page.locator("#hex").dispatchEvent("change");
    }
    async function draw(tool, x, y, w, h, shift = false) {
      await op("tool:" + tool);
      const r = await page.locator("#sheet").boundingBox();
      if (shift) await page.keyboard.down("Shift");
      await page.mouse.move(
        r.x + (x / 1600) * r.width,
        r.y + (y / 1200) * r.height,
      );
      await page.mouse.down();
      await page.mouse.move(
        r.x + ((x + w) / 1600) * r.width,
        r.y + ((y + h) / 1200) * r.height,
        { steps: 12 },
      );
      await page.mouse.up();
      if (shift) await page.keyboard.up("Shift");
      await saved();
    }
    await page.goto(url);
    await page.waitForSelector("#sheet");
    assert(await page.locator(".pc-document .pc-layer-section").count());
    const blank = await snapshot();
    assert(await page.locator(".pc-welcome").isVisible());
    await page.screenshot({ path: path.join(evidence, "studio-welcome.png") });
    await op("start-drawing");
    assert(!(await page.locator(".pc-welcome").isVisible()));
    assert.equal(
      await snapshot(),
      blank,
      "welcome actions must preserve the canvas",
    );
    await op("preset:24");
    assert.equal(await page.locator("#size").inputValue(), "24");
    await page.locator("#size").fill("18");
    await page.locator("#size").dispatchEvent("input");
    await page.selectOption("#studio-palette", "Senja");
    assert.equal(await page.locator(".palette button").count(), 10);
    await op("color:#342536");
    assert.equal(await page.locator("#hex").inputValue(), "#342536");
    await color("#e8dcff");
    await op("tool:Circle");
    await page.selectOption("#shape-style", "fill");
    await draw("Circle", 100, 100, 900, 700);
    const circle = await snapshot();
    assert.notEqual(circle, blank);
    await op("undo");
    assert.equal(await snapshot(), blank);
    await op("redo");
    assert.equal(await snapshot(), circle);
    await color("#6547e8");
    await draw("Star", 1000, 220, 320, 320, true);
    const star = await snapshot();
    assert.notEqual(star, circle);
    await draw("Triangle", 880, 650, 400, 220);
    await draw("Square", 160, 930, 1250, 115);

    // Add, cancel, edit, undo, redo and restore editable text from IndexedDB.
    await op("tool:Type");
    const r = await page.locator("#sheet").boundingBox();
    await page.mouse.click(r.x + r.width * 0.2, r.y + r.height * 0.25);
    await page.locator("dialog textarea").fill("Ruang untuk\nide besarmu.");
    await page.locator("dialog [name=size]").fill("110");
    await page.locator("dialog [name=x]").fill("180");
    await page.locator("dialog [name=y]").fill("235");
    await page.locator("dialog [name=color]").fill("#272332");
    await page.locator("dialog [name=bold]").check();
    await page
      .getByRole("button", { name: "Terapkan teks", exact: true })
      .click();
    await saved();
    assert.equal(await page.locator("#layers .pc-layer").count(), 2);
    const text = await snapshot();
    await op("undo");
    assert.notEqual(await snapshot(), text);
    await op("redo");
    assert.equal(await snapshot(), text);
    await saved();
    await page.reload();
    await page.waitForSelector("#sheet");
    assert.equal(await page.locator("#studio-palette").inputValue(), "Senja");
    assert.equal(await snapshot(), text);
    await op("edit-text");
    assert.equal(
      await page.locator("dialog textarea").inputValue(),
      "Ruang untuk\nide besarmu.",
    );
    assert.equal(await page.locator("dialog [name=size]").inputValue(), "110");
    await page.locator("dialog textarea").fill("Tidak diterapkan");
    await page.locator("dialog [data-close]").click();
    assert.equal(await snapshot(), text);
    await op("edit-text");
    await page.locator("dialog [name=italic]").check();
    await page
      .getByRole("button", { name: "Terapkan teks", exact: true })
      .click();
    const edited = await snapshot();
    assert.notEqual(edited, text);
    await op("undo");
    assert.equal(await snapshot(), text);
    await op("redo");
    assert.equal(await snapshot(), edited);

    // Each encoding is a real downloaded image with matching signature/dimensions.
    for (const format of ["png", "jpeg", "webp"]) {
      await op("download");
      await page.selectOption("dialog [name=format]", format);
      if (format !== "jpeg")
        await page.locator("dialog [name=transparent]").check();
      else assert(await page.locator("dialog [name=transparent]").isDisabled());
      if (format === "webp")
        await page.selectOption("dialog [name=scale]", "2");
      const downloadEvent = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Unduh gambar", exact: true })
        .click();
      const download = await downloadEvent,
        bytes = await fs.readFile(await download.path());
      const file = path.join(evidence, download.suggestedFilename());
      await download.saveAs(file);
      if (format === "png")
        assert.equal(bytes.subarray(1, 4).toString(), "PNG");
      if (format === "jpeg") assert.equal(bytes.readUInt16BE(0), 0xffd8);
      if (format === "webp")
        assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
      const image = await page.evaluate(
        async ({ b64, mime }) => {
          const im = await createImageBitmap(
            await (await fetch(`data:${mime};base64,${b64}`)).blob(),
          );
          const c = document.createElement("canvas");
          c.width = im.width;
          c.height = im.height;
          c.getContext("2d").drawImage(im, 0, 0);
          const alpha = c.getContext("2d").getImageData(0, 0, 1, 1).data[3];
          const result = { width: im.width, height: im.height, alpha };
          im.close();
          return result;
        },
        { b64: bytes.toString("base64"), mime: "image/" + format },
      );
      assert.equal(image.width, format === "webp" ? 3200 : 1600);
      assert.equal(image.height, format === "webp" ? 2400 : 1200);
      assert.equal(image.alpha, format === "jpeg" ? 255 : 0);
      await page.locator("dialog [data-close]").click();
    }
    // Opaque imports can be painted directly. A layer below them is occluded,
    // so offer an explicit, non-destructive way to draw on top.
    const importedFixture = await page.evaluate(() => {
      const c = document.createElement("canvas"); c.width = c.height = 400;
      const g = c.getContext("2d"); g.fillStyle = "white"; g.fillRect(0, 0, 400, 400);
      g.fillStyle = "black"; g.fillRect(150, 120, 100, 80);
      return c.toDataURL().split(",")[1];
    });
    await page
      .locator("#imagefile")
      .setInputFiles({ name: "gambar-putih.png", mimeType: "image/png", buffer: Buffer.from(importedFixture, "base64") });
    await saved();
    await page.waitForFunction(
      () => document.querySelectorAll("#layers .pc-layer").length === 3,
    );
    assert.equal(await page.locator('[data-op="pick:2"]').getAttribute("aria-pressed"), "true");
    const imported = await snapshot();
    const centrePixel = () => page.locator("#sheet").evaluate(c => Array.from(c.getContext("2d").getImageData(800, 650, 1, 1).data));
    assert.deepEqual(await centrePixel(), [255, 255, 255, 255]);
    await color("#e03666");
    await draw("Brush", 600, 650, 400, 0);
    assert.notDeepEqual(await centrePixel(), [255, 255, 255, 255], "imported image must accept brush strokes");
    await op("undo"); await saved();
    assert((await snapshot()) === imported);
    await op("pick:1");
    assert(await page.locator("#stack-hint").isVisible());
    await draw("Brush", 600, 650, 400, 0);
    assert.deepEqual(await centrePixel(), [255, 255, 255, 255], "opaque image covers lower-layer strokes");
    await op("draw-over"); await saved();
    assert.equal(await page.locator("#layers .pc-layer").count(), 4);
    assert.equal(await page.locator('[data-op="pick:3"]').getAttribute("aria-pressed"), "true");
    assert(await page.locator("#stack-hint").isHidden());
    await draw("Brush", 600, 650, 400, 0);
    assert.notDeepEqual(await centrePixel(), [255, 255, 255, 255], "draw-over strokes must appear above imported image");
    await op("eye:3");
    assert((await snapshot()) === imported, "hiding annotation layer reveals original unmodified image");
    await op("eye:3");
    await op("undo"); await op("undo"); await op("undo");
    assert((await snapshot()) === imported, "undo restores state before the hidden lower-layer stroke");
    await op("undo");
    await saved();
    assert((await snapshot()) === edited, "undo import retains the previous drawing and editable text");

    // The archive retains editable text and older studios can still use its PNG.
    await op("devices");
    const projectDownload = page.waitForEvent("download");
    await page.locator("[data-export]").click();
    const project = await projectDownload,
      projectFile = path.join(evidence, "studio.komisio");
    await project.saveAs(projectFile);
    const data = await fs.readFile(projectFile);
    assert.equal(data.subarray(0, 5).toString(), "KMS01");
    const header = JSON.parse(
      data
        .subarray(11, 11 + Number(data.subarray(5, 11).toString()))
        .toString(),
    );
    assert.equal(
      header.manifest.at(-1).text.content,
      "Ruang untuk\nide besarmu.",
    );
    await page.locator("[data-close]").click();
    await op("clear");
    assert(await page.locator(".pc-text-settings").isHidden(), "clearing text must remove editable metadata");
    const cleared = await snapshot();
    await op("devices");
    await page.locator("dialog input[type=file]").setInputFiles(projectFile);
    await page.locator("[data-keep]").click();
    assert.equal(await snapshot(), cleared);
    await page.locator("dialog input[type=file]").setInputFiles(projectFile);
    await page.locator("[data-replace]").click();
    await page.waitForFunction(() => !document.querySelector("dialog").open);
    assert.equal(await snapshot(), edited);
    assert(await page.locator(".pc-text-settings").isVisible());
    await op("transform");
    await page.getByLabel("Putaran transformasi").fill("35");
    await page.locator("[data-x=flip-y]").check();
    await page.locator("[data-x=apply]").click();
    assert.notEqual(await snapshot(), edited);
    assert(await page.locator(".pc-text-settings").isHidden());
    await op("undo");
    assert.equal(await snapshot(), edited);
    assert(await page.locator(".pc-text-settings").isVisible());
    await page.mouse.move(700, 140);
    await page.screenshot({ path: path.join(evidence, "studio-desktop.png"), animations: "disabled" });
    await op("theme");
    assert(await page.locator(".paint.pc-dark").count());
    assert.equal(await snapshot(), edited, "theme must not modify pixels");
    await page.mouse.move(700, 140);
    await page.screenshot({ path: path.join(evidence, "studio-dark.png"), animations: "disabled" });
    await op("theme");
    assert.equal(await page.locator(".paint.pc-dark").count(), 0);
    for (const [width, height] of [
      [1100, 820],
      [820, 1180],
      [390, 844],
      [360, 740],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150); // ResizeObserver and panel placement.
      assert(await page.locator(".pc-side .pc-layer-section").count());
      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      );
      assert(fits, "horizontal overflow at " + width);
      const sheet = await page.locator("#sheet").boundingBox();
      assert(sheet.width > 30 && sheet.height > 30);
      if (width === 390) {
        await page.screenshot({
          path: path.join(evidence, "studio-mobile.png"),
        });
        await op("panel");
        assert(await page.locator(".pc-text-settings").isVisible());
        await op("edit-text");
        await page.locator("dialog textarea").fill("Teks dari ponsel");
        await page
          .getByRole("button", { name: "Terapkan teks", exact: true })
          .click();
        await saved();
        await page.keyboard.press("Escape");
      }
    }
    // Reset removes every local layer, supports cancel/undo/redo and persists.
    await page.setViewportSize({ width: 1440, height: 960 });
    await op("lock");
    await op("eye:1");
    await op("add");
    const beforeReset = await snapshot();
    assert.equal(await page.locator("#layers .pc-layer").count(), 3);
    await op("reset");
    await page.getByRole("button", { name: "Batal", exact: true }).click();
    assert.equal(await snapshot(), beforeReset);
    assert.equal(await page.locator("#layers .pc-layer").count(), 3);
    await op("reset");
    await page.getByRole("button", { name: "Hapus semua gambar", exact: true }).click();
    await saved();
    assert.equal(await snapshot(), blank);
    assert.equal(await page.locator("#layers .pc-layer").count(), 1);
    await op("undo");
    assert.equal(await snapshot(), beforeReset);
    assert.equal(await page.locator("#layers .pc-layer").count(), 3);
    await op("pick:1");
    assert.equal(await page.locator('[data-op="lock"]').getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator('[data-op="eye:1"]').getAttribute("aria-label"), "Tampilkan");
    await op("redo");
    await saved();
    await page.reload();
    await page.waitForSelector("#sheet");
    assert.equal(await snapshot(), blank);
    assert.equal(await page.locator("#layers .pc-layer").count(), 1);
    assert.deepEqual(errors, []);
    const freshMobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await freshMobile.goto(url);
    await freshMobile.waitForSelector("#sheet");
    assert(await freshMobile.locator(".pc-welcome").isVisible());
    const welcomeBox = await freshMobile.locator(".pc-welcome").boundingBox();
    const paperBox = await freshMobile.locator("#sheet").boundingBox();
    assert(welcomeBox.y >= paperBox.y && welcomeBox.y + welcomeBox.height <= paperBox.y + paperBox.height);
    await freshMobile.screenshot({ path: path.join(evidence, "studio-welcome-mobile.png"), animations: "disabled" });
    await freshMobile.close();
    console.log(
      "PASS: shapes, editable text, undo/redo, local restore, PNG/JPG/WebP, transparency, 2x export, image import/direct painting, lower-layer occlusion and draw-over, original preservation, project roundtrip, transform, mobile layout, reset/cancel/undo/redo/persistence",
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
