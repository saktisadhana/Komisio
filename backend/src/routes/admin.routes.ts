import { Router, type RequestHandler } from "express";
import type { Prisma, StatusOrder } from "../generated/prisma/client";
import { hapus as hapusBerkas } from "../lib/berkas";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middlewares/auth";
import { beriTahu } from "../services/notifikasi";
import { catatLog, kembalikanSlot, parseId, ubahStatusBersyarat, type Tx } from "../services/order.helpers";
import { segarkanPesanan } from "../services/pembayaran";
import { HttpError } from "../utils/http-error";

// Semua endpoint di sini khusus ADMIN, dan setiap perubahan tercatat di LogAdmin.
export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));

const BERJALAN: StatusOrder[] = ["MENUNGGU_DP", "DIKERJAKAN", "MENUNGGU_REVIEW", "MENUNGGU_PELUNASAN"]; // memakai slot artis
const cari = (q: unknown) => (typeof q === "string" ? q.trim().slice(0, 100) : "");
const mirip = (s: string) => ({ contains: s, mode: "insensitive" as const });

function alasanDari(body: unknown) {
  const alasan = (body as { alasan?: unknown })?.alasan;
  if (typeof alasan !== "string" || alasan.trim().length < 5 || alasan.trim().length > 500)
    throw new HttpError(400, "Tulis alasan 5–500 karakter. Pengguna yang terkait akan membacanya.");
  return alasan.trim();
}

/** Jalankan tindakan dan catat di LogAdmin dalam satu transaksi. */
const tindakan =
  (aksi: string, jenis: string, jalankan: (tx: Tx, id: number, alasan: string, adminId: number) => Promise<void>): RequestHandler =>
  async (req, res) => {
    const id = parseId(req.params.id);
    const alasan = alasanDari(req.body);
    await prisma.$transaction(async (tx) => {
      await jalankan(tx, id, alasan, req.user!.id);
      await tx.logAdmin.create({ data: { adminId: req.user!.id, aksi, sasaran: `${jenis} #${id}`, alasan } });
    });
    res.json({ success: true, message: "Tersimpan." });
  };

// --- Ringkasan dan daftar ---
const perluDitinjau = {
  logs: { some: { aksi: "PEMBAYARAN_PERLU_DITINJAU" } },
  pengembalian: { none: {} },
} satisfies Prisma.OrderWhereInput;

adminRouter.get("/ringkas", async (_req, res) => {
  const [laporan, ditinjau] = await Promise.all([
    prisma.laporan.count({ where: { selesaiPada: null } }),
    prisma.order.count({ where: perluDitinjau }),
  ]);
  res.json({ success: true, data: { laporan, ditinjau } });
});

adminRouter.get("/laporan", async (req, res) => {
  const selesai = req.query.selesai === "1";
  const data = await prisma.laporan.findMany({
    where: { selesaiPada: selesai ? { not: null } : null },
    orderBy: { createdAt: selesai ? "desc" : "asc" },
    take: 50,
    include: { pelapor: { select: { id: true, nama: true, email: true, role: true } } },
  });
  // Ulasan dikenali lewat nomor pesanan; halaman yang perlu dibuka adalah profil artisnya.
  const ulasan = await prisma.ulasan.findMany({
    where: { orderId: { in: data.filter((l) => l.jenis === "ULASAN").map((l) => l.targetId) } },
  });
  res.json({ success: true, data: data.map((l) => ({ ...l, ulasan: l.jenis === "ULASAN" ? (ulasan.find((u) => u.orderId === l.targetId) ?? null) : undefined })) });
});

adminRouter.get("/pesanan", async (req, res) => {
  const s = cari(req.query.search);
  const nomor = Number(s.replace("#", ""));
  const data = await prisma.order.findMany({
    where:
      req.query.ditinjau === "1"
        ? perluDitinjau
        : s
          ? { OR: [...(Number.isInteger(nomor) && nomor > 0 && nomor < 2 ** 31 ? [{ id: nomor }] : []), { judul: mirip(s) }, { buyer: { nama: mirip(s) } }, { artis: { nama: mirip(s) } }] }
          : {},
    orderBy: { id: "desc" },
    take: 50,
    select: {
      id: true, judul: true, status: true, totalHarga: true, createdAt: true,
      buyer: { select: { nama: true } }, artis: { select: { nama: true } },
    },
  });
  res.json({ success: true, data });
});

adminRouter.get("/akun", async (req, res) => {
  const s = cari(req.query.search);
  const data = await prisma.user.findMany({
    where: s ? { OR: [{ nama: mirip(s) }, { email: mirip(s) }] } : {},
    orderBy: { id: "desc" },
    take: 50,
    select: {
      id: true, nama: true, email: true, role: true, createdAt: true, ditutupPada: true, alasanTutup: true,
      profil: { select: { avatar: true } },
      _count: {
        select: {
          ordersAsBuyer: { where: { status: { in: BERJALAN } } },
          ordersAsArtis: { where: { status: { in: BERJALAN } } },
        },
      },
    },
  });
  res.json({ success: true, data: data.map(({ _count, ...u }) => ({ ...u, pesananBerjalan: _count.ordersAsBuyer + _count.ordersAsArtis })) });
});

adminRouter.get("/listing", async (req, res) => {
  const s = cari(req.query.search);
  const data = await prisma.paket.findMany({
    where: s ? { OR: [{ nama: mirip(s) }, { artis: { nama: mirip(s) } }] } : {},
    orderBy: { id: "desc" },
    take: 50,
    select: { id: true, nama: true, gambar: true, terbit: true, ditahan: true, artis: { select: { id: true, nama: true } } },
  });
  res.json({ success: true, data });
});

adminRouter.get("/riwayat", async (_req, res) => {
  const data = await prisma.logAdmin.findMany({ orderBy: { id: "desc" }, take: 100, include: { admin: { select: { nama: true } } } });
  res.json({ success: true, data });
});

// --- Laporan ---
adminRouter.post("/laporan/:id/selesai", tindakan("SELESAIKAN_LAPORAN", "Laporan", async (tx, id, jawaban) => {
  const r = await tx.laporan.updateMany({ where: { id, selesaiPada: null }, data: { jawaban, selesaiPada: new Date() } });
  if (!r.count) throw new HttpError(409, "Laporan ini sudah ditangani.");
  const l = await tx.laporan.findUniqueOrThrow({ where: { id } });
  await beriTahu(tx, [{
    userId: l.pelaporId, judul: "Laporanmu sudah dijawab", isi: jawaban,
    tautan: l.jenis === "PESANAN" ? "/orders/" + l.targetId : "/notifikasi",
  }]);
}));

// --- Akun ---
adminRouter.post("/akun/:id/tutup", tindakan("TUTUP_AKUN", "Akun", async (tx, id, alasanTutup) => {
  const r = await tx.user.updateMany({ where: { id, role: { not: "ADMIN" }, ditutupPada: null }, data: { ditutupPada: new Date(), alasanTutup } });
  if (!r.count) throw new HttpError(409, "Akun tidak ditemukan, sudah ditutup, atau milik admin.");
  await tx.paket.updateMany({ where: { artisId: id }, data: { terbit: false } });
  await tx.langgananPush.deleteMany({ where: { userId: id } });
}));
adminRouter.post("/akun/:id/buka", tindakan("BUKA_AKUN", "Akun", async (tx, id) => {
  await tx.user.update({ where: { id }, data: { ditutupPada: null, alasanTutup: null } });
}));

// --- Konten ---
adminRouter.post("/listing/:id/turunkan", tindakan("TURUNKAN_LISTING", "Listing", async (tx, id, ditahan) => {
  const p = await tx.paket.update({ where: { id }, data: { terbit: false, ditahan } });
  await beriTahu(tx, [{ userId: p.artisId, judul: "Listingmu diturunkan pengelola Komisio", isi: `${p.nama}. Alasan: ${ditahan}`, tautan: "/katalog" }]);
}));
adminRouter.post("/listing/:id/pulihkan", tindakan("PULIHKAN_LISTING", "Listing", async (tx, id) => {
  const p = await tx.paket.update({ where: { id }, data: { ditahan: null } });
  await beriTahu(tx, [{ userId: p.artisId, judul: "Listingmu boleh diterbitkan lagi", isi: p.nama, tautan: "/katalog/listing/" + id }]);
}));
adminRouter.post("/ulasan/:id/sembunyikan", tindakan("SEMBUNYIKAN_ULASAN", "Ulasan pesanan", async (tx, orderId, alasan) => {
  const u = await tx.ulasan.update({ where: { orderId }, data: { disembunyikan: true }, include: { order: { select: { buyerId: true } } } });
  await beriTahu(tx, [{ userId: u.order.buyerId, judul: "Ulasanmu disembunyikan pengelola Komisio", isi: "Alasan: " + alasan, tautan: "/orders/" + orderId }]);
}));
adminRouter.post("/ulasan/:id/tampilkan", tindakan("TAMPILKAN_ULASAN", "Ulasan pesanan", async (tx, orderId) => {
  await tx.ulasan.update({ where: { orderId }, data: { disembunyikan: false } });
}));
// Permanen: isi profil dan gambarnya dihapus, termasuk dari penyimpanan.
adminRouter.post("/profil/:id/kosongkan", async (req, res, next) => {
  const artisId = parseId(req.params.id);
  const profil = await prisma.profilArtis.findUnique({ where: { artisId } });
  if (!profil) throw new HttpError(404, "Profil ini sudah kosong.");
  await tindakan("KOSONGKAN_PROFIL", "Profil artis", async (tx, id, alasan) => {
    await tx.profilArtis.delete({ where: { artisId: id } });
    await beriTahu(tx, [{ userId: id, judul: "Isi profilmu dihapus pengelola Komisio", isi: "Alasan: " + alasan, tautan: "/profil" }]);
  })(req, res, next);
  const dipakai = (await prisma.paket.findMany({ where: { artisId }, select: { gambar: true } })).flatMap((p) => p.gambar);
  const files = [profil.avatar, profil.banner, ...(profil.galeri as { file: string }[]).map((g) => g.file)];
  for (const file of files) if (file && !dipakai.includes(file)) await hapusBerkas(file).catch(() => {});
});

// --- Pesanan ---
adminRouter.post("/pesanan/:id/batalkan", async (req, res, next) => {
  await segarkanPesanan(parseId(req.params.id)); // tagihan bisa saja baru dibayar
  return tindakan("BATALKAN_PESANAN", "Pesanan", async (tx, id, alasan, adminId) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id } });
    if (order.status !== "DIAJUKAN" && !BERJALAN.includes(order.status))
      throw new HttpError(409, "Pesanan ini sudah selesai atau dibatalkan.");
    await ubahStatusBersyarat(tx, id, { status: order.status }, { status: "DIBATALKAN" });
    if (BERJALAN.includes(order.status)) await kembalikanSlot(tx, order.artisId);
    await tx.pembayaran.updateMany({ where: { orderId: id, status: "MENUNGGU", cara: "MANUAL" }, data: { status: "DITOLAK" } });
    await tx.pesan.create({ data: { orderId: id, pengirimId: adminId, isi: "Pesanan dibatalkan. Alasan: " + alasan } });
    await catatLog(tx, { orderId: id, userId: adminId, aksi: "ADMIN_BATALKAN", statusLama: order.status, statusBaru: "DIBATALKAN" });
  })(req, res, next);
});

// Mencatat transfer yang SUDAH dilakukan admin. Komisio tidak memindahkan uang sendiri.
adminRouter.post("/pesanan/:id/pengembalian", async (req, res, next) => {
  const { nominal, nomorReferensi } = req.body ?? {};
  if (!Number.isInteger(nominal) || nominal < 1) throw new HttpError(400, "Isi nominal dalam rupiah, tanpa koma.", { nominal: "Harus bilangan bulat" });
  if (typeof nomorReferensi !== "string" || !nomorReferensi.trim() || nomorReferensi.length > 80)
    throw new HttpError(400, "Isi nomor referensi transfer.", { nomorReferensi: "Wajib diisi" });
  return tindakan("CATAT_PENGEMBALIAN", "Pesanan", async (tx, id, catatan, adminId) => {
    await tx.$queryRaw`SELECT 1 FROM "Order" WHERE id = ${id} FOR UPDATE`; // dua admin tidak bisa melewati batas bersamaan
    const order = await tx.order.findUniqueOrThrow({ where: { id } });
    const masuk = await tx.pembayaran.aggregate({ where: { orderId: id, status: "TERVERIFIKASI" }, _sum: { nominal: true } });
    const keluar = await tx.pengembalian.aggregate({ where: { orderId: id }, _sum: { nominal: true } });
    const sisa = Number(masuk._sum.nominal ?? 0) - Number(keluar._sum.nominal ?? 0);
    if (nominal > sisa) throw new HttpError(409, `Nominal melebihi dana yang belum dikembalikan (Rp${sisa.toLocaleString("id-ID")}).`);
    await tx.pengembalian.create({ data: { orderId: id, nominal, nomorReferensi: nomorReferensi.trim(), catatan, adminId } });
    await catatLog(tx, { orderId: id, userId: adminId, aksi: "ADMIN_PENGEMBALIAN", statusLama: order.status, statusBaru: order.status });
  })(req, res, next);
});
