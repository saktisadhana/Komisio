import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Konfigurasi Prisma 7: lokasi schema, folder migration, perintah seed, dan URL database.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
