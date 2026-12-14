import type { RequestHandler } from "express";
import { Prisma, type JenisPembayaran } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { ambilFile, pathDb } from "../lib/upload";
import {
  ambilPesananMilik,
  catatLog,
  hitungDP,
  kembalikanSlot,
  parseId,
  pastikanStatus,
  ubahStatusBersyarat,
} from "../services/order.helpers";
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
  const jenis: JenisPembayaran = order.status === "MENUNGGU_DP" ? "DP" : "PELUNASAN";

  const bukti = ambilFile(req, "bukti");
  const nomorReferensi = typeof req.body?.nomorReferensi === "string" ? req.body.nomorReferensi.trim() : "";
  const errors: Record<string, string> = {};
  if (!bukti) errors.bukti = "Bukti transfer wajib diunggah";
  if (!nomorReferensi) errors.nomorReferensi = "Nomor referensi transfer wajib diisi";
  if (Object.keys(errors).length > 0) throw new HttpError(400, "Input tidak valid", errors);

  const [menunggu, refDipakai, dpTerverifikasi] = await Promise.all([
    prisma.pembayaran.count({ where: { orderId: id, jenis, status: "MENUNGGU" } }),
    prisma.pembayaran.findUnique({ where: { nomorReferensi } }),
    prisma.pembayaran.aggregate({
      where: { orderId: id, jenis: "DP", status: "TERVERIFIKASI" },
      _sum: { nominal: true },
    }),
  ]);
  if (menunggu > 0) {
    throw new HttpError(409, `Bukti ${jenis} sebelumnya masih menunggu verifikasi artis`);
  }
  if (refDipakai) {
    throw new HttpError(409, "Nomor referensi sudah pernah dipakai", { nomorReferensi: "Sudah dipakai" });
  }

  const sudahDibayar = dpTerverifikasi._sum.nominal ?? new Prisma.Decimal(0);
  const nominal = jenis === "DP" ? hitungDP(order.totalHarga, order.persenDPSaatPesan) : order.totalHarga.sub(sudahDibayar);
  // Total yang dibayar tidak boleh melebihi totalHarga
  if (nominal.lte(0) || sudahDibayar.add(nominal).gt(order.totalHarga)) {
    throw new HttpError(409, "Nominal pembayaran melebihi total harga pesanan");
  }

  const pembayaran = await prisma.$transaction(async (tx) => {
    // Lock the order before checking pending payments to serialize simultaneous uploads.
    await ubahStatusBersyarat(tx, id, { status: order.status }, { updatedAt: new Date() });
    const pending = await tx.pembayaran.count({ where: { orderId: id, jenis, status: "MENUNGGU" } });
    if (pending) throw new HttpError(409, `Bukti ${jenis} masih menunggu verifikasi artis`);
    const p = await tx.pembayaran.create({
      data: { orderId: id, jenis, nominal, nomorReferensi, buktiPath: pathDb(bukti!) },
    });
    await catatLog(tx, {
      orderId: id,
      userId: req.user!.id,
      aksi: `UNGGAH_BUKTI_${jenis}`,
      statusLama: order.status,
      statusBaru: order.status,
    });
    return p;
  });

  res.status(201).json({
    success: true,
    message: `Bukti ${jenis} terkirim. Menunggu verifikasi artis.`,
    data: pembayaran,
  });
};

/** Ambil pembayaran milik pesanan ini yang masih MENUNGGU. */
async function ambilPembayaranMenunggu(orderId: number, paymentId: number) {
  const p = await prisma.pembayaran.findUnique({ where: { id: paymentId } });
  if (!p || p.orderId !== orderId) throw new HttpError(404, "Pembayaran tidak ditemukan pada pesanan ini");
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
  const statusBaru = p.jenis === "DP" ? "DIKERJAKAN" : "SELESAI";
  const sekarang = new Date();

  await prisma.$transaction(async (tx) => {
    // (1) Pembayaran → TERVERIFIKASI (hanya jika masih MENUNGGU)
    const r = await tx.pembayaran.updateMany({
      where: { id: paymentId, status: "MENUNGGU" },
      data: { status: "TERVERIFIKASI", diverifikasiPada: sekarang },
    });
    if (r.count === 0) throw new HttpError(409, "Pembayaran ini sudah diproses");

    // (2) Order pindah status
    await ubahStatusBersyarat(
      tx,
      id,
      { status: statusHarus },
      p.jenis === "DP"
        ? { status: "DIKERJAKAN", tahap: "SKETSA", tahapDimulaiPada: sekarang }
        : { status: "SELESAI" },
    );

    // (3) Pelunasan → slot artis kembali
    if (p.jenis === "PELUNASAN") await kembalikanSlot(tx, order.artisId);

    // (4) log
    await catatLog(tx, {
      orderId: id,
      userId: req.user!.id,
      aksi: `VERIFIKASI_${p.jenis}`,
      statusLama: statusHarus,
      statusBaru,
    });
  });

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
