// Mutates one order. Only run on a dedicated seeded test database.
const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
const base = process.env.TEST_PAINT_URL;
if (!base || !base.startsWith("http://127.0.0.1:"))
  throw Error("Set TEST_PAINT_URL to the disposable server");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  async function login(name) {
    const p = await b.newPage();
    p.on("pageerror", (e) => console.log("error", e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url());
    });
    p.setDefaultTimeout(8000);
    await p.goto(base + "/paint#akun-studio");
    await p.fill("[name=email]", name + "@komisio.test");
    await p.fill("[name=password]", "password123");
    await p.click("form button");
    await p
      .locator(".pc-job")
      .filter({ hasText: "Ilustrasi karakter game" })
      .click();
    await p.waitForSelector("#sheet");
    return p;
  }
  async function draw(p) {
    let r = await p.locator("#sheet").boundingBox();
    await p.mouse.move(r.x + 80, r.y + 70);
    await p.mouse.down();
    await p.mouse.move(r.x + 300, r.y + 300, { steps: 12 });
    await p.mouse.up();
    await p.waitForFunction(
      () => document.querySelector("#saving").textContent === "Tersimpan",
    );
  }
  async function send(p, action, op) {
    await p.click("[data-op=" + action + "]");
    if (action !== "approve") await p.fill("textarea", "Catatan " + action);
    const next = p.waitForResponse((r) => r.url().endsWith("/" + op));
    await p.click("dialog .primary");
    const r = await next;
    console.log(action, r.status());
    assert(r.ok(), await r.text());
    await p.waitForSelector("dialog", { state: "hidden" });
  }
  const artist = await login("rina");
  await draw(artist);
  await send(artist, "submit", "progress");
  const buyer = await login("dewi");
  await draw(buyer);
  await send(buyer, "revision", "revise");
  await artist.click("[data-op=refresh]");
  await artist.click("[data-op=accept]");
  await send(artist, "submit", "progress");
  await buyer.click("[data-op=refresh]");
  await buyer.waitForSelector("[data-op=approve]");
  await send(buyer, "approve", "approve");
  await artist.click("[data-op=refresh]");
  await artist.waitForSelector("[data-op=submit]");
  console.log(await artist.locator(".pc-name").innerText());
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
