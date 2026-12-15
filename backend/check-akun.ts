// Uji Terlambat, login Firebase, admin, percakapan, ulasan, laporan, dan notifikasi.
// Jalankan di database demo yang baru di-seed:
//   DATABASE_URL=... JWT_SECRET=... npx tsx check-akun.ts
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

const buka = (server: Server) =>
  new Promise<string>((ok) => server.listen(0, "127.0.0.1", () => ok("http://127.0.0.1:" + (server.address() as AddressInfo).port)));
const pasangan = () =>
  generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const asli = pasangan();
const palsu = pasangan();

// Pengganti daftar sertifikat Google
const sertifikat = createServer((_req, res) => res.setHeader("cache-control", "max-age=60").end(JSON.stringify({ k1: asli.publicKey })));
process.env.FIREBASE_CERT_URL = await buka(sertifikat);
process.env.VAPID_PUBLIC_KEY = process.env.VAPID_PRIVATE_KEY = "";
// Pengganti layanan email Brevo
const email: { to: { email: string }[]; subject: string; textContent: string }[] = [];
const brevo = createServer(async (req, res) => {
  let isi = "";
  for await (const potong of req) isi += potong;
  email.push(JSON.parse(isi));
  res.statusCode = 201;
  res.end("{}");
});
process.env.BREVO_URL = await buka(brevo);
process.env.BREVO_API_KEY = "uji";
process.env.EMAIL_PENGIRIM = "komisio@contoh.test";
const { app } = await import("./src/app");
const { prisma } = await import("./src/lib/prisma");
const { alamatPushSah, beriTahu, kirimPengingat, kirimPush } = await import("./src/services/notifikasi");
const server = createServer(app);
const base = (await buka(server)) + "/api/";

async function api(token: string, path: string, body?: unknown, expected = 200, method = body === undefined ? "GET" : "POST") {
  const res = await fetch(base + path, {
    method,
    headers: { ...(token && { Authorization: "Bearer " + token }), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const hasil = res.status === 204 ? {} : await res.json();
  assert.equal(res.status, expected, `${method} ${path}: ${JSON.stringify(hasil)}`);
  return hasil;
}
const PROYEK = "komisio-its";
function idToken(klaim: object, { kunci = asli.privateKey, aud = PROYEK, iss = "https://securetoken.google.com/" + PROYEK, exp = 3600, kid = "k1" } = {}) {
  return jwt.sign({ email_verified: true, ...klaim }, kunci, { algorithm: "RS256", keyid: kid, audience: aud, issuer: iss, expiresIn: exp });
}
const login = async (nama: string) => (await api("", "auth/login", { email: nama + "@komisio.test", password: "password123" })).data.token as string;

try {
  // --- Terlambat hanya dihitung saat artis yang harus bekerja ---
  // Seed: "Couple art" (Rina) dan "Pin-up poster" (Bima) juga lewat target, tetapi sedang menunggu pembeli.
  for (const nama of ["rina", "bima"])
    assert.equal((await api(await login(nama), "dashboard")).data.terlambat, 1, "Terlambat milik " + nama);

  // --- Token palsu ditolak ---
  const budi = { sub: "uid-budi", email: "Budi@contoh.test", name: "Budi" };
  for (const token of [
    idToken(budi, { kunci: palsu.privateKey }),
    idToken(budi, { aud: "proyek-lain" }),
    idToken(budi, { iss: "https://securetoken.google.com/proyek-lain" }),
    idToken(budi, { exp: -10 }),
    idToken(budi, { kid: "tidak-ada" }),
    jwt.sign({ ...budi, email_verified: true, aud: PROYEK }, "", { algorithm: "none" }),
    jwt.sign({ ...budi, email_verified: true }, asli.publicKey, { algorithm: "HS256", keyid: "k1", audience: PROYEK, allowInvalidAsymmetricKeyTypes: true } as jwt.SignOptions),
    "bukan-token",
    undefined,
  ])
    await api("", "auth/sesi", { idToken: token }, 401);
  await api("", "auth/sesi", { idToken: idToken({ ...budi, email_verified: false }) }, 403);

  // --- Akun baru: profil dulu, lalu dibuat sekali ---
  const t = idToken(budi);
  assert.equal((await api("", "auth/sesi", { idToken: t })).data.perluProfil, true);
  await api("", "auth/sesi", { idToken: t, nama: "Budi", role: "ADMIN" }, 400);
  await api("", "auth/sesi", { idToken: t, nama: "Budi", role: "ARTIS", slotMaks: 99 }, 400);
  const baru = (await api("", "auth/sesi", { idToken: t, nama: "Budi", role: "ARTIS", slotMaks: 2 }, 201)).data;
  assert.equal(baru.user.email, "budi@contoh.test");
  assert(!("password" in baru.user) && !("firebaseUid" in baru.user));
  assert.equal((await api("", "auth/sesi", { idToken: t })).data.user.id, baru.user.id);
  await api("", "auth/login", { email: "budi@contoh.test", password: "apa saja" }, 401);

  // --- Admin dibuat dari email, tersambung saat pertama masuk ---
  await prisma.user.create({ data: { nama: "Ketua", email: "ketua@contoh.test", role: "ADMIN" } });
  const ketua = (await api("", "auth/sesi", { idToken: idToken({ sub: "uid-ketua", email: "ketua@contoh.test" }) })).data.token;
  const [admin, andi, sari, rina] = await Promise.all(["admin", "andi", "sari", "rina"].map(login));
  for (const token of [andi, rina]) await api(token, "admin/ringkas", undefined, 403);
  await api("", "admin/ringkas", undefined, 401);
  await api(ketua, "admin/ringkas");

  // --- Pesanan baru memberi tahu artis, bukan pembelinya ---
  const listing = (await api("", "listings?search=headshot%20chibi")).data[0];
  const wajib = listing.pertanyaan.filter((q: { wajib: boolean }) => q.wajib);
  const jawaban = Object.fromEntries(wajib.map((q: { id: string; opsi?: string[] }) => [q.id, q.opsi?.[0] ?? "Jawaban"]));
  const buat = async (judul: string) => (await api(andi, "orders", { judul, paketId: listing.id, jawaban, deskripsiBrief: "Brief" }, 201)).data.id as number;
  const id = await buat("Uji notifikasi");
  const kotak = async (token: string) => await api(token, "notifikasi");
  let n = await kotak(rina);
  assert.equal(n.data[0].judul, "Pesanan baru masuk");
  assert.equal(n.data[0].tautan, "/orders/" + id);
  assert.equal((await kotak(andi)).meta.belum, 0);

  // --- Percakapan: hanya dua pihak dan admin ---
  await api(sari, `orders/${id}/pesan`, { isi: "ikut" }, 403);
  await api(sari, `orders/${id}/pesan`, undefined, 403);
  await api(andi, `orders/${id}/pesan`, { isi: "   " }, 400);
  await api(andi, `orders/${id}/pesan`, { isi: "<b>Halo</b>" }, 201);
  await api(andi, `orders/${id}/pesan`, { isi: "Kedua" }, 201);
  n = await kotak(rina);
  const dariAndi = n.data.filter((x: { judul: string }) => x.judul.startsWith("Pesan dari"));
  assert.equal(dariAndi.length, 1); // dua pesan, satu notifikasi
  assert.equal(dariAndi[0].isi, "Kedua");
  assert.equal((await api(rina, `orders/${id}/pesan`)).data.length, 2);
  assert((await kotak(rina)).data.find((x: { id: number }) => x.id === dariAndi[0].id).dibacaPada);
  assert.equal((await api(admin, `orders/${id}/pesan`)).data.length, 2);

  // --- Pengingat tenggat: satu kali per batas, pindah ke artis setelah lewat ---
  await api(rina, `orders/${id}/accept`, {});
  const batas = (await prisma.order.findUniqueOrThrow({ where: { id } })).batasDP!;
  const hitung = (userId: number, judul: string) => prisma.notifikasi.count({ where: { userId, judul, tautan: "/orders/" + id } });
  const o = await prisma.order.findUniqueOrThrow({ where: { id } });
  await kirimPengingat(new Date(+batas - 30 * 3600_000));
  assert.equal(await hitung(o.buyerId, "DP harus dibayar sebelum besok"), 0);
  for (let i = 0; i < 2; i++) await kirimPengingat(new Date(+batas - 3600_000));
  assert.equal(await hitung(o.buyerId, "DP harus dibayar sebelum besok"), 1);
  for (let i = 0; i < 2; i++) await kirimPengingat(new Date(+batas + 1000));
  assert.equal(await hitung(o.artisId, "Batas DP sudah lewat"), 1);

  // --- Admin: pengembalian dana tidak boleh melebihi yang masuk; batal mengembalikan slot ---
  const slot = async () => (await api(rina, "auth/me")).data.slotTerpakai as number;
  const slotAwal = await slot();
  await prisma.pembayaran.create({ data: { orderId: id, jenis: "DP", nominal: 50000, nomorReferensi: "UJI-" + id, status: "TERVERIFIKASI" } });
  await api(andi, `admin/pesanan/${id}/batalkan`, { alasan: "coba-coba" }, 403);
  await api(admin, `admin/pesanan/${id}/batalkan`, { alasan: "x" }, 400);
  await api(admin, `admin/pesanan/${id}/batalkan`, { alasan: "Artis tidak menjawab" });
  await api(admin, `admin/pesanan/${id}/batalkan`, { alasan: "Artis tidak menjawab" }, 409);
  assert.equal(await slot(), slotAwal - 1);
  const refund = (nominal: number, ref: string, expected = 200) =>
    api(admin, `admin/pesanan/${id}/pengembalian`, { nominal, nomorReferensi: ref, alasan: "DP dikembalikan penuh" }, expected);
  await refund(50001, "TRF-1", 409);
  const serentak = await Promise.allSettled([refund(30000, "TRF-2"), refund(30000, "TRF-3")]);
  assert.equal(serentak.filter((x) => x.status === "fulfilled").length, 1);
  await refund(20000, "TRF-4");
  await refund(1, "TRF-5", 409);
  const detail = (await api(andi, "orders/" + id)).data;
  assert.equal(detail.pengembalian.length, 2);
  assert((await kotak(andi)).data.some((x: { judul: string }) => x.judul === "Pengembalian dana dicatat"));

  // --- Ulasan: hanya pembeli, hanya pesanan selesai, admin bisa menyembunyikan ---
  await api(andi, `orders/${id}/ulasan`, { nilai: 5 }, 409, "PUT");
  const selesai = await prisma.order.findFirstOrThrow({ where: { status: "SELESAI" }, include: { buyer: true } });
  const pembeli = await login(selesai.buyer.email.split("@")[0]);
  await api(rina, `orders/${selesai.id}/ulasan`, { nilai: 5 }, 403, "PUT");
  await api(pembeli, `orders/${selesai.id}/ulasan`, { nilai: 6 }, 400, "PUT");
  await api(pembeli, `orders/${selesai.id}/ulasan`, { nilai: 2, isi: "Uji ulasan" }, 200, "PUT");
  const profil = async () => (await api("", "profil/" + selesai.artisId)).data;
  let p = await profil();
  const u = p.ulasan.find((x: { orderId: number }) => x.orderId === selesai.id);
  assert.deepEqual([u.nilai, u.isi, u.nama], [2, "Uji ulasan", selesai.buyer.nama.split(" ")[0]]);
  assert(!JSON.stringify(p).includes(selesai.buyer.email));
  const jumlah = p.rating.jumlah;
  await api(admin, `admin/ulasan/${selesai.id}/sembunyikan`, { alasan: "Melanggar ketentuan" });
  p = await profil();
  assert.equal(p.rating?.jumlah ?? 0, jumlah - 1);

  // --- Laporan dan listing yang diturunkan ---
  await api(sari, "laporan", { jenis: "PESANAN", targetId: id, alasan: "Bukan pesanan saya" }, 403);
  await api(andi, "laporan", { jenis: "LISTING", targetId: listing.id, alasan: "pendek" }, 400);
  await api(andi, "laporan", { jenis: "LISTING", targetId: listing.id, alasan: "Gambar ini karya orang lain" }, 201);
  const laporan = (await api(admin, "admin/laporan")).data.at(-1);
  assert.equal(laporan.targetId, listing.id);
  await api(admin, `admin/listing/${listing.id}/turunkan`, { alasan: "Karya orang lain" });
  await api("", "listings/" + listing.id, undefined, 404);
  await api(rina, "packages/" + listing.id, { terbit: true }, 409, "PATCH");
  await api(admin, `admin/laporan/${laporan.id}/selesai`, { alasan: "Listing sudah diturunkan" });
  assert((await kotak(andi)).data.some((x: { judul: string }) => x.judul === "Laporanmu sudah dijawab"));

  // --- Akun yang ditutup langsung kehilangan akses ---
  await api(baru.token, "auth/me");
  await api(admin, `admin/akun/${baru.user.id}/tutup`, { alasan: "Melanggar ketentuan" });
  await api(baru.token, "auth/me", undefined, 401);
  assert.match((await api("", "auth/sesi", { idToken: t }, 403)).message, /Melanggar ketentuan/);
  await api("", "profil/" + baru.user.id, undefined, 404);
  const idAdmin = (await api(admin, "auth/me")).data.id;
  await api(ketua, `admin/akun/${idAdmin}/tutup`, { alasan: "Sesama admin" }, 409);
  assert((await api(admin, "admin/riwayat")).data.length >= 7);

  // --- Alamat push: hanya layanan browser ---
  for (const url of ["https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x"]) assert(alamatPushSah(url), url);
  for (const url of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.jahat.test/x", "https://jahat.test/fcm.googleapis.com", "https://127.0.0.1/x", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "", null])
    assert(!alamatPushSah(url), String(url));

  // --- Waktu tunggu pembeli tidak dibebankan ke artis ---
  // Seed "Pin-up poster": tahap mulai 7,5 hari lalu, WIP dikirim 4 hari lalu. Waktu kerja artis 3,5 hari.
  const poster = await prisma.order.findFirstOrThrow({ where: { judul: "Pin-up poster" } });
  await api(await login("sari"), `orders/${poster.id}/revise`, { catatanBuyer: "Lampunya lebih hangat." });
  const { tahapDimulaiPada } = await prisma.order.findUniqueOrThrow({ where: { id: poster.id } });
  assert.equal(((Date.now() - +tahapDimulaiPada!) / 86400000).toFixed(1), "3.5");

  // --- Tautan bagikan: judul dan gambar ada di HTML, teks artis tidak bisa menyisipkan kode ---
  const paket = await prisma.paket.findFirstOrThrow({ where: { terbit: true } });
  await prisma.paket.update({ where: { id: paket.id }, data: { nama: `"><script>alert(1)</script>` } });
  const html = await (await fetch(base + "bagikan/listing/" + paket.id)).text();
  assert(html.includes('property="og:image" content="' + base + "berkas/") && html.includes("/listing/" + paket.id));
  assert(!html.includes("<script>alert"));
  await prisma.paket.update({ where: { id: paket.id }, data: { nama: paket.nama } });
  assert((await (await fetch(base + "bagikan/listing/999999")).text()).includes("/og.jpg"));
  await api("", "bagikan/lain/1", undefined, 404);

  // --- Email: hanya kabar penting, tidak ke akun contoh ---
  const citra = await prisma.user.create({ data: { nama: "Citra", email: "citra@contoh.test", role: "BUYER" } });
  const contoh = await prisma.user.findUniqueOrThrow({ where: { email: "andi@komisio.test" } });
  email.length = 0;
  await beriTahu(prisma, [
    { userId: citra.id, judul: "DP terverifikasi", isi: "Mulai dari sketsa.", tautan: "/orders/1" },
    { userId: citra.id, judul: "Pesan dari Rina", isi: "Halo", tautan: "/orders/1", kunci: "pesan-uji-" + citra.id },
    { userId: contoh.id, judul: "DP terverifikasi", isi: "Mulai dari sketsa.", tautan: "/orders/1" },
  ]);
  await kirimPush();
  await kirimPush();
  const untukCitra = email.filter((e) => e.to[0].email === citra.email);
  assert.deepEqual(untukCitra.map((e) => e.subject), ["DP terverifikasi"]);
  assert(untukCitra[0].textContent.includes("/orders/1"));
  assert(!email.some((e) => e.to[0].email.endsWith("@komisio.test")));

  console.log("LULUS: Terlambat, akun, admin, percakapan, ulasan, laporan, notifikasi, jeda revisi, tautan bagikan, email");
} finally {
  server.close();
  sertifikat.close();
  brevo.close();
  await prisma.$disconnect();
}
