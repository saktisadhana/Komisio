ALTER TABLE "Order" ADD COLUMN "persenDPSaatPesan" INTEGER,
    ADD COLUMN "kuotaRevisiSaatPesan" INTEGER,
    ADD COLUMN "targetHariSaatPesan" INTEGER;

UPDATE "Order" AS o
SET "persenDPSaatPesan" = p."persenDP",
    "kuotaRevisiSaatPesan" = p."kuotaRevisiPerTahap",
    "targetHariSaatPesan" = p."targetHariPerTahap"
FROM "Paket" AS p WHERE o."paketId" = p."id";

ALTER TABLE "Order" ALTER COLUMN "persenDPSaatPesan" SET NOT NULL,
    ALTER COLUMN "kuotaRevisiSaatPesan" SET NOT NULL,
    ALTER COLUMN "targetHariSaatPesan" SET NOT NULL;
