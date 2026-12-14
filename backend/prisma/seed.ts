// =====================================================================
// Seed data Komisio
// Jalankan: npx prisma db seed   (atau: npx prisma migrate reset)
//
// Isi: 3 kategori, 2 artis, 3 pembeli, paket & add-on tiap artis,
//      13 pesanan di semua status, lengkap dengan WIP, pembayaran, dan log.
// Semua akun memakai password: password123
// =====================================================================
import "dotenv/config";
import bcrypt from "bcryptjs";
import { copyFile, mkdir } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  type StatusOrder,
  type Tahap,
  type Keputusan,
} from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

// ---------- Helper waktu ----------
const SEKARANG = new Date();

async function seedFile(name: string, target: string) {
  await copyFile(new URL("./fixtures/" + name, import.meta.url), target);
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
  await prisma.logAktivitas.deleteMany();
  await prisma.pembayaran.deleteMany();
  await prisma.progressUpdate.deleteMany();
  await prisma.orderAddOn.deleteMany();
  await prisma.order.deleteMany();
  await prisma.addOn.deleteMany();
  await prisma.paket.deleteMany();
  await prisma.kategori.deleteMany();
  await prisma.user.deleteMany();
  // Reset nomor id agar selalu mulai dari 1 setiap kali seed dijalankan
  await prisma.$executeRawUnsafe(
    `TRUNCATE "LogAktivitas","Pembayaran","ProgressUpdate","OrderAddOn","Order","AddOn","Paket","Kategori","User" RESTART IDENTITY CASCADE`,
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

async function main() {
  await Promise.all(["preview", "bukti", "final"].map(folder => mkdir("uploads/" + folder, { recursive: true })));
  await bersihkan();
  const hash = await bcrypt.hash("password123", 10);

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
    ],
  });
  const users = await prisma.user.findMany();
  const user = (email: string) => users.find((u) => u.email === email)!;
  const rina = user("rina@komisio.test");
  const bima = user("bima@komisio.test");

  // ---------- 3. Paket & AddOn ----------
  await prisma.paket.createMany({
    data: [
      { artisId: rina.id, nama: "Headshot", harga: 100000, kuotaRevisiPerTahap: 2, targetHariPerTahap: 3 },
      { artisId: rina.id, nama: "Halfbody", harga: 200000, kuotaRevisiPerTahap: 2, targetHariPerTahap: 4 },
      { artisId: rina.id, nama: "Fullbody", harga: 350000, kuotaRevisiPerTahap: 3, targetHariPerTahap: 5 },
      { artisId: bima.id, nama: "Headshot", harga: 80000, kuotaRevisiPerTahap: 1, targetHariPerTahap: 2 },
      { artisId: bima.id, nama: "Halfbody", harga: 150000, kuotaRevisiPerTahap: 2, targetHariPerTahap: 3 },
      { artisId: bima.id, nama: "Fullbody", harga: 300000, kuotaRevisiPerTahap: 2, targetHariPerTahap: 4, persenDP: 40 },
    ],
  });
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
  const semuaKategori = await prisma.kategori.findMany();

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
    const paket = semuaPaket.find((x) => x.artisId === artis.id && x.nama === p.paket)!;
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
        deskripsiBrief: `Brief untuk "${p.judul}". Referensi dan detail karakter terlampir.`,
        batasDP: p.batasDP ?? (p.diterima !== undefined ? new Date(hariLalu(p.diterima).getTime() + 2 * HARI) : null),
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
