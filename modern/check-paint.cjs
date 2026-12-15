const { chromium } = require("playwright-core"),
  { pathToFileURL } = require("url"),
  assert = require("node:assert/strict");
const url = pathToFileURL(__dirname + "/Komisio.html").href;
(async () => {
  const b = await chromium.launch({
      channel: "chrome",
      args: ["--enable-unsafe-swiftshader"],
    }),
    p = await b.newPage({ viewport: { width: 1366, height: 860 } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 220));
  });
  await p.goto(url);
  await p.waitForTimeout(850);
  console.log("WebGL", await p.locator(".sculpt canvas").count());
  await p.screenshot({ path: __dirname + "/home.png" });
  if (process.env.UPDATE_SCULPT && await p.locator(".sculpt canvas").count())
    await p
      .locator(".sculpt canvas")
      .screenshot({
        path: __dirname + "/assets/sculpt.png",
        omitBackground: true,
        style:
          ".paint-hero{background:none!important}.paint-hero:before{display:none}.paint-hero>*:not(.sculpt){visibility:hidden}body{background:transparent!important}",
      });
  await p.click('[href="#kanvas"]');
  await p.waitForSelector("#sheet");
  await p.waitForTimeout(200);
  await p.screenshot({ path: __dirname + "/paint.png" });
  const op = (a) =>
    p
      .locator('[data-op="' + a + '"]')
      .first()
      .click();
  const state = () =>
    p.evaluate(() => document.querySelector("#sheet").toDataURL());
  async function draw() {
    const box = await p.locator("#sheet").boundingBox();
    await p.mouse.move(box.x + box.width * 0.27, box.y + box.height * 0.35);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.55, {
      steps: 10,
    });
    await p.mouse.up();
    await p.waitForFunction(
      () => document.querySelector("#saving").textContent === "Tersimpan",
    );
  }
  const initial = await state();
  await draw();
  const after = await state();
  assert.notEqual(initial === after, true);
  await op("undo");
  assert((await state()) === initial);
  await op("redo");
  assert((await state()) === after);
  await p.waitForFunction(
    () => document.querySelector("#saving").textContent === "Tersimpan",
  );
  await p.reload();
  await p.waitForSelector("#sheet");
  assert((await state()) === after);
  await op("add");
  await op("clear");
  await op("submit");
  await p.fill("textarea", "Lihat garis ini.");
  await p.click("dialog .primary");
  await p.waitForSelector("[data-op=revision]");
  const buyerBase = await state();
  await draw();
  const buyerDraft = await state();
  await op("reset");
  await p.getByRole("button", { name: "Hapus coretan", exact: true }).click();
  assert((await state()) === buyerBase, "reset buyer must preserve the displayed artist preview");
  await op("undo");
  assert((await state()) === buyerDraft, "undo must restore buyer annotations");
  await op("revision");
  await p.fill("textarea", "Ubah posisi headphone");
  await p.click("dialog .primary");
  await p.waitForSelector("[data-op=accept]");
  await op("eye:overlay");
  assert((await state()) === after);
  await op("accept");
  assert((await state()) !== after);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(200);
  await p.screenshot({ path: __dirname + "/paint-mobile.png" });
  console.log("OK local");
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
