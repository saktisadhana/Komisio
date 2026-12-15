-- CreateEnum
CREATE TYPE "CaraBayar" AS ENUM ('MANUAL', 'QRIS', 'VA');

-- CreateEnum
CREATE TYPE "JenisMetode" AS ENUM ('QRIS', 'BANK', 'EWALLET');

-- AlterEnum
ALTER TYPE "StatusPembayaran" ADD VALUE 'KEDALUWARSA';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "hakPakaiSaatPesan" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "jawaban" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "Paket" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "deskripsi" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "gambar" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "hakPakai" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "kategoriId" INTEGER,
ADD COLUMN     "pertanyaan" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "terbit" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "termasuk" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Pembayaran" ADD COLUMN     "cara" "CaraBayar" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "kedaluwarsaPada" TIMESTAMP(3),
ADD COLUMN     "tagihan" JSONB,
ALTER COLUMN "buktiPath" DROP NOT NULL;

-- CreateTable
CREATE TABLE "ProfilArtis" (
    "artisId" INTEGER NOT NULL,
    "bio" TEXT NOT NULL DEFAULT '',
    "ketentuan" TEXT NOT NULL DEFAULT '',
    "avatar" TEXT,
    "banner" TEXT,
    "warna" TEXT NOT NULL DEFAULT '#6041dc',
    "galeri" JSONB NOT NULL DEFAULT '[]',
    "html" TEXT NOT NULL DEFAULT '',
    "css" TEXT NOT NULL DEFAULT '',
    "js" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "ProfilArtis_pkey" PRIMARY KEY ("artisId")
);

-- CreateTable
CREATE TABLE "MetodeBayar" (
    "id" SERIAL NOT NULL,
    "artisId" INTEGER NOT NULL,
    "jenis" "JenisMetode" NOT NULL,
    "penyedia" TEXT NOT NULL,
    "nomor" TEXT,
    "atasNama" TEXT NOT NULL,
    "qrisPath" TEXT,

    CONSTRAINT "MetodeBayar_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MetodeBayar_artisId_idx" ON "MetodeBayar"("artisId");

-- CreateIndex
CREATE INDEX "Paket_terbit_kategoriId_idx" ON "Paket"("terbit", "kategoriId");

-- AddForeignKey
ALTER TABLE "ProfilArtis" ADD CONSTRAINT "ProfilArtis_artisId_fkey" FOREIGN KEY ("artisId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetodeBayar" ADD CONSTRAINT "MetodeBayar_artisId_fkey" FOREIGN KEY ("artisId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Paket" ADD CONSTRAINT "Paket_kategoriId_fkey" FOREIGN KEY ("kategoriId") REFERENCES "Kategori"("id") ON DELETE SET NULL ON UPDATE CASCADE;
