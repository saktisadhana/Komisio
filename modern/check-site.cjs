const { chromium } = require("playwright-core");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const url = pathToFileURL(__dirname + "/Komisio.html").href;

(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-webgl"],
  });
  try {
    const errors = [];
    for (const width of [320, 390, 768, 1280]) {
      const p = await browser.newPage({
        viewport: { width, height: width === 320 ? 640 : 844 },
        hasTouch: width < 900,
      });
      p.setDefaultTimeout(4500);
      p.on("pageerror", (e) => errors.push(e.message));
      const click = (selector) => p.locator(selector).first().click();
      const act = (key) => click('[data-act="' + key + '"]');
      const go = async (hash) => {
        await p.evaluate((h) => (location.hash = h), hash);
        await p.waitForFunction(
          (h) =>
            document.querySelector("h1") &&
            location.hash === "#" + h &&
            page === h.split("/")[0],
          hash,
        );
      };
      await p.goto(url);
      await act("cat:1");
      assert.equal(await p.locator(".card").count(), 1);
      await act("fav:0");
      await act("filter");
      await p.selectOption("#price", "100");
      await act("apply");
      await act("reset");
      assert.equal(await p.locator(".card").count(), 6);
      await p.fill("#query", "bima");
      assert.equal(await p.locator(".card").count(), 3);
      await p.fill("#query", "");
      await click('[href="#paket/0"]');
      await p.check("#add");
      assert.equal(await p.textContent(".total b"), "Rp250.000");
      await click(".checkout a");
      await p.fill("#title", "Angin & ombak");
      await p.fill("#description", "Tambahkan warna merah.");
      await click(".brief-view .back");
      await p.waitForSelector("#add:checked");
      await click(".checkout a");
      assert.equal(await p.inputValue("#title"), "Angin & ombak");
      assert.match(await p.textContent("#brief"), /Rp125\.000/);
      await click(".submit-brief button");
      await act("pending:0");
      assert.match(await p.textContent("dialog"), /Rp250\.000/);
      await act("close");
      await act("start:0");
      await p.waitForSelector("#sheet");
      await p.keyboard.press("g");
      await p.waitForSelector(".pc-focus");
      await p.keyboard.press("Escape");
      await p.waitForSelector(".pc-top");
      if (width <= 768) {
        await click("#swatch");
        await p.waitForSelector(".pc-side.expanded");
        await click(".pc-sidebar-head button");
        await click(".pc-toggle");
        await p.waitForSelector(".pc-side.expanded");
      }
      await click('[data-op="rename"]');
      await p.fill("dialog input", "Inking");
      await click("dialog .primary");
      assert.match(await p.textContent("#layers"), /Inking/);
      if (width <= 768) await p.keyboard.press("Escape");
      const box = await p.locator("#sheet").boundingBox();
      await p.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
      await p.mouse.down();
      await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, {
        steps: 8,
      });
      await p.mouse.up();
      await p.waitForFunction(
        () => document.querySelector("#saving").textContent === "Tersimpan",
      );
      await click('[data-op="submit"]');
      await p.fill("dialog textarea", "Tolong cek.");
      await click("dialog .primary");
      await p.waitForSelector("[data-op=revision]");
      await click(".pc-back");
      await p.waitForSelector(".order");
      assert.match(await p.textContent(".order"), /Siap ditinjau/);
      await go("review");
      await act("compare");
      await act("close");
      await act("revise");
      await p.fill("#note", "Lebih terang.");
      await click("#revision button");
      await act("advance");
      await act("approve");
      await act("yes");
      await act("advance");
      assert.match(await p.textContent(".details h2"), /pewarnaan/);
      await go("studio");
      await act("tab:2");
      await p.fill("#job", "zzzz");
      await act("reset-jobs");
      await act("task:1");
      await act("finish");
      assert.match(await p.textContent(".stats"), /875\.000/);
      await click('aside [href="#harga"]');
      await act("edit:1");
      await p.fill("#amount", "650");
      await click("#saveprice button");
      await go("jelajah");
      assert.match(await p.textContent(".card"), /Rp650\.000/);
      await p.close();
      console.log("OK", width);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
