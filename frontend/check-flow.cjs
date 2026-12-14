const { chromium } = require("../modern/node_modules/playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

const base = process.env.KOMISIO_URL || "http://localhost:5174";
const evidence = process.env.KOMISIO_EVIDENCE;
const fixtures = path.resolve(__dirname, "../backend/prisma/fixtures");

async function screenshot(page, name) {
  if (evidence) {
    await fs.mkdir(evidence, { recursive: true });
    await page.screenshot({
      path: path.join(evidence, name + ".png"),
      fullPage: true,
      animations: "disabled",
    });
  }
}

async function run() {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  const errors = [];
  async function login(name, mobile = false) {
    const context = await browser.newContext({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1366, height: 900 },
      hasTouch: mobile,
      reducedMotion: "reduce",
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(14000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base + "/masuk");
    await page.getByLabel("Email").fill(name + "@komisio.test");
    await page.getByLabel("Kata sandi").fill("password123");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await page.waitForURL(/\/(orders|dashboard)$/);
    return page;
  }
  async function api(page, route, expected = 200, body) {
    const token = await page.evaluate(
      () => JSON.parse(sessionStorage.getItem("komisio-session")).token,
    );
    const response = await page.request.fetch(base + "/api/" + route, {
      headers: { Authorization: "Bearer " + token },
      method: body ? "POST" : "GET",
      data: body,
    });
    assert.equal(
      response.status(),
      expected,
      route + " " + (await response.text()),
    );
    return response.json();
  }
  async function confirm(page, action, label = action) {
    await page.getByRole("button", { name: action, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: label, exact: true }).click();
  }
  async function state(page, status) {
    await page
      .locator(".live-heading .badge")
      .filter({ hasText: new RegExp("^" + status + "$") })
      .waitFor();
  }
  async function draw(page, offset = 0) {
    const canvas = page.locator("#sheet");
    await canvas.waitFor();
    const box = await canvas.boundingBox();
    await page.mouse.move(
      box.x + box.width * 0.3,
      box.y + box.height * (0.35 + offset),
    );
    await page.mouse.down();
    await page.mouse.move(
      box.x + box.width * 0.7,
      box.y + box.height * (0.52 + offset),
      { steps: 9 },
    );
    await page.mouse.up();
    await page
      .getByText("Tersimpan", { exact: true })
      .waitFor({ state: "attached" });
  }
  async function open(page, id) {
    await page.goto(base + "/orders/" + id);
    await page.locator(".order-action").waitFor();
  }
  try {
    const [buyer, artist, bima, sari] = await Promise.all([
      login("andi", true),
      login("rina"),
      login("bima"),
      login("sari"),
    ]);
    const opt = (await api(buyer, "options")).data;
    const rina = opt.artis.find((a) => a.nama.startsWith("Rina"));
    const initialSlot = (await api(artist, "auth/me")).data.slotTerpakai;
    assert(initialSlot < rina.slotMaks);

    await buyer.goto(base + "/");
    await buyer.getByRole("link", { name: /Rina Ilustrasi/ }).click();
    await buyer
      .locator(".catalog-line")
      .filter({ hasText: "Halfbody" })
      .getByRole("link", { name: "Pilih paket" })
      .click();
    await buyer.getByLabel("Gaya gambar").selectOption({ label: "Anime" });
    const title = "Laras di taman";
    await buyer.getByLabel("Judul pesanan").fill(title);
    await buyer
      .getByLabel("Brief untuk artis")
      .fill("Potret karakter dengan latar bunga dan jaket ungu.");
    await buyer.getByLabel("Jumlah Background").fill("1");
    await screenshot(buyer, "01-brief-mobile");
    await buyer.getByRole("button", { name: "Ajukan pesanan" }).click();
    await buyer.waitForURL(/\/orders\/\d+$/);
    const id = buyer.url().split("/").at(-1);
    await state(buyer, "Diajukan");
    let order = (await api(buyer, "orders/" + id)).data;
    assert.equal(order.judul, title);
    assert.equal(order.addOns[0].jumlah, 1);
    assert.equal(
      Number(order.totalHarga),
      Number(order.hargaSaatPesan) + Number(order.addOns[0].hargaSaatPesan),
    );
    assert.equal(order.logs.at(-1).aksi, "BUAT_PESANAN");
    await open(artist, id);
    await confirm(artist, "Terima pesanan");
    await state(artist, "Menunggu DP");
    assert.equal(
      (await api(artist, "auth/me")).data.slotTerpakai,
      initialSlot + 1,
    );

    async function pay(kind) {
      await open(buyer, id);
      await buyer.getByRole("button", { name: "Unggah bukti " + kind }).click();
      await buyer
        .getByLabel("Nomor referensi")
        .fill("QA-" + kind + "-" + Date.now());
      await buyer
        .getByLabel("Bukti transfer")
        .setInputFiles(path.join(fixtures, "bukti.jpg"));
      await buyer.getByRole("button", { name: "Kirim", exact: true }).click();
      await buyer.getByText("Bukti sudah dikirim.", { exact: false }).waitFor();
      await open(artist, id);
      await artist
        .getByAltText("Bukti " + (kind === "DP" ? "DP" : "PELUNASAN"))
        .waitFor();
      await confirm(artist, "Verifikasi bukti", "Verifikasi");
      await state(artist, kind === "DP" ? "Dikerjakan" : "Selesai");
    }
    await pay("DP");

    await artist.getByRole("link", { name: "Buka kanvas" }).click();
    await artist
      .locator("#imagefile")
      .setInputFiles(path.join(fixtures, "sketsa.jpg"));
    await artist
      .locator("#layers")
      .getByText("Impor", { exact: true })
      .waitFor();
    await draw(artist, -0.14);
    await screenshot(artist, "02-studio-artis");
    await artist
      .getByRole("button", { name: "Kirim progres", exact: true })
      .click();
    await artist
      .getByRole("dialog")
      .getByRole("button", { name: "Kirim progres" })
      .click();
    await artist
      .getByRole("button", { name: "Menunggu", exact: true })
      .waitFor();
    await open(buyer, id);
    await state(buyer, "Menunggu review");
    await buyer.getByRole("link", { name: "Beri masukan di kanvas" }).click();
    await draw(buyer, 0.12);
    await screenshot(buyer, "03-studio-pemesan");
    await buyer
      .getByRole("button", { name: "Kirim revisi", exact: true })
      .click();
    await buyer
      .getByRole("dialog")
      .locator("textarea")
      .fill("Tolong rapikan garis jaket.");
    await buyer
      .getByRole("dialog")
      .getByRole("button", { name: "Kirim revisi" })
      .click();
    await buyer
      .getByRole("button", { name: "Menunggu", exact: true })
      .waitFor();
    order = (await api(buyer, "orders/" + id)).data;
    assert.equal(order.progress.at(-1).keputusan, "REVISI");
    assert(order.progress.at(-1).gambarRevisiPath);

    for (const stage of ["sketsa", "lineart", "pewarnaan", "final"]) {
      await open(artist, id);
      await artist.getByRole("button", { name: "Unggah progres" }).click();
      await artist
        .getByLabel("Gambar pratinjau")
        .setInputFiles(path.join(fixtures, stage + ".jpg"));
      if (stage === "final")
        await artist
          .getByLabel("File final resolusi penuh")
          .setInputFiles(path.join(fixtures, "final.jpg"));
      await artist.getByRole("button", { name: "Kirim", exact: true }).click();
      await state(artist, "Menunggu review");
      await open(buyer, id);
      order = (await api(buyer, "orders/" + id)).data;
      const version = order.progress.at(-1).id;
      if (stage === "lineart") await screenshot(buyer, "04-review-mobile");
      await confirm(buyer, "Setujui", "Setujui tahap");
      await state(
        buyer,
        stage === "final" ? "Menunggu pelunasan" : "Dikerjakan",
      );
      await api(buyer, "orders/" + id + "/approve", 409, { versi: version });
    }
    const buyerToken = await buyer.evaluate(
      () => JSON.parse(sessionStorage.getItem("komisio-session")).token,
    );
    const finalURL = base + "/api/orders/" + id + "/final";
    const response = await buyer.request.get(finalURL, {
      headers: { Authorization: "Bearer " + buyerToken },
    });
    assert.equal(response.status(), 403);
    await pay("pelunasan");
    await open(buyer, id);
    await state(buyer, "Selesai");
    const downloaded = buyer.waitForEvent("download");
    await buyer.getByRole("button", { name: "Unduh file final" }).click();
    assert.match((await downloaded).suggestedFilename(), /komisio-\d+\.jpg/);
    await screenshot(buyer, "05-selesai");
    assert.equal((await api(artist, "auth/me")).data.slotTerpakai, initialSlot);
    order = (await api(buyer, "orders/" + id)).data;
    assert.equal(
      order.pembayaran.filter((p) => p.status === "TERVERIFIKASI").length,
      2,
    );
    await api(sari, "orders/" + id, 403);
    await api(
      sari,
      "media?" +
        new URLSearchParams({ file: order.progress.at(-1).gambarPreviewPath }),
      404,
    );

    const full = (await api(bima, "orders?search=Stiker")).data[0];
    const bimaBefore = (await api(bima, "auth/me")).data.slotTerpakai;
    await open(bima, full.id);
    await confirm(bima, "Terima pesanan");
    await bima
      .getByRole("alert")
      .getByText("Slot penuh", { exact: false })
      .waitFor();
    await state(bima, "Diajukan");
    assert.equal((await api(bima, "auth/me")).data.slotTerpakai, bimaBefore);
    await screenshot(bima, "06-slot-penuh");

    const exhausted = (await api(buyer, "orders?search=Couple")).data[0];
    await api(buyer, "orders/" + exhausted.id + "/revise", 409, {
      catatanBuyer: "Uji kuota",
    });
    assert.equal(
      (await api(buyer, "orders/" + exhausted.id)).data.status,
      "MENUNGGU_REVIEW",
    );

    const filter =
      "kategoriId=" +
      opt.kategori.find((category) => category.nama === "Anime").id;
    const first = await api(artist, "orders?limit=1&" + filter);
    assert(first.meta.totalPages > 1);
    const all = [...first.data];
    for (let p = 2; p <= first.meta.totalPages; p++)
      all.push(
        ...(await api(artist, "orders?limit=1&page=" + p + "&" + filter)).data,
      );
    const rekap = (await api(artist, "dashboard?" + filter)).data;
    assert.equal(rekap.total, all.length);
    assert.deepEqual(
      rekap.status,
      Object.fromEntries(
        Object.entries(Object.groupBy(all, (row) => row.status)).map(
          ([key, list]) => [key, list.length],
        ),
      ),
    );
    await artist.goto(base + "/dashboard?" + filter);
    await artist
      .getByText("Pembayaran terverifikasi", { exact: true })
      .waitFor();
    assert.equal(
      await artist.locator(".live-metrics dd").first().textContent(),
      String(all.length),
    );
    await screenshot(artist, "07-dashboard-filter");

    assert.deepEqual(errors, []);
    console.log(
      "Lulus: pesanan + add-on, status dan transaksi DP/pelunasan, studio dua peran, empat tahap, file final, isolasi akun, slot penuh, kuota habis, permintaan ganda, rekap lintas halaman.",
    );
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
