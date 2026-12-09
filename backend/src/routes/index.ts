import { Router } from "express";
import { prisma } from "../lib/prisma";

// Router utama. Setiap anggota menambahkan router fiturnya di sini, misalnya:
//   router.use("/auth", authRouter);         // Nasar
//   router.use("/orders", orderRouter);      // Nasar + Anggota 4
//   router.use("/paket", paketRouter);       // Anggota 4
//   router.use("/dashboard", dashboardRouter); // Anggota 4
export const router = Router();

// Cek apakah server dan database hidup: GET /api/health
router.get("/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ success: true, message: "Server dan database berjalan" });
});
