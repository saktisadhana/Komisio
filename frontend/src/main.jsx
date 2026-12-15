import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import {
  Compass,
  LayoutDashboard,
  LogOut,
  Package,
  PenLine,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { readSession, SESSION_KEY, TANDA_AKUN } from "./api";
import { Brand, Empty, useApi } from "./ui";
import { Discover } from "./discover";
import { CreateOrder, Listing } from "./listing";
import { ListingEditor } from "./listing-editor";
import { Artist, ProfileEditor } from "./profile";
import { Manage, Catalog } from "./manage";
import { OrderDetail } from "./order";
import { Contact, Refunds, Terms } from "./info";
import { Admin } from "./admin";
import { BellLink, matikanPush, Notifications } from "./notifikasi";
import "../../modern/style.css";
import "../../modern/paint.css";
import "./styles.css";

const Studio = lazy(() => import("./studio"));
const Akun = lazy(() => import("./akun")); // membawa Firebase, jadi hanya dimuat saat perlu masuk

const Loading = ({ children }) => (
  <main className="wrap live-shell">
    <div className="loading-outline" role="status">
      <span>{children}</span>
    </div>
  </main>
);

function Shell({ session, restoring, onLogout }) {
  const { pathname, search } = useLocation();
  const user = session?.user;
  const artist = user?.role === "ARTIS";
  const admin = user?.role === "ADMIN";
  return (
    <div className="site-shell">
      <a className="skip-link" href="#page-content">
        Lewati navigasi
      </a>
      <header className="live-header">
        <div className="wrap live-top">
          <Brand />
          <nav className="live-nav" aria-label="Navigasi utama">
            <NavLink to="/" end>
              <Compass size={18} />
              Jelajah
            </NavLink>
            {admin && (
              <NavLink to="/admin">
                <ShieldCheck size={18} />
                Admin
              </NavLink>
            )}
            {user && !admin && (
              <NavLink to="/orders">
                <ShoppingBag size={18} />
                Pesanan
              </NavLink>
            )}
            {user && !admin && (
              <NavLink to="/dashboard">
                <LayoutDashboard size={18} />
                Rekap
              </NavLink>
            )}
            {artist && (
              <NavLink to="/katalog">
                <Package size={18} />
                Listing
              </NavLink>
            )}
            <NavLink to="/studio">
              <PenLine size={18} />
              Studio
            </NavLink>
          </nav>
          <div className="session-control">
            {user ? (
              <>
                <BellLink key={user.id} />
                {artist ? (
                  <Link to="/profil" title={"Atur profil " + user.nama}>
                    {user.nama}
                    <small>Atur profil</small>
                  </Link>
                ) : (
                  <span title={user.nama}>
                    {user.nama}
                    <small>{admin ? "Admin" : "Pembeli"}</small>
                  </span>
                )}
                <button
                  className="icon"
                  aria-label="Keluar"
                  title="Keluar"
                  onClick={onLogout}
                >
                  <LogOut size={18} />
                </button>
              </>
            ) : restoring ? null : (
              <Link
                className="outline"
                to={
                  "/masuk?" + new URLSearchParams({ next: pathname + search })
                }
              >
                Masuk
              </Link>
            )}
          </div>
        </div>
      </header>
      <div id="page-content" tabIndex={-1}>
        <Suspense fallback={<Loading>Memuat halaman…</Loading>}>
          <Outlet />
        </Suspense>
      </div>
      <footer>
        <nav aria-label="Informasi">
          <Link to="/syarat">Syarat &amp; Ketentuan</Link>
          <Link to="/pengembalian-dana">Pengembalian Dana</Link>
          <Link to="/kontak">Kontak</Link>
        </nav>
        Komisio · Proyek Akhir Pemrograman Web
        {import.meta.env.MODE === "marketplace" && (
          <>
            {" · "}
            <a href="/awan/">Studio cloud</a>
          </>
        )}
      </footer>
    </div>
  );
}

const ANGGOTA = ["BUYER", "ARTIS"];
const KHUSUS = {
  BUYER: ["Pemesanan khusus pembeli", "Gunakan akun pembeli untuk membuat pesanan."],
  ARTIS: ["Halaman khusus artis", "Masuk dengan akun artis untuk membuka halaman ini."],
  ADMIN: ["Halaman khusus admin", "Masuk dengan akun admin untuk membuka halaman ini."],
};

function RequireSession({ session, restoring, role, children }) {
  const { pathname, search, hash } = useLocation();
  if (!session && restoring) return <Loading>Memeriksa akun…</Loading>;
  if (!session)
    return (
      <Navigate
        replace
        to={"/masuk?" + new URLSearchParams({ next: pathname + search + hash })}
      />
    );
  const mine = session.user.role;
  if (role === ANGGOTA && mine === "ADMIN")
    return <Navigate replace to="/admin" />;
  if (role && !role.includes(mine)) {
    const [title, text] = KHUSUS[role];
    return (
      <main className="wrap live-shell">
        <Empty title={title}>
          <p>{text}</p>
          <Link className="outline" to={mine === "ADMIN" ? "/admin" : "/orders"}>
            {mine === "ADMIN" ? "Kembali ke admin" : "Kembali ke pesanan"}
          </Link>
        </Empty>
      </main>
    );
  }
  return children;
}

/** Alamat lama studio cloud, sebelum dipindah ke /awan/. */
function ToCloud() {
  useEffect(() => {
    location.replace("/awan" + location.pathname + location.search);
  }, []);
  return null;
}

function ScrollOnRoute() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById("page-content")?.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}

function App() {
  const [session, setSession] = useState(readSession);
  const [restoring, setRestoring] = useState(
    () => !session && !!localStorage.getItem(TANDA_AKUN),
  );
  const pulih = useRef(null);
  const options = useApi("options", { token: null });
  const user = session?.user;
  function change(next) {
    if (next) sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(SESSION_KEY);
    setSession(next);
    options.retry();
  }
  /** Tab baru dan sesi yang habis disambung lagi dari login Firebase yang tersimpan. */
  function restore() {
    if (!localStorage.getItem(TANDA_AKUN)) return;
    setRestoring(true);
    pulih.current ??= import("./sesi")
      .then((m) => m.pulihkanSesi())
      .then((next) => next && change(next))
      .catch(() => {}) // halaman masuk yang menjelaskan masalahnya
      .finally(() => {
        pulih.current = null;
        setRestoring(false);
      });
  }
  async function logout() {
    // Firebase dulu, supaya halaman masuk tidak langsung menyambung akun ini lagi.
    await matikanPush().catch(() => {});
    if (localStorage.getItem(TANDA_AKUN))
      await import("./sesi").then((m) => m.keluarAkun()).catch(() => {});
    change(null);
  }
  useEffect(() => {
    function expire() {
      change(null);
      restore();
    }
    if (!session) restore();
    window.addEventListener("komisio:expired", expire);
    return () => window.removeEventListener("komisio:expired", expire);
  }, []);
  const auth = (element, role) => (
    <RequireSession session={session} restoring={restoring} role={role}>
      {element}
    </RequireSession>
  );
  return (
    <BrowserRouter>
      <ScrollOnRoute />
      <Suspense
        fallback={
          <p className="pc-loading" role="status">
            Memuat studio…
          </p>
        }
      >
        <Routes>
          <Route path="/studio" element={<Studio />} />
          {import.meta.env.MODE === "marketplace" &&
            (
              <Route path="/gambar/*" element={<ToCloud />} />
            )}
          <Route
            path="/orders/:id/studio"
            element={auth(<Studio session={session} />)}
          />
          <Route
            element={
              <Shell
                session={session}
                restoring={restoring}
                onLogout={logout}
              />
            }
          >
            <Route index element={<Discover options={options} />} />
            <Route path="/artis/:id" element={<Artist user={user} />} />
            <Route path="/listing/:id" element={<Listing user={user} />} />
            <Route path="/syarat" element={<Terms />} />
            <Route path="/pengembalian-dana" element={<Refunds />} />
            <Route path="/kontak" element={<Contact />} />
            {Object.entries({
              masuk: "/masuk",
              daftar: "/daftar",
              reset: "/atur-ulang",
            }).map(([mode, path]) => (
              <Route
                key={mode}
                path={path}
                element={<Akun key={mode} mode={mode} onSession={change} />}
              />
            ))}
            <Route
              path="/notifikasi"
              element={auth(<Notifications key={user?.id} />)}
            />
            <Route path="/admin" element={auth(<Admin />, "ADMIN")} />
            <Route
              path="/orders"
              element={auth(
                <Manage key="orders" user={user} options={options} />,
                ANGGOTA,
              )}
            />
            <Route
              path="/orders/new"
              element={auth(<CreateOrder options={options} />, "BUYER")}
            />
            <Route
              path="/orders/:id"
              element={auth(<OrderDetail user={user} />)}
            />
            <Route
              path="/dashboard"
              element={auth(
                <Manage
                  key="dashboard"
                  user={user}
                  options={options}
                  dashboard
                />,
                ANGGOTA,
              )}
            />
            <Route
              path="/katalog"
              element={auth(<Catalog user={user} options={options} />, "ARTIS")}
            />
            <Route
              path="/katalog/listing/:id"
              element={auth(
                <ListingEditor user={user} options={options} />,
                "ARTIS",
              )}
            />
            <Route
              path="/profil"
              element={auth(<ProfileEditor user={user} />, "ARTIS")}
            />
            <Route
              path="*"
              element={
                <main className="wrap live-shell">
                  <Empty title="Halaman tidak ditemukan">
                    <Link className="outline" to="/">
                      Kembali ke Jelajah
                    </Link>
                  </Empty>
                </main>
              }
            />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
createRoot(document.getElementById("root")).render(<App />);
