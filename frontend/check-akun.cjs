// Login Firebase, notifikasi, percakapan, ulasan, laporan, dan admin di browser sungguhan.
// Butuh: database hasil seed, emulator Auth (demo-komisio), server API, dan Vite dengan
// VITE_FIREBASE_EMULATORS=true. Cara menjalankannya ada di docs/firebase.md.
const { chromium } = require("../modern/node_modules/playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const base = process.env.KOMISIO_URL || "http://localhost:5199";
const emulator = "http://127.0.0.1:9099";
const evidence = process.env.KOMISIO_EVIDENCE;

/** Tautan terakhir yang "dikirim" emulator ke satu email. */
async function tautan(email, jenis) {
  const { oobCodes } = await (
    await fetch(emulator + "/emulator/v1/projects/demo-komisio/oobCodes")
  ).json();
  return oobCodes.findLast((c) => c.email === email && c.requestType === jenis)?.oobLink;
}

async function run() {
  const browser = await chromium.launch({ channel: "chrome" });
  const errors = [];
  async function buka(mobile = false) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 },
      hasTouch: mobile,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(14000);
    context.on("weberror", (e) => errors.push(e.error().message));
    return page;
  }
  async function foto(page, name) {
    const lebar = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(lebar[0] <= lebar[1], name + " melebar ke samping: " + lebar);
    if (!evidence) return;
    fs.mkdirSync(evidence, { recursive: true });
    await page.screenshot({ path: path.join(evidence, name + ".png"), fullPage: true, animations: "disabled" });
  }
  async function demo(name, mobile) {
    const page = await buka(mobile);
    await page.goto(base + "/masuk");
    await page.getByLabel("Email").fill(name + "@komisio.test");
    await page.getByLabel("Kata sandi").fill("password123");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await page.waitForURL(/\/(orders|dashboard|admin)$/);
    return page;
  }
  const email = `uji-${Date.now()}@example.com`;
  const sandi = "Uji-" + Math.random().toString(36).slice(2, 12);

  // ---- Daftar, verifikasi, lengkapi akun ----
  const baru = await buka(true);
  await baru.goto(base + "/daftar");
  await foto(baru, "daftar-390");
  await baru.getByLabel("Nama").fill("Salsa Pembeli");
  await baru.getByLabel("Email").fill(email);
  await baru.getByLabel("Kata sandi").fill(sandi);
  await baru.getByRole("button", { name: "Buat akun", exact: true }).click();
  await baru.getByRole("heading", { name: "Verifikasi email" }).waitFor();
  await foto(baru, "verifikasi-390");
  assert.equal(await baru.evaluate(() => sessionStorage.getItem("komisio-session")), null, "belum boleh masuk");
  await fetch(await tautan(email, "VERIFY_EMAIL"));
  await baru.evaluate(() => window.dispatchEvent(new Event("focus")));
  await baru.getByRole("heading", { name: "Lengkapi akunmu" }).waitFor();
  assert.equal(await baru.getByLabel("Nama").inputValue(), "Salsa Pembeli");
  await foto(baru, "lengkapi-390");
  await baru.getByRole("button", { name: "Mulai pakai Komisio" }).click();
  await baru.waitForURL(/\/orders$/);

  // ---- Tab baru menyambung sendiri; halaman tujuan tidak hilang ----
  const tab = await baru.context().newPage();
  tab.setDefaultTimeout(14000);
  await tab.goto(base + "/notifikasi");
  await tab.getByRole("heading", { name: "Notifikasi", exact: true }).waitFor();
  assert.equal(new URL(tab.url()).pathname, "/notifikasi");
  await tab.close();

  // ---- Keluar, atur ulang sandi, masuk dengan sandi baru ----
  await baru.getByRole("button", { name: "Keluar" }).click();
  await baru.waitForURL(/\/masuk/);
  await baru.getByLabel("Email").waitFor();
  assert.ok(await baru.getByRole("button", { name: "Masuk", exact: true }).isEnabled(), "tidak menyambung lagi setelah keluar");
  await foto(baru, "masuk-390");
  await baru.getByRole("link", { name: "Lupa kata sandi?" }).click();
  await baru.getByLabel("Email").fill(email);
  await baru.getByRole("button", { name: "Kirim tautan" }).click();
  await baru.getByText("Kalau email itu terdaftar").waitFor();
  await foto(baru, "atur-ulang-390");
  await fetch((await tautan(email, "PASSWORD_RESET")) + "&newPassword=" + sandi + "2");
  await baru.getByRole("link", { name: "Kembali ke masuk" }).click();
  await baru.getByLabel("Email").fill(email);
  await baru.getByLabel("Kata sandi").fill(sandi);
  await baru.getByRole("button", { name: "Masuk", exact: true }).click();
  await baru.getByText("Email atau kata sandi tidak cocok.").waitFor();
  await baru.getByLabel("Kata sandi").fill(sandi + "2");
  await baru.getByRole("button", { name: "Masuk", exact: true }).click();
  await baru.waitForURL(/\/orders$/);

  // ---- Percakapan, notifikasi, laporan ----
  const buyer = await demo("andi");
  const token = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("komisio-session")).token);
  const api = async (page, route) =>
    (await (await page.request.get(base + "/api/" + route, { headers: { Authorization: "Bearer " + (await token(page)) } })).json()).data;
  const orders = await api(buyer, "orders?limit=50");
  const jalan = orders.find((o) => o.status === "MENUNGGU_REVIEW");
  const selesai = orders.find((o) => o.status === "SELESAI");
  assert.ok(jalan && selesai, "seed harus punya pesanan andi yang berjalan dan selesai");
  await buyer.goto(`${base}/orders/${jalan.id}`);
  const isi = "Boleh rambutnya dibuat lebih pendek? " + Date.now();
  await buyer.getByLabel("Tulis pesan").fill(isi);
  await buyer.keyboard.press("Enter");
  await buyer.locator(".chat-log .mine").filter({ hasText: isi }).waitFor();
  await foto(buyer, "pesanan-chat-1366");
  await buyer.getByRole("button", { name: "Minta bantuan admin" }).click();
  await buyer.getByLabel("Apa masalahnya?").fill("Artis tidak membalas sejak minggu lalu.");
  await foto(buyer, "laporan-1366");
  await buyer.getByRole("dialog").getByRole("button", { name: "Kirim" }).click();
  await buyer.locator(".order-side .live-success").waitFor();

  const artis = await demo("rina", true);
  await artis.getByRole("link", { name: /belum dibaca/ }).click();
  await foto(artis, "notifikasi-390");
  await artis.locator(".notice-list .new").filter({ hasText: "Andi" }).first().click();
  await artis.waitForURL(/\/orders\/\d+#percakapan$/);
  await artis.locator(".chat-log").getByText(isi).waitFor();
  await foto(artis, "artis-chat-390");

  // ---- Ulasan ----
  await buyer.goto(`${base}/orders/${selesai.id}`);
  const ubah = buyer.getByRole("button", { name: "Ubah ulasan" });
  if (await ubah.waitFor({ timeout: 3000 }).then(() => true, () => false)) await ubah.click();
  await buyer.getByText("4 bintang").locator("..").click();
  await buyer.getByLabel("Ceritakan pengalamanmu").fill("Warnanya pas dan revisinya cepat.");
  await foto(buyer, "ulasan-1366");
  await buyer.getByRole("button", { name: "Simpan ulasan" }).click();
  await buyer.getByRole("heading", { name: "Ulasanmu" }).waitFor();
  await buyer.goto(`${base}/artis/${selesai.artisId}#ulasan`);
  await buyer.getByText("Warnanya pas dan revisinya cepat.").waitFor();
  await foto(buyer, "profil-ulasan-1366");
  await buyer.goto(base + "/");
  await buyer.locator(".rating").first().waitFor();
  await foto(buyer, "jelajah-1366");

  // ---- Admin ----
  const admin = await demo("admin");
  assert.equal(new URL(admin.url()).pathname, "/admin");
  await admin.locator(".admin-list li").filter({ hasText: "Artis tidak membalas" }).first().waitFor();
  await foto(admin, "admin-laporan-1366");
  await admin.locator(".admin-list li").filter({ hasText: "Artis tidak membalas" }).first().getByRole("link", { name: "Buka" }).click();
  await admin.getByRole("heading", { name: "Tindakan admin" }).waitFor();
  assert.equal(await admin.getByRole("button", { name: /^Setujui/ }).count(), 0, "admin tidak boleh menyetujui tahap");
  await foto(admin, "admin-pesanan-1366");
  await admin.getByRole("button", { name: "Batalkan pesanan" }).click();
  await admin.getByRole("dialog").getByLabel("Alasan").fill("Artis tidak membalas lebih dari seminggu.");
  await admin.getByRole("dialog").getByRole("button", { name: "Batalkan pesanan" }).click();
  await admin.getByRole("button", { name: "Catat pengembalian dana" }).click();
  await admin.getByLabel("Nominal dalam rupiah").fill("50000");
  await admin.getByLabel("Nomor referensi transfer").fill("UJI-" + Date.now());
  await admin.getByRole("dialog").getByLabel("Catatan").fill("Transfer ke rekening pembeli.");
  await foto(admin, "admin-refund-1366");
  await admin.getByRole("dialog").getByRole("button", { name: "Catat pengembalian" }).click();
  await admin.getByText("Dana kembali", { exact: true }).waitFor();

  await admin.goto(base + "/admin?bagian=akun");
  await admin.getByLabel("Nama atau email").fill(email);
  await admin.getByRole("button", { name: "Cari" }).click();
  await admin.locator(".admin-list li").filter({ hasText: email }).getByRole("button", { name: "Tutup akun" }).click();
  await admin.getByRole("dialog").getByLabel("Alasan").fill("Akun uji coba.");
  await admin.getByRole("dialog").getByRole("button", { name: "Tutup akun" }).click();
  await admin.getByRole("button", { name: "Buka akun" }).waitFor();
  await baru.goto(base + "/notifikasi");
  await baru.waitForURL(/\/masuk/);
  await baru.getByRole("alert").filter({ hasText: "Akun uji coba." }).waitFor();
  await foto(baru, "akun-ditutup-390");
  for (const bagian of ["pesanan", "listing", "riwayat", "akun"]) {
    await admin.goto(base + "/admin?bagian=" + bagian);
    await admin.locator(".admin-list li").first().waitFor();
    await foto(admin, "admin-" + bagian + "-1366");
  }
  await admin.setViewportSize({ width: 390, height: 844 });
  await foto(admin, "admin-akun-390");
  await admin.goto(base + "/orders");
  await admin.waitForURL(/\/admin$/);

  assert.deepEqual(errors, []);
  await browser.close();
  console.log("LULUS: daftar, verifikasi, atur ulang sandi, tab baru, percakapan, notifikasi, ulasan, laporan, admin");
}
run().catch((error) => {
  console.error(error);
  process.exit(1);
});
