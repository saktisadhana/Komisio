// Alamat server API. Kosong = satu alamat dengan halaman ini (lokal).
// Versi online mengisinya lewat .env.marketplace.
export const API = import.meta.env.VITE_API ?? "";
export const SESSION_KEY = "komisio-session";
/** Ada di localStorage kalau browser ini punya login Firebase yang bisa disambung lagi. */
export const TANDA_AKUN = "komisio-akun";

export function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

// Neon Functions menolak permintaan di atas 10 MB, dihitung dari semua file sekaligus.
const MAKS_TOTAL = 9.5 * 1024 * 1024;
const ukuran = (form) =>
  [...form.values()].reduce((sum, v) => sum + (v.size ?? 0), 0);

async function kecilkan(file) {
  const bitmap = await createImageBitmap(file);
  const skala = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * skala);
  canvas.height = Math.round(bitmap.height * skala);
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff"; // JPEG tidak punya transparansi
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((done) =>
    canvas.toBlob(done, "image/jpeg", 0.85),
  );
  return blob && blob.size < file.size
    ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg")
    : file;
}

/**
 * Kalau total file terlalu besar, kecilkan referensi, galeri, dan bukti. File final dan
 * gambar progres dikirim apa adanya; hanya pratinjau pendamping file final yang boleh dikecilkan.
 */
async function muat(form) {
  if (ukuran(form) <= MAKS_TOTAL) return form;
  const boleh = form.has("fileFinal")
    ? /^gambar$/
    : /^(ref_.+|publik|bukti)$/;
  const hasil = new FormData();
  for (const [key, value] of form)
    hasil.append(
      key,
      value.size && boleh.test(key)
        ? await kecilkan(value).catch(() => value)
        : value,
    );
  if (ukuran(hasil) > MAKS_TOTAL)
    throw new Error(
      "Total file lebih dari 9,5 MB. Kurangi atau perkecil filenya.",
    );
  return hasil;
}

export async function request(
  path,
  {
    token = readSession()?.token,
    method = "GET",
    body,
    signal,
    binary = false,
  } = {},
) {
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (body !== undefined && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  if (body instanceof FormData) body = await muat(body);
  let response;
  try {
    response = await fetch(API + "/api/" + path, { method, headers, body, signal });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Server Komisio tidak bisa dihubungi. Coba lagi.");
  }
  if (response.ok && binary) return response;
  if (response.status === 204) return null;
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    const error = new Error(
      result?.message || "Server Komisio belum siap. Coba lagi.",
    );
    error.status = response.status;
    error.details = result?.details;
    // Balasan untuk token lama tidak boleh menghapus sesi yang baru disambung.
    if (response.status === 401 && token && token === readSession()?.token)
      window.dispatchEvent(new Event("komisio:expired"));
    throw error;
  }
  return result;
}

export const rupiah = (value) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(Number(value));
export const label = (value) => {
  const words = value?.toLowerCase().replaceAll("_", " ") || "—";
  return (words[0].toUpperCase() + words.slice(1))
    .replace(/\bdp\b/i, "DP")
    .replace(/\bqris\b/i, "QRIS")
    .replace(/\bva\b/i, "virtual account")
    .replace(/\bwip\b/i, "progres");
};
/** Alamat gambar publik (sampul listing, galeri, avatar). */
export const berkas = (file) => API + jalurBerkas(file);
/** Versi tanpa alamat server, untuk ditulis di kode profil artis. */
export const jalurBerkas = (file) => "/api/berkas/" + file.split("/").pop();
export const MAKS_MB = 9;
export const date = (value) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      }).format(new Date(value)) + " WIB"
    : "—";
