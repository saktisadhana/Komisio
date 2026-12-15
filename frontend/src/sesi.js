// Satu akun Firebase untuk marketplace dan studio cloud. Berkas ini dimuat belakangan
// (import dinamis) supaya pengunjung yang belum masuk tidak mengunduh Firebase.
import { signOut } from "firebase/auth";
import { readSession, request, SESSION_KEY, TANDA_AKUN } from "./api";
import { auth } from "./cloud/firebase-client";

/** Akun Firebase yang tersimpan di browser ini, atau null. */
export async function akunTersimpan() {
  await auth.authStateReady();
  return auth.currentUser;
}

/**
 * Tukar login Firebase dengan sesi marketplace.
 * Hasil: { token, user }, atau { perluProfil: true, nama, email } untuk akun baru.
 */
export async function tukarSesi(user, profil) {
  const { claims } = await user.getIdTokenResult();
  // Setelah email diverifikasi, token lama masih berisi status lama.
  const idToken = await user.getIdToken(claims.email_verified !== true);
  localStorage.setItem(TANDA_AKUN, "1");
  return (
    await request("auth/sesi", {
      token: null,
      method: "POST",
      body: { idToken, ...profil },
    })
  ).data;
}

/** Sambung lagi sesi marketplace tanpa mengetik sandi. Null kalau perlu masuk lewat halaman. */
export async function pulihkanSesi() {
  const user = await akunTersimpan();
  if (!user?.emailVerified) return null;
  const hasil = await tukarSesi(user);
  return hasil.perluProfil ? null : hasil;
}

export async function keluarAkun() {
  localStorage.removeItem(TANDA_AKUN);
  sessionStorage.removeItem(SESSION_KEY);
  await signOut(auth);
}

/** Dipanggil studio cloud: akun yang berganti di sana berlaku juga di marketplace. */
export function samakanSesi(user) {
  if (!user) return;
  localStorage.setItem(TANDA_AKUN, "1");
  const sesi = readSession();
  if (sesi && sesi.user.email !== user.email?.toLowerCase())
    sessionStorage.removeItem(SESSION_KEY);
}
