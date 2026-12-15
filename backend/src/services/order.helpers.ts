import { Prisma, type Order, type StatusOrder, type Tahap } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import type { AuthUser } from "../types/express";
import { HttpError } from "../utils/http-error";
import { beriTahuDariLog } from "./notifikasi";

export type Tx = Prisma.TransactionClient;

export const HARI = 24 * 60 * 60 * 1000;
/** Batas pembeli membayar DP sejak pesanan diterima (sama dengan seed). */
export const BATAS_DP_HARI = 2;
export const BATAS_PELUNASAN_HARI = 3;
/** Batas pembeli memberi keputusan sejak WIP diunggah. Lewat dari ini artis boleh "Setujui otomatis". */
export const BATAS_REVIEW_HARI = 3;

export const URUTAN_TAHAP: Tahap[] = ["SKETSA", "LINEART", "PEWARNAAN", "FINAL"];

export const hariLagi = (n: number) => new Date(Date.now() + n * HARI);

/** Nama status yang mudah dibaca untuk pesan error. */
export const labelStatus = (s: StatusOrder) => s.replace(/_/g, " ");

/** Ubah :id di URL menjadi angka. Bukan angka bulat positif → 400. */
export function parseId(value: unknown, nama = "ID"): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, `${nama} tidak valid`);
  return id;
}

/**
 * Ambil pesanan dan pastikan user yang login adalah pemiliknya:
 * pembeli → harus buyerId, artis → harus artisId. Tidak ada → 404, bukan pemilik → 403.
 */
export async function ambilPesananMilik(orderId: number, user: AuthUser): Promise<Order> {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new HttpError(404, "Pesanan tidak ditemukan");

  const pemilik = user.role === "BUYER" ? order.buyerId === user.id : order.artisId === user.id;
  if (!pemilik) throw new HttpError(403, "Anda tidak berhak mengakses pesanan ini");
  return order;
}

/** Status pesanan harus salah satu dari `boleh`, kalau tidak → 409. */
export function pastikanStatus(order: Order, boleh: StatusOrder[], aksi: string) {
  if (!boleh.includes(order.status)) {
    throw new HttpError(
      409,
      `Tidak bisa ${aksi}: status pesanan ${labelStatus(order.status)}, harus ${boleh.map(labelStatus).join(" / ")}`,
    );
  }
}

/**
 * Pindahkan status pesanan HANYA jika statusnya masih sama seperti yang diharapkan.
 * Ini yang mencegah aksi ganda: kalau dua permintaan datang bersamaan, yang kedua
 * mendapati 0 baris berubah → 409, dan seluruh transaksi dibatalkan (rollback).
 */
export async function ubahStatusBersyarat(
  tx: Tx,
  orderId: number,
  where: Prisma.OrderWhereInput,
  data: Prisma.OrderUpdateManyMutationInput,
) {
  const r = await tx.order.updateMany({ where: { id: orderId, ...where }, data });
  if (r.count === 0) {
    throw new HttpError(409, "Status pesanan sudah berubah. Muat ulang halaman lalu coba lagi.");
  }
}

/** Slot artis +1 hanya jika slotTerpakai < slotMaks (T1). Penuh → 409. */
export async function pakaiSlot(tx: Tx, artisId: number) {
  const r = await tx.user.updateMany({
    where: { id: artisId, slotTerpakai: { lt: tx.user.fields.slotMaks } },
    data: { slotTerpakai: { increment: 1 } },
  });
  if (r.count === 0) throw new HttpError(409, "Slot penuh. Selesaikan pesanan lain terlebih dahulu.");
}

/** Slot artis −1 (tidak pernah di bawah 0). */
export async function kembalikanSlot(tx: Tx, artisId: number) {
  await tx.user.updateMany({
    where: { id: artisId, slotTerpakai: { gt: 0 } },
    data: { slotTerpakai: { decrement: 1 } },
  });
}

/** Catat aksi penting ke LogAktivitas, sekaligus memberi tahu pihak lain di pesanan itu. */
export async function catatLog(
  tx: Tx,
  data: { orderId: number; userId: number; aksi: string; statusLama: StatusOrder | null; statusBaru: StatusOrder | null },
) {
  await tx.logAktivitas.create({ data });
  await beriTahuDariLog(tx, data);
}

/** Nominal DP = totalHarga × persenDP / 100, dibulatkan ke rupiah terdekat (sama dengan seed). */
export const hitungDP = (totalHarga: Prisma.Decimal, persenDP: number) =>
  totalHarga.mul(persenDP).div(100).toDecimalPlaces(0);
