import { lazy, Suspense, useEffect, useState } from "react";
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
  ShoppingBag,
} from "lucide-react";
import { readSession, SESSION_KEY } from "./api";
import { Brand, Empty, useApi } from "./ui";
import { Discover, Artist, Access, CreateOrder } from "./discover";
import { Manage, Catalog } from "./manage";
import { OrderDetail } from "./order";
import "../../modern/style.css";
import "../../modern/paint.css";
import "./styles.css";

const Studio = lazy(() => import("./studio"));

function Shell({ session, onSession }) {
  const { pathname, search } = useLocation();
  const user = session?.user;
  const artist = user?.role === "ARTIS";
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
            {user && (
              <NavLink to="/orders">
                <ShoppingBag size={18} />
                Pesanan
              </NavLink>
            )}
            {user && (
              <NavLink to="/dashboard">
                <LayoutDashboard size={18} />
                Rekap
              </NavLink>
            )}
            {artist && (
              <NavLink to="/katalog">
                <Package size={18} />
                Katalog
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
                <span title={user.nama}>
                  {user.nama}
                  <small>{artist ? "Artis" : "Pembeli"}</small>
                </span>
                <button
                  className="icon"
                  aria-label="Keluar"
                  title="Keluar"
                  onClick={() => onSession(null)}
                >
                  <LogOut size={18} />
                </button>
              </>
            ) : (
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
        <Outlet />
      </div>
      <footer>Komisio · Proyek Akhir Pemrograman Web</footer>
    </div>
  );
}

function RequireSession({ session, role, children }) {
  const location = useLocation();
  if (!session)
    return (
      <Navigate
        replace
        to={
          "/masuk?" +
          new URLSearchParams({ next: location.pathname + location.search })
        }
      />
    );
  if (role && session.user.role !== role)
    return (
      <main className="wrap live-shell">
        <Empty
          title={
            role === "ARTIS" ? "Katalog artis" : "Pemesanan khusus pembeli"
          }
        >
          {role === "ARTIS" ? (
            <p>Masuk sebagai artis untuk mengelola katalog.</p>
          ) : (
            <p>Gunakan akun pembeli untuk membuat pesanan.</p>
          )}
          <Link className="outline" to="/orders">
            Kembali ke pesanan
          </Link>
        </Empty>
      </main>
    );
  return children;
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
  const options = useApi("options", { token: null });
  const user = session?.user;
  function change(next) {
    if (next) sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(SESSION_KEY);
    setSession(next);
    options.retry();
  }
  useEffect(() => {
    function expire() {
      change(null);
    }
    window.addEventListener("komisio:expired", expire);
    return () => window.removeEventListener("komisio:expired", expire);
  }, []);
  const auth = (element, role) => (
    <RequireSession session={session} role={role}>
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
          <Route
            path="/orders/:id/studio"
            element={auth(<Studio session={session} />)}
          />
          <Route element={<Shell session={session} onSession={change} />}>
            <Route index element={<Discover options={options} />} />
            <Route path="/artis/:id" element={<Artist options={options} />} />
            <Route
              path="/masuk"
              element={
                <Access key="login" options={options} onSession={change} />
              }
            />
            <Route
              path="/daftar"
              element={
                <Access
                  key="register"
                  register
                  options={options}
                  onSession={change}
                />
              }
            />
            <Route
              path="/orders"
              element={auth(
                <Manage key="orders" user={user} options={options} />,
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
              )}
            />
            <Route
              path="/katalog"
              element={auth(<Catalog user={user} options={options} />, "ARTIS")}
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
