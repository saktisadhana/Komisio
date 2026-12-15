import type { RequestHandler } from "express";
import { JenisLaporan } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { beriTahu, beriTahuAdmin, beriTahuPesan, kunciPesan } from "../services/notifikasi";
import { ambilPesananMilik, parseId, pastikanStatus } from "../services/order.helpers";
import { HttpError } from "../utils/http-error";

const teks = (value: unknown, maks: number) => (typeof value === "string" ? value.trim().slice(0, maks + 1) : "");

// GET /orders/:id/pesan — 200 pesan terakhir; membukanya menandai notifikasinya sudah dibaca
export const daftarPesan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const user = req.user!;
  if (user.role !== "ADMIN") await ambilPesananMilik(id, user);
  const [data] = await Promise.all([
    prisma.pesan.findMany({
      where: { orderId: id },
      orderBy: { id: "desc" },
      take: 200, // ponytail: tanpa halaman; tambah kalau percakapan sungguh sepanjang itu
      select: { id: true, isi: true, createdAt: true, pengirim: { select: { id: true, nama: true, role: true } } },
    }),
    prisma.notifikasi.updateMany({ where: { kunci: kunciPesan(id, user.id), dibacaPada: null }, data: { dibacaPada: new Date() } }),
  ]);
  res.json({ success: true, data: data.reverse() });
};

// POST /orders/:id/pesan  body: { isi }
export const kirimPesan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const user = req.user!;
  const order =
    user.role === "ADMIN"
      ? await prisma.order.findUniqueOrThrow({ where: { id } })
      : await ambilPesananMilik(id, user);
  const isi = teks(req.body?.isi, 1000);
  if (!isi || isi.length > 1000) throw new HttpError(400, "Tulis pesan 1–1.000 karakter.");
  // Dihitung di database supaya batasnya sama di semua instance server.
  const semenit = await prisma.pesan.count({ where: { pengirimId: user.id, createdAt: { gt: new Date(Date.now() - 60_000) } } });
  if (semenit >= 20) throw new HttpError(429, "Terlalu banyak pesan. Tunggu satu menit.");

  const data = await prisma.$transaction(async (tx) => {
    const pesan = await tx.pesan.create({
      data: { orderId: id, pengirimId: user.id, isi },
      select: { id: true, isi: true, createdAt: true, pengirim: { select: { id: true, nama: true, role: true } } },
    });
    for (const penerimaId of [order.buyerId, order.artisId])
      if (penerimaId !== user.id) await beriTahuPesan(tx, { orderId: id, penerimaId, nama: pesan.pengirim.nama, isi });
    return pesan;
  });
  res.status(201).json({ success: true, data });
};

// PUT /orders/:id/ulasan  body: { nilai, isi } — BUYER, setelah pesanan selesai. Boleh diubah.
export const simpanUlasan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["SELESAI"], "memberi ulasan");
  const nilai = Number(req.body?.nilai);
  const isi = teks(req.body?.isi, 1000);
  if (!Number.isInteger(nilai) || nilai < 1 || nilai > 5) throw new HttpError(400, "Pilih nilai 1 sampai 5 bintang.");
  if (isi.length > 1000) throw new HttpError(400, "Ulasan maksimal 1.000 karakter.");
  const data = await prisma.$transaction(async (tx) => {
    const ulasan = await tx.ulasan.upsert({
      where: { orderId: id },
      update: { nilai, isi },
      create: { orderId: id, artisId: order.artisId, nilai, isi },
    });
    await beriTahu(tx, [
      { userId: order.artisId, judul: `Ulasan baru: ${nilai} dari 5 bintang`, isi: order.judul, tautan: "/artis/" + order.artisId + "#ulasan", kunci: "ulasan-" + id },
    ]);
    return ulasan;
  });
  res.json({ success: true, message: "Ulasan tersimpan.", data });
};

// POST /laporan  body: { jenis, targetId, alasan }
export const kirimLaporan: RequestHandler = async (req, res) => {
  const user = req.user!;
  const { jenis } = req.body ?? {};
  if (!Object.values(JenisLaporan).includes(jenis)) throw new HttpError(400, "Jenis laporan tidak dikenal");
  const targetId = parseId(req.body.targetId, "Yang dilaporkan");
  const alasan = teks(req.body.alasan, 2000);
  if (alasan.length < 10 || alasan.length > 2000) throw new HttpError(400, "Jelaskan masalahnya dalam 10–2.000 karakter.");
  const ada = {
    PESANAN: () => ambilPesananMilik(targetId, user), // hanya pesanan sendiri
    LISTING: () => prisma.paket.findUnique({ where: { id: targetId, terbit: true } }),
    PROFIL: () => prisma.user.findUnique({ where: { id: targetId, role: "ARTIS" } }),
    ULASAN: () => prisma.ulasan.findUnique({ where: { orderId: targetId } }),
  }[jenis as JenisLaporan];
  if (!(await ada())) throw new HttpError(404, "Yang dilaporkan tidak ditemukan");
  if ((await prisma.laporan.count({ where: { pelaporId: user.id, selesaiPada: null } })) >= 10)
    throw new HttpError(429, "Masih ada 10 laporanmu yang belum ditangani. Tunggu jawabannya dulu.");
  await prisma.$transaction(async (tx) => {
    const l = await tx.laporan.create({ data: { pelaporId: user.id, jenis, targetId, alasan } });
    await beriTahuAdmin(tx, { judul: "Laporan baru", isi: alasan.slice(0, 120), tautan: "/admin?laporan=" + l.id });
  });
  res.status(201).json({ success: true, message: "Laporan terkirim. Jawabannya masuk ke Notifikasi." });
};
