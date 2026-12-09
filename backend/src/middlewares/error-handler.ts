import type { ErrorRequestHandler } from "express";
import { Prisma } from "../generated/prisma/client";
import { HttpError } from "../utils/http-error";

// Semua error berakhir di sini dan dikirim dengan format yang sama:
//   { "success": false, "message": "...", "details": ... }
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res
      .status(err.status)
      .json({ success: false, message: err.message, details: err.details ?? null });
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
