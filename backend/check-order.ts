// Uji end-to-end business logic pesanan: T1, T2, T3, revisi, pembatalan, pembayaran, kepemilikan.
// Jalankan di database demo yang baru di-seed, dengan server API menyala:
//   npx prisma db seed
//   npm run dev
//   npx tsx check-order.ts            (API_URL=... untuk alamat lain, default http://localhost:3000/api)
const B = process.env.API_URL ?? "http://localhost:3000/api";
let lulus = 0, gagal = 0;
const cek = (nama: string, kondisi: unknown, info: unknown = "") => {
  if (kondisi) { lulus++; console.log("  PASS", nama); }
  else { gagal++; console.log("  FAIL", nama, info); }
};
const png = () => new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" });

async function api(method: string, path: string, token?: string | null, body?: unknown): Promise<any> {
  const opt: { method: string; headers: Record<string, string>; body?: any } = { method, headers: {} };
  if (token) opt.headers.Authorization = `Bearer ${token}`;
  if (body instanceof FormData) opt.body = body;
  else if (body !== undefined) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
  const r = await fetch(B + path, opt);
  const ct = r.headers.get("content-type") ?? "";
  const json = ct.includes("json") ? await r.json() : { raw: Buffer.from(await r.arrayBuffer()) };
  return { s: r.status, ...json };
}
const login = async (e: string): Promise<string> => (await api("POST", "/auth/login", null, { email: `${e}@komisio.test`, password: "password123" })).data.token;
const form = (o: Record<string, Blob | string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) v instanceof Blob ? f.append(k, v, `${k}.png`) : f.append(k, v);
  return f;
};

async function jawabUntuk(paketId: number) {
  const pk = (await api("GET", `/packages/${paketId}`, null)).data;
  const jawaban: Record<string, string> = {};
  for (const q of pk.pertanyaan ?? []) {
    if (!q.wajib) continue;
    if (q.tipe === "GAMBAR") throw new Error("pertanyaan GAMBAR wajib belum didukung skrip uji");
    jawaban[q.id] = q.tipe === "PILIHAN" ? q.opsi[0] : "jawaban uji";
  }
  return jawaban;
}

const T: Record<string, string> = {};
for (const u of ["rina", "bima", "andi", "sari", "dewi"]) T[u] = await login(u);
const me = async (u: string): Promise<any> => (await api("GET", "/auth/me", T[u])).data;
const semua = async (u: string): Promise<any[]> => (await api("GET", "/orders?limit=50", T[u])).data;
const idDari = async (u: string, judul: string): Promise<number> => (await semua(u)).find((o: any) => o.judul === judul).id;
const detail = async (u: string, id: number): Promise<any> => (await api("GET", `/orders/${id}`, T[u])).data;

const ID = {
  armor: await idDari("andi", "OC aku versi armor"),
  avatar: await idDari("sari", "Avatar Discord"),
  game: await idDari("dewi", "Ilustrasi karakter game"),
  couple: await idDari("andi", "Couple art anniversary"),
  vtuber: await idDari("sari", "Headshot vtuber"),
  band: await idDari("dewi", "Fanart kelompok band"),
  pinup: await idDari("sari", "Pin-up poster"),
  stiker: await idDari("dewi", "Stiker chibi teman"),
};

console.log("\n[A] Alur berhasil — OC aku versi armor");
let r = await api("POST", `/orders/${ID.armor}/accept`, T.rina);
cek("Rina terima → MENUNGGU_DP", r.s === 200 && r.data.status === "MENUNGGU_DP" && r.data.batasDP, JSON.stringify(r));
cek("slot Rina 5 → 6", (await me("rina")).slotTerpakai === 6);
r = await api("POST", `/orders/${ID.armor}/accept`, T.rina);
cek("terima dua kali → 409", r.s === 409, r.message);
r = await api("POST", `/orders/${ID.armor}/payments`, T.andi, form({ bukti: png(), nomorReferensi: "UJI-DP-1" }));
cek("Andi unggah DP → 201, nominal 125000 (50% dari 250000)", r.s === 201 && Number(r.data.nominal) === 125000 && r.data.jenis === "DP", JSON.stringify(r));
const dpId = r.data.id;
r = await api("POST", `/orders/${ID.armor}/payments`, T.andi, form({ bukti: png(), nomorReferensi: "UJI-DP-2" }));
cek("unggah DP lagi saat masih menunggu → 409", r.s === 409, r.message);
r = await api("POST", `/orders/${ID.armor}/payments/${dpId}/verify`, T.rina);
cek("Rina verifikasi DP → DIKERJAKAN / SKETSA", r.s === 200 && r.data.status === "DIKERJAKAN" && r.data.tahap === "SKETSA", JSON.stringify(r));
r = await api("POST", `/orders/${ID.armor}/payments/${dpId}/verify`, T.rina);
cek("verifikasi DP dua kali → 409", r.s === 409, r.message);

for (const tahap of ["SKETSA", "LINEART", "PEWARNAAN", "FINAL"]) {
  if (tahap === "FINAL") {
    r = await api("POST", `/orders/${ID.armor}/progress`, T.rina, form({ gambar: png() }));
    cek("WIP FINAL tanpa fileFinal → 400", r.s === 400, r.message);
  }
  const isi: Record<string, Blob | string> = tahap === "FINAL" ? { gambar: png(), fileFinal: png(), catatanArtis: "final" } : { gambar: png(), catatanArtis: tahap };
  r = await api("POST", `/orders/${ID.armor}/progress`, T.rina, form(isi));
  cek(`WIP ${tahap} → MENUNGGU_REVIEW`, r.s === 200 && r.data.status === "MENUNGGU_REVIEW" && r.data.tahap === tahap, JSON.stringify(r));
  r = await api("POST", `/orders/${ID.armor}/approve`, T.andi);
  if (tahap === "FINAL") {
    const final = (await detail("andi", ID.armor)).progress.at(-1);
    cek("batas pelunasan 72 jam sejak pembeli menyetujui final",
      Date.parse(r.data.batasPelunasan) - Date.parse(final.diputuskanPada) === 72 * 3600_000);
  } else cek("belum ada batas pelunasan pada " + tahap, r.data.batasPelunasan === null);
  const harap = tahap === "FINAL" ? "MENUNGGU_PELUNASAN" : "DIKERJAKAN";
  cek(`Andi setujui ${tahap} → ${harap}`, r.s === 200 && r.data.status === harap, JSON.stringify(r));
}
r = await api("GET", `/orders/${ID.armor}/final`, T.andi);
cek("unduh final sebelum lunas → 403", r.s === 403, r.message);
r = await api("POST", `/orders/${ID.armor}/payments`, T.andi, form({ bukti: png(), nomorReferensi: "UJI-LUNAS-1" }));
cek("unggah pelunasan → nominal 125000", r.s === 201 && r.data.jenis === "PELUNASAN" && Number(r.data.nominal) === 125000, JSON.stringify(r));
r = await api("POST", `/orders/${ID.armor}/payments/${r.data.id}/verify`, T.rina);
cek("Rina verifikasi pelunasan → SELESAI [T3]", r.s === 200 && r.data.status === "SELESAI", JSON.stringify(r));
cek("slot Rina 6 → 5", (await me("rina")).slotTerpakai === 5);
r = await api("GET", `/orders/${ID.armor}/final`, T.andi);
cek("Andi unduh final → 200 + isi file benar", r.s === 200 && r.raw?.toString("hex") === "89504e470d0a1a0a", r.s);
r = await api("GET", `/orders/${ID.armor}/final`, T.sari);
cek("pembeli lain unduh final → 403", r.s === 403);
const d = await detail("andi", ID.armor);
cek("log tercatat lengkap (14 baris)", d.logs.length === 14, d.logs.length);
cek("log terakhir VERIFIKASI_PELUNASAN", d.logs.at(-1).aksi === "VERIFIKASI_PELUNASAN");
const fr = await fetch(B.replace("/api", "") + "/uploads/final/" + d.fileFinalPath.split("/").pop());
cek("file final TIDAK bisa dibuka lewat /uploads/final", fr.status === 404, fr.status);
const media = (u: string, f: string) => fetch(B + "/media?file=" + encodeURIComponent(f), { headers: { Authorization: `Bearer ${T[u]}` } });
cek("preview bisa dibuka lewat /api/media oleh pemilik", (await media("andi", d.progress[0].gambarPreviewPath)).status === 200);
cek("preview TIDAK bisa dibuka pembeli lain", (await media("sari", d.progress[0].gambarPreviewPath)).status === 404);
cek("preview TIDAK bisa dibuka lewat URL statis", (await fetch(B.replace("/api", "") + "/" + d.progress[0].gambarPreviewPath)).status === 404);

console.log("\n[B] Negatif: slot penuh — Stiker chibi teman");
r = await api("POST", `/orders/${ID.stiker}/accept`, T.bima);
cek("Bima terima → 409 Slot penuh", r.s === 409 && /Slot penuh/.test(r.message), r.message);
cek("status tetap DIAJUKAN", (await detail("bima", ID.stiker)).status === "DIAJUKAN");
cek("slot Bima tetap 2", (await me("bima")).slotTerpakai === 2);

console.log("\n[C] Negatif: kuota revisi habis — Couple art anniversary");
r = await api("POST", `/orders/${ID.couple}/revise`, T.andi, { catatanBuyer: "tolong lagi" });
cek("revisi ke-3 → 409", r.s === 409 && /Kuota revisi/.test(r.message), r.message);
cek("status tetap MENUNGGU_REVIEW", (await detail("andi", ID.couple)).status === "MENUNGGU_REVIEW");

console.log("\n[D] Negatif: permintaan berulang — approve dua kali bersamaan");
const [a1, a2] = await Promise.all([
  api("POST", `/orders/${ID.couple}/approve`, T.andi),
  api("POST", `/orders/${ID.couple}/approve`, T.andi),
]);
cek("satu 200, satu 409", [a1.s, a2.s].sort().join() === "200,409", `${a1.s} ${a2.s}`);
const dc = await detail("andi", ID.couple);
cek("tahap naik SEKALI (LINEART → PEWARNAAN)", dc.tahap === "PEWARNAAN" && dc.status === "DIKERJAKAN", dc.tahap);
r = await api("POST", `/orders/${ID.couple}/approve`, T.andi);
cek("approve ketiga → 409", r.s === 409);

console.log("\n[E] Negatif: akses sebelum lunas — Headshot vtuber");
r = await api("GET", `/orders/${ID.vtuber}/final`, T.sari);
cek("Sari unduh final → 403", r.s === 403, r.message);

console.log("\n[F] Setujui otomatis — Pin-up poster");
r = await api("POST", `/orders/${ID.pinup}/auto-approve`, T.sari);
cek("pembeli memanggil auto-approve → 403 (role)", r.s === 403);
r = await api("POST", `/orders/${ID.pinup}/auto-approve`, T.bima);
cek("Bima setujui otomatis → DIKERJAKAN / LINEART", r.s === 200 && r.data.tahap === "LINEART", JSON.stringify(r));
cek("log SETUJUI_OTOMATIS_SKETSA", (await detail("bima", ID.pinup)).logs.at(-1).aksi === "SETUJUI_OTOMATIS_SKETSA");
r = await api("POST", `/orders/${ID.band}/progress`, T.rina, form({ gambar: png() }));
r = await api("POST", `/orders/${ID.band}/auto-approve`, T.rina);
cek("auto-approve sebelum batasReview lewat → 409", r.s === 409, r.message);

console.log("\n[G] Kepemilikan & role");
cek("Sari lihat pesanan Andi → 403", (await api("GET", `/orders/${ID.couple}`, T.sari)).s === 403);
cek("Rina terima pesanan milik Bima → 403", (await api("POST", `/orders/${ID.stiker}/accept`, T.rina)).s === 403);
cek("pesanan tidak ada → 404", (await api("GET", `/orders/99999`, T.andi)).s === 404);
cek("ID bukan angka → 400", (await api("GET", `/orders/abc`, T.andi)).s === 400);
cek("tanpa token → 401", (await api("GET", `/orders`, null)).s === 401);
cek("artis membuat pesanan → 403", (await api("POST", `/orders`, T.rina, {})).s === 403);

console.log("\n[H] Pembatalan");
const slotRina0 = (await me("rina")).slotTerpakai;
r = await api("POST", `/orders/${ID.game}/cancel`, T.dewi);
cek("Dewi batalkan di SKETSA → DIBATALKAN", r.s === 200 && r.data.status === "DIBATALKAN", JSON.stringify(r));
cek("slot Rina −1", (await me("rina")).slotTerpakai === slotRina0 - 1);
cek("log BATALKAN_DP_HANGUS", (await detail("dewi", ID.game)).logs.at(-1).aksi === "BATALKAN_DP_HANGUS");
r = await api("POST", `/orders/${ID.band}/cancel`, T.dewi);
cek("Dewi batalkan di PEWARNAAN → 409", r.s === 409, r.message);
r = await api("POST", `/orders/${ID.avatar}/cancel`, T.rina);
cek("Rina batalkan sebelum batasDP lewat → 409", r.s === 409, r.message);
r = await api("POST", `/orders/${ID.avatar}/cancel`, T.sari);
cek("Sari batalkan saat MENUNGGU_DP → 409", r.s === 409, r.message);

console.log("\n[I] Tolak bukti pembayaran — Avatar Discord");
const pay = (await detail("rina", ID.avatar)).pembayaran.find((p: any) => p.status === "MENUNGGU");
r = await api("POST", `/orders/${ID.avatar}/payments/${pay.id}/reject`, T.rina);
cek("Rina tolak bukti DP → DITOLAK", r.s === 200 && r.data.status === "DITOLAK", JSON.stringify(r));
cek("status pesanan tetap MENUNGGU_DP", (await detail("rina", ID.avatar)).status === "MENUNGGU_DP");
r = await api("POST", `/orders/${ID.avatar}/payments`, T.sari, form({ bukti: png(), nomorReferensi: pay.nomorReferensi }));
cek("unggah ulang dengan nomor referensi sama → 409", r.s === 409, r.message);
r = await api("POST", `/orders/${ID.avatar}/payments`, T.sari, form({ nomorReferensi: "X" }));
cek("tanpa file bukti → 400", r.s === 400, r.message);
const f = new FormData(); f.append("bukti", new Blob(["hai"]), "virus.exe"); f.append("nomorReferensi", "UJI-EXE");
r = await api("POST", `/orders/${ID.avatar}/payments`, T.sari, f);
cek("file .exe → 400", r.s === 400, r.message);
r = await api("POST", `/orders/${ID.avatar}/payments`, T.sari, form({ bukti: png(), nomorReferensi: "UJI-DP-BARU" }));
cek("unggah ulang dengan referensi baru → 201", r.s === 201, r.message);

console.log("\n[J] Buat & ubah pesanan");
r = await api("POST", "/orders", T.andi, { judul: "x", artisId: 1, paketId: 4, kategoriId: 1, deskripsiBrief: "y" });
cek("paket milik artis lain → 400", r.s === 400 && r.details?.artisId, JSON.stringify(r));
r = await api("POST", "/orders", T.andi, { judul: "", artisId: 1, paketId: 1, kategoriId: 1, deskripsiBrief: "", addOns: [{ addOnId: 1, jumlah: 0 }] });
cek("judul kosong & jumlah 0 → 400 dengan details", r.s === 400 && r.details.judul && r.details.addOns, JSON.stringify(r));
r = await api("POST", "/orders", T.andi, {
  judul: "Uji buat pesanan", artisId: 1, paketId: 3, kategoriId: 2, deskripsiBrief: "Fullbody + 2 karakter",
  addOns: [{ addOnId: 1, jumlah: 1 }, { addOnId: 2, jumlah: 2 }], hargaSaatPesan: 1, totalHarga: 1, jawaban: await jawabUntuk(3),
});
cek("buat pesanan → 201, totalHarga 350000+50000+2×100000 = 600000", r.s === 201 && Number(r.data.totalHarga) === 600000 && r.data.status === "DIAJUKAN", JSON.stringify(r));
const baru = r.data.id;
r = await api("POST", "/orders", T.andi, { judul: "Tanpa jawaban", paketId: 3 });
cek("brief tanpa jawaban wajib → 400", r.s === 400, JSON.stringify(r.details));
r = await api("PATCH", `/orders/${baru}`, T.andi, { judul: "Uji diubah" });
cek("ubah judul saat DIAJUKAN → 200", r.s === 200 && r.data.judul === "Uji diubah");
r = await api("PATCH", `/orders/${baru}`, T.andi, {});
cek("ubah tanpa field → 400", r.s === 400);
r = await api("POST", `/orders/${baru}/reject`, T.rina);
cek("Rina tolak → DITOLAK", r.s === 200 && r.data.status === "DITOLAK");
r = await api("PATCH", `/orders/${baru}`, T.andi, { judul: "lagi" });
cek("ubah setelah DITOLAK → 409", r.s === 409, r.message);
r = await api("POST", `/orders/${baru}/cancel`, T.andi);
cek("batalkan pesanan DITOLAK → 409", r.s === 409, r.message);

console.log("\n[K] Daftar pesanan");
r = await api("GET", "/orders?limit=3&page=2", T.rina);
cek("pagination meta benar", r.s === 200 && r.meta.page === 2 && r.meta.limit === 3 && r.data.length <= 3 && r.meta.total >= 10, JSON.stringify(r.meta));
cek("Rina hanya melihat pesanannya", (await semua("rina")).every((o: any) => o.artis.id === 1));
cek("Andi hanya melihat pesanannya", (await semua("andi")).every((o: any) => o.buyer.id === 3));
r = await api("GET", "/orders?status=DIKERJAKAN", T.rina);
cek("filter status", r.data.length > 0 && r.data.every((o: any) => o.status === "DIKERJAKAN"));
r = await api("GET", "/orders?search=ARMOR", T.rina);
cek("search tidak peka huruf besar", r.data.length === 1 && r.data[0].judul === "OC aku versi armor");
r = await api("GET", "/orders?search=andi", T.rina);
cek("search nama pembeli", r.data.length > 0 && r.data.every((o: any) => o.buyer.nama.includes("Andi")));
r = await api("GET", "/orders?status=NGAWUR", T.rina);
cek("status tidak dikenal → 400", r.s === 400);
r = await api("GET", "/orders?sortBy=totalHarga&order=asc&limit=50", T.rina);
cek("sort totalHarga asc", r.data.every((o: any, i: number, a: any[]) => i === 0 || Number(a[i - 1].totalHarga) <= Number(o.totalHarga)));

console.log("\n[M] Fitur tambahan dari commit Sakti");
r = await api("POST", "/orders", T.dewi, { judul: "Uji DELETE", artisId: 1, paketId: 1, kategoriId: 1, deskripsiBrief: "x", jawaban: await jawabUntuk(1) });
cek("snapshot ketentuan paket tersimpan di pesanan", r.data.persenDPSaatPesan === 50 && r.data.kuotaRevisiSaatPesan === 2, JSON.stringify(r.data));
const hapusId = r.data.id;
r = await api("DELETE", `/orders/${hapusId}`, T.dewi);
cek("DELETE pengajuan → DIBATALKAN", r.s === 200 && r.data.status === "DIBATALKAN", JSON.stringify(r));
cek("DELETE kedua → 409", (await api("DELETE", `/orders/${hapusId}`, T.dewi)).s === 409);
cek("DELETE pesanan DIKERJAKAN → 409", (await api("DELETE", `/orders/${ID.band}`, T.dewi)).s === 409);
const sel = (await semua("dewi")).find((o: any) => o.judul === "Potret keluarga");
r = await api("GET", `/orders/${sel.id}/final`, T.dewi);
cek("unduh final pesanan seed SELESAI → 200", r.s === 200 && r.raw?.length > 1000, r.s);
const dv = await detail("sari", ID.vtuber);
cek("detail menyembunyikan fileFinalPath sebelum SELESAI", dv.fileFinalPath === undefined);
r = await api("POST", `/orders/${ID.band}/approve`, T.dewi, { versi: 1 });
cek("approve dengan versi lama → 409", r.s === 409, r.message);
const wipBand = (await detail("dewi", ID.band)).progress.at(-1);
r = await api("POST", `/orders/${ID.band}/approve`, T.dewi, { versi: wipBand.id });
cek("approve dengan versi terbaru → 200", r.s === 200, r.message);
const [u1, u2] = await Promise.all([
  api("POST", `/orders/${ID.avatar}/payments`, T.sari, form({ bukti: png(), nomorReferensi: "RACE-1" })),
  api("POST", `/orders/${ID.avatar}/payments`, T.sari, form({ bukti: png(), nomorReferensi: "RACE-2" })),
]);
cek("2 upload bukti bersamaan → hanya satu 201", [u1.s, u2.s].filter((x) => x === 201).length <= 1, `${u1.s} ${u2.s}`);
r = await api("GET", "/dashboard?kategoriId=1", T.rina);
cek("dashboard merespons dengan filter", r.s === 200 && r.success, r.s);

console.log("\n[L] Konsistensi slot akhir");
for (const u of ["rina", "bima"]) {
  const m = await me(u);
  const aktif = (await semua(u)).filter((o: any) => ["MENUNGGU_DP", "DIKERJAKAN", "MENUNGGU_REVIEW", "MENUNGGU_PELUNASAN"].includes(o.status)).length;
  cek(`slotTerpakai ${u} (${m.slotTerpakai}) = jumlah pesanan aktif (${aktif})`, m.slotTerpakai === aktif);
}

console.log(`\nHasil: ${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);

export {};
