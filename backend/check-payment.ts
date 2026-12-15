// Uji pembayaran gateway dengan server Midtrans tiruan. Jalankan di database demo yang baru di-seed:
//   DATABASE_URL=... JWT_SECRET=... npx tsx check-payment.ts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const KEY = "SB-Mid-server-uji";
const transaksi = new Map<string, { status: string; nominal: string }>();

// --- Midtrans tiruan: charge, status, cancel ---
const midtrans = createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c)).on("end", () => {
    const kirim = (data: unknown) => res.end(JSON.stringify(data));
    if (req.headers.authorization !== "Basic " + Buffer.from(KEY + ":").toString("base64")) return kirim({ status_code: "401" });
    if (req.url === "/v2/charge") {
      const b = JSON.parse(raw);
      assert(Number.isInteger(b.transaction_details.gross_amount));
      transaksi.set(b.transaction_details.order_id, { status: "pending", nominal: b.transaction_details.gross_amount + ".00" });
      return kirim({
        status_code: "201",
        transaction_status: "pending",
        ...(b.payment_type === "qris"
          ? { actions: [{ name: "generate-qr-code", url: "https://contoh.test/qr.png" }] }
          : { va_numbers: [{ bank: b.bank_transfer.bank, va_number: "8877001" }] }),
      });
    }
    const [, , ref, aksi] = req.url!.split("/");
    const t = transaksi.get(ref);
    if (!t) return kirim({ status_code: "404" });
    if (aksi === "cancel") {
      if (t.status !== "pending") return kirim({ status_code: "412" });
      t.status = "cancel";
    }
    kirim({ status_code: "200", order_id: ref, gross_amount: t.nominal, transaction_status: t.status });
  });
});
const buka = (server: ReturnType<typeof createServer>) =>
  new Promise<string>((ok) => server.listen(0, "127.0.0.1", () => ok("http://127.0.0.1:" + (server.address() as AddressInfo).port)));

process.env.MIDTRANS_SERVER_KEY = KEY;
process.env.MIDTRANS_URL = await buka(midtrans);
const { app } = await import("./src/app");
const { prisma } = await import("./src/lib/prisma");
const server = createServer(app);
const base = (await buka(server)) + "/api/";

async function api(token: string, path: string, body?: unknown, expected = 200, method = body === undefined ? "GET" : "POST") {
  const form = body instanceof FormData;
  const res = await fetch(base + path, {
    method,
    headers: { ...(token && { Authorization: "Bearer " + token }), ...(!form && body !== undefined && { "Content-Type": "application/json" }) },
    body: form ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const hasil = await res.json();
  assert.equal(res.status, expected, `${path}: ${JSON.stringify(hasil)}`);
  return hasil.data;
}
const login = async (nama: string) => (await api("", "auth/login", { email: nama + "@komisio.test", password: "password123" })).token as string;
async function webhook(ref: string, expected = 200, kunci = KEY) {
  const t = transaksi.get(ref)!;
  const b = { order_id: ref, status_code: "200", gross_amount: t.nominal, transaction_status: "settlement" };
  const signature_key = createHash("sha512").update(b.order_id + b.status_code + b.gross_amount + kunci).digest("hex");
  await api("", "pembayaran/notifikasi", { ...b, signature_key }, expected);
}

try {
  const [sari, dewi, rina] = await Promise.all(["sari", "dewi", "rina"].map(login));
  const slot = async () => (await api(rina, "auth/me")).slotTerpakai as number;
  const slotAwal = await slot();

  // --- Brief: jawaban wajib diperiksa, referensi hanya untuk pemilik pesanan ---
  const listing = (await api("", "listings?search=halfbody%20karakter"))[0];
  const gambar = new Blob([await readFile("prisma/fixtures/sketsa.jpg")]);
  const brief = (jawaban: unknown, field = "ref_ref") => {
    const f = new FormData();
    f.set("data", JSON.stringify({ judul: "Uji gateway", paketId: listing.id, jawaban }));
    f.set(field, gambar, "ref.jpg");
    return f;
  };
  // Pembulatan DP tidak boleh menyisakan tagihan nol.
  const paket = await prisma.paket.findUniqueOrThrow({ where: { id: listing.id } });
  try {
    for (const persenDP of [1, 99]) {
      await prisma.paket.update({ where: { id: paket.id }, data: { harga: 1, persenDP } });
      await api(sari, "orders", brief({ ide: "Rubah", pakai: "Kado" }), 400);
    }
  } finally {
    await prisma.paket.update({ where: { id: paket.id }, data: { harga: paket.harga, persenDP: paket.persenDP } });
  }
  await api(sari, "orders", brief({ pakai: "Kado" }), 400);
  await api(sari, "orders", brief({ ide: "Rubah", pakai: "Bukan pilihan" }), 400);
  await api(sari, "orders", brief({ ide: "Rubah", pakai: "Kado" }, "ref_ide"), 400);
  const { id } = await api(sari, "orders", brief({ ide: "Rubah", pakai: "Kado" }), 201);
  const order = await api(sari, "orders/" + id);
  assert.equal(order.jawaban[0].jawaban, "Rubah");
  assert.equal(order.kategoriId, listing.kategoriId);
  const media = "media?" + new URLSearchParams({ file: order.jawaban[1].gambar[0] });
  const ambil = (token: string) => fetch(base + media, { headers: { Authorization: "Bearer " + token } }).then((r) => r.status);
  assert.deepEqual(await Promise.all([ambil(sari), ambil(rina), ambil(dewi)]), [200, 200, 404]);

  // --- Tagihan ---
  await api(rina, `orders/${id}/accept`, {});
  const pilihan = await api(sari, `orders/${id}/cara-bayar`);
  assert.equal(pilihan.gateway, "midtrans");
  assert.equal(Number(pilihan.nominal), 100000);
  await api(dewi, `orders/${id}/tagihan`, { cara: "QRIS" }, 403);
  const [satu, dua] = await Promise.allSettled([1, 2].map(() => api(sari, `orders/${id}/tagihan`, { cara: "QRIS" }, 201)));
  assert.equal([satu, dua].filter((r) => r.status === "fulfilled").length, 1, "dua klik bersamaan hanya membuat satu tagihan");
  const qris = (satu.status === "fulfilled" ? satu : (dua as PromiseFulfilledResult<any>)).value;
  assert.equal(qris.tagihan.qrUrl, "https://contoh.test/qr.png");

  // Artis dan simulasi tidak bisa meluluskan tagihan gateway
  await api(rina, `orders/${id}/payments/${qris.id}/verify`, {}, 409);
  await api(sari, `orders/${id}/payments/${qris.id}/simulasi`, {}, 404);

  // Ganti metode menutup tagihan lama
  assert.equal((await api(sari, `orders/${id}/payments/${qris.id}/tutup`, {})).status, "KEDALUWARSA");
  const va = await api(sari, `orders/${id}/tagihan`, { cara: "VA", bank: "bca" }, 201);
  assert.equal(va.tagihan.nomorVa, "8877001");
  const ref = va.nomorReferensi as string;

  // --- Webhook ---
  const status = async () => (await api(sari, "orders/" + id)).status;
  await webhook(ref, 403, "kunci-palsu");
  await webhook(ref); // tanda tangan benar, tetapi Midtrans bilang masih pending
  assert.equal(await status(), "MENUNGGU_DP");
  Object.assign(transaksi.get(ref)!, { status: "settlement", nominal: "1000.00" });
  await webhook(ref); // nominal tidak cocok
  assert.equal(await status(), "MENUNGGU_DP");
  transaksi.get(ref)!.nominal = "100000.00";
  await Promise.all([webhook(ref), webhook(ref), api(sari, `orders/${id}/payments/${va.id}/cek`, {})]);
  assert.equal(await status(), "DIKERJAKAN");
  const akhir = await api(sari, "orders/" + id);
  assert.equal(akhir.logs.filter((l: { aksi: string }) => l.aksi === "VERIFIKASI_DP_OTOMATIS").length, 1, "notifikasi ganda diproses sekali");

  // Uang masuk setelah pesanan batal tetap tercatat untuk dikembalikan
  await api(sari, `orders/${id}/cancel`, {});
  assert.equal(await slot(), slotAwal);
  Object.assign(transaksi.get(qris.nomorReferensi)!, { status: "settlement" });
  await webhook(qris.nomorReferensi);
  const batal = await api(sari, "orders/" + id);
  assert.equal(batal.status, "DIBATALKAN");
  assert.equal(batal.logs.at(-1).aksi, "PEMBAYARAN_PERLU_DITINJAU");
  assert.equal(await slot(), slotAwal);

  // Pesanan seed memiliki bukti pelunasan manual. Ulangi persetujuan sebagai
  // artis setelah tenggat review untuk menguji jalur pembeli yang tidak aktif.
  const contoh = await prisma.order.findFirstOrThrow({
    where: { judul: "Headshot vtuber" },
    include: { pembayaran: true, progress: { where: { tahap: "FINAL" } } },
  });
  const url = "orders/" + contoh.id;
  const wip = contoh.progress[0];
  const bukti = contoh.pembayaran.find((p) => p.jenis === "PELUNASAN")!;
  const lewat = new Date(Date.now() - 1000);
  await prisma.order.update({
    where: { id: contoh.id },
    data: { batasPelunasan: lewat },
  });
  await api(rina, url + "/cancel", {}, 409);
  assert.equal(await slot(), slotAwal);
  await api(rina, url + "/payments/" + bukti.id + "/reject", {});
  await prisma.order.update({
    where: { id: contoh.id },
    data: {
      status: "MENUNGGU_REVIEW", batasReview: lewat, batasPelunasan: null,
      progress: { update: { where: { id: wip.id }, data: { keputusan: "MENUNGGU", diputuskanPada: null } } },
    },
  });
  const final = await api(rina, url + "/auto-approve", { versi: wip.id });
  assert.equal(final.status, "MENUNGGU_PELUNASAN");
  const disetujui = await prisma.progressUpdate.findUniqueOrThrow({ where: { id: wip.id } });
  const batas = Date.parse(final.batasPelunasan);
  assert.equal(batas - +disetujui.diputuskanPada!, 72 * 3600_000);
  await api(rina, url + "/cancel", {}, 409);
  const { kirimPengingat } = await import("./src/services/notifikasi");
  for (const waktu of [batas - 1000, batas - 1000, batas, batas]) await kirimPengingat(new Date(waktu));
  for (const [jenis, userId] of [["dekat", contoh.buyerId], ["lewat", contoh.artisId]] as const) {
    const kunci = ["pelunasan", jenis, contoh.id, batas].join("-");
    assert.equal(await prisma.notifikasi.count({ where: { userId, kunci } }), 1);
  }

  const tagihan = await api(sari, url + "/tagihan", { cara: "QRIS" }, 201);
  await prisma.order.update({ where: { id: contoh.id }, data: { batasPelunasan: lewat } });
  await api(rina, url + "/cancel", {}, 409);
  assert.equal((await api(rina, url)).status, "MENUNGGU_PELUNASAN");
  await api(sari, url + "/payments/" + tagihan.id + "/tutup", {});
  await api(sari, url + "/cancel", {}, 409);
  const hasil = await Promise.all([1, 2].map(() => fetch(base + url + "/cancel", {
    method: "POST", headers: { Authorization: "Bearer " + rina },
  }).then((res) => res.status)));
  assert.deepEqual(hasil.sort(), [200, 409]);
  assert.equal(await slot(), slotAwal - 1);
  const dibatalkan = await api(sari, url);
  assert.equal(dibatalkan.status, "DIBATALKAN");
  assert.equal(dibatalkan.logs.at(-1).aksi, "BATALKAN_PELUNASAN_LEWAT");
  assert.equal(dibatalkan.pembayaran.find((p: { jenis: string }) => p.jenis === "DP").status, "TERVERIFIKASI");
  await api(sari, url + "/final", undefined, 403);
  Object.assign(transaksi.get(tagihan.nomorReferensi)!, { status: "settlement" });
  await webhook(tagihan.nomorReferensi);
  assert.equal((await api(sari, url)).status, "DIBATALKAN");
  assert.equal(await slot(), slotAwal - 1);
  await api(sari, url + "/final", undefined, 403);
  console.log("Lulus: tenggat pelunasan, pengingat, bukti manual, QRIS aktif, pembatalan ganda, file final terkunci.");
  console.log("Lulus: brief wajib, akses referensi, satu tagihan aktif, ganti metode, tanda tangan, nominal, notifikasi ganda, dana terlambat.");
} finally {
  server.close();
  midtrans.close();
  await prisma.$disconnect();
}
