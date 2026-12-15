const { chromium } = require("../modern/node_modules/playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

const base = process.env.KOMISIO_URL || "http://localhost:5174";
// Server API bisa beda alamat dengan halaman (versi online).
const server = process.env.KOMISIO_API || base;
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
    const response = await page.request.fetch(server + "/api/" + route, {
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
    // --- Artis membuat listing lengkap dengan pertanyaan, lalu pembeli menemukannya ---
    await artist.goto(base + "/katalog");
    await artist.getByRole("link", { name: "Buat listing" }).click();
    const listingName = "Potret uji " + Date.now();
    await artist.getByLabel("Nama listing").fill(listingName);
    await artist.getByLabel("Harga (Rp)").fill("200000");
    await artist.getByRole("button", { name: "Simpan draf" }).click();
    await artist.waitForURL(/\/katalog\/listing\/\d+$/);
    const listingId = artist.url().split("/").at(-1);
    await api(buyer, "listings/" + listingId, 404); // draf tidak terlihat publik
    const publish = artist.getByRole("button", { name: "Terbitkan listing" });
    assert(await publish.isDisabled(), "draf belum lengkap tidak bisa terbit");
    await artist.getByLabel("Gaya gambar").selectOption({ label: "Anime" });
    await artist
      .getByLabel("Deskripsi")
      .fill("Satu karakter dengan latar sederhana.");
    await artist
      .locator(".image-picker input")
      .setInputFiles(path.join(fixtures, "karya-1.jpg"));
    await artist.locator(".image-picker li").waitFor();
    // Dua gambar yang totalnya di atas batas 10 MB per permintaan harus dikecilkan otomatis.
    const besar = await artist.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1500;
      const g = canvas.getContext("2d");
      const data = g.createImageData(1500, 1500);
      for (let i = 0; i < data.data.length; i++)
        data.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
      g.putImageData(data, 0, 0);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    const buffer = Buffer.from(besar, "base64");
    assert.ok(buffer.length * 2 > 10 * 1024 * 1024);
    await artist.locator(".image-picker input").setInputFiles(
      ["a", "b"].map((n) => ({ name: n + ".png", mimeType: "image/png", buffer })),
    );
    await artist.locator(".image-picker li").nth(2).waitFor();
    await artist
      .getByRole("button", { name: "Ada yang harus dihindari?" })
      .click();
    await artist.getByRole("button", { name: "Hapus pertanyaan 3" }).click();
    await publish.click();
    await artist.getByText("Listing tampil di Jelajah.").waitFor();
    await screenshot(artist, "00-editor-listing");

    await buyer.getByLabel("Cari listing, gaya, atau artis").fill(listingName);
    await buyer.getByRole("heading", { name: /^1 listing/ }).waitFor();
    await screenshot(buyer, "00-hasil-cari");
    await buyer.getByRole("link", { name: listingName }).click();
    await buyer.getByRole("link", { name: "Pesan listing ini" }).click();
    const title = "Laras di taman";
    await buyer.getByLabel("Judul pesanan").fill(title);
    await buyer.getByRole("button", { name: "Ajukan pesanan" }).click();
    await buyer
      .getByRole("alert")
      .getByText("Project-mu tentang apa?: wajib diisi.")
      .waitFor();
    await buyer
      .getByLabel("Project-mu tentang apa?")
      .fill("Potret karakter dengan latar bunga dan jaket ungu.");
    await buyer
      .locator(".image-picker input")
      .setInputFiles([
        path.join(fixtures, "sketsa.jpg"),
        path.join(fixtures, "lineart.jpg"),
      ]);
    await buyer.getByRole("button", { name: "Tambah Background" }).click();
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
    assert.match(order.jawaban[0].jawaban, /jaket ungu/);
    assert.equal(order.jawaban[1].gambar.length, 2);
    await api(
      sari,
      "media?" + new URLSearchParams({ file: order.jawaban[1].gambar[0] }),
      404,
    );
    await open(artist, id);
    await artist.getByAltText("Referensi 2").waitFor();
    await screenshot(artist, "01-brief-artis");
    await confirm(artist, "Terima pesanan");
    await state(artist, "Menunggu DP");
    assert.equal(
      (await api(artist, "auth/me")).data.slotTerpakai,
      initialSlot + 1,
    );

    async function pay(kind) {
      await open(buyer, id);
      await buyer.getByRole("radio", { name: /Transfer ke artis/ }).check();
      await buyer.getByAltText("QRIS Rina Ilustrasi (contoh)").waitFor();
      await buyer
        .getByLabel("Nomor referensi")
        .fill("QA-" + kind + "-" + Date.now());
      await buyer
        .locator(".image-picker input")
        .setInputFiles(path.join(fixtures, "bukti.jpg"));
      await buyer.getByRole("button", { name: "Kirim bukti" }).click();
      await buyer.getByText("Bukti sudah dikirim.", { exact: false }).waitFor();
      await open(artist, id);
      await artist
        .getByAltText("Bukti " + (kind === "DP" ? "DP" : "PELUNASAN"))
        .waitFor();
      await confirm(artist, "Verifikasi bukti", "Verifikasi");
      await state(artist, kind === "DP" ? "Dikerjakan" : "Selesai");
    }
    // DP: QRIS, ganti ke virtual account, lalu bayar lewat mode latihan tanpa verifikasi artis.
    await open(buyer, id);
    await buyer.getByRole("button", { name: /^Bayar Rp/ }).click();
    await buyer.getByAltText(/^Kode QRIS/).waitFor();
    await screenshot(buyer, "01-qris-mobile");
    await buyer.getByRole("button", { name: "Ganti metode" }).click();
    await buyer.getByRole("radio", { name: /Virtual account/ }).check();
    await buyer.getByRole("radio", { name: "BNI", exact: true }).check();
    await buyer.getByRole("button", { name: /^Bayar Rp/ }).click();
    await buyer.getByText("Nomor virtual account BNI").waitFor();
    await buyer
      .getByRole("button", { name: "Simulasikan pembayaran berhasil" })
      .click();
    await state(buyer, "Dikerjakan");

    await artist.getByRole("link", { name: "Buka kanvas" }).click();
    await artist
      .locator("#imagefile")
      .setInputFiles(path.join(fixtures, "sketsa.jpg"));
    await artist
      .locator("#layers")
      .getByText("sketsa.jpg", { exact: true })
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
    await buyer.getByText("Batas pelunasan", { exact: true }).waitFor();
    await open(artist, id);
    await artist.getByText("Batas pelunasan", { exact: true }).waitFor();
    assert.equal(await artist.getByRole("button", { name: "Batalkan", exact: true }).count(), 0);
    const buyerToken = await buyer.evaluate(
      () => JSON.parse(sessionStorage.getItem("komisio-session")).token,
    );
    const finalURL = server + "/api/orders/" + id + "/final";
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

    // --- Profil dengan kode sendiri: tampil, tetapi terkurung di sandbox ---
    await artist.goto(base + "/profil?bagian=kode");
    const before = await artist.getByLabel("Kode HTML").inputValue();
    async function saveCode(html) {
      await artist.getByLabel("Kode HTML").fill(html);
      await artist.getByRole("button", { name: "Simpan profil" }).click();
      await artist.getByText("Profil disimpan.").waitFor();
    }
    await saveCode(
      `<h2>Halaman uji</h2><p id="hasil"></p><a href="https://contoh.test/">Situs lain</a> <a href="/listing/${listingId}">Pesan</a>
<script>
(async () => {
  const hasil = [];
  try { sessionStorage.length; hasil.push("BOCOR sesi"); } catch { hasil.push("sesi aman"); }
  try { parent.document.title; hasil.push("BOCOR dom"); } catch { hasil.push("dom aman"); }
  await fetch("/api/options").then(() => hasil.push("BOCOR jaringan"), () => hasil.push("jaringan aman"));
  document.getElementById("hasil").textContent = hasil.join(", ");
})();
</script>`,
    );
    await buyer.goto(base + "/artis/" + rina.id);
    const page = buyer.frameLocator(".creator-frame");
    await page.getByText("sesi aman, dom aman, jaringan aman").waitFor();
    await page.getByRole("link", { name: "Situs lain" }).click();
    const leave = buyer.getByRole("dialog", { name: "Buka contoh.test?" });
    await leave.getByRole("button", { name: "Kembali" }).click();
    await page.getByRole("link", { name: "Pesan" }).click();
    await buyer.waitForURL("**/listing/" + listingId);
    await saveCode(before);
    await artist.goto(base + "/katalog");
    await artist.getByRole("button", { name: "Tutup " + listingName }).click();
    await artist.getByText(listingName + " ditutup", { exact: false }).waitFor();
    await api(buyer, "listings/" + listingId, 404);

    assert.deepEqual(errors, []);
    console.log(
      "Lulus: buat listing, cari, brief + referensi, QRIS/VA latihan, transfer manual, profil sandbox, add-on, status dan transaksi DP/pelunasan, studio dua peran, empat tahap, file final, isolasi akun, slot penuh, kuota habis, permintaan ganda, rekap lintas halaman.",
    );
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
