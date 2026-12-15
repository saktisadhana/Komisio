import { randomBytes } from "node:crypto";
import path from "node:path";
import type { Request } from "express";
import multer from "multer";
import { HttpError } from "../utils/http-error";
import { hapus, simpan } from "./berkas";

// Setiap field upload punya folder sendiri:
//   bukti     → uploads/bukti    (bukti transfer DP / pelunasan)
//   gambar    → uploads/preview  (gambar WIP yang dilihat pembeli)
//   fileFinal → uploads/final    (file resolusi penuh, hanya lewat GET /orders/:id/final)
//   publik    → uploads/publik   (sampul listing, galeri, avatar; bisa dilihat siapa saja)
//   qris      → uploads/qris     (gambar QRIS artis; hanya pembeli yang sedang membayar)
//   ref_<id>  → uploads/referensi (gambar referensi untuk pertanyaan <id> di brief)
const FOLDER: Record<string, string> = {
  bukti: "uploads/bukti",
  gambar: "uploads/preview",
  fileFinal: "uploads/final",
  publik: "uploads/publik",
  qris: "uploads/qris",
};
const folderUntuk = (field: string): string | undefined =>
  /^ref_[a-z0-9]{1,12}$/.test(field) ? "uploads/referensi" : Object.hasOwn(FOLDER, field) ? FOLDER[field] : undefined;

const EKSTENSI_GAMBAR = [".jpg", ".jpeg", ".png", ".webp"];
const EKSTENSI_FINAL = [...EKSTENSI_GAMBAR, ".zip", ".psd", ".pdf"];
export const UKURAN_MAKS_MB = 9; // Neon Functions menolak permintaan di atas 10 MB

// File ditampung di memori (maksimal UKURAN_MAKS_MB), lalu ditulis lewat lib/berkas.
const storage: multer.StorageEngine = {
  _handleFile(req, file, cb) {
    (async () => {
      const potongan: Buffer[] = [];
      for await (const p of file.stream) potongan.push(p);
      const buffer = Buffer.concat(potongan);
      // Nama file acak supaya tidak bisa ditebak dan tidak bentrok. Awalan u<id> = pengunggahnya.
      const filename = `u${req.user?.id ?? 0}-${Date.now()}-${randomBytes(8).toString("hex")}${path.extname(file.originalname).toLowerCase()}`;
      const jalur = `${folderUntuk(file.fieldname)}/${filename}`;
      await simpan(jalur, buffer);
      return { filename, path: jalur, size: buffer.length, buffer };
    })().then((info) => cb(null, info), cb);
  },
  _removeFile: (_req, file, cb) => void hapus(file.path).then(() => cb(null), cb),
};

export const upload = multer({
  storage,
  limits: { fileSize: UKURAN_MAKS_MB * 1024 * 1024, files: 20 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const boleh = file.fieldname === "fileFinal" ? EKSTENSI_FINAL : EKSTENSI_GAMBAR;
    if (!folderUntuk(file.fieldname)) {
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

/** Path yang disimpan di database: "uploads/preview/xxx.png". */
export const pathDb = (file: Express.Multer.File) => file.path;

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
  await Promise.all(semua.map((f) => hapus(f.path).catch(() => {})));
}
