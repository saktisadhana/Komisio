import jwt from "jsonwebtoken";
import { HttpError } from "../utils/http-error";

// Login memakai Firebase Authentication, akun yang sama dengan studio cloud.
// Backend hanya memeriksa ID token dari browser; kata sandi tidak pernah lewat server ini.
const PROYEK = process.env.FIREBASE_PROJECT_ID || "komisio-its";
const SERTIFIKAT =
  process.env.FIREBASE_CERT_URL ||
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
// Emulator menandatangani token dengan alg "none". Hanya untuk uji lokal, tidak pernah di Neon.
const EMULATOR = !!process.env.FIREBASE_AUTH_EMULATOR_HOST && !process.env.NEON_BRANCH_ID;

export type AkunFirebase = { uid: string; email: string | null; emailTerverifikasi: boolean; nama: string };

let cache = { kunci: {} as Record<string, string>, sampai: 0 };
async function kunciPublik(kid: string) {
  if (cache.sampai < Date.now() || !cache.kunci[kid]) {
    const res = await fetch(SERTIFIKAT, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!res?.ok) throw new HttpError(503, "Layanan masuk sedang terganggu. Coba lagi sebentar lagi.");
    const umur = Number(res.headers.get("cache-control")?.match(/max-age=(\d+)/)?.[1] ?? 300);
    cache = { kunci: (await res.json()) as Record<string, string>, sampai: Date.now() + umur * 1000 };
  }
  return cache.kunci[kid];
}

/** Periksa tanda tangan, penerbit, proyek, dan masa berlaku ID token Firebase. */
export async function periksaIdToken(token: unknown): Promise<AkunFirebase> {
  const salah = new HttpError(401, "Sesi masuk tidak valid. Masuk ulang.");
  if (typeof token !== "string" || token.length > 4096) throw salah;
  const kepala = jwt.decode(token, { complete: true });
  let isi: jwt.JwtPayload | string | undefined;
  if (EMULATOR && kepala?.header.alg === "none") {
    isi = kepala.payload;
    if (typeof isi !== "object" || isi.aud !== PROYEK || (isi.exp ?? 0) * 1000 < Date.now()) throw salah;
  } else {
    const kunci = typeof kepala?.header.kid === "string" ? await kunciPublik(kepala.header.kid) : undefined;
    if (!kunci) throw salah;
    try {
      isi = jwt.verify(token, kunci, {
        algorithms: ["RS256"],
        audience: PROYEK,
        issuer: "https://securetoken.google.com/" + PROYEK,
      });
    } catch {
      throw salah;
    }
  }
  if (typeof isi !== "object" || !isi.sub) throw salah;
  return {
    uid: isi.sub,
    email: typeof isi.email === "string" ? isi.email.toLowerCase() : null,
    emailTerverifikasi: isi.email_verified === true,
    nama: typeof isi.name === "string" ? isi.name.trim().slice(0, 80) : "",
  };
}
