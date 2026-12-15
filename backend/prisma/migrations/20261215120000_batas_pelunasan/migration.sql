ALTER TABLE "Order" ADD COLUMN "batasPelunasan" TIMESTAMP(3);

-- Beri pesanan lama waktu penuh sejak migrasi, tanpa pembatalan retroaktif.
UPDATE "Order"
SET "batasPelunasan" = (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + INTERVAL '72 hours'
WHERE "status" = 'MENUNGGU_PELUNASAN';
