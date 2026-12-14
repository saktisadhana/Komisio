import type { RequestHandler } from "express";
import { Prisma, StatusOrder, Tahap } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import {
  ambilPesananMilik,
  catatLog,
  parseId,
  pastikanStatus,
  ubahStatusBersyarat,
} from "../services/order.helpers";
import { HttpError } from "../utils/http-error";
import { estimate } from "../services/monitoring";

// Data ringkas yang ikut di daftar pesanan
const includeRingkas = {
  buyer: { select: { id: true, nama: true } },
  artis: { select: { id: true, nama: true } },
  paket: { select: { id: true, nama: true } },
  kategori: { select: { id: true, nama: true } },
} satisfies Prisma.OrderInclude;

const SORT_BOLEH = ["createdAt", "totalHarga", "batasDP", "batasReview"] as const;

/**
 * Bangun filter Prisma dari query string. Dipakai GET /orders dan bisa dipakai ulang
 * oleh dashboard (Anggota 4) supaya filternya sama persis.
 */
export function filterDariQuery(q: Record<string, unknown>): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};
  const errors: Record<string, string> = {};

  if (typeof q.search === "string" && q.search.trim() !== "") {
    const s = q.search.trim();
    where.OR = [
      { judul: { contains: s, mode: "insensitive" } },
      { buyer: { nama: { contains: s, mode: "insensitive" } } },
    ];
  }
  if (q.status !== undefined) {
    if (Object.values(StatusOrder).includes(q.status as StatusOrder)) where.status = q.status as StatusOrder;
    else errors.status = "Status tidak dikenal";
  }
  if (q.tahap !== undefined) {
    if (Object.values(Tahap).includes(q.tahap as Tahap)) where.tahap = q.tahap as Tahap;
    else errors.tahap = "Tahap tidak dikenal";
  }
  for (const key of ["kategoriId", "paketId"] as const) {
    if (q[key] !== undefined) {
      const n = Number(q[key]);
      if (Number.isInteger(n) && n > 0) where[key] = n;
      else errors[key] = `${key} harus angka`;
    }
  }

  if (Object.keys(errors).length > 0) throw new HttpError(400, "Parameter filter tidak valid", errors);
  return where;
}

// GET /api/orders — pembeli hanya melihat pesanannya, artis hanya pesanan untuknya
export const daftarPesanan: RequestHandler = async (req, res) => {
  const user = req.user!;
  const q = req.query as Record<string, unknown>;

  const where: Prisma.OrderWhereInput = {
    ...filterDariQuery(q),
    ...(user.role === "BUYER" ? { buyerId: user.id } : { artisId: user.id }),
  };

  const sortBy = SORT_BOLEH.includes(q.sortBy as (typeof SORT_BOLEH)[number])
    ? (q.sortBy as (typeof SORT_BOLEH)[number])
    : "createdAt";
  const order: Prisma.SortOrder = q.order === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number.parseInt(String(q.page ?? "1"), 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(String(q.limit ?? "10"), 10) || 10));

  const [data, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      include: includeRingkas,
      orderBy: [{ [sortBy]: order }, { id: order }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  res.json({
    success: true,
    message: "OK",
    data,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
};

// GET /api/orders/:id — detail lengkap untuk pemilik
export const detailPesanan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  await ambilPesananMilik(id, req.user!);

  const data = await prisma.order.findUnique({
    where: { id },
    include: {
      ...includeRingkas,
      paket: true,
      addOns: { include: { addOn: { select: { id: true, nama: true } } } },
      progress: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      pembayaran: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      logs: {
        orderBy: [{ waktu: "asc" }, { id: "asc" }],
        include: { user: { select: { id: true, nama: true, role: true } } },
      },
    },
  });

  if (!data) throw new HttpError(404, "Pesanan tidak ditemukan");
  const { fileFinalPath, ...order } = data;
  res.json({ success: true, message: "OK", data: { ...order, fileFinalPath: data.status === "SELESAI" ? fileFinalPath : undefined, antrean: await estimate(data) } });
};

// POST /api/orders — pembeli membuat pesanan. Harga dihitung di backend.
export const buatPesanan: RequestHandler = async (req, res) => {
  const { judul, artisId, paketId, kategoriId, deskripsiBrief, addOns = [] } = req.body ?? {};
  const errors: Record<string, string> = {};

  if (typeof judul !== "string" || judul.trim() === "") errors.judul = "Judul wajib diisi";
  if (typeof deskripsiBrief !== "string" || deskripsiBrief.trim() === "")
    errors.deskripsiBrief = "Deskripsi brief wajib diisi";
  for (const [key, val] of Object.entries({ artisId, paketId, kategoriId })) {
    if (!Number.isInteger(val) || (val as number) <= 0) errors[key] = `${key} wajib diisi (angka)`;
  }

  type ItemAddOn = { addOnId: number; jumlah: number };
  if (!Array.isArray(addOns)) {
    errors.addOns = "addOns harus berupa array";
  } else {
    const ids = new Set<number>();
    for (const a of addOns as ItemAddOn[]) {
      if (!Number.isInteger(a?.addOnId) || !Number.isInteger(a?.jumlah) || a.jumlah < 1) {
        errors.addOns = "Setiap add-on butuh addOnId dan jumlah minimal 1";
        break;
      }
      if (ids.has(a.addOnId)) {
        errors.addOns = "Add-on yang sama tidak boleh dipilih dua kali";
        break;
      }
      ids.add(a.addOnId);
    }
  }
  if (Object.keys(errors).length > 0) throw new HttpError(400, "Input tidak valid", errors);

  const items = addOns as ItemAddOn[];
  const [artis, paket, kategori, daftarAddOn] = await Promise.all([
    prisma.user.findUnique({ where: { id: artisId } }),
    prisma.paket.findUnique({ where: { id: paketId } }),
    prisma.kategori.findUnique({ where: { id: kategoriId } }),
    prisma.addOn.findMany({ where: { id: { in: items.map((a) => a.addOnId) } } }),
  ]);

  if (!artis || artis.role !== "ARTIS") errors.artisId = "Artis tidak ditemukan";
  else if (!paket || paket.artisId !== artis.id) errors.paketId = "Paket tidak ditemukan pada artis ini";
  if (!kategori) errors.kategoriId = "Kategori tidak ditemukan";
  for (const a of items) {
    const ao = daftarAddOn.find((x) => x.id === a.addOnId);
    if (!ao || ao.artisId !== artisId) {
      errors.addOns = `Add-on ${a.addOnId} tidak ditemukan pada artis ini`;
      break;
    }
  }
  if (Object.keys(errors).length > 0) throw new HttpError(400, "Input tidak valid", errors);

  // totalHarga = harga paket + Σ(harga add-on × jumlah), memakai harga saat ini
  const totalHarga = items.reduce(
    (sum, a) => sum.add(daftarAddOn.find((x) => x.id === a.addOnId)!.harga.mul(a.jumlah)),
    new Prisma.Decimal(paket!.harga),
  );

  const order = await prisma.$transaction(async (tx) => {
    const o = await tx.order.create({
      data: {
        judul: judul.trim(),
        deskripsiBrief: deskripsiBrief.trim(),
        buyerId: req.user!.id,
        artisId,
        paketId,
        kategoriId,
        hargaSaatPesan: paket!.harga,
        totalHarga,
        persenDPSaatPesan: paket!.persenDP,
        kuotaRevisiSaatPesan: paket!.kuotaRevisiPerTahap,
        targetHariSaatPesan: paket!.targetHariPerTahap,
        addOns: {
          create: items.map((a) => ({
            addOnId: a.addOnId,
            jumlah: a.jumlah,
            hargaSaatPesan: daftarAddOn.find((x) => x.id === a.addOnId)!.harga,
          })),
        },
      },
      include: { ...includeRingkas, addOns: true },
    });
    await catatLog(tx, { orderId: o.id, userId: req.user!.id, aksi: "BUAT_PESANAN", statusLama: null, statusBaru: "DIAJUKAN" });
    return o;
  });

  res.status(201).json({ success: true, message: "Pesanan berhasil dibuat", data: order });
};

// PATCH /api/orders/:id — pembeli mengubah judul/brief, hanya saat DIAJUKAN
export const ubahPesanan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["DIAJUKAN"], "mengubah pesanan");

  const { judul, deskripsiBrief } = req.body ?? {};
  const data: { judul?: string; deskripsiBrief?: string } = {};
  const errors: Record<string, string> = {};

  if (judul !== undefined) {
    if (typeof judul !== "string" || judul.trim() === "") errors.judul = "Judul tidak boleh kosong";
    else data.judul = judul.trim();
  }
  if (deskripsiBrief !== undefined) {
    if (typeof deskripsiBrief !== "string" || deskripsiBrief.trim() === "")
      errors.deskripsiBrief = "Deskripsi brief tidak boleh kosong";
    else data.deskripsiBrief = deskripsiBrief.trim();
  }
  if (Object.keys(errors).length > 0) throw new HttpError(400, "Input tidak valid", errors);
  if (Object.keys(data).length === 0)
    throw new HttpError(400, "Tidak ada yang diubah. Kirim judul dan/atau deskripsiBrief.");

  await prisma.$transaction(async (tx) => {
    await ubahStatusBersyarat(tx, id, { status: "DIAJUKAN" }, data);
    await catatLog(tx, { orderId: id, userId: req.user!.id, aksi: "UBAH_PESANAN", statusLama: "DIAJUKAN", statusBaru: "DIAJUKAN" });
  });

  const hasil = await prisma.order.findUnique({ where: { id }, include: includeRingkas });
  res.json({ success: true, message: "Pesanan diperbarui", data: hasil });
};
