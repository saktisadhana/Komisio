import type { RequestHandler } from "express";
import path from "node:path";
import { baca } from "../lib/berkas";
import { prisma } from "../lib/prisma";
import type { Jawaban } from "../services/brief";
import { HttpError } from "../utils/http-error";

/** Referensi disimpan di Order.jawaban; nama file menyimpan id pembeli (u<id>-...). */
async function referensi(file: string, order: { artisId?: number; buyerId?: number }) {
  const buyerId = Number(file.match(/\/u(\d+)-/)?.[1]);
  if (!buyerId || (order.buyerId && order.buyerId !== buyerId)) return null;
  const rows = await prisma.order.findMany({ where: { ...order, buyerId }, select: { jawaban: true } });
  return rows.find((row) => (row.jawaban as unknown as Jawaban[]).some((j) => j.gambar.includes(file))) ?? null;
}

export const privateMedia: RequestHandler = async (req, res) => {
  const file = req.query.file;
  if (
    typeof file !== "string" ||
    !/^uploads\/(preview|bukti|referensi|qris)\/[\w.-]+\.(png|jpe?g|webp)$/.test(file)
  )
    throw new HttpError(404, "Berkas tidak ditemukan");
  const user = req.user!;
  const order =
    user.role === "ADMIN" ? {} : user.role === "ARTIS" ? { artisId: user.id } : { buyerId: user.id };
  const record = file.startsWith("uploads/referensi/")
    ? await referensi(file, order)
    : file.startsWith("uploads/qris/")
    ? await prisma.metodeBayar.findFirst({
        where: {
          qrisPath: file,
          ...(user.role === "ARTIS"
            ? { artisId: user.id }
            : { artis: { ordersAsArtis: { some: { buyerId: user.id, status: { in: ["MENUNGGU_DP", "MENUNGGU_PELUNASAN"] } } } } }),
        },
        select: { id: true },
      })
    : file.startsWith("uploads/bukti/")
    ? await prisma.pembayaran.findFirst({
        where: { buktiPath: file, order },
        select: { id: true },
      })
    : await prisma.progressUpdate.findFirst({
        where: {
          OR: [{ gambarPreviewPath: file }, { gambarRevisiPath: file }],
          order,
        },
        select: { id: true },
      });
  if (!record) throw new HttpError(404, "Berkas tidak ditemukan");
  const isi = await baca(file);
  if (!isi) throw new HttpError(404, "Berkas belum tersedia");
  res.set({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.type(path.extname(file)).send(isi);
};
