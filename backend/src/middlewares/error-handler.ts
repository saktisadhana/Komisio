import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { Prisma } from "../generated/prisma/client";
import { hapusUploadRequest, UKURAN_MAKS_MB } from "../lib/upload";
import { HttpError } from "../utils/http-error";

// Semua error berakhir di sini dan dikirim dengan format yang sama:
//   { "success": false, "message": "...", "details": ... }
export const errorHandler: ErrorRequestHandler = async (err, req, res, _next) => {
  // Request gagal → file yang sudah terlanjur diunggah dihapus lagi
  await hapusUploadRequest(req);

  if (err instanceof HttpError) {
    return res
      .status(err.status)
      .json({ success: false, message: err.message, details: err.details ?? null });
  }

  // Error dari multer: file terlalu besar, field tidak dikenal, dll.
  if (err instanceof multer.MulterError) {
    const pesan = err.code === "LIMIT_FILE_SIZE" ? `Ukuran file maksimal ${UKURAN_MAKS_MB} MB` : err.code === "LIMIT_FILE_COUNT" ? "Maksimal 20 gambar per pesanan" : `Upload gagal: ${err.message}`;
    return res.status(400).json({ success: false, message: pesan, details: err.field ? { [err.field]: pesan } : null });
  }

  // JSON body rusak (misalnya kurang tanda kutip)
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ success: false, message: "Format JSON tidak valid", details: null });
  }

  // P2002 = pelanggaran @unique, misalnya email atau nomorReferensi sudah dipakai
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    return res.status(409).json({
      success: false,
      message: "Data sudah ada (melanggar aturan unik)",
      details: err.meta ?? null,
    });
  }

  // P2025 = record yang dicari tidak ditemukan
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
    return res.status(404).json({ success: false, message: "Data tidak ditemukan", details: null });
  }

  console.error(err);
  return res.status(500).json({ success: false, message: "Terjadi kesalahan pada server", details: null });
};
