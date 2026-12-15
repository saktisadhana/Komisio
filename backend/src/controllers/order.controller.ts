import type { RequestHandler } from "express";
import { Prisma, StatusOrder, Tahap } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import {
  ambilPesananMilik,
  catatLog,
  hitungDP,
  parseId,
  pastikanStatus,
  ubahStatusBersyarat,
} from "../services/order.helpers";
import { pathDb } from "../lib/upload";
import { susunJawaban, type Jawaban, type Pertanyaan } from "../services/brief";
import { segarkanPesanan } from "../services/pembayaran";
import { HttpError } from "../utils/http-error";
import { estimate } from "../services/monitoring";

// Data ringkas yang ikut di daftar pesanan
const includeRingkas = {
  buyer: { select: { id: true, nama: true } },
  artis: { select: { id: true, nama: true } },
  paket: { select: { id: true, nama: true } },
  kategori: { select: { id: true, nama: true } },
} satisfies Prisma.OrderInclude;

const SORT_BOLEH = ["createdAt", "totalHarga", "batasDP", "batasPelunasan", "batasReview"] as const;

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
      { artis: { nama: { contains: s, mode: "insensitive" } } },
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

// GET /api/orders/:id — detail lengkap untuk pemilik (dan admin saat menangani masalah)
export const detailPesanan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  if (req.user!.role !== "ADMIN") await ambilPesananMilik(id, req.user!);
  await segarkanPesanan(id);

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
      ulasan: true,
      pengembalian: { orderBy: { id: "asc" }, select: { id: true, nominal: true, nomorReferensi: true, catatan: true, createdAt: true } },
    },
  });

  if (!data) throw new HttpError(404, "Pesanan tidak ditemukan");
  const { fileFinalPath, ...order } = data;
  res.json({ success: true, message: "OK", data: { ...order, fileFinalPath: data.status === "SELESAI" ? fileFinalPath : undefined, antrean: await estimate(data) } });
};

function bacaBody(body: unknown): Record<string, any> {
  const data = (body as Record<string, unknown>)?.data;
  if (typeof data !== "string") return (body as Record<string, any>) ?? {};
  try {
    const hasil = JSON.parse(data);
    if (hasil && typeof hasil === "object") return hasil;
  } catch {
    /* pesan yang sama di bawah */
  }
  throw new HttpError(400, "Format data pesanan tidak valid");
}

// POST /api/orders — pembeli membuat pesanan. Harga dihitung di backend.
//   Body JSON, atau multipart dengan field `data` (JSON yang sama) + file ref_<id pertanyaan>.
export const buatPesanan: RequestHandler = async (req, res) => {
  const body = bacaBody(req.body);
  const { judul, paketId, addOns = [] } = body;
  const errors: Record<string, string> = {};

  if (typeof judul !== "string" || judul.trim() === "") errors.judul = "Judul wajib diisi";
  if (!Number.isInteger(paketId) || paketId <= 0) errors.paketId = "Pilih listing yang ingin dipesan";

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
  const paket = await prisma.paket.findUnique({ where: { id: paketId } });
  if (!paket || !paket.terbit) throw new HttpError(409, "Listing ini sedang ditutup. Pilih listing lain.");
  const artisId = paket.artisId;
  if (body.artisId !== undefined && body.artisId !== artisId) errors.artisId = "Listing ini milik artis lain";
  const kategoriId = paket.kategoriId ?? body.kategoriId;
  const [kategori, daftarAddOn] = await Promise.all([
    Number.isInteger(kategoriId) ? prisma.kategori.findUnique({ where: { id: kategoriId } }) : null,
    prisma.addOn.findMany({ where: { id: { in: items.map((a) => a.addOnId) } } }),
  ]);
  if (!kategori) errors.kategoriId = "Pilih gaya gambar";
  for (const a of items) {
    if (daftarAddOn.find((x) => x.id === a.addOnId)?.artisId !== artisId) {
      errors.addOns = `Add-on ${a.addOnId} tidak ditemukan pada artis ini`;
      break;
    }
  }

  // Jawaban brief: pertanyaan dari listing disalin bersama jawabannya.
  const pertanyaan = paket.pertanyaan as unknown as Pertanyaan[];
  const deskripsiBrief = typeof body.deskripsiBrief === "string" ? body.deskripsiBrief.trim() : "";
  if (!pertanyaan.length && !deskripsiBrief) errors.deskripsiBrief = "Ceritakan gambar yang kamu inginkan";
  if (deskripsiBrief.length > 4000) errors.deskripsiBrief = "Maksimal 4.000 karakter";
  if (Object.keys(errors).length > 0) throw new HttpError(400, "Input tidak valid", errors);
  const gambar: Record<string, string[]> = {};
  for (const file of Array.isArray(req.files) ? req.files : []) (gambar[file.fieldname.replace(/^ref_/, "")] ??= []).push(pathDb(file));
  const jawaban = susunJawaban(pertanyaan, body.jawaban ?? {}, gambar);

  // totalHarga = harga paket + Σ(harga add-on × jumlah), memakai harga saat ini
  const totalHarga = items.reduce(
    (sum, a) => sum.add(daftarAddOn.find((x) => x.id === a.addOnId)!.harga.mul(a.jumlah)),
    new Prisma.Decimal(paket.harga),
  );

  const dp = hitungDP(totalHarga, paket.persenDP);
  if (dp.lte(0) || dp.gte(totalHarga)) {
    throw new HttpError(400, "DP dan sisa pelunasan harus lebih dari nol setelah pembulatan. Minta artis menyesuaikan harga atau persentase DP.");
  }

  const order = await prisma.$transaction(async (tx) => {
    const o = await tx.order.create({
      data: {
        judul: judul.trim(),
        deskripsiBrief,
        jawaban,
        hakPakaiSaatPesan: paket.hakPakai,
        buyerId: req.user!.id,
        artisId,
        paketId,
        kategoriId: kategori!.id,
        hargaSaatPesan: paket.harga,
        totalHarga,
        persenDPSaatPesan: paket.persenDP,
        kuotaRevisiSaatPesan: paket.kuotaRevisiPerTahap,
        targetHariSaatPesan: paket.targetHariPerTahap,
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

// PATCH /api/orders/:id — pembeli mengubah judul, catatan, dan jawaban teks, hanya saat DIAJUKAN
export const ubahPesanan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["DIAJUKAN"], "mengubah pesanan");

  const { judul, deskripsiBrief } = req.body ?? {};
  const jawabanLama = order.jawaban as unknown as Jawaban[];
  const data: { judul?: string; deskripsiBrief?: string; jawaban?: Jawaban[] } = {};
  const errors: Record<string, string> = {};

  if (judul !== undefined) {
    if (typeof judul !== "string" || judul.trim() === "") errors.judul = "Judul tidak boleh kosong";
    else data.judul = judul.trim();
  }
  if (deskripsiBrief !== undefined) {
    if (typeof deskripsiBrief !== "string" || (deskripsiBrief.trim() === "" && !jawabanLama.length))
      errors.deskripsiBrief = "Deskripsi brief tidak boleh kosong";
    else data.deskripsiBrief = deskripsiBrief.trim();
  }
  if (Object.keys(errors).length > 0) throw new HttpError(400, "Input tidak valid", errors);
  if (req.body?.jawaban && typeof req.body.jawaban === "object") {
    const isian = { ...Object.fromEntries(jawabanLama.map((j) => [j.id, j.jawaban])), ...req.body.jawaban };
    const gambar = Object.fromEntries(jawabanLama.filter((j) => j.gambar.length).map((j) => [j.id, j.gambar]));
    data.jawaban = susunJawaban(jawabanLama.map(({ jawaban: _j, gambar: _g, ...p }) => p), isian, gambar);
  }
  if (Object.keys(data).length === 0)
    throw new HttpError(400, "Tidak ada yang diubah. Kirim judul, deskripsiBrief, atau jawaban.");

  await prisma.$transaction(async (tx) => {
    await ubahStatusBersyarat(tx, id, { status: "DIAJUKAN" }, data);
    await catatLog(tx, { orderId: id, userId: req.user!.id, aksi: "UBAH_PESANAN", statusLama: "DIAJUKAN", statusBaru: "DIAJUKAN" });
  });

  const hasil = await prisma.order.findUnique({ where: { id }, include: includeRingkas });
  res.json({ success: true, message: "Pesanan diperbarui", data: hasil });
};
