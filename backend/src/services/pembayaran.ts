import { Prisma, type JenisPembayaran, type Order, type Pembayaran } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { HttpError } from "../utils/http-error";
import { cekStatus, tutupTagihan, type Tagihan } from "./gateway";
import { catatLog, hitungDP, kembalikanSlot, ubahStatusBersyarat } from "./order.helpers";

/** Jenis dan nominal yang harus dibayar sekarang. Selalu dihitung backend. */
export async function kewajiban(order: Order) {
  const jenis: JenisPembayaran = order.status === "MENUNGGU_DP" ? "DP" : "PELUNASAN";
  const dp = await prisma.pembayaran.aggregate({
    where: { orderId: order.id, jenis: "DP", status: "TERVERIFIKASI" },
    _sum: { nominal: true },
  });
  const sudahDibayar = dp._sum.nominal ?? new Prisma.Decimal(0);
  const nominal = jenis === "DP" ? hitungDP(order.totalHarga, order.persenDPSaatPesan) : order.totalHarga.sub(sudahDibayar);
  if (nominal.lte(0) || sudahDibayar.add(nominal).gt(order.totalHarga))
    throw new HttpError(409, "Nominal pembayaran melebihi total harga pesanan");
  return { jenis, nominal };
}

/**
 * Terima satu pembayaran [T3 untuk pelunasan]. Dipakai artis (MANUAL) dan gateway (QRIS/VA).
 *   DP        : MENUNGGU_DP → DIKERJAKAN (tahap SKETSA dimulai)
 *   PELUNASAN : MENUNGGU_PELUNASAN → SELESAI, slot kembali
 * Panggilan ganda aman: baris yang sudah TERVERIFIKASI menghasilkan 409.
 */
export async function terimaPembayaran(p: Pembayaran, userId: number) {
  const otomatis = p.cara !== "MANUAL";
  const statusHarus = p.jenis === "DP" ? "MENUNGGU_DP" : "MENUNGGU_PELUNASAN";
  const statusBaru = p.jenis === "DP" ? "DIKERJAKAN" : "SELESAI";
  const sekarang = new Date();

  await prisma.$transaction(async (tx) => {
    // Uang gateway bisa masuk tepat saat tagihan ditandai kedaluwarsa, jadi tetap dicatat.
    const r = await tx.pembayaran.updateMany({
      where: { id: p.id, status: { in: otomatis ? ["MENUNGGU", "KEDALUWARSA"] : ["MENUNGGU"] } },
      data: { status: "TERVERIFIKASI", diverifikasiPada: sekarang },
    });
    if (r.count === 0) throw new HttpError(409, "Pembayaran ini sudah diproses");

    const order = await tx.order.findUniqueOrThrow({ where: { id: p.orderId } });
    if (otomatis && order.status !== statusHarus) {
      // Uang sudah diterima tetapi pesanan sudah pindah status: simpan jejak untuk pengembalian dana.
      await catatLog(tx, {
        orderId: p.orderId,
        userId,
        aksi: "PEMBAYARAN_PERLU_DITINJAU",
        statusLama: order.status,
        statusBaru: order.status,
      });
      return;
    }
    await ubahStatusBersyarat(
      tx,
      p.orderId,
      { status: statusHarus },
      p.jenis === "DP"
        ? { status: "DIKERJAKAN", tahap: "SKETSA", tahapDimulaiPada: sekarang }
        : { status: "SELESAI" },
    );
    if (p.jenis === "PELUNASAN") await kembalikanSlot(tx, order.artisId);
    await catatLog(tx, {
      orderId: p.orderId,
      userId,
      aksi: `VERIFIKASI_${p.jenis}${otomatis ? "_OTOMATIS" : ""}`,
      statusLama: statusHarus,
      statusBaru,
    });
  });
}

const kedaluwarsakan = (id: number) =>
  prisma.pembayaran.updateMany({ where: { id, status: "MENUNGGU" }, data: { status: "KEDALUWARSA" } });

export async function lunasiOtomatis(p: Pembayaran) {
  const { buyerId } = await prisma.order.findUniqueOrThrow({ where: { id: p.orderId }, select: { buyerId: true } });
  // 409 berarti webhook dan polling datang bersamaan; yang pertama sudah memprosesnya.
  await terimaPembayaran(p, buyerId).catch((err) => {
    if (!(err instanceof HttpError && err.status === 409)) throw err;
  });
}

/**
 * Samakan tagihan gateway dengan kondisi di Midtrans.
 * `tutup` = pembeli ingin ganti metode: tagihan ditutup dulu, lalu statusnya dicek ulang
 * supaya uang yang terlanjur masuk tidak hilang.
 */
export async function segarkanTagihan(p: Pembayaran, tutup = false) {
  if (p.cara === "MANUAL" || !["MENUNGGU", "KEDALUWARSA"].includes(p.status)) return;
  const tagihan = p.tagihan as Tagihan | null;
  const lewat = !!p.kedaluwarsaPada && p.kedaluwarsaPada <= new Date();
  if (tagihan?.mode !== "midtrans") {
    if (lewat || tutup) await kedaluwarsakan(p.id);
    return;
  }
  const ref = p.nomorReferensi;
  const nominal = Number(p.nominal);
  let status = await cekStatus(ref, nominal);
  if (status === "MENUNGGU" && (lewat || tutup)) {
    await tutupTagihan(ref);
    status = await cekStatus(ref, nominal);
    if (status === "MENUNGGU" && tutup) throw new HttpError(502, "Tagihan belum bisa ditutup. Coba lagi sebentar lagi.");
  }
  if (status === "LUNAS") await lunasiOtomatis(p);
  else if (status === "GAGAL" || (status === "TIDAK_ADA" && (lewat || tutup))) await kedaluwarsakan(p.id);
}

// ponytail: pembatas di memori satu proses; pindahkan ke database kalau server lebih dari satu.
const terakhirDicek = new Map<number, number>();

/** Segarkan tagihan yang masih menunggu pada satu pesanan. Gangguan gateway tidak menghentikan halaman. */
export async function segarkanPesanan(orderId: number) {
  const menunggu = await prisma.pembayaran.findFirst({
    where: { orderId, status: "MENUNGGU", cara: { not: "MANUAL" } },
  });
  if (!menunggu || Date.now() - (terakhirDicek.get(menunggu.id) ?? 0) < 3000) return;
  terakhirDicek.set(menunggu.id, Date.now());
  await segarkanTagihan(menunggu).catch((err) => console.error("Cek tagihan gagal:", err.message));
}
