import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { onAuthStateChanged, reload } from "firebase/auth";
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { CloudCheck, Compass, FolderOpen, LogOut, PenLine, ShoppingBag } from "lucide-react";
import { Brand, Notice } from "../ui";
import { auth, canUseLibrary, displayError } from "./firebase-client";
import { CloudAccess, Verification } from "./access";
import { keluarAkun, samakanSesi, tukarSesi } from "../sesi";
import "../../../modern/style.css";
import "../../../modern/paint.css";
import "../styles.css";
import "./cloud.css";

const Library = lazy(() => import("./library"));
const CloudStudio = lazy(() => import("./cloud-studio"));

// Di deploy marketplace, studio cloud berada di /awan/ dan marketplace di /.
const withMarketplace = import.meta.env.BASE_URL !== "/";

function Shell({ user, tutup }) {
  const { pathname } = useLocation();
  const [error, setError] = useState(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById("page-content")?.focus({ preventScroll: true });
  }, [pathname]);
  return <div className="site-shell">
    <a className="skip-link" href="#page-content">Lewati navigasi</a>
    <header className="live-header"><div className="wrap live-top">
      <Brand/>
      <nav className="live-nav" aria-label="Navigasi utama">
        {withMarketplace && <a href="/"><ShoppingBag size={18}/>Komisi</a>}
        <NavLink to="/" end><Compass size={18}/>Beranda</NavLink>
        <NavLink to="/studio"><PenLine size={18}/>Studio</NavLink>
        {user && <NavLink to="/gambar"><FolderOpen size={18}/>Gambar saya</NavLink>}
      </nav>
      <div className="session-control">
        {user ? <>
          <span title={user.displayName || user.email || user.phoneNumber}>{user.displayName || user.email || user.phoneNumber}</span>
          <button className="icon" aria-label="Keluar" title="Keluar" onClick={() => keluarAkun().catch((error) => setError(new Error(displayError(error))))}><LogOut size={18}/></button>
        </> : <Link className="outline" to="/masuk">Masuk</Link>}
      </div>
    </div></header>
    <div id="page-content" tabIndex={-1}>
      {(error || tutup) && <div className="wrap"><Notice error={error || tutup}/></div>}
      <Outlet/>
    </div>
    <footer>Komisio · Proyek Akhir Pemrograman Web</footer>
  </div>;
}

function Home({ user }) {
  return <main className="wrap live-shell cloud-home">
    <section className="paint-hero">
      <div className="sculpt" aria-hidden="true"/>
      <h1>Studio Komisio</h1>
      <p>Gambar dengan layer dan lanjutkan proyek yang sama dari perangkat lain.</p>
      <div className="hero-actions"><Link to={user ? "/gambar" : "/masuk"}><CloudCheck size={18}/>{user ? "Buka gambar saya" : "Masuk ke studio"}</Link></div>
    </section>
    <section className="cloud-feature">
      <div><h2>Kanvas bebas</h2><p>Mulai menggambar di perangkat ini. Ekspor PNG atau simpan proyek berlayer.</p></div>
      <Link className="outline" to="/studio"><PenLine size={18}/>Buka kanvas lokal</Link>
    </section>
  </main>;
}

function App() {
  const [state, setState] = useState({ ready: false, user: null });
  const [tutup, setTutup] = useState(null);
  useEffect(() => onAuthStateChanged(auth, (user) => {
    samakanSesi(user);
    setState({ ready: true, user });
    // Akun yang ditutup admin marketplace juga tidak memakai studio cloud.
    // Galat lain dibiarkan supaya studio tetap jalan saat server marketplace tidak terjangkau.
    if (withMarketplace && user?.emailVerified)
      tukarSesi(user).catch((error) => {
        if (error.status === 403) keluarAkun().then(() => setTutup(error));
      });
  }), []);
  async function verify() {
    const user = auth.currentUser;
    if (!user) return false;
    await reload(user);
    await user.getIdToken(true);
    setState({ ready: true, user });
    return canUseLibrary(user);
  }
  const { user, ready } = state;
  function secure(child) {
    if (!ready) return <p className="pc-loading" role="status">Memeriksa akun…</p>;
    if (!user) return <Navigate replace to="/masuk"/>;
    if (!canUseLibrary(user)) return <Verification user={user} verify={verify}/>;
    return child;
  }
  return <BrowserRouter basename={import.meta.env.BASE_URL}>
    <Suspense fallback={<p className="pc-loading" role="status">Memuat…</p>}>
      <Routes>
        <Route path="/studio" element={<CloudStudio guest key="guest"/>}/>
        <Route path="/gambar/:slot/studio" element={secure(<CloudStudio user={user} key={user?.uid}/>)}/>
        <Route element={<Shell user={user} tutup={user ? null : tutup}/>}>
          <Route index element={<Home user={user}/>}/>
          <Route path="/masuk" element={ready ? <CloudAccess user={user} verify={verify} key="login"/> : <p className="pc-loading" role="status">Memeriksa akun…</p>}/>
          <Route path="/daftar" element={ready ? <CloudAccess user={user} verify={verify} key="register"/> : <p className="pc-loading" role="status">Memeriksa akun…</p>}/>
          <Route path="/atur-ulang" element={<CloudAccess user={user} verify={verify} key="reset"/>}/>
          <Route path="/gambar" element={secure(<Library user={user} key={user?.uid}/>)}/>
          <Route path="*" element={<main className="wrap live-shell cloud-narrow"><h1>Halaman tidak tersedia</h1>
            <p>{withMarketplace ? "Bagian ini menyediakan studio gambar dan pustaka pribadi." : "Versi cloud menyediakan studio gambar dan pustaka pribadi. Alur komisi untuk demo kelas berjalan di aplikasi localhost."}</p>
            <Link to="/" className="outline">Kembali ke beranda</Link></main>}/>
        </Route>
      </Routes>
    </Suspense>
  </BrowserRouter>;
}

createRoot(document.getElementById("root")).render(<App/>);
