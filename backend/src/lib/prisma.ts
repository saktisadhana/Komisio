import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

// Prisma 7 terhubung ke PostgreSQL lewat driver adapter (@prisma/adapter-pg).
// Satu instance ini dipakai bersama oleh semua route/controller.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });

export const prisma = new PrismaClient({ adapter });
