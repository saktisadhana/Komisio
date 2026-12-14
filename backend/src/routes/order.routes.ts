import { Router } from "express";
import {
  batalkanPesanan,
  mintaRevisi,
  setujuiOtomatis,
  setujuiProgress,
  terimaPesanan,
  tolakPesanan,
  unduhFinal,
  unggahProgress,
} from "../controllers/order-action.controller";
import { buatPesanan, daftarPesanan, detailPesanan, ubahPesanan } from "../controllers/order.controller";
import { tolakPembayaran, unggahPembayaran, verifikasiPembayaran } from "../controllers/payment.controller";
import { upload } from "../lib/upload";
import { requireAuth, requireRole } from "../middlewares/auth";

// Semua endpoint pesanan wajib login.
// Kepemilikan pesanan (pembeli/artis yang bersangkutan) dicek di setiap controller.
export const orderRouter = Router();
orderRouter.use(requireAuth);

const ARTIS = requireRole("ARTIS");
const BUYER = requireRole("BUYER");

// --- CRUD ---
orderRouter.get("/", daftarPesanan);
orderRouter.post("/", BUYER, buatPesanan);
orderRouter.get("/:id", detailPesanan);
orderRouter.patch("/:id", BUYER, ubahPesanan);
orderRouter.delete("/:id", BUYER, batalkanPesanan);

// --- Aksi perpindahan status ---
orderRouter.post("/:id/accept", ARTIS, terimaPesanan); // T1
orderRouter.post("/:id/reject", ARTIS, tolakPesanan);
orderRouter.post("/:id/cancel", batalkanPesanan); // pembeli & artis, syarat berbeda

orderRouter.post("/:id/payments", BUYER, upload.single("bukti"), unggahPembayaran);
orderRouter.post("/:id/payments/:paymentId/verify", ARTIS, verifikasiPembayaran); // T3 untuk pelunasan
orderRouter.post("/:id/payments/:paymentId/reject", ARTIS, tolakPembayaran);

orderRouter.post(
  "/:id/progress",
  ARTIS,
  upload.fields([
    { name: "gambar", maxCount: 1 },
    { name: "fileFinal", maxCount: 1 },
  ]),
  unggahProgress,
);
orderRouter.post("/:id/approve", BUYER, setujuiProgress); // T2
orderRouter.post("/:id/revise", BUYER, upload.single("gambar"), mintaRevisi);
orderRouter.post("/:id/auto-approve", ARTIS, setujuiOtomatis); // T2

orderRouter.get("/:id/final", BUYER, unduhFinal);
