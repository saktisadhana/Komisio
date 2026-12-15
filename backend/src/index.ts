import "dotenv/config";
import { createServer } from "node:http";
import { app } from "./app";
import { kirimPengingat, kirimPush } from "./services/notifikasi";

const PORT = Number(process.env.PORT ?? 3000);

const catat = (err: unknown) => console.error("Notifikasi gagal:", err);
const server = createServer((req, res) => {
  res.on("finish", () => kirimPush().catch(catat));
  app(req, res);
}).listen(PORT, () => {
  console.log(`Komisio API berjalan di http://localhost:${PORT}/api`);
});

// Di Neon tugas ini dijalankan jadwal di neon.ts.
setInterval(() => kirimPengingat().catch(catat), 60 * 60 * 1000).unref();

// Server hosting mengirim SIGTERM sebelum mematikan proses. Selesaikan dulu permintaan yang berjalan.
process.on("SIGTERM", () => server.close(() => process.exit(0)));
