import cors from "cors";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { errorHandler } from "./middlewares/error-handler";
import { router } from "./routes";

export const app = express();

app.get("/paint", (_req, res) => {
  res.sendFile(fileURLToPath(new URL("../../modern/Komisio.html", import.meta.url)));
});

// FRONTEND_URL boleh berisi beberapa alamat, dipisah koma.
app.use(
  cors({
    origin: (process.env.FRONTEND_URL ?? "http://localhost:5173").split(","),
    exposedHeaders: "Content-Disposition", // nama file saat mengunduh hasil akhir
    maxAge: 86400,
  }),
);
app.use(express.json({ limit: "200kb" })); // kode profil artis bisa sampai 90 ribu karakter
// Respons API bergantung pada siapa yang login, jadi CDN tidak boleh menyimpannya bersama.
// Gambar publik (/api/berkas) mengganti header ini sendiri.
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "private, no-cache");
  next();
});
app.use("/api", router);

// Serve the built React app on the same origin as the API for the localhost demo.
const frontend = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
const index = path.join(frontend, "index.html");
app.use(express.static(frontend, { index: false }));
// Semua alamat selain /api dan /uploads dilayani React Router, termasuk halaman 404-nya.
app.get(/^\/(?!(api|uploads)(\/|$)).*/, (_req, res, next) => {
  if (!existsSync(index)) return next();
  res.sendFile(index);
});

// Route yang tidak terdaftar
app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Endpoint tidak ditemukan", details: null });
});

app.use(errorHandler);
