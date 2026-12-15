// Jadikan satu email sebagai admin:  npm run admin -- nama@contoh.com "Nama Admin"
// Orangnya lalu masuk seperti biasa di /masuk dengan email itu (Google, atau email yang sudah diverifikasi).
import { prisma } from "./src/lib/prisma";

const email = process.argv[2]?.trim().toLowerCase();
const nama = process.argv[3]?.trim() || "Admin Komisio";
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Tulis emailnya: npm run admin -- nama@contoh.com "Nama Admin"');

const ada = await prisma.user.findUnique({ where: { email }, include: { _count: { select: { ordersAsBuyer: true, ordersAsArtis: true, paket: true } } } });
if (ada && ada.role !== "ADMIN" && Object.values(ada._count).some(Boolean))
  throw new Error("Email ini sudah punya pesanan atau listing. Pakai email lain supaya admin tidak menilai transaksinya sendiri.");
await prisma.user.upsert({ where: { email }, update: { role: "ADMIN" }, create: { email, nama, role: "ADMIN" } });
console.log(`${email} sekarang admin.`);
await prisma.$disconnect();
