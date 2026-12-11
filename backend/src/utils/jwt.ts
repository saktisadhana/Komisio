import jwt from "jsonwebtoken";
import { Role } from "../generated/prisma/client";
import type { AuthUser } from "../types/express";

const SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  throw new Error("JWT_SECRET belum diisi di file .env");
}

const EXPIRES_IN = "1d";

/** Buat token untuk user yang berhasil login/register. Payload: { id, role }. */
export function signToken(user: AuthUser): string {
  return jwt.sign({ id: user.id, role: user.role }, SECRET!, { expiresIn: EXPIRES_IN });
}

/**
 * Baca dan periksa token. Mengembalikan null kalau token salah, kedaluwarsa,
 * atau isinya tidak sesuai bentuk { id, role }.
 */
export function verifyToken(token: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, SECRET!);
    if (
      typeof payload === "object" &&
      typeof payload.id === "number" &&
      Object.values(Role).includes(payload.role)
    ) {
      return { id: payload.id, role: payload.role };
    }
    return null;
  } catch {
    return null;
  }
}
