// Titik masuk untuk Neon Functions (lihat neon.ts). Untuk server biasa, pakai index.ts.
// Neon memanggil fetch(request), sedangkan Express butuh server HTTP Node. Jadi Express
// dijalankan di port lokal acak, lalu setiap permintaan diteruskan ke sana.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { parseTriggerDelivery } from "@neon/functions/triggers";
import { app } from "./app";
import { kirimPengingat, kirimPush } from "./services/notifikasi";

const asal = new Promise<string>((resolve, reject) => {
  const server = createServer(app);
  server.once("error", reject);
  server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
});

// Header per sambungan; fetch mengisinya sendiri.
const PER_SAMBUNGAN = ["connection", "content-length", "expect", "host", "keep-alive", "te", "transfer-encoding", "upgrade"];

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname, search, host } = new URL(request.url);
    // Dipanggil jadwal di neon.ts. Neon membuang header x-neon-* dari pengunjung, jadi hanya jadwal yang lolos.
    if (pathname === "/tugas/pengingat") {
      if (!(await parseTriggerDelivery(request)).ok) return new Response(null, { status: 401 });
      await kirimPengingat();
      return Response.json({ success: true });
    }
    const headers = new Headers(request.headers);
    for (const nama of PER_SAMBUNGAN) headers.delete(nama);
    headers.set("x-komisio-asal", "https://" + host); // alamat publik server, untuk gambar di tautan bagikan
    const hasil = await fetch((await asal) + pathname + search, {
      method: request.method,
      headers,
      body: request.body,
      duplex: "half",
      redirect: "manual",
      signal: request.signal,
    } as RequestInit);
    // Sebelum menjawab, bukan lewat waitUntil: Neon kadang membekukan server begitu jawaban terkirim,
    // dan push yang sedang jalan ikut hilang. Tanpa notifikasi baru, ini langsung selesai.
    await kirimPush().catch((err) => console.error("Push gagal:", err));
    return hasil;
  },
};
