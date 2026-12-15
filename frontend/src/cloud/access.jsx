import { useEffect, useRef, useState } from "react";
import {
  GoogleAuthProvider, RecaptchaVerifier, createUserWithEmailAndPassword,
  sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword,
  signInWithPhoneNumber, signInWithPopup, updateProfile,
} from "firebase/auth";
import { ArrowRight, Mail, Smartphone } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Back, Field, Notice } from "../ui";
import { auth, canUseLibrary, displayError, emulated, realSmsEnabled, tautanKembali } from "./firebase-client";

const SENT_KEY = "komisio-verifikasi";
/** Kirim tautan verifikasi dan ingat waktunya, supaya tombol kirim ulang tetap berjeda. */
export async function kirimVerifikasi(user) {
  await sendEmailVerification(user, tautanKembali());
  sessionStorage.setItem(SENT_KEY, user.uid + " " + Date.now());
}
function lastSent(user) {
  const [uid, time] = (sessionStorage.getItem(SENT_KEY) ?? "").split(" ");
  return uid === user.uid ? Number(time) : 0;
}

export function Verification({ user, verify, text, onSignOut }) {
  const [pending, setPending] = useState(false);
  const [sentAt, setSentAt] = useState(() => lastSent(user));
  const [message, setMessage] = useState(sentAt ? "Tautan verifikasi dikirim. Periksa kotak masuk atau spam." : "");
  const [error, setError] = useState(null);
  const [time, setTime] = useState(Date.now());
  useEffect(() => {
    if (!sentAt) return;
    const timer = setInterval(() => setTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sentAt]);
  // Tautan biasanya dibuka di tab lain; periksa sendiri begitu kembali ke sini.
  useEffect(() => {
    const focus = () => verify().catch(() => {});
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [verify]);
  const wait = Math.max(0, 60 - Math.floor((time - sentAt) / 1000));
  async function send() {
    setPending(true);
    try {
      await kirimVerifikasi(user);
      const now = Date.now();
      setSentAt(now);
      setTime(now);
      setMessage("Tautan verifikasi dikirim. Periksa kotak masuk atau spam.");
      setError(null);
    } catch (error) { setError(new Error(displayError(error))); }
    finally { setPending(false); }
  }
  async function check() {
    setPending(true);
    setError(null);
    try {
      if (!(await verify())) setMessage("Email masih menunggu verifikasi. Buka tautan di email, lalu periksa lagi.");
    } catch (error) { setError(new Error(displayError(error))); }
    finally { setPending(false); }
  }
  return <main className="wrap live-shell cloud-narrow">
    <Back to="/">Beranda</Back>
    <h1>Verifikasi email</h1>
    <p>{text ?? `Konfirmasikan ${user.email} sebelum menyimpan gambar ke cloud.`}</p>
    <Notice error={error}/>
    {message && <p role="status">{message}</p>}
    <div className="live-actions">
      <button className="primary" disabled={pending} onClick={check}>Periksa verifikasi</button>
      <button className="outline" disabled={pending || wait > 0} onClick={send}>
        {wait ? "Kirim lagi (" + wait + " dtk)" : "Kirim tautan verifikasi"}
      </button>
      {onSignOut ? <button className="text" disabled={pending} onClick={onSignOut}>Pakai email lain</button>
        : <Link className="text" to="/studio">Buka kanvas lokal</Link>}
    </div>
  </main>;
}

export function CloudAccess({ user, verify }) {
  const location = useLocation();
  const [pane, setPane] = useState("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState("");
  const [challenge, setChallenge] = useState(null);
  const verifier = useRef(null);
  const captchaMount = useRef(null);
  const register = location.pathname === "/daftar";
  const reset = location.pathname === "/atur-ulang";
  const sms = emulated || realSmsEnabled;
  useEffect(() => () => {
    verifier.current?.clear();
    verifier.current = null;
  }, [pane, location.pathname]);
  if (user && !canUseLibrary(user)) return <Verification user={user} verify={verify}/>;
  if (user) return <Navigate replace to="/gambar"/>;
  async function perform(operation) {
    setMessage("");
    setError(null);
    setBusy(true);
    try { await operation(); }
    catch (error) { setError(new Error(displayError(error))); }
    finally { setBusy(false); }
  }
  function switchPane(next) {
    setPane(next);
    setChallenge(null);
    setMessage("");
    setError(null);
  }
  function emailSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    perform(async () => {
      const email = form.get("email").trim();
      if (reset) {
        try { await sendPasswordResetEmail(auth, email, tautanKembali()); }
        catch (error) { if (error.code !== "auth/user-not-found") throw error; }
        setMessage("Jika akun terdaftar, tautan atur ulang sudah dikirim.");
      } else if (register) {
        const name = form.get("name").trim();
        if (!name) throw new Error("Masukkan nama untuk akunmu.");
        const { user } = await createUserWithEmailAndPassword(auth, email, form.get("password"));
        await updateProfile(user, { displayName: name });
        await kirimVerifikasi(user);
      } else {
        await signInWithEmailAndPassword(auth, email, form.get("password"));
      }
    });
  }
  function phoneSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!sms) return;
    perform(async () => {
      if (challenge) {
        await challenge.confirm(form.get("code").trim());
        return;
      }
      const phone = form.get("phone").trim();
      if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) throw new Error("Gunakan format internasional, misalnya +628123456789.");
      if (!verifier.current) verifier.current = new RecaptchaVerifier(auth, captchaMount.current, { size: "invisible" });
      try {
        setChallenge(await signInWithPhoneNumber(auth, phone, verifier.current));
        setMessage("Masukkan kode enam digit untuk melanjutkan.");
      } catch (error) {
        verifier.current?.clear();
        verifier.current = null;
        throw error;
      }
    });
  }
  return <main className="wrap live-shell cloud-access">
    <Back to="/">Beranda</Back>
    <form className="live-panel cloud-login" onSubmit={pane === "phone" && !reset ? phoneSubmit : emailSubmit} key={String(register) + String(reset) + pane}>
      <div><h1>{reset ? "Atur ulang kata sandi" : register ? "Buat akun Komisio" : "Masuk ke Komisio"}</h1>
        <p>{import.meta.env.BASE_URL === "/" ? "Simpan layer gambarmu dan lanjutkan dari perangkat lain." : "Pakai akun yang sama dengan Komisio. Layer gambarmu bisa dilanjutkan dari perangkat lain."}</p></div>
      {!reset && <div className="cloud-methods" role="group" aria-label="Metode masuk">
        <button className={"outline" + (pane === "email" ? " on" : "")} type="button" aria-pressed={pane === "email"} disabled={busy} onClick={() => switchPane("email")}><Mail size={17}/>Email</button>
        <button className={"outline" + (pane === "phone" ? " on" : "")} type="button" aria-pressed={pane === "phone"} disabled={busy} onClick={() => switchPane("phone")}><Smartphone size={17}/>Telepon</button>
      </div>}
      {pane === "phone" && !reset ? <>
        {sms ? <>
          {!challenge ? <Field title="Nomor ponsel"><input type="tel" name="phone" autoComplete="tel" required placeholder="+628123456789" maxLength={16}/></Field>
            : <Field title="Kode SMS"><input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required/></Field>}
          <small>Google memproses nomor telepon untuk verifikasi dan pencegahan penyalahgunaan.</small>
          <div ref={captchaMount}/>
          <button className="primary full" disabled={busy}>{busy ? "Memproses…" : challenge ? "Verifikasi kode" : "Kirim kode SMS"}</button>
          {challenge && <button className="text" type="button" disabled={busy} onClick={() => switchPane("phone")}>Ubah nomor</button>}
        </> : <div className="message">SMS sungguhan belum tersedia. Masuk lewat email atau Google.</div>}
      </> : <>
        {register && <Field title="Nama"><input name="name" required maxLength={80} autoComplete="name"/></Field>}
        <Field title="Email"><input type="email" name="email" maxLength={254} autoComplete="email" required/></Field>
        {!reset && <Field title="Kata sandi"><input type="password" name="password" minLength={register ? 8 : undefined} autoComplete={register ? "new-password" : "current-password"} required/></Field>}
        <button className="primary full" disabled={busy}>{busy ? "Memproses…" : reset ? "Kirim tautan" : register ? "Daftar dengan email" : "Masuk dengan email"}<ArrowRight size={17}/></button>
        {!reset && <button className="outline full" type="button" disabled={busy} onClick={() => perform(() => signInWithPopup(auth, new GoogleAuthProvider()))}>Lanjut dengan Google</button>}
      </>}
      <Notice error={error}/>
      {message && <p role="status">{message}</p>}
      <div className="cloud-login-links">
        {register || reset ? <Link className="text" to="/masuk">Kembali ke masuk</Link> : <>
          <Link className="text" onClick={() => switchPane("email")} to="/daftar">Buat akun</Link>
          <Link className="text" to="/atur-ulang">Lupa kata sandi?</Link>
        </>}
      </div>
    </form>
  </main>;
}
