import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, BellRing } from "lucide-react";
import { ApiState, Empty, Notice, useApi, useTitle } from "./ui";
import { date, request } from "./api";

const BERUBAH = "komisio:notifikasi"; // lonceng dan halaman memakai data yang sama

function useNotifikasi() {
  const state = useApi("notifikasi", { interval: 60000, keep: true });
  const { retry } = state;
  useEffect(() => {
    window.addEventListener(BERUBAH, retry);
    return () => window.removeEventListener(BERUBAH, retry);
  }, []);
  return state;
}
export const segarkanNotifikasi = () =>
  window.dispatchEvent(new Event(BERUBAH));
const tandaiDibaca = (body) =>
  request("notifikasi/baca", { method: "POST", body }).then(
    segarkanNotifikasi,
    () => {},
  );

export function BellLink() {
  const belum = useNotifikasi().meta?.belum ?? 0;
  return (
    <Link
      className="icon bell-link"
      to="/notifikasi"
      title="Notifikasi"
      aria-label={"Notifikasi" + (belum ? `, ${belum} belum dibaca` : "")}
    >
      <Bell size={19} />
      {belum > 0 && <b aria-hidden="true">{belum > 9 ? "9+" : belum}</b>}
    </Link>
  );
}

// ---------------------------------------------------------------------
// Notifikasi di perangkat (Web Push)
// ---------------------------------------------------------------------
const didukung =
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;
const langganan = async () =>
  (await (
    await navigator.serviceWorker.getRegistration("/")
  )?.pushManager.getSubscription()) ?? null;

async function nyalakan(kunciPush) {
  if ((await Notification.requestPermission()) !== "granted")
    throw new Error(
      "Izin notifikasi ditolak. Ubah lewat ikon di sebelah alamat situs, lalu coba lagi.",
    );
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  // Di browser yang baru dipasang, layanan push bisa butuh puluhan detik untuk mendaftar.
  const sub = await Promise.race([
    pushManager.getSubscription().then(
      (ada) =>
        ada ??
        pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: kunciPush,
        }),
    ),
    new Promise((_, gagal) =>
      setTimeout(
        () =>
          gagal(
            new Error("Layanan notifikasi browser belum menjawab. Coba lagi."),
          ),
        90000,
      ),
    ),
  ]);
  await simpan(sub);
}
const simpan = (sub) =>
  request("notifikasi/push", { method: "POST", body: sub.toJSON() });

/** Lepas browser ini dari akun. Dipanggil juga saat keluar, supaya pengguna berikutnya tidak menerima kabarmu. */
export async function matikanPush() {
  const sub = didukung && (await langganan());
  if (!sub) return;
  await request("notifikasi/push", {
    method: "DELETE",
    body: { endpoint: sub.endpoint },
  }).catch(() => {});
  await sub.unsubscribe();
}

function Perangkat({ kunciPush }) {
  const [nyala, setNyala] = useState(null);
  const [status, setStatus] = useState({});
  useEffect(() => {
    if (didukung)
      langganan()
        .then(async (sub) => {
          const ada = !!sub && Notification.permission === "granted";
          // Server bisa belum tahu kalau halaman ditutup di tengah pendaftaran.
          if (ada) await simpan(sub);
          setNyala(ada);
        })
        .catch(() => setNyala(false));
  }, []);
  if (!kunciPush) return null;
  if (!didukung)
    return (
      <p className="hint">
        Browser ini belum bisa menerima notifikasi. Di iPhone, pilih Bagikan,
        lalu Tambah ke Layar Utama, dan buka Komisio dari sana.
      </p>
    );
  async function ubah() {
    setStatus({ busy: true });
    try {
      await (nyala ? matikanPush() : nyalakan(kunciPush));
      setNyala(!nyala);
      setStatus({});
    } catch (error) {
      setStatus({ error });
    }
  }
  return (
    <section className="live-panel push-panel">
      <BellRing size={22} aria-hidden="true" />
      <div>
        <h2>Notifikasi di perangkat ini</h2>
        <p>
          {status.busy && !nyala
            ? "Mendaftarkan perangkat ini. Pertama kali bisa sampai satu menit."
            : nyala
            ? "Menyala. Kabar pesanan masuk walaupun Komisio ditutup."
            : "Terima kabar pesanan dan batas waktu walaupun Komisio ditutup."}
        </p>
        <Notice error={status.error} />
      </div>
      <button
        className={nyala ? "outline" : "primary"}
        disabled={status.busy || nyala === null}
        onClick={ubah}
      >
        {status.busy ? "Memproses…" : nyala ? "Matikan" : "Nyalakan"}
      </button>
    </section>
  );
}

export function Notifications() {
  useTitle("Notifikasi");
  const state = useNotifikasi();
  return (
    <main className="wrap live-shell notice-page">
      <div className="live-heading">
        <h1>Notifikasi</h1>
        {state.meta?.belum > 0 && (
          <button className="text" onClick={() => tandaiDibaca({})}>
            Tandai semua sudah dibaca
          </button>
        )}
      </div>
      {state.meta && <Perangkat kunciPush={state.meta.kunciPush} />}
      <ApiState state={state}>
        {(list) =>
          list.length ? (
            <ul className="notice-list">
              {list.map((n) => (
                <li key={n.id} className={n.dibacaPada ? "" : "new"}>
                  <Link
                    to={n.tautan}
                    onClick={() => n.dibacaPada || tandaiDibaca({ id: n.id })}
                  >
                    <strong>
                      {n.judul}
                      {!n.dibacaPada && (
                        <span className="sr-only"> (belum dibaca)</span>
                      )}
                    </strong>
                    {n.isi && <span>{n.isi}</span>}
                    <time dateTime={n.createdAt}>{date(n.createdAt)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Belum ada notifikasi">
              <p>Kabar pesanan, pesan, dan batas waktu akan tampil di sini.</p>
            </Empty>
          )
        }
      </ApiState>
    </main>
  );
}
