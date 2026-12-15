import { randomBytes } from "node:crypto";
import type { RequestHandler } from "express";
import { type Order, type Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { ambilFile, pathDb } from "../lib/upload";
import { BANK_VA, buatTagihan, modeGateway, tandaTanganSah, type Tagihan } from "../services/gateway";
import { ambilPesananMilik, catatLog, parseId, pastikanStatus, ubahStatusBersyarat } from "../services/order.helpers";
import { kewajiban, segarkanPesanan, segarkanTagihan, terimaPembayaran } from "../services/pembayaran";
import { HttpError } from "../utils/http-error";

// ---------------------------------------------------------------------
// POST /orders/:id/payments — BUYER mengunggah bukti transfer
//   multipart: bukti (file), nomorReferensi
//   Jenis ditentukan dari status: MENUNGGU_DP → DP, MENUNGGU_PELUNASAN → PELUNASAN.
//   Nominal dihitung backend: DP = totalHarga × persenDP%, pelunasan = totalHarga − DP terverifikasi.
// ---------------------------------------------------------------------
export const unggahPembayaran: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["MENUNGGU_DP", "MENUNGGU_PELUNASAN"], "mengunggah bukti pembayaran");
  const jenis = order.status === "MENUNGGU_DP" ? "DP" : "PELUNASAN";

  const bukti = ambilFile(req, "bukti");
  const nomorReferensi = typeof req.body?.nomorReferensi === "string" ? req.body.nomorReferensi.trim() : "";
  const errors: Record<string, string> = {};
  if (!bukti) errors.bukti = "Bukti transfer wajib diunggah";
  if (!nomorReferensi) errors.nomorReferensi = "Nomor referensi transfer wajib diisi";
  if (Object.keys(errors).length > 0) throw new HttpError(400, "Input tidak valid", errors);

  await segarkanPesanan(id);
  if (await prisma.pembayaran.findUnique({ where: { nomorReferensi } })) {
    throw new HttpError(409, "Nomor referensi sudah pernah dipakai", { nomorReferensi: "Sudah dipakai" });
  }
  const { nominal } = await kewajiban(order);

  const pembayaran = await catatPembayaranBaru(order, req.user!.id, `UNGGAH_BUKTI_${jenis}`, {
    jenis,
    nominal,
    nomorReferensi,
    buktiPath: pathDb(bukti!),
  });

  res.status(201).json({
    success: true,
    message: `Bukti ${jenis} terkirim. Menunggu verifikasi artis.`,
    data: pembayaran,
  });
};

/** Simpan pembayaran baru. Baris pesanan dikunci dulu supaya dua kiriman bersamaan tidak lolos keduanya. */
function catatPembayaranBaru(
  order: Order,
  userId: number,
  aksi: string,
  data: Omit<Prisma.PembayaranUncheckedCreateInput, "orderId">,
) {
  return prisma.$transaction(async (tx) => {
    await ubahStatusBersyarat(tx, order.id, { status: order.status }, { updatedAt: new Date() });
    const menunggu = await tx.pembayaran.findFirst({ where: { orderId: order.id, jenis: data.jenis, status: "MENUNGGU" } });
    if (menunggu)
      throw new HttpError(
        409,
        menunggu.cara === "MANUAL"
          ? `Bukti ${data.jenis} masih menunggu verifikasi artis`
          : "Masih ada tagihan yang aktif. Bayar atau ganti metodenya dulu.",
      );
    const p = await tx.pembayaran.create({ data: { ...data, orderId: order.id } });
    await catatLog(tx, { orderId: order.id, userId, aksi, statusLama: order.status, statusBaru: order.status });
    return p;
  });
}

// ---------------------------------------------------------------------
// GET /orders/:id/cara-bayar — pilihan pembayaran untuk tagihan yang sedang berjalan
// ---------------------------------------------------------------------
export const caraBayar: RequestHandler = async (req, res) => {
  const order = await ambilPesananMilik(parseId(req.params.id), req.user!);
  pastikanStatus(order, ["MENUNGGU_DP", "MENUNGGU_PELUNASAN"], "membayar");
  const [{ jenis, nominal }, metode] = await Promise.all([
    kewajiban(order),
    prisma.metodeBayar.findMany({ where: { artisId: order.artisId }, orderBy: { id: "asc" } }),
  ]);
  res.json({ success: true, data: { jenis, nominal, gateway: modeGateway(), bank: BANK_VA, metode } });
};

// ---------------------------------------------------------------------
// POST /orders/:id/tagihan { cara: "QRIS" | "VA", bank? } — buat tagihan gateway
// ---------------------------------------------------------------------
export const buatTagihanPesanan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const { cara, bank } = req.body ?? {};
  const mode = modeGateway();
  if (!mode) throw new HttpError(409, "Pembayaran otomatis belum aktif. Pakai transfer ke artis.");
  if (cara !== "QRIS" && cara !== "VA") throw new HttpError(400, "Pilih metode pembayaran.");
  if (cara === "VA" && !BANK_VA.includes(bank)) throw new HttpError(400, "Pilih bank untuk virtual account.");

  await ambilPesananMilik(id, req.user!);
  await segarkanPesanan(id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["MENUNGGU_DP", "MENUNGGU_PELUNASAN"], "membayar");
  const { jenis, nominal } = await kewajiban(order);
  if (!nominal.isInteger()) throw new HttpError(409, "Nominal pesanan ini memiliki desimal. Pakai transfer ke artis.");

  const menit = cara === "QRIS" ? 15 : 24 * 60;
  const ref = `KMS-${id}-${jenis === "DP" ? "DP" : "LNS"}-${randomBytes(6).toString("hex")}`;
  const baris = await catatPembayaranBaru(order, req.user!.id, `BUAT_TAGIHAN_${cara}`, {
    jenis,
    nominal,
    cara,
    nomorReferensi: ref,
    tagihan: { mode },
    kedaluwarsaPada: new Date(Date.now() + menit * 60_000),
  });
  try {
    const tagihan = await buatTagihan({ ref, nominal: nominal.toNumber(), cara, bank, menit });
    const data = await prisma.pembayaran.update({ where: { id: baris.id }, data: { tagihan } });
    res.status(201).json({ success: true, message: "Tagihan siap dibayar.", data });
  } catch (err) {
    // Barisnya tetap disimpan: kalau Midtrans ternyata menerima tagihan, webhook masih bisa mencocokkannya.
    await prisma.pembayaran.updateMany({ where: { id: baris.id, status: "MENUNGGU" }, data: { status: "KEDALUWARSA" } });
    throw err;
  }
};

async function ambilTagihan(req: Parameters<RequestHandler>[0]) {
  const id = parseId(req.params.id);
  await ambilPesananMilik(id, req.user!);
  const p = await prisma.pembayaran.findUnique({ where: { id: parseId(req.params.paymentId, "ID pembayaran") } });
  if (!p || p.orderId !== id || p.cara === "MANUAL") throw new HttpError(404, "Tagihan tidak ditemukan pada pesanan ini");
  return p;
}

// POST /orders/:id/payments/:paymentId/cek — pembeli meminta status terbaru
export const cekTagihan: RequestHandler = async (req, res) => {
  const p = await ambilTagihan(req);
  await segarkanTagihan(p).catch((err) => {
    console.error("Cek tagihan gagal:", err.message);
    throw new HttpError(502, "Status pembayaran belum bisa dicek. Coba lagi sebentar lagi.");
  });
  const data = await prisma.pembayaran.findUniqueOrThrow({ where: { id: p.id } });
  res.json({ success: true, message: data.status === "MENUNGGU" ? "Pembayaran belum masuk." : "Status diperbarui.", data });
};

// POST /orders/:id/payments/:paymentId/tutup — pembeli ganti metode
export const tutupTagihanPesanan: RequestHandler = async (req, res) => {
  const p = await ambilTagihan(req);
  if (p.status !== "MENUNGGU") throw new HttpError(409, "Tagihan ini sudah tidak aktif.");
  await segarkanTagihan(p, true).catch((err) => {
    if (err instanceof HttpError) throw err;
    throw new HttpError(502, "Tagihan belum bisa ditutup. Coba lagi sebentar lagi.");
  });
  const data = await prisma.pembayaran.findUniqueOrThrow({ where: { id: p.id } });
  res.json({
    success: true,
    message: data.status === "TERVERIFIKASI" ? "Pembayaran sudah masuk." : "Tagihan ditutup. Pilih metode lain.",
    data,
  });
};

// POST /orders/:id/payments/:paymentId/simulasi — hanya untuk tagihan mode latihan
export const simulasikanLunas: RequestHandler = async (req, res) => {
  const p = await ambilTagihan(req);
  if (modeGateway() !== "simulasi" || (p.tagihan as Tagihan | null)?.mode !== "simulasi")
    throw new HttpError(404, "Simulasi pembayaran tidak aktif");
  await segarkanTagihan(p);
  const terbaru = await prisma.pembayaran.findUniqueOrThrow({ where: { id: p.id } });
  if (terbaru.status !== "MENUNGGU") throw new HttpError(409, "Tagihan ini sudah tidak aktif.");
  await terimaPembayaran(terbaru, req.user!.id);
  res.json({ success: true, message: "Simulasi pembayaran berhasil." });
};

// ---------------------------------------------------------------------
// POST /pembayaran/notifikasi — webhook Midtrans (publik, diperiksa lewat signature_key)
//   Isi notifikasi tidak langsung dipercaya: status dibaca ulang dari server Midtrans.
// ---------------------------------------------------------------------
export const notifikasiMidtrans: RequestHandler = async (req, res) => {
  if (!tandaTanganSah(req.body)) throw new HttpError(403, "Tanda tangan notifikasi tidak valid");
  const p = await prisma.pembayaran.findUnique({ where: { nomorReferensi: String(req.body.order_id) } });
  // Gagal menghubungi Midtrans → 500, supaya notifikasi dikirim ulang.
  if (p && p.cara !== "MANUAL") await segarkanTagihan(p);
  res.json({ success: true });
};

/** Ambil bukti transfer manual milik pesanan ini yang masih MENUNGGU. */
async function ambilPembayaranMenunggu(orderId: number, paymentId: number) {
  const p = await prisma.pembayaran.findUnique({ where: { id: paymentId } });
  if (!p || p.orderId !== orderId) throw new HttpError(404, "Pembayaran tidak ditemukan pada pesanan ini");
  if (p.cara !== "MANUAL") throw new HttpError(409, "Pembayaran ini diverifikasi otomatis oleh sistem");
  if (p.status !== "MENUNGGU") throw new HttpError(409, `Pembayaran ini sudah ${p.status}`);
  return p;
}

// ---------------------------------------------------------------------
// POST /orders/:id/payments/:paymentId/verify — ARTIS memverifikasi
//   DP        : MENUNGGU_DP → DIKERJAKAN (tahap SKETSA dimulai)
//   PELUNASAN : MENUNGGU_PELUNASAN → SELESAI, slot kembali [T3]
// ---------------------------------------------------------------------
export const verifikasiPembayaran: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const paymentId = parseId(req.params.paymentId, "ID pembayaran");
  const order = await ambilPesananMilik(id, req.user!);
  const p = await ambilPembayaranMenunggu(id, paymentId);

  const statusHarus = p.jenis === "DP" ? "MENUNGGU_DP" : "MENUNGGU_PELUNASAN";
  pastikanStatus(order, [statusHarus], `memverifikasi ${p.jenis}`);
  await terimaPembayaran(p, req.user!.id);

  const data = await prisma.order.findUnique({ where: { id } });
  res.json({
    success: true,
    message: p.jenis === "DP" ? "DP terverifikasi. Pengerjaan dimulai dari tahap SKETSA." : "Pelunasan terverifikasi. Pesanan selesai.",
    data,
  });
};

// POST /orders/:id/payments/:paymentId/reject — ARTIS menolak bukti, status pesanan tetap
export const tolakPembayaran: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const paymentId = parseId(req.params.paymentId, "ID pembayaran");
  const order = await ambilPesananMilik(id, req.user!);
  const p = await ambilPembayaranMenunggu(id, paymentId);

  const pembayaran = await prisma.$transaction(async (tx) => {
    const r = await tx.pembayaran.updateMany({
      where: { id: paymentId, status: "MENUNGGU" },
      data: { status: "DITOLAK" },
    });
    if (r.count === 0) throw new HttpError(409, "Pembayaran ini sudah diproses");
    await catatLog(tx, {
      orderId: id,
      userId: req.user!.id,
      aksi: `TOLAK_BUKTI_${p.jenis}`,
      statusLama: order.status,
      statusBaru: order.status,
    });
    return tx.pembayaran.findUnique({ where: { id: paymentId } });
  });

  res.json({ success: true, message: `Bukti ${p.jenis} ditolak. Pembeli dapat mengunggah ulang.`, data: pembayaran });
};
