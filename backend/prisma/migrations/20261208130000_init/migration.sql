-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ARTIS', 'BUYER');

-- CreateEnum
CREATE TYPE "StatusOrder" AS ENUM ('DIAJUKAN', 'MENUNGGU_DP', 'DIKERJAKAN', 'MENUNGGU_REVIEW', 'MENUNGGU_PELUNASAN', 'SELESAI', 'DITOLAK', 'DIBATALKAN');

-- CreateEnum
CREATE TYPE "Tahap" AS ENUM ('SKETSA', 'LINEART', 'PEWARNAAN', 'FINAL');

-- CreateEnum
CREATE TYPE "Keputusan" AS ENUM ('MENUNGGU', 'SETUJU', 'REVISI');

-- CreateEnum
CREATE TYPE "JenisPembayaran" AS ENUM ('DP', 'PELUNASAN');

-- CreateEnum
CREATE TYPE "StatusPembayaran" AS ENUM ('MENUNGGU', 'TERVERIFIKASI', 'DITOLAK');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "slotMaks" INTEGER NOT NULL DEFAULT 0,
    "slotTerpakai" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Paket" (
    "id" SERIAL NOT NULL,
    "artisId" INTEGER NOT NULL,
    "nama" TEXT NOT NULL,
    "harga" DECIMAL(12,2) NOT NULL,
    "kuotaRevisiPerTahap" INTEGER NOT NULL,
    "targetHariPerTahap" INTEGER NOT NULL,
    "persenDP" INTEGER NOT NULL DEFAULT 50,

    CONSTRAINT "Paket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AddOn" (
    "id" SERIAL NOT NULL,
    "artisId" INTEGER NOT NULL,
    "nama" TEXT NOT NULL,
    "harga" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "AddOn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Kategori" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,

    CONSTRAINT "Kategori_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" SERIAL NOT NULL,
    "judul" TEXT NOT NULL,
    "buyerId" INTEGER NOT NULL,
    "artisId" INTEGER NOT NULL,
    "paketId" INTEGER NOT NULL,
    "kategoriId" INTEGER NOT NULL,
    "hargaSaatPesan" DECIMAL(12,2) NOT NULL,
    "totalHarga" DECIMAL(12,2) NOT NULL,
    "status" "StatusOrder" NOT NULL DEFAULT 'DIAJUKAN',
    "tahap" "Tahap" NOT NULL DEFAULT 'SKETSA',
    "deskripsiBrief" TEXT NOT NULL,
    "batasDP" TIMESTAMP(3),
    "batasReview" TIMESTAMP(3),
    "fileFinalPath" TEXT,
    "tahapDimulaiPada" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderAddOn" (
    "orderId" INTEGER NOT NULL,
    "addOnId" INTEGER NOT NULL,
    "jumlah" INTEGER NOT NULL DEFAULT 1,
    "hargaSaatPesan" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "OrderAddOn_pkey" PRIMARY KEY ("orderId","addOnId")
);

-- CreateTable
CREATE TABLE "ProgressUpdate" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "tahap" "Tahap" NOT NULL,
    "gambarPreviewPath" TEXT NOT NULL,
    "catatanArtis" TEXT,
    "keputusan" "Keputusan" NOT NULL DEFAULT 'MENUNGGU',
    "catatanBuyer" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "diputuskanPada" TIMESTAMP(3),

    CONSTRAINT "ProgressUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pembayaran" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "jenis" "JenisPembayaran" NOT NULL,
    "nominal" DECIMAL(12,2) NOT NULL,
    "nomorReferensi" TEXT NOT NULL,
    "buktiPath" TEXT NOT NULL,
    "status" "StatusPembayaran" NOT NULL DEFAULT 'MENUNGGU',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "diverifikasiPada" TIMESTAMP(3),

    CONSTRAINT "Pembayaran_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogAktivitas" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "aksi" TEXT NOT NULL,
    "statusLama" "StatusOrder",
    "statusBaru" "StatusOrder",
    "waktu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LogAktivitas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Paket_artisId_idx" ON "Paket"("artisId");

-- CreateIndex
CREATE INDEX "AddOn_artisId_idx" ON "AddOn"("artisId");

-- CreateIndex
CREATE UNIQUE INDEX "Kategori_nama_key" ON "Kategori"("nama");

-- CreateIndex
CREATE INDEX "Order_status_idx" ON "Order"("status");

-- CreateIndex
CREATE INDEX "Order_artisId_status_idx" ON "Order"("artisId", "status");

-- CreateIndex
CREATE INDEX "Order_buyerId_idx" ON "Order"("buyerId");

-- CreateIndex
CREATE INDEX "Order_kategoriId_idx" ON "Order"("kategoriId");

-- CreateIndex
CREATE INDEX "ProgressUpdate_orderId_tahap_idx" ON "ProgressUpdate"("orderId", "tahap");

-- CreateIndex
CREATE UNIQUE INDEX "Pembayaran_nomorReferensi_key" ON "Pembayaran"("nomorReferensi");

-- CreateIndex
CREATE INDEX "Pembayaran_orderId_idx" ON "Pembayaran"("orderId");

-- CreateIndex
CREATE INDEX "LogAktivitas_orderId_idx" ON "LogAktivitas"("orderId");

-- AddForeignKey
ALTER TABLE "Paket" ADD CONSTRAINT "Paket_artisId_fkey" FOREIGN KEY ("artisId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AddOn" ADD CONSTRAINT "AddOn_artisId_fkey" FOREIGN KEY ("artisId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_artisId_fkey" FOREIGN KEY ("artisId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_paketId_fkey" FOREIGN KEY ("paketId") REFERENCES "Paket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_kategoriId_fkey" FOREIGN KEY ("kategoriId") REFERENCES "Kategori"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAddOn" ADD CONSTRAINT "OrderAddOn_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAddOn" ADD CONSTRAINT "OrderAddOn_addOnId_fkey" FOREIGN KEY ("addOnId") REFERENCES "AddOn"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressUpdate" ADD CONSTRAINT "ProgressUpdate_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pembayaran" ADD CONSTRAINT "Pembayaran_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogAktivitas" ADD CONSTRAINT "LogAktivitas_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogAktivitas" ADD CONSTRAINT "LogAktivitas_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
