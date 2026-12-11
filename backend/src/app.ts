import cors from "cors";
import express from "express";
import { errorHandler } from "./middlewares/error-handler";
import { router } from "./routes";

export const app = express();

app.use(cors({ origin: process.env.FRONTEND_URL ?? "http://localhost:5173" }));
app.use(express.json());
// Gambar WIP dan bukti transfer bisa dibuka langsung (nama file acak, tidak bisa ditebak).
// Folder uploads/final SENGAJA tidak dibuka: file final hanya lewat GET /api/orders/:id/final.
app.use("/uploads/preview", express.static("uploads/preview"));
app.use("/uploads/bukti", express.static("uploads/bukti"));

app.use("/api", router);

// Route yang tidak terdaftar
app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Endpoint tidak ditemukan", details: null });
});

app.use(errorHandler);
