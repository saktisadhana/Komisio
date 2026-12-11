import type { RequestHandler } from "express";
import type { Role } from "../generated/prisma/client";
import { HttpError } from "../utils/http-error";
import { verifyToken } from "../utils/jwt";

/**
 * Wajib login. Membaca header `Authorization: Bearer <token>`,
 * lalu menempelkan { id, role } ke req.user. Tanpa token / token salah → 401.
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw new HttpError(401, "Silakan login terlebih dahulu");
  }

  const user = verifyToken(header.slice("Bearer ".length).trim());
  if (!user) {
    throw new HttpError(401, "Token tidak valid atau sudah kedaluwarsa");
  }

  req.user = user;
  next();
};

/**
 * Hanya role tertentu yang boleh lewat. Pasang SETELAH requireAuth.
 * Contoh: router.post("/:id/accept", requireAuth, requireRole("ARTIS"), accept)
 */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) {
      throw new HttpError(401, "Silakan login terlebih dahulu");
    }
    if (!roles.includes(req.user.role)) {
      throw new HttpError(403, `Aksi ini hanya untuk ${roles.join(" / ")}`);
    }
    next();
  };
