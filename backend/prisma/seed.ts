// =====================================================================
// Seed data Komisio
// Jalankan: npx prisma db seed   (atau: npx prisma migrate reset)
//
// Isi: 3 kategori, 2 artis, 3 pembeli, paket & add-on tiap artis,
//      13 pesanan di semua status, lengkap dengan WIP, pembayaran, dan log.
// Semua akun memakai password: password123, atau isi SEED_PASSWORD
// =====================================================================
import "dotenv/config";
import bcrypt from "bcryptjs";
import { readFile } from "node:fs/promises";
import QRCode from "qrcode";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  type StatusOrder,
  type Tahap,
  type Keputusan,
  type Prisma,
} from "../src/generated/prisma/client";
import { simpan } from "../src/lib/berkas";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

// ---------- Helper waktu ----------
const SEKARANG = new Date();

async function seedFile(name: string, target: string) {
  await simpan(target, await readFile(new URL("./fixtures/" + name, import.meta.url)));
  return target;
}
const HARI = 24 * 60 * 60 * 1000;
/** Tanggal n hari yang lalu (n boleh pecahan, misalnya 0.5 = 12 jam lalu). */
const hariLalu = (n: number) => new Date(SEKARANG.getTime() - n * HARI);
/** Tanggal n hari ke depan. */
const hariLagi = (n: number) => new Date(SEKARANG.getTime() + n * HARI);

const URUTAN_TAHAP: Tahap[] = ["SKETSA", "LINEART", "PEWARNAAN", "FINAL"];

// Status yang sedang memakai slot artis.
// Slot terpakai mulai pesanan diterima (MENUNGGU_DP) sampai pelunasan diverifikasi (SELESAI).
const STATUS_PAKAI_SLOT: StatusOrder[] = [
  "MENUNGGU_DP",
  "DIKERJAKAN",
  "MENUNGGU_REVIEW",
  "MENUNGGU_PELUNASAN",
];

async function bersihkan() {
  // Urutan hapus: tabel anak dulu, baru tabel induk (supaya foreign key tidak menolak)
  await prisma.logAdmin.deleteMany();
  await prisma.laporan.deleteMany();
  await prisma.pengembalian.deleteMany();
  await prisma.ulasan.deleteMany();
  await prisma.pesan.deleteMany();
  await prisma.logAktivitas.deleteMany();
  await prisma.pembayaran.deleteMany();
  await prisma.progressUpdate.deleteMany();
  await prisma.orderAddOn.deleteMany();
  await prisma.order.deleteMany();
  await prisma.addOn.deleteMany();
  await prisma.metodeBayar.deleteMany();
  await prisma.profilArtis.deleteMany();
  await prisma.paket.deleteMany();
  await prisma.kategori.deleteMany();
  await prisma.user.deleteMany();
  // Reset nomor id agar selalu mulai dari 1 setiap kali seed dijalankan
  await prisma.$executeRawUnsafe(
    `TRUNCATE "LogAktivitas","Pembayaran","ProgressUpdate","OrderAddOn","Order","AddOn","MetodeBayar","ProfilArtis","Paket","Kategori","User" RESTART IDENTITY CASCADE`,
  );
}

// ---------- Deskripsi satu pesanan untuk seed ----------
type WipSeed = { tahap: Tahap; keputusan: Keputusan; dibuat: number; diputuskan?: number };
type OrderSeed = {
  judul: string;
  buyer: string; // email pembeli
  artis: string; // email artis
  paket: string; // nama paket milik artis tsb
  kategori: string;
  addOns?: { nama: string; jumlah: number }[];
  status: StatusOrder;
  tahap: Tahap;
  dibuat: number; // hari lalu pesanan dibuat
  diterima?: number; // hari lalu artis menerima (T1)
  dpDiunggah?: number;
  dpDiverifikasi?: number;
  pelunasanDiunggah?: number;
  pelunasanDiverifikasi?: number;
  tahapDimulai?: number;
  batasDP?: Date;
  batasReview?: Date;
  wip?: WipSeed[];
  fileFinal?: boolean;
  akhir?: { aksi: string; oleh: "ARTIS" | "BUYER"; pada: number }; // untuk DITOLAK / DIBATALKAN
};

// ---------- Pertanyaan brief dan jawabannya ----------
type Tanya = { id: string; teks: string; tipe: "TEKS" | "PILIHAN" | "GAMBAR"; wajib: boolean; opsi: string[] };
const tanya = (id: string, teks: string, tipe: Tanya["tipe"], wajib = true, opsi: string[] = []): Tanya => ({ id, teks, tipe, wajib, opsi });
const PERTANYAAN = {
  avatar: [
    tanya("ide", "Siapa atau apa yang ingin digambar?", "TEKS"),
    tanya("ref", "Unggah foto atau gambar referensi", "GAMBAR", false),
    tanya("pakai", "Gambarnya dipakai untuk apa?", "PILIHAN", true, ["Foto profil", "Stiker", "Kado", "Lainnya"]),
  ],
  karakter: [
    tanya("ide", "Project-mu tentang apa?", "TEKS"),
    tanya("ref", "Unggah referensi karakter, pose, atau suasana", "GAMBAR", false),
    tanya("pakai", "Gambarnya dipakai untuk apa?", "PILIHAN", true, ["Koleksi pribadi", "Kado", "Game atau cerita", "Cetak"]),
    tanya("hindari", "Ada yang harus dihindari?", "TEKS", false),
  ],
};
const IDE: Record<string, string> = {
  "OC aku versi armor": "Ksatria perempuan berambut pendek dengan armor perak dan jubah hijau tua. Pose siaga, tangan kanan memegang gagang pedang.",
  "Avatar Discord": "Aku versi chibi pakai hoodie ungu dan headphone. Ekspresinya mengantuk tapi senang.",
  "Ilustrasi karakter game": "Penyihir api untuk game indie kami. Umur sekitar 20 tahun, jubah merah bata, tongkat dari akar pohon.",
  "Couple art anniversary": "Aku dan pasangan di teras kafe saat hujan. Dia berkacamata, aku berambut ikal sebahu.",
  "Headshot vtuber": "Model vtuber bertema rubah dengan telinga oranye dan mata kuning. Tersenyum ke kamera.",
  "Fanart kelompok band": "Vokalis band di atas panggung dengan lampu biru. Rambut dicat merah, jaket kulit.",
  "Potret keluarga": "Ayah, ibu, dan adik di ruang tamu. Suasananya hangat seperti foto Lebaran.",
  "Logo maskot toko": "Maskot toko roti berbentuk beruang yang membawa baguette.",
  "Gambar OC fantasy": "Elf pemanah dengan tato daun di pipi. Latar hutan berkabut.",
  "Karakter RPG": "Pencuri lincah dengan syal panjang, sedang duduk di atap kota.",
  "Pin-up poster": "Pilot tahun 1940-an berdiri di depan pesawat, gaya poster lama.",
  "Stiker chibi teman": "Kucing hitam temanku yang suka tidur di keyboard.",
  "Hadiah ulang tahun": "Anjing golden retriever pakai topi ulang tahun.",
};
async function jawabanSeed(pertanyaan: Prisma.JsonValue, judul: string, buyerId: number) {
  const file = `uploads/referensi/u${buyerId}-seed-${judul.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`;
  await seedFile("sketsa.jpg", file);
  return (pertanyaan as Tanya[]).map((t) => ({
    ...t,
    jawaban: t.tipe === "TEKS" ? (t.id === "ide" ? IDE[judul] : "") : t.tipe === "PILIHAN" ? t.opsi[0] : "",
    gambar: t.tipe === "GAMBAR" ? [file] : [],
  }));
}

/** Contoh profil dengan kode sendiri: meja stiker yang bisa digeser. */
const PROFIL_STIKER = (gambar: string[]) => ({
  html: `<h2>Meja gambar Rina</h2>
<p>Geser stikernya. Susun sesukamu.</p>
${gambar.map((g, i) => `<img class="stiker s${i + 1}" src="/api/berkas/${g.split("/").pop()}" alt="Karya Rina ${i + 1}" draggable="false">`).join("\n")}
<a class="tombol" href="/listing/2">Pesan halfbody</a>`,
  css: `body {
  min-height: 460px;
  padding: 28px;
  color: #43220f;
  background: #ffe9c9 radial-gradient(#f0b878 1.5px, transparent 2px) 0 0 / 22px 22px;
  font-family: Georgia, serif;
}
h2 { font-size: 34px; margin: 0 0 4px; }
.stiker {
  position: absolute;
  width: min(34vw, 300px);
  border: 10px solid #fff;
  border-radius: 6px;
  box-shadow: 0 8px 18px #7a3d1440;
  cursor: grab;
  touch-action: none;
}
.s1 { left: 5%; top: 120px; rotate: -5deg; }
.s2 { left: 36%; top: 170px; rotate: 3deg; }
.s3 { left: 63%; top: 105px; rotate: 7deg; }
.tombol {
  position: absolute;
  right: 28px;
  bottom: 24px;
  padding: 12px 18px;
  border-radius: 8px;
  background: #43220f;
  color: #fff;
  text-decoration: none;
}
@media (max-width: 600px) {
  .stiker { width: 46vw; }
  .s1 { left: 4%; top: 160px; }
  .s2 { left: 46%; top: 215px; }
  .s3 { left: 14%; top: 290px; }
}`,
  js: `let depan = 1;
document.querySelectorAll(".stiker").forEach((s) => {
  s.onpointerdown = (e) => {
    s.setPointerCapture(e.pointerId);
    s.style.zIndex = ++depan;
    const x = e.clientX - s.offsetLeft, y = e.clientY - s.offsetTop;
    s.onpointermove = (m) => {
      s.style.left = m.clientX - x + "px";
      s.style.top = m.clientY - y + "px";
    };
  };
  s.onpointerup = () => (s.onpointermove = null);
});`,
});

async function main() {
  // Di production tidak ada yang dihapus: hanya boleh saat belum ada listing atau pesanan, dan dengan sandi sendiri.
  // Akun sungguhan yang sudah mendaftar tetap utuh.
  const live = process.env.NEON_BRANCH === "production";
  if (live && (!process.env.SEED_PASSWORD || (await prisma.paket.count()) || (await prisma.order.count()) || (await prisma.kategori.count())))
    throw new Error("Seed dibatalkan: production sudah berisi listing, pesanan, atau gaya, atau SEED_PASSWORD belum diisi.");
  if (!live) await bersihkan();
  const hash = await bcrypt.hash(process.env.SEED_PASSWORD || "password123", 10);

  // ---------- 1. Kategori ----------
  await prisma.kategori.createMany({
    data: [{ nama: "Anime" }, { nama: "Semi-realis" }, { nama: "Chibi" }],
  });

  // ---------- 2. User ----------
  // Rina: slot 6 (masih ada sisa → dipakai untuk uji alur berhasil)
  // Bima: slot 2 (akan penuh → dipakai untuk uji negatif "slot penuh")
  await prisma.user.createMany({
    data: [
      { nama: "Rina Ilustrasi", email: "rina@komisio.test", password: hash, role: "ARTIS", slotMaks: 6 },
      { nama: "Bima Art", email: "bima@komisio.test", password: hash, role: "ARTIS", slotMaks: 2 },
      { nama: "Andi Pratama", email: "andi@komisio.test", password: hash, role: "BUYER" },
      { nama: "Sari Lestari", email: "sari@komisio.test", password: hash, role: "BUYER" },
      { nama: "Dewi Anggraini", email: "dewi@komisio.test", password: hash, role: "BUYER" },
      { nama: "Admin Komisio", email: "admin@komisio.test", password: hash, role: "ADMIN" },
    ],
  });
  const users = await prisma.user.findMany();
  const user = (email: string) => users.find((u) => u.email === email)!;
  const rina = user("rina@komisio.test");
  const bima = user("bima@komisio.test");

  // ---------- 3. Listing, profil, metode bayar, add-on ----------
  const semuaKategori = await prisma.kategori.findMany();
  const gaya = (nama: string) => semuaKategori.find((k) => k.nama === nama)!.id;
  /** Salin fixtures/karya-<n>.jpg menjadi gambar publik milik artis. */
  const karya = (artisId: number, n: number) => seedFile(`karya-${n}.jpg`, `uploads/publik/u${artisId}-seed-${n}.jpg`);
  const [r1, r3, r4] = await Promise.all([1, 3, 4].map((n) => karya(rina.id, n)));
  const [b2, b5, b6] = await Promise.all([2, 5, 6].map((n) => karya(bima.id, n)));

  await prisma.paket.createMany({
    data: [
      {
        artisId: rina.id, nama: "Headshot chibi untuk avatar", harga: 100000, kuotaRevisiPerTahap: 2, targetHariPerTahap: 3,
        kategoriId: gaya("Chibi"), gambar: [r3, r1],
        deskripsi: "Satu karakter chibi dari kepala sampai bahu, dibuat supaya tetap jelas di ukuran kecil. Cocok untuk foto profil dan stiker.",
        termasuk: "1 karakter, kepala sampai bahu\nPNG transparan 3000 × 3000 piksel\nLatar polos satu warna",
        hakPakai: "Pemakaian pribadi. Untuk dijual atau iklan, hubungi artis dulu.",
        pertanyaan: PERTANYAAN.avatar,
      },
      {
        artisId: rina.id, nama: "Halfbody karakter anime", harga: 200000, kuotaRevisiPerTahap: 2, targetHariPerTahap: 4,
        kategoriId: gaya("Anime"), gambar: [r1, r4],
        deskripsi: "Karakter orisinal atau fanart dari kepala sampai pinggang dengan pewarnaan penuh. Ceritakan sifat karaktermu supaya ekspresinya pas.",
        termasuk: "1 karakter sampai pinggang\nPewarnaan penuh\nPNG 4000 × 4000 piksel",
        hakPakai: "Pemakaian pribadi. Untuk dijual atau iklan, hubungi artis dulu.",
        pertanyaan: PERTANYAAN.karakter,
      },
      {
        artisId: rina.id, nama: "Fullbody gaya art nouveau", harga: 350000, kuotaRevisiPerTahap: 3, targetHariPerTahap: 5,
        kategoriId: gaya("Semi-realis"), gambar: [r4, r1],
        deskripsi: "Potret seluruh badan dengan ornamen bunga dan bingkai dekoratif. Cocok untuk kado, sampul, atau cetak poster.",
        termasuk: "1 karakter seluruh badan\nOrnamen dan bingkai\nPNG dan PDF siap cetak A3",
        hakPakai: "Pemakaian pribadi dan cetak untuk diri sendiri.",
        pertanyaan: PERTANYAAN.karakter,
      },
      {
        artisId: bima.id, nama: "Headshot maskot dan hewan", harga: 80000, kuotaRevisiPerTahap: 1, targetHariPerTahap: 2,
        kategoriId: gaya("Chibi"), gambar: [b6, b5],
        deskripsi: "Maskot atau hewan peliharaan dengan bentuk sederhana dan warna berani. Kirim foto hewanmu sebagai referensi.",
        termasuk: "1 hewan atau maskot\nPNG transparan 2500 × 2500 piksel",
        hakPakai: "Pemakaian pribadi dan komunitas.",
        pertanyaan: PERTANYAAN.avatar,
      },
      {
        artisId: bima.id, nama: "Halfbody suasana malam", harga: 150000, kuotaRevisiPerTahap: 2, targetHariPerTahap: 3,
        kategoriId: gaya("Anime"), gambar: [b5, b2],
        deskripsi: "Karakter setengah badan dengan cahaya lampu dan langit senja. Beri tahu tempat yang punya arti buatmu.",
        termasuk: "1 karakter sampai pinggang\nLatar suasana sederhana\nPNG 4000 × 3000 piksel",
        hakPakai: "Pemakaian pribadi.",
        pertanyaan: PERTANYAAN.karakter,
      },
      {
        artisId: bima.id, nama: "Fullbody dengan latar lanskap", harga: 300000, kuotaRevisiPerTahap: 2, targetHariPerTahap: 4, persenDP: 40,
        kategoriId: gaya("Semi-realis"), gambar: [b2, b5],
        deskripsi: "Karakter seluruh badan di pemandangan yang dilukis penuh. Cocok untuk wallpaper dan ilustrasi cerita.",
        termasuk: "1 karakter seluruh badan\nLatar lanskap penuh\nPNG 5000 × 3000 piksel",
        hakPakai: "Pemakaian pribadi dan komersial skala kecil (maksimal 100 cetak).",
        pertanyaan: PERTANYAAN.karakter,
      },
    ],
  });

  await prisma.profilArtis.createMany({
    data: [
      {
        artisId: rina.id, avatar: r1, banner: r4, warna: "#c2410c",
        bio: "Suka menggambar karakter dengan ekspresi kuat dan detail bunga. Biasanya membalas brief dalam satu hari.",
        ketentuan: "Mau: karakter orisinal, fanart, hewan peliharaan, kado.\nTidak: konten dewasa, ujaran kebencian, meniru gaya artis lain tanpa izin.",
        galeri: [{ file: r1, judul: "Angin sore" }, { file: r3, judul: "Kucing musim semi" }, { file: r4, judul: "Lily" }],
        ...PROFIL_STIKER([r1, r3, r4]),
      },
      {
        artisId: bima.id, avatar: b6, banner: b5, warna: "#4338ca",
        bio: "Menggambar tempat dan suasana. Paling senang dengan cahaya senja dan kota kecil.",
        ketentuan: "Mau: maskot, lanskap, karakter dengan latar.\nTidak: mecha dan konten dewasa.",
        galeri: [{ file: b2, judul: "Rumah di bukit" }, { file: b5, judul: "Pulang malam" }, { file: b6, judul: "Es kopi" }],
      },
    ],
  });

  // Data contoh. QR dan nomor rekening ini tidak bisa dipakai membayar.
  for (const artis of [rina, bima]) {
    const qrisPath = `uploads/qris/u${artis.id}-seed.png`;
    await simpan(qrisPath, await QRCode.toBuffer("CONTOH KOMISIO. Bukan QRIS asli.", { margin: 2, width: 600 }));
    await prisma.metodeBayar.createMany({
      data: [
        { artisId: artis.id, jenis: "QRIS", penyedia: "QRIS", atasNama: artis.nama + " (contoh)", qrisPath },
        { artisId: artis.id, jenis: "BANK", penyedia: "Bank Contoh", nomor: "0000000000", atasNama: artis.nama + " (contoh)" },
      ],
    });
  }
  await prisma.addOn.createMany({
    data: [
      { artisId: rina.id, nama: "Background", harga: 50000 },
      { artisId: rina.id, nama: "Karakter tambahan", harga: 100000 },
      { artisId: bima.id, nama: "Background", harga: 40000 },
      { artisId: bima.id, nama: "Karakter tambahan", harga: 80000 },
    ],
  });
  const semuaPaket = await prisma.paket.findMany();
  const semuaAddOn = await prisma.addOn.findMany();

  // ---------- 4. Pesanan ----------
  const pesanan: OrderSeed[] = [
    // --- Milik Rina ---
    {
      // Untuk uji ALUR BERHASIL: Halfbody + Background, artis tinggal menerima
      judul: "OC aku versi armor", buyer: "andi@komisio.test", artis: "rina@komisio.test",
      paket: "Halfbody", kategori: "Anime", addOns: [{ nama: "Background", jumlah: 1 }],
      status: "DIAJUKAN", tahap: "SKETSA", dibuat: 0.2,
    },
    {
      // Menunggu DP: bukti DP sudah diunggah, tinggal diverifikasi artis
      judul: "Avatar Discord", buyer: "sari@komisio.test", artis: "rina@komisio.test",
      paket: "Headshot", kategori: "Chibi",
      status: "MENUNGGU_DP", tahap: "SKETSA", dibuat: 1.5, diterima: 1, dpDiunggah: 0.5,
      batasDP: hariLagi(1),
    },
    {
      judul: "Ilustrasi karakter game", buyer: "dewi@komisio.test", artis: "rina@komisio.test",
      paket: "Fullbody", kategori: "Semi-realis", addOns: [{ nama: "Background", jumlah: 1 }],
      status: "DIKERJAKAN", tahap: "SKETSA", dibuat: 4, diterima: 3.5, dpDiunggah: 3, dpDiverifikasi: 2,
      tahapDimulai: 2,
    },
    {
      // Untuk uji negatif KUOTA REVISI HABIS: paket Halfbody kuota 2, sudah 2x revisi di Lineart
      judul: "Couple art anniversary", buyer: "andi@komisio.test", artis: "rina@komisio.test",
      paket: "Halfbody", kategori: "Anime", addOns: [{ nama: "Karakter tambahan", jumlah: 1 }],
      status: "MENUNGGU_REVIEW", tahap: "LINEART", dibuat: 12, diterima: 11.5, dpDiunggah: 11,
      dpDiverifikasi: 10.5, tahapDimulai: 7, batasReview: hariLagi(2),
      wip: [
        { tahap: "SKETSA", keputusan: "SETUJU", dibuat: 8, diputuskan: 7 },
        { tahap: "LINEART", keputusan: "REVISI", dibuat: 5, diputuskan: 4.5 },
        { tahap: "LINEART", keputusan: "REVISI", dibuat: 3, diputuskan: 2.5 },
        { tahap: "LINEART", keputusan: "MENUNGGU", dibuat: 1 },
      ],
    },
    {
      // Untuk uji negatif AKSES SEBELUM LUNAS: file final ada, status masih Menunggu Pelunasan
      judul: "Headshot vtuber", buyer: "sari@komisio.test", artis: "rina@komisio.test",
      paket: "Headshot", kategori: "Anime",
      status: "MENUNGGU_PELUNASAN", tahap: "FINAL", dibuat: 15, diterima: 14.5, dpDiunggah: 14,
      dpDiverifikasi: 13, tahapDimulai: 4, pelunasanDiunggah: 0.5, fileFinal: true,
      wip: [
        { tahap: "SKETSA", keputusan: "SETUJU", dibuat: 10.5, diputuskan: 10 },
        { tahap: "LINEART", keputusan: "SETUJU", dibuat: 7.5, diputuskan: 7 },
        { tahap: "PEWARNAAN", keputusan: "SETUJU", dibuat: 4.5, diputuskan: 4 },
        { tahap: "FINAL", keputusan: "SETUJU", dibuat: 2, diputuskan: 1 },
      ],
    },
    {
      // Terlambat: tahap Pewarnaan sudah 9 hari, target paket Halfbody 4 hari
      judul: "Fanart kelompok band", buyer: "dewi@komisio.test", artis: "rina@komisio.test",
      paket: "Halfbody", kategori: "Chibi",
      status: "DIKERJAKAN", tahap: "PEWARNAAN", dibuat: 20, diterima: 19.5, dpDiunggah: 19,
      dpDiverifikasi: 18, tahapDimulai: 9,
      wip: [
        { tahap: "SKETSA", keputusan: "SETUJU", dibuat: 15, diputuskan: 14.5 },
        { tahap: "LINEART", keputusan: "SETUJU", dibuat: 10, diputuskan: 9 },
      ],
    },
    {
      judul: "Potret keluarga", buyer: "dewi@komisio.test", artis: "rina@komisio.test",
      paket: "Halfbody", kategori: "Semi-realis", addOns: [{ nama: "Background", jumlah: 1 }],
      status: "SELESAI", tahap: "FINAL", dibuat: 30, diterima: 29.5, dpDiunggah: 29,
      dpDiverifikasi: 28, tahapDimulai: 16, pelunasanDiunggah: 12, pelunasanDiverifikasi: 11, fileFinal: true,
      wip: [
        { tahap: "SKETSA", keputusan: "SETUJU", dibuat: 25.5, diputuskan: 25 },
        { tahap: "LINEART", keputusan: "REVISI", dibuat: 22, diputuskan: 21.5 },
        { tahap: "LINEART", keputusan: "SETUJU", dibuat: 20.5, diputuskan: 20 },
        { tahap: "PEWARNAAN", keputusan: "SETUJU", dibuat: 16.5, diputuskan: 16 },
        { tahap: "FINAL", keputusan: "SETUJU", dibuat: 13.5, diputuskan: 13 },
      ],
    },
    {
      judul: "Logo maskot toko", buyer: "sari@komisio.test", artis: "rina@komisio.test",
      paket: "Fullbody", kategori: "Chibi",
      status: "DITOLAK", tahap: "SKETSA", dibuat: 6,
      akhir: { aksi: "TOLAK_PESANAN", oleh: "ARTIS", pada: 5.5 },
    },
    {
      // Dibatalkan artis karena batas DP lewat → slot sudah dikembalikan
      judul: "Gambar OC fantasy", buyer: "andi@komisio.test", artis: "rina@komisio.test",
      paket: "Headshot", kategori: "Anime",
      status: "DIBATALKAN", tahap: "SKETSA", dibuat: 9, diterima: 8.5, batasDP: hariLalu(6.5),
      akhir: { aksi: "BATALKAN_DP_LEWAT", oleh: "ARTIS", pada: 6 },
    },

    // --- Milik Bima (slotMaks 2 → setelah 2 pesanan aktif di bawah, slot PENUH) ---
    {
      judul: "Karakter RPG", buyer: "andi@komisio.test", artis: "bima@komisio.test",
      paket: "Halfbody", kategori: "Anime",
      status: "DIKERJAKAN", tahap: "LINEART", dibuat: 10, diterima: 9.5, dpDiunggah: 9,
      dpDiverifikasi: 8, tahapDimulai: 4,
      wip: [{ tahap: "SKETSA", keputusan: "SETUJU", dibuat: 5, diputuskan: 4 }],
    },
    {
      // Batas review sudah lewat → artis boleh menekan "Setujui otomatis"
      judul: "Pin-up poster", buyer: "sari@komisio.test", artis: "bima@komisio.test",
      paket: "Fullbody", kategori: "Semi-realis", addOns: [{ nama: "Background", jumlah: 1 }],
      status: "MENUNGGU_REVIEW", tahap: "SKETSA", dibuat: 9, diterima: 8.5, dpDiunggah: 8,
      dpDiverifikasi: 7.5, tahapDimulai: 7.5, batasReview: hariLalu(1),
      wip: [{ tahap: "SKETSA", keputusan: "MENUNGGU", dibuat: 4 }],
    },
    {
      // Untuk uji negatif SLOT PENUH: Bima mencoba menerima pesanan ini
      judul: "Stiker chibi teman", buyer: "dewi@komisio.test", artis: "bima@komisio.test",
      paket: "Headshot", kategori: "Chibi",
      status: "DIAJUKAN", tahap: "SKETSA", dibuat: 1,
    },
    {
      judul: "Hadiah ulang tahun", buyer: "andi@komisio.test", artis: "bima@komisio.test",
      paket: "Headshot", kategori: "Anime",
      status: "SELESAI", tahap: "FINAL", dibuat: 25, diterima: 24.5, dpDiunggah: 24,
      dpDiverifikasi: 23.5, tahapDimulai: 17, pelunasanDiunggah: 15, pelunasanDiverifikasi: 14.5, fileFinal: true,
      wip: [
        { tahap: "SKETSA", keputusan: "SETUJU", dibuat: 22, diputuskan: 21.5 },
        { tahap: "LINEART", keputusan: "SETUJU", dibuat: 20, diputuskan: 19.5 },
        { tahap: "PEWARNAAN", keputusan: "SETUJU", dibuat: 18, diputuskan: 17 },
        { tahap: "FINAL", keputusan: "SETUJU", dibuat: 16, diputuskan: 15.5 },
      ],
    },
  ];

  let nomorTrx = 1000;
  for (const p of pesanan) {
    const buyer = user(p.buyer);
    const artis = user(p.artis);
    const paket = semuaPaket.find((x) => x.artisId === artis.id && x.nama.startsWith(p.paket))!;
    const kategori = semuaKategori.find((k) => k.nama === p.kategori)!;
    const addOns = (p.addOns ?? []).map((a) => {
      const ao = semuaAddOn.find((x) => x.artisId === artis.id && x.nama === a.nama)!;
      return { addOn: ao, jumlah: a.jumlah };
    });

    // Total harga dihitung di sini dari paket + add-on (sama seperti aturan di backend)
    const hargaPaket = Number(paket.harga);
    const totalHarga = hargaPaket + addOns.reduce((s, a) => s + Number(a.addOn.harga) * a.jumlah, 0);
    const nominalDP = Math.round((totalHarga * paket.persenDP) / 100);
    const nominalPelunasan = totalHarga - nominalDP;

    const finalDisetujui = p.wip?.find((w) => w.tahap === "FINAL" && w.keputusan === "SETUJU")?.diputuskan;
    const order = await prisma.order.create({
      data: {
        judul: p.judul,
        buyerId: buyer.id,
        artisId: artis.id,
        paketId: paket.id,
        kategoriId: kategori.id,
        hargaSaatPesan: hargaPaket,
        totalHarga,
        persenDPSaatPesan: paket.persenDP,
        kuotaRevisiSaatPesan: paket.kuotaRevisiPerTahap,
        targetHariSaatPesan: paket.targetHariPerTahap,
        status: p.status,
        tahap: p.tahap,
        deskripsiBrief: "",
        jawaban: await jawabanSeed(paket.pertanyaan, p.judul, buyer.id),
        hakPakaiSaatPesan: paket.hakPakai,
        batasDP: p.batasDP ?? (p.diterima !== undefined ? new Date(hariLalu(p.diterima).getTime() + 2 * HARI) : null),
        batasPelunasan: finalDisetujui !== undefined ? hariLagi(3 - finalDisetujui) : null,
        batasReview: p.batasReview ?? null,
        fileFinalPath: p.fileFinal ? await seedFile("final.jpg", `uploads/final/seed-${nomorTrx}-final.jpg`) : null,
        tahapDimulaiPada: p.tahapDimulai !== undefined ? hariLalu(p.tahapDimulai) : null,
        createdAt: hariLalu(p.dibuat),
        addOns: {
          create: addOns.map((a) => ({
            addOnId: a.addOn.id,
            jumlah: a.jumlah,
            hargaSaatPesan: a.addOn.harga,
          })),
        },
      },
    });

    // ---- Progress (WIP) ----
    for (const [i, w] of (p.wip ?? []).entries()) {
      await prisma.progressUpdate.create({
        data: {
          orderId: order.id,
          tahap: w.tahap,
          gambarPreviewPath: await seedFile(w.tahap.toLowerCase() + ".jpg", `uploads/preview/seed-${order.id}-${i + 1}.jpg`),
          catatanArtis: `WIP ${w.tahap.toLowerCase()} versi ${i + 1}`,
          keputusan: w.keputusan,
          catatanBuyer: w.keputusan === "REVISI" ? "Tolong perbaiki pose tangan dan ekspresi wajah." : null,
          createdAt: hariLalu(w.dibuat),
          diputuskanPada: w.diputuskan !== undefined ? hariLalu(w.diputuskan) : null,
        },
      });
    }

    // ---- Pembayaran ----
    if (p.dpDiunggah !== undefined) {
      await prisma.pembayaran.create({
        data: {
          orderId: order.id,
          jenis: "DP",
          nominal: nominalDP,
          nomorReferensi: `TRX${nomorTrx++}`,
          buktiPath: await seedFile("bukti.jpg", `uploads/bukti/seed-${order.id}-dp.jpg`),
          status: p.dpDiverifikasi !== undefined ? "TERVERIFIKASI" : "MENUNGGU",
          createdAt: hariLalu(p.dpDiunggah),
          diverifikasiPada: p.dpDiverifikasi !== undefined ? hariLalu(p.dpDiverifikasi) : null,
        },
      });
    }
    if (p.pelunasanDiunggah !== undefined) {
      await prisma.pembayaran.create({
        data: {
          orderId: order.id,
          jenis: "PELUNASAN",
          nominal: nominalPelunasan,
          nomorReferensi: `TRX${nomorTrx++}`,
          buktiPath: await seedFile("bukti.jpg", `uploads/bukti/seed-${order.id}-pelunasan.jpg`),
          status: p.pelunasanDiverifikasi !== undefined ? "TERVERIFIKASI" : "MENUNGGU",
          createdAt: hariLalu(p.pelunasanDiunggah),
          diverifikasiPada: p.pelunasanDiverifikasi !== undefined ? hariLalu(p.pelunasanDiverifikasi) : null,
        },
      });
    }

    // ---- Log aktivitas (riwayat perpindahan status) ----
    type Log = { aksi: string; oleh: number; lama: StatusOrder | null; baru: StatusOrder | null; pada: number };
    const logs: Log[] = [{ aksi: "BUAT_PESANAN", oleh: buyer.id, lama: null, baru: "DIAJUKAN", pada: p.dibuat }];
    if (p.diterima !== undefined)
      logs.push({ aksi: "TERIMA_PESANAN", oleh: artis.id, lama: "DIAJUKAN", baru: "MENUNGGU_DP", pada: p.diterima });
    if (p.dpDiunggah !== undefined)
      logs.push({ aksi: "UNGGAH_BUKTI_DP", oleh: buyer.id, lama: "MENUNGGU_DP", baru: "MENUNGGU_DP", pada: p.dpDiunggah });
    if (p.dpDiverifikasi !== undefined)
      logs.push({ aksi: "VERIFIKASI_DP", oleh: artis.id, lama: "MENUNGGU_DP", baru: "DIKERJAKAN", pada: p.dpDiverifikasi });
    for (const w of p.wip ?? []) {
      logs.push({ aksi: `UNGGAH_WIP_${w.tahap}`, oleh: artis.id, lama: "DIKERJAKAN", baru: "MENUNGGU_REVIEW", pada: w.dibuat });
      if (w.keputusan === "SETUJU") {
        const baru: StatusOrder = w.tahap === "FINAL" ? "MENUNGGU_PELUNASAN" : "DIKERJAKAN";
        logs.push({ aksi: `SETUJUI_WIP_${w.tahap}`, oleh: buyer.id, lama: "MENUNGGU_REVIEW", baru, pada: w.diputuskan! });
      } else if (w.keputusan === "REVISI") {
        logs.push({ aksi: `MINTA_REVISI_${w.tahap}`, oleh: buyer.id, lama: "MENUNGGU_REVIEW", baru: "DIKERJAKAN", pada: w.diputuskan! });
      }
    }
    if (p.pelunasanDiunggah !== undefined)
      logs.push({ aksi: "UNGGAH_BUKTI_PELUNASAN", oleh: buyer.id, lama: "MENUNGGU_PELUNASAN", baru: "MENUNGGU_PELUNASAN", pada: p.pelunasanDiunggah });
    if (p.pelunasanDiverifikasi !== undefined)
      logs.push({ aksi: "VERIFIKASI_PELUNASAN", oleh: artis.id, lama: "MENUNGGU_PELUNASAN", baru: "SELESAI", pada: p.pelunasanDiverifikasi });
    if (p.akhir) {
      const lama: StatusOrder = p.diterima !== undefined ? "MENUNGGU_DP" : "DIAJUKAN";
      logs.push({
        aksi: p.akhir.aksi,
        oleh: p.akhir.oleh === "ARTIS" ? artis.id : buyer.id,
        lama,
        baru: p.status,
        pada: p.akhir.pada,
      });
    }
    await prisma.logAktivitas.createMany({
      data: logs.map((l) => ({
        orderId: order.id,
        userId: l.oleh,
        aksi: l.aksi,
        statusLama: l.lama,
        statusBaru: l.baru,
        waktu: hariLalu(l.pada),
      })),
    });
  }

  // ---------- 5. slotTerpakai artis ----------
  // Dihitung dari pesanan yang benar-benar memakai slot, supaya angkanya pasti konsisten.
  for (const artis of [rina, bima]) {
    const terpakai = await prisma.order.count({
      where: { artisId: artis.id, status: { in: STATUS_PAKAI_SLOT } },
    });
    await prisma.user.update({ where: { id: artis.id }, data: { slotTerpakai: terpakai } });
  }

  // ---------- 6. Ulasan dan percakapan ----------
  const selesai = await prisma.order.findMany({ where: { status: "SELESAI" }, orderBy: { id: "asc" } });
  const ULASAN = [
    [5, "Ekspresinya persis seperti yang aku bayangkan. Tiap tahap dikirim sesuai jadwal."],
    [4, "Pewarnaannya bagus. Sketsa pertama agak lama, tapi revisinya cepat."],
    [5, ""],
  ] as const;
  await prisma.ulasan.createMany({
    data: selesai.map((o, i) => ({ orderId: o.id, artisId: o.artisId, nilai: ULASAN[i % 3][0], isi: ULASAN[i % 3][1], createdAt: hariLalu(i + 1) })),
  });
  const ditinjau = await prisma.order.findFirst({ where: { status: "MENUNGGU_REVIEW" } });
  if (ditinjau)
    await prisma.pesan.createMany({
      data: [
        { orderId: ditinjau.id, pengirimId: ditinjau.buyerId, isi: "Halo, warna rambutnya boleh sedikit lebih gelap dari referensi?", createdAt: hariLalu(1.2) },
        { orderId: ditinjau.id, pengirimId: ditinjau.artisId, isi: "Boleh. Aku gelapkan di tahap pewarnaan, ya.", createdAt: hariLalu(1.1) },
      ],
    });

  // Di situs publik, pengunjung harus tahu listing dan ulasan ini contoh.
  if (live)
    for (const u of users.filter((u) => u.email.endsWith("@komisio.test")))
      await prisma.user.update({ where: { id: u.id }, data: { nama: u.nama + " (contoh)" } });

  const ringkas = await prisma.order.groupBy({ by: ["status"], _count: { _all: true }, orderBy: { status: "asc" } });
  console.log("Seed selesai. Jumlah pesanan per status:");
  for (const r of ringkas) console.log(`  ${r.status.padEnd(20)} ${r._count._all}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
