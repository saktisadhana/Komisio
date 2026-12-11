import { randomBytes } from "node:crypto";
import { unlink } from "node:fs/promises";
import path from "node:path";
import type { Request } from "express";
import multer from "multer";
import { HttpError } from "../utils/http-error";

// Setiap field upload punya folder sendiri:
//   bukti     → uploads/bukti    (bukti transfer DP / pelunasan)
//   gambar    → uploads/preview  (gambar WIP yang dilihat pembeli)
//   fileFinal → uploads/final    (file resolusi penuh, hanya lewat GET /orders/:id/final)
const FOLDER: Record<string, string> = {
  bukti: "uploads/bukti",
  gambar: "uploads/preview",
  fileFinal: "uploads/final",
};

const EKSTENSI_GAMBAR = [".jpg", ".jpeg", ".png", ".webp"];
const EKSTENSI_FINAL = [...EKSTENSI_GAMBAR, ".zip", ".psd", ".pdf"];
const UKURAN_MAKS_MB = 10;

const storage = multer.diskStorage({
  destination: (_req, file, cb) => cb(null, FOLDER[file.fieldname] ?? "uploads"),
  // Nama file acak supaya tidak bisa ditebak dan tidak bentrok.
  filename: (_req, file, cb) =>
    cb(null, `${Date.now()}-${randomBytes(8).toString("hex")}${path.extname(file.originalname).toLowerCase()}`),
});

export const upload = multer({
  storage,
  limits: { fileSize: UKURAN_MAKS_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const boleh = file.fieldname === "fileFinal" ? EKSTENSI_FINAL : EKSTENSI_GAMBAR;
    if (!(file.fieldname in FOLDER)) {
      return cb(new HttpError(400, `Field file "${file.fieldname}" tidak dikenal`));
    }
    if (!boleh.includes(ext)) {
      return cb(
        new HttpError(400, "Tipe file tidak didukung", { [file.fieldname]: `Hanya ${boleh.join(", ")}` }),
      );
    }
    cb(null, true);
  },
});

/** Path yang disimpan di database: "uploads/preview/xxx.png" (selalu pakai garis miring "/"). */
export const pathDb = (file: Express.Multer.File) => file.path.split(path.sep).join("/");

/** Ambil satu file dari upload.fields(...) */
export const ambilFile = (req: Request, field: string): Express.Multer.File | undefined => {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  return files?.[field]?.[0] ?? (req.file?.fieldname === field ? req.file : undefined);
};

/**
 * Hapus file yang sudah terlanjur diunggah kalau request akhirnya gagal
 * (misalnya status pesanan tidak sesuai), supaya folder uploads tidak berisi sampah.
 */
export async function hapusUploadRequest(req: Request) {
  const semua: Express.Multer.File[] = [];
  if (req.file) semua.push(req.file);
  if (Array.isArray(req.files)) semua.push(...req.files);
  else if (req.files) for (const list of Object.values(req.files)) semua.push(...list);
  await Promise.all(semua.map((f) => unlink(f.path).catch(() => {})));
}
