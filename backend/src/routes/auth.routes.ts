import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { login, masukFirebase, me } from "../controllers/auth.controller";
import { requireAuth } from "../middlewares/auth";

export const authRouter = Router();

// ponytail: hitungan di memori per instance. Pindahkan ke database jika instance lebih dari beberapa.
// Dihitung per email, bukan per IP, karena alamat IP di belakang CDN bisa dipalsukan.
const batasiLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.body?.email ?? "").trim().toLowerCase(),
  handler: (_req, res) => {
    res.status(429).json({ success: false, message: "Terlalu banyak percobaan masuk. Coba lagi 15 menit lagi.", details: null });
  },
});

authRouter.post("/sesi", masukFirebase); // pintu masuk utama; pendaftaran dan salah sandi dibatasi Firebase
authRouter.post("/login", batasiLogin, login); // akun contoh dari seed
authRouter.get("/me", requireAuth, me);
