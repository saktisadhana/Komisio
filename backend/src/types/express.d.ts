import type { Role } from "../generated/prisma/client";

// Data user yang disimpan di dalam token JWT dan ditempel ke req.user oleh middleware requireAuth.
export type AuthUser = { id: number; role: Role };

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
