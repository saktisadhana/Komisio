-- CreateEnum
CREATE TYPE "JenisLaporan" AS ENUM ('PESANAN', 'LISTING', 'PROFIL', 'ULASAN');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'ADMIN';

-- AlterTable
ALTER TABLE "Paket" ADD COLUMN     "ditahan" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "alasanTutup" TEXT,
ADD COLUMN     "ditutupPada" TIMESTAMP(3),
ADD COLUMN     "firebaseUid" TEXT,
ALTER COLUMN "password" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Notifikasi" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "judul" TEXT NOT NULL,
    "isi" TEXT NOT NULL DEFAULT '',
    "tautan" TEXT NOT NULL,
    "kunci" TEXT,
    "dibacaPada" TIMESTAMP(3),
    "dikirimPada" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notifikasi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LanggananPush" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,

    CONSTRAINT "LanggananPush_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pesan" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "pengirimId" INTEGER NOT NULL,
    "isi" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pesan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ulasan" (
    "orderId" INTEGER NOT NULL,
    "artisId" INTEGER NOT NULL,
    "nilai" INTEGER NOT NULL,
    "isi" TEXT NOT NULL DEFAULT '',
    "disembunyikan" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Ulasan_pkey" PRIMARY KEY ("orderId")
);

-- CreateTable
CREATE TABLE "Laporan" (
    "id" SERIAL NOT NULL,
    "pelaporId" INTEGER NOT NULL,
    "jenis" "JenisLaporan" NOT NULL,
    "targetId" INTEGER NOT NULL,
    "alasan" TEXT NOT NULL,
    "jawaban" TEXT,
    "selesaiPada" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Laporan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pengembalian" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "nominal" DECIMAL(12,2) NOT NULL,
    "nomorReferensi" TEXT NOT NULL,
    "catatan" TEXT NOT NULL,
    "adminId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pengembalian_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogAdmin" (
    "id" SERIAL NOT NULL,
    "adminId" INTEGER NOT NULL,
    "aksi" TEXT NOT NULL,
    "sasaran" TEXT NOT NULL,
    "alasan" TEXT NOT NULL,
    "waktu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LogAdmin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Notifikasi_kunci_key" ON "Notifikasi"("kunci");

-- CreateIndex
CREATE INDEX "Notifikasi_userId_createdAt_idx" ON "Notifikasi"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Notifikasi_dikirimPada_idx" ON "Notifikasi"("dikirimPada");

-- CreateIndex
CREATE UNIQUE INDEX "LanggananPush_endpoint_key" ON "LanggananPush"("endpoint");

-- CreateIndex
CREATE INDEX "LanggananPush_userId_idx" ON "LanggananPush"("userId");

-- CreateIndex
CREATE INDEX "Pesan_orderId_id_idx" ON "Pesan"("orderId", "id");

-- CreateIndex
CREATE INDEX "Pesan_pengirimId_createdAt_idx" ON "Pesan"("pengirimId", "createdAt");

-- CreateIndex
CREATE INDEX "Ulasan_artisId_disembunyikan_idx" ON "Ulasan"("artisId", "disembunyikan");

-- CreateIndex
CREATE INDEX "Laporan_selesaiPada_createdAt_idx" ON "Laporan"("selesaiPada", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Pengembalian_nomorReferensi_key" ON "Pengembalian"("nomorReferensi");

-- CreateIndex
CREATE INDEX "Pengembalian_orderId_idx" ON "Pengembalian"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "User_firebaseUid_key" ON "User"("firebaseUid");

-- AddForeignKey
ALTER TABLE "Notifikasi" ADD CONSTRAINT "Notifikasi_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LanggananPush" ADD CONSTRAINT "LanggananPush_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pesan" ADD CONSTRAINT "Pesan_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pesan" ADD CONSTRAINT "Pesan_pengirimId_fkey" FOREIGN KEY ("pengirimId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ulasan" ADD CONSTRAINT "Ulasan_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ulasan" ADD CONSTRAINT "Ulasan_artisId_fkey" FOREIGN KEY ("artisId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Laporan" ADD CONSTRAINT "Laporan_pelaporId_fkey" FOREIGN KEY ("pelaporId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pengembalian" ADD CONSTRAINT "Pengembalian_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pengembalian" ADD CONSTRAINT "Pengembalian_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogAdmin" ADD CONSTRAINT "LogAdmin_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
