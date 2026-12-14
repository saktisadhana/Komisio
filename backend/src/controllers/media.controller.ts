import type { RequestHandler } from "express";
import path from "node:path";
import { prisma } from "../lib/prisma";
import { HttpError } from "../utils/http-error";

export const privateMedia: RequestHandler = async (req, res) => {
  const file = req.query.file;
  if (
    typeof file !== "string" ||
    !/^uploads\/(preview|bukti)\/[\w.-]+\.(png|jpe?g|webp)$/.test(file)
  )
    throw new HttpError(404, "Berkas tidak ditemukan");
  const user = req.user!;
  const order =
    user.role === "ARTIS" ? { artisId: user.id } : { buyerId: user.id };
  const record = file.startsWith("uploads/bukti/")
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
  res.set({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.sendFile(path.resolve(file), (error) => {
    if (error && !res.headersSent)
      res
        .status(404)
        .json({ success: false, message: "Berkas belum tersedia" });
  });
};
