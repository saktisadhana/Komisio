import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  reload,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import { Artwork } from "./artwork";
import { Back, Field, Notice } from "./ui";
import { request } from "./api";
import { akunTersimpan, keluarAkun, tukarSesi } from "./sesi";
import { auth, displayError, tautanKembali } from "./cloud/firebase-client";
import { kirimVerifikasi, Verification } from "./cloud/access";

const JUDUL = {
  masuk: ["Masuk ke Komisio", "Satu akun untuk pesanan, listing, dan studio cloud."],
  daftar: ["Buat akun Komisio", "Satu akun untuk memesan, menerima pesanan, dan menyimpan gambar di studio."],
  reset: ["Atur ulang kata sandi", "Tulis email akunmu. Kami kirim tautan untuk membuat kata sandi baru."],
  profil: ["Lengkapi akunmu", "Satu langkah lagi sebelum kamu bisa memesan atau membuka listing."],
};

/** mode: "masuk" | "daftar" | "reset" */
export default function Akun({ mode, onSession }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [status, setStatus] = useState({ busy: true });
  const [belum, setBelum] = useState(null); // akun Firebase yang emailnya belum diverifikasi
  const [profil, setProfil] = useState(null); // akun baru yang belum memilih peran
  const [role, setRole] = useState("BUYER");

  function selesai(session) {
    onSession(session);
    const next = params.get("next");
    navigate(
      next && /^\/(?![\/\\])/.test(next)
        ? next
        : { ARTIS: "/dashboard", ADMIN: "/admin" }[session.user.role] ?? "/orders",
      { replace: true },
    );
  }
  /** Lanjutkan akun Firebase ke sesi marketplace. Mengembalikan true kalau emailnya sudah terverifikasi. */
  async function lanjut(user, isian) {
    if (!user.email) return false; // masuk lewat nomor telepon di studio cloud: marketplace butuh email
    if (!user.emailVerified) {
      setBelum(user);
      return false;
    }
    setBelum(null);
    try {
      const hasil = await tukarSesi(user, isian);
      if (hasil.perluProfil) setProfil(hasil);
      else selesai(hasil);
    } catch (error) {
      if (error.status === 403) await keluarAkun(); // akun ditutup: biarkan masuk dengan akun lain
      throw error;
    }
    return true;
  }
  async function jalankan(kerja) {
    setStatus({ busy: true });
    try {
      setStatus({ message: await kerja() });
    } catch (error) {
      setStatus({ error: error.code ? new Error(displayError(error)) : error });
    } finally {
    }
  }
  // Sudah masuk di studio cloud, atau baru kembali dari tautan verifikasi.
  useEffect(() => {
    if (mode === "reset") setStatus({});
    else
      jalankan(async () => {
        const user = await akunTersimpan();
        if (user) await lanjut(user);
      });
  }, []);

  function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const email = data.email?.trim().toLowerCase();
    jalankan(async () => {
      if (profil) {
        if (data.slotMaks) data.slotMaks = Number(data.slotMaks);
        return void (await lanjut(auth.currentUser, { ...data, role }));
      }
      if (mode === "reset") {
        try {
          await sendPasswordResetEmail(auth, email, tautanKembali());
        } catch (error) {
          if (error.code !== "auth/user-not-found") throw error;
        }
        return "Kalau email itu terdaftar, tautannya sudah dikirim. Periksa kotak masuk dan folder spam.";
      }
      if (mode === "daftar") {
        const nama = data.nama.trim();
        if (!nama) throw new Error("Isi namamu.");
        const { user } = await createUserWithEmailAndPassword(auth, email, data.password);
        await updateProfile(user, { displayName: nama });
        await kirimVerifikasi(user);
        return void (await lanjut(user));
      }
      // Akun contoh dari seed tidak punya kotak masuk, jadi masuk lewat server Komisio.
      if (email.endsWith("@komisio.test"))
        return selesai(
          (await request("auth/login", { token: null, method: "POST", body: { email, password: data.password } })).data,
        );
      await lanjut((await signInWithEmailAndPassword(auth, email, data.password)).user);
    });
  }

  if (belum)
    return (
      <Verification
        user={belum}
        text={`Buka tautan yang kami kirim ke ${belum.email}. Halaman ini lanjut sendiri setelah emailmu terverifikasi.`}
        verify={async () => {
          await reload(belum);
          return lanjut(belum);
        }}
        onSignOut={() =>
          jalankan(async () => {
            await keluarAkun();
            setBelum(null);
          })
        }
      />
    );

  const [judul, ket] = JUDUL[profil ? "profil" : mode];
  const cari = params.size ? "?" + params : "";
  return (
    <main className="wrap live-shell access-layout">
      <div className="access-art">
        <Artwork index={0} />
        <span>Ilustrasi contoh</span>
      </div>
      <section className="access-form">
        <Back to="/">Jelajah</Back>
        <h1>{judul}</h1>
        <p>{ket}</p>
        <form onSubmit={submit} key={profil ? "profil" : mode}>
          {(profil || mode === "daftar") && (
            <Field title="Nama" hint="Tampil ke pembeli atau artis yang bekerja denganmu">
              <input
                required
                autoComplete="name"
                name="nama"
                maxLength={80}
                defaultValue={profil?.nama}
              />
            </Field>
          )}
          {profil ? (
            <>
              <Field title="Kamu ingin">
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="BUYER">Memesan gambar</option>
                  <option value="ARTIS">Menerima pesanan sebagai artis</option>
                </select>
              </Field>
              {role === "ARTIS" && (
                <Field title="Slot komisi" hint="Pesanan yang sanggup kamu kerjakan bersamaan">
                  <input name="slotMaks" type="number" min={1} max={20} defaultValue={3} required />
                </Field>
              )}
            </>
          ) : (
            <>
              <Field title="Email">
                <input required autoComplete="username" name="email" type="email" maxLength={254} />
              </Field>
              {mode !== "reset" && (
                <Field title="Kata sandi" hint={mode === "daftar" ? "Minimal 8 karakter" : undefined}>
                  <input
                    required
                    autoComplete={mode === "daftar" ? "new-password" : "current-password"}
                    minLength={mode === "daftar" ? 8 : undefined}
                    name="password"
                    type="password"
                  />
                </Field>
              )}
            </>
          )}
          <Notice error={status.error} />
          {status.message && (
            <p className="live-success" role="status">
              {status.message}
            </p>
          )}
          {(profil || mode === "daftar") && (
            <p className="agree">
              Dengan membuat akun, kamu menyetujui{" "}
              <a href="/syarat" target="_blank" rel="noopener">
                Syarat &amp; Ketentuan
              </a>
              .
            </p>
          )}
          <button className="primary" disabled={status.busy}>
            {status.busy
              ? "Memproses…"
              : profil
                ? "Mulai pakai Komisio"
                : { masuk: "Masuk", daftar: "Buat akun", reset: "Kirim tautan" }[mode]}
          </button>
          {!profil && mode !== "reset" && (
            <button
              type="button"
              className="outline"
              disabled={status.busy}
              onClick={() =>
                jalankan(async () => {
                  await lanjut((await signInWithPopup(auth, new GoogleAuthProvider())).user);
                })
              }
            >
              Lanjut dengan Google
            </button>
          )}
        </form>
        {profil ? (
          <p>
            Masuk sebagai {profil.email}.{" "}
            <button
              className="text"
              onClick={() =>
                jalankan(async () => {
                  await keluarAkun();
                  setProfil(null);
                })
              }
            >
              Ganti akun
            </button>
          </p>
        ) : (
          <p className="access-links">
            {mode === "masuk" ? (
              <>
                <Link className="text" to={"/daftar" + cari}>
                  Buat akun
                </Link>
                <Link className="text" to={"/atur-ulang" + cari}>
                  Lupa kata sandi?
                </Link>
              </>
            ) : (
              <Link className="text" to={"/masuk" + cari}>
                Kembali ke masuk
              </Link>
            )}
          </p>
        )}
      </section>
    </main>
  );
}
