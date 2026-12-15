const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict"),
  { fork } = require("node:child_process");
const port = 45189,
  url = "http://127.0.0.1:" + port;
const server = fork(__dirname + "/devices.cjs", [], {
  silent: true,
  env: { ...process.env, STUDIO_LOOPBACK: "1", STUDIO_PORT: port },
});
server.stderr.pipe(process.stderr);
let b;
(async () => {
  await new Promise((r, reject) => {
    server.stdout.once("data", r);
    server.once("exit", () => reject(Error("Relay error")));
  });
  b = await chromium.launch({ channel: "chrome" });
  const errors = [];
  async function page(width, height, touch = false) {
    const p = await b.newPage({ viewport: { width, height }, hasTouch: touch });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6000);
    return p;
  }
  const laptop = await page(1440, 920),
    phone = await page(390, 844, true);
  await laptop.goto(url);
  const path = await laptop.locator("a").getAttribute("href");
  assert.equal((await fetch(url + "/transfer")).status, 403);
  const click = (p, k) =>
    p
      .locator('[data-op="' + k + '"]')
      .first()
      .click();
  const snap = (p) =>
    p.evaluate(() => document.querySelector("#sheet").toDataURL());
  await laptop.goto(url + path);
  await laptop.waitForSelector("#sheet");
  await laptop.goto(url + "/studio#kanvas");
  await laptop.waitForSelector("[data-op=submit]");
  await click(laptop, "options");
  await laptop.check("[data-pref=dark]");
  await laptop.check("[data-pref=mirror]");
  await laptop.click("dialog button");
  await laptop.selectOption("#mode", "multiply");
  await laptop.waitForTimeout(250);
  await laptop.screenshot({ path: __dirname + "/pro.png" });
  await click(laptop, "tool:SprayCan");
  let box = await laptop.locator("#sheet").boundingBox();
  await laptop.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.5);
  const spray = await snap(laptop);
  await click(laptop, "transform");
  await laptop.click("[data-x=box]");
  const frame = await laptop
    .locator(".pc-transform-stage canvas")
    .boundingBox();
  async function drag(x, y, x2, y2) {
    const at = (x, y) =>
      laptop.mouse.move(frame.x + frame.width * x, frame.y + frame.height * y, {
        steps: 6,
      });
    await at(x, y);
    await laptop.mouse.down();
    await at(x2, y2);
    await laptop.mouse.up();
  }
  await drag(0.15, 0.4, 0.38, 0.6);
  await drag(0.25, 0.5, 0.4, 0.25);
  await laptop.locator(".pc-transform input[type=range]").first().fill("145");
  await laptop.click("[data-x=apply]");
  assert((await snap(laptop)) !== spray);
  await click(laptop, "undo");
  assert((await snap(laptop)) === spray);
  await click(laptop, "lock");
  await click(laptop, "devices");
  await laptop.click("[data-push]");
  await laptop.waitForFunction(() =>
    document.querySelector(".pc-feedback").textContent.includes("terkirim"),
  );
  const download = laptop.waitForEvent("download");
  await laptop.click("[data-export]");
  const file = await (await download).path();
  await phone.goto(url + path);
  await phone.waitForSelector("#sheet");
  await click(phone, "devices");
  const original = await snap(phone);
  await phone.click("[data-pull]");
  await phone.click("[data-keep]");
  assert.equal(await snap(phone) === original, true);
  await phone.click("[data-pull]");
  await phone.click("[data-replace]");
  await phone.waitForSelector("dialog", { state: "hidden" });
  assert((await snap(phone)) === (await snap(laptop)), "layer mismatch");
  await click(phone, "panel");
  assert.equal(await phone.inputValue("#mode"), "multiply");
  assert(
    await phone
      .locator("[data-op=lock]")
      .evaluate((n) => n.classList.contains("engaged")),
  );
  await click(phone, "lock");
  await click(phone, "panel");
  await click(phone, "options");
  await phone.check("[data-pref=penOnly]");
  await phone.click("dialog button");
  const before = await snap(phone);
  await phone.tap("#sheet");
  assert((await snap(phone)) === before);
  await click(phone, "options");
  await phone.uncheck("[data-pref=penOnly]");
  await phone.click("dialog button");
  await phone.tap("#sheet");
  assert((await snap(phone)) !== before);
  await phone.screenshot({ path: __dirname + "/pro-phone.png" });
  await click(phone, "devices");
  await phone.click("[data-push]");
  await phone.waitForFunction(() =>
    document.querySelector(".pc-feedback").textContent.includes("terkirim"),
  );
  await laptop.click("[data-push]");
  await laptop.waitForFunction(() =>
    document.querySelector(".pc-feedback").textContent.includes("Versi lain"),
  );
  await laptop.locator("[data-close]").click();
  const pad = await page(1024, 768, true);
  await pad.goto(url + path);
  await pad.waitForSelector("#sheet");
  await click(pad, "devices");
  await pad.setInputFiles("dialog input[type=file]", file);
  await pad.click("[data-replace]");
  await pad.waitForSelector("dialog", { state: "hidden" });
  assert((await snap(pad)) === before);
  await pad.screenshot({ path: __dirname + "/pro-tablet.png" });
  for (const [width, height] of [
    [320, 700],
    [390, 844],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1280, 800],
    [1440, 900],
  ]) {
    await pad.setViewportSize({ width, height });
    await pad.waitForTimeout(75);
    const dims = await pad.evaluate(() =>
      [".pc-top", ".pc-controls", ".paint"].map((s) => {
        const n = document.querySelector(s);
        return [
          s,
          n.scrollWidth - n.clientWidth,
          n.scrollHeight - n.clientHeight,
        ];
      }),
    );
    assert(
      dims.every(([, x, y]) => x === 0 && y === 0),
      "overflow " + width + JSON.stringify(dims),
    );
  }
  // Exercise the browser's PointerEvent path with simulated pressure.
  await click(pad,'add')
  await click(pad,'options')
  await pad.check('[data-pref=penOnly]')
  await pad.click('dialog button')
  const diameters=await pad.evaluate(()=>{
    const sheet=document.querySelector('#sheet'),r=sheet.getBoundingClientRect(),g=sheet.getContext('2d')
    document.querySelector('#size').value=50
    document.querySelector('#size').dispatchEvent(new Event('input'))
    document.querySelector('#hex').value='#f24355'
    document.querySelector('#hex').dispatchEvent(new Event('change'))
    const target=sheet.parentElement
    const save=target.setPointerCapture
    target.setPointerCapture=()=>{}
    const width=(x,p)=>{
      for(const type of ['pointerdown','pointerup'])sheet.dispatchEvent(new PointerEvent(type,{bubbles:true,clientX:r.x+r.width*x/1600,clientY:r.y+r.height*.5,pointerId:67,pointerType:'pen',pressure:p}))
      let count=0
      for(let i=550;i<650;i++){
        const [red,green,blue]=g.getImageData(x,i,1,1).data
        if(red===242&&green===67&&blue===85)count++
      }
      return count
    }
    const out=[width(200,.2),width(500,.92)]
    target.setPointerCapture=save
    return out
  })
  console.log('Stylus widths',diameters)
  assert(diameters[0]>0&&diameters[1]>diameters[0]*2)
  assert.deepEqual(errors, []);
  console.log(
    "OK: two-way WiFi protocol, stale conflict, PNG layers, locked input, pen-only, file roundtrip",
  );
})()
  .catch((e) => {
    console.error(e.message?.split("Call log:")[0]);
    process.exitCode = 1;
  })
  .finally(async () => {
    await b?.close();
    server.kill();
  });
