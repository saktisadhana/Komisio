import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import config from "./firebase-config.json";

export const emulated = import.meta.env.VITE_FIREBASE_EMULATORS === "true" &&
  ["localhost", "127.0.0.1"].includes(location.hostname);
export const firebase = initializeApp(emulated ? { ...config, projectId: "demo-komisio" } : config);
export const auth = getAuth(firebase);

auth.languageCode = "id"; // bahasa email verifikasi dan atur ulang sandi
if (emulated) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
}

export const realSmsEnabled = import.meta.env.VITE_FIREBASE_SMS_ENABLED === "true";

/** Tombol "Lanjut" di halaman Firebase kembali ke sini. Alamat lokal belum tentu diizinkan Firebase. */
export const tautanKembali = () =>
  location.hostname === "localhost" || location.hostname === "127.0.0.1"
    ? undefined
    : { url: location.origin + import.meta.env.BASE_URL + "masuk" };

export function canUseLibrary(user) {
  return Boolean(user?.emailVerified || user?.phoneNumber);
}

export function displayError(error) {
  const messages = {
    "auth/invalid-credential": "Email atau kata sandi tidak cocok.",
    "auth/wrong-password": "Email atau kata sandi tidak cocok.",
    "auth/user-not-found": "Email atau kata sandi tidak cocok.",
    "auth/user-disabled": "Akun ini dinonaktifkan. Hubungi pengelola Komisio lewat halaman Kontak.",
    "auth/email-already-in-use": "Email ini sudah terdaftar. Masuk dengan metode awal atau atur ulang kata sandi.",
    "auth/account-exists-with-different-credential": "Email ini sudah terdaftar dengan metode lain. Gunakan metode masuk sebelumnya.",
    "auth/weak-password": "Gunakan kata sandi minimal delapan karakter.",
    "auth/popup-blocked": "Izinkan jendela pop-up pada browser, lalu coba lagi.",
    "auth/popup-closed-by-user": "Jendela masuk ditutup. Kamu bisa mencoba lagi.",
    "auth/invalid-verification-code": "Kode verifikasi salah. Periksa enam angkanya.",
    "auth/code-expired": "Kode sudah kedaluwarsa. Minta kode baru.",
    "auth/too-many-requests": "Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.",
    "auth/operation-not-allowed": "Metode masuk ini belum tersedia.",
    "auth/network-request-failed": "Koneksi terputus. Periksa internet, lalu coba lagi.",
    "auth/billing-not-enabled": "Pengiriman SMS sungguhan belum tersedia di proyek ini.",
    "auth/unauthorized-domain": "Domain ini belum diizinkan untuk masuk. Buka Komisio dari alamat resminya.",
    "permission-denied": "Periksa verifikasi akun dan pastikan proyek milikmu. Tunggu 15 detik sebelum mengubah slot yang sama.",
    "resource-exhausted": "Kuota Firebase sedang penuh. Tetap simpan proyek dari menu Perangkat & proyek.",
    "unavailable": "Firebase belum bisa dihubungi. Coba lagi saat koneksi kembali.",
  };
  return messages[error?.code] ?? (error?.code ? "Terjadi kendala pada Firebase. Coba lagi." : error?.message || "Terjadi kendala. Coba lagi.");
}
