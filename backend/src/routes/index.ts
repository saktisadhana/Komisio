import { Router } from "express";
import { prisma } from "../lib/prisma";
import { authRouter } from "./auth.routes";
import { orderRouter } from "./order.routes";
import { catalogRouter } from "./catalog.routes";
import { listingRouter } from "./listing.routes";
import { notifikasiRouter } from "./notifikasi.routes";
import { adminRouter } from "./admin.routes";
import { kirimLaporan } from "../controllers/percakapan.controller";
import { notifikasiMidtrans } from "../controllers/payment.controller";
import { requireAuth } from "../middlewares/auth";
import { filterDariQuery } from "../controllers/order.controller";
import { monitor } from "../services/monitoring";
import { privateMedia } from "../controllers/media.controller";

// Router utama. Setiap anggota menambahkan router fiturnya di sini, misalnya:
//   router.use("/packages", paketRouter);    // Anggota 4
//   router.use("/dashboard", dashboardRouter); // Anggota 4
export const router = Router();

// Cek apakah server dan database hidup: GET /api/health
router.get("/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ success: true, message: "Server dan database berjalan" });
});

router.use("/auth", authRouter); // Nasar
router.use("/orders", orderRouter); // Nasar (+ Anggota 4)
router.use("/notifikasi", notifikasiRouter);
router.use("/admin", adminRouter);
router.post("/laporan", requireAuth, kirimLaporan);
router.use(catalogRouter);
router.use(listingRouter);
router.post("/pembayaran/notifikasi", notifikasiMidtrans);
router.get("/media", requireAuth, privateMedia);

router.get(["/dashboard", "/dashboard/summary"], requireAuth, async (req, res) => {
  const user = req.user!;
  const artist = user.role === "ARTIS";
  const where = { ...filterDariQuery(req.query), ...(artist ? { artisId: user.id } : { buyerId: user.id }) };
  res.json({ success: true, data: await monitor(where, user.id, artist) });
});
