import { HttpError } from "../utils/http-error";

// Artis menyusun pertanyaan di listing. Pembeli menjawabnya saat memesan, dan
// pertanyaan + jawaban disalin ke pesanan supaya tidak ikut berubah kalau listing diedit.

const TIPE = ["TEKS", "PILIHAN", "GAMBAR"] as const;
export const MAKS_PERTANYAAN = 10;
export const MAKS_REFERENSI = 5; // gambar per pertanyaan
const ID = /^[a-z0-9]{1,12}$/;

export type Pertanyaan = {
  id: string;
  teks: string;
  tipe: (typeof TIPE)[number];
  wajib: boolean;
  opsi: string[];
};
export type Jawaban = Pertanyaan & { jawaban: string; gambar: string[] };

const teksRapi = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function bacaPertanyaan(value: unknown): Pertanyaan[] {
  const gagal = (pesan: string) => new HttpError(400, "Periksa pertanyaan untuk pembeli.", { pertanyaan: pesan });
  if (!Array.isArray(value)) throw gagal("Daftar pertanyaan tidak valid.");
  if (value.length > MAKS_PERTANYAAN) throw gagal(`Maksimal ${MAKS_PERTANYAAN} pertanyaan.`);
  const ids = new Set<string>();
  return value.map((item, i) => {
    const nomor = `Pertanyaan ${i + 1}`;
    const id = teksRapi(item?.id);
    const teks = teksRapi(item?.teks);
    if (!ID.test(id) || ids.has(id)) throw gagal(`${nomor} tidak valid. Hapus lalu tambahkan lagi.`);
    ids.add(id);
    if (!teks || teks.length > 200) throw gagal(`${nomor} perlu teks 1–200 karakter.`);
    if (!TIPE.includes(item.tipe)) throw gagal(`${nomor} perlu jenis jawaban.`);
    const opsi: string[] =
      item.tipe === "PILIHAN" && Array.isArray(item.opsi)
        ? [...new Set<string>(item.opsi.map(teksRapi).filter(Boolean))]
        : [];
    if (item.tipe === "PILIHAN" && (opsi.length < 2 || opsi.length > 12 || opsi.some((o) => o.length > 80)))
      throw gagal(`${nomor} perlu 2–12 pilihan, masing-masing maksimal 80 karakter.`);
    return { id, teks, tipe: item.tipe, wajib: item.wajib === true, opsi };
  });
}

export function susunJawaban(
  pertanyaan: Pertanyaan[],
  isian: Record<string, unknown>,
  gambar: Record<string, string[]>,
): Jawaban[] {
  const errors: Record<string, string> = {};
  for (const id of Object.keys(gambar)) {
    const tujuan = pertanyaan.find((p) => p.id === id);
    if (tujuan?.tipe !== "GAMBAR") errors["ref_" + id] = "Pertanyaan ini tidak menerima gambar.";
    else if (gambar[id].length > MAKS_REFERENSI)
      errors["ref_" + id] = `${tujuan.teks}: maksimal ${MAKS_REFERENSI} gambar.`;
  }
  const hasil = pertanyaan.map((p) => {
    const jawaban = p.tipe === "GAMBAR" ? "" : teksRapi(isian[p.id]);
    const file = p.tipe === "GAMBAR" ? (gambar[p.id] ?? []) : [];
    if (p.wajib && !jawaban && !file.length) errors[p.id] = `${p.teks}: wajib diisi.`;
    if (jawaban.length > 4000) errors[p.id] = `${p.teks}: maksimal 4.000 karakter.`;
    if (jawaban && p.tipe === "PILIHAN" && !p.opsi.includes(jawaban)) errors[p.id] = `${p.teks}: pilih salah satu jawaban.`;
    return { ...p, jawaban, gambar: file };
  });
  if (Object.keys(errors).length) throw new HttpError(400, "Lengkapi brief sebelum mengirim.", errors);
  return hasil;
}
