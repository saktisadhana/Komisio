import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import {
  ApiState,
  Avatar,
  Badge,
  Confirm,
  Empty,
  Field,
  useApi,
  useTitle,
} from "./ui";
import { berkas, date, label, request, rupiah } from "./api";

const BAGIAN = [
  ["laporan", "Laporan"],
  ["pesanan", "Pesanan"],
  ["akun", "Akun"],
  ["listing", "Listing"],
  ["riwayat", "Riwayat"],
];
const PERAN = { ARTIS: "Artis", BUYER: "Pembeli", ADMIN: "Admin" };

/** Dialog tindakan. `aksi` = { title, button, path, note, fields, reason, hint } */
function Tindakan({ aksi, onClose, onDone }) {
  const [isi, setIsi] = useState({});
  const [status, setStatus] = useState({});
  const set = (key) => (e) => setIsi({ ...isi, [key]: e.target.value });
  async function kirim() {
    setStatus({ busy: true });
    try {
      const body = { ...isi };
      if (aksi.fields) body.nominal = Number(isi.nominal);
      await request("admin/" + aksi.path, { method: "POST", body });
      onDone();
    } catch (error) {
      setStatus({ error });
    }
  }
  return (
    <Confirm
      title={aksi.title}
      confirmLabel={aksi.button}
      busy={status.busy}
      error={status.error}
      onClose={onClose}
      onConfirm={kirim}
    >
      {aksi.note && <p>{aksi.note}</p>}
      {aksi.fields?.map(([key, title, props]) => (
        <Field key={key} title={title}>
          <input value={isi[key] ?? ""} onChange={set(key)} {...props} />
        </Field>
      ))}
      <Field
        title={aksi.reason ?? "Alasan"}
        hint={aksi.hint ?? "Dibaca pengguna yang terkait"}
      >
        <textarea
          rows={3}
          maxLength={500}
          value={isi.alasan ?? ""}
          onChange={set("alasan")}
        />
      </Field>
    </Confirm>
  );
}

/** Kotak cari dan daftar dari satu endpoint admin. */
function Daftar({ path, query, placeholder, empty, version, children }) {
  const [params, setParams] = useSearchParams();
  const search = (placeholder && params.get("cari")) || "";
  const state = useApi(
    `admin/${path}?` + new URLSearchParams({ search, ...query }),
    { version, keep: true },
  );
  function cari(event) {
    event.preventDefault();
    const next = new URLSearchParams(params);
    next.set("cari", new FormData(event.currentTarget).get("cari").trim());
    setParams(next, { replace: true });
  }
  return (
    <>
      {placeholder && (
        <form className="admin-search" role="search" onSubmit={cari}>
          <div className="search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              name="cari"
              aria-label={placeholder}
              placeholder={placeholder}
              defaultValue={search}
            />
          </div>
          <button className="outline">Cari</button>
        </form>
      )}
      <ApiState state={state}>
        {(list) =>
          list.length ? (
            <ul className="admin-list">{list.map(children)}</ul>
          ) : (
            <Empty title={search ? "Tidak ada yang cocok" : empty}>
              {search && <p>Coba kata yang lebih umum.</p>}
            </Empty>
          )
        }
      </ApiState>
    </>
  );
}

const sasaran = (l) =>
  ({
    PESANAN: "/orders/" + l.targetId,
    LISTING: "/listing/" + l.targetId,
    PROFIL: "/artis/" + l.targetId,
    ULASAN: l.ulasan && `/artis/${l.ulasan.artisId}#ulasan`,
  })[l.jenis];

export function Admin() {
  useTitle("Admin");
  const [params, setParams] = useSearchParams();
  const tab = params.get("bagian") ?? "laporan";
  const selesai = params.has("selesai");
  const ditinjau = params.has("ditinjau");
  const [aksi, setAksi] = useState(null);
  const [message, setMessage] = useState("");
  const [version, setVersion] = useState(0);
  const ringkas = useApi("admin/ringkas", { version, keep: true }).data;
  const jumlah = { laporan: ringkas?.laporan, pesanan: ringkas?.ditinjau };
  function buka(next) {
    setMessage("");
    setAksi(next);
  }
  const saring = (key, text) => (
    <label className="check">
      <input
        type="checkbox"
        checked={params.has(key)}
        onChange={(e) =>
          setParams(
            { bagian: tab, ...(e.target.checked && { [key]: 1 }) },
            { replace: true },
          )
        }
      />
      {text}
    </label>
  );
  return (
    <main className="wrap live-shell">
      <h1>Admin</h1>
      <div className="tabs scroll" role="group" aria-label="Bagian admin">
        {BAGIAN.map(([value, title]) => (
          <button
            key={value}
            className={tab === value ? "active" : ""}
            aria-pressed={tab === value}
            onClick={() => {
              setMessage("");
              setParams({ bagian: value }, { replace: true });
            }}
          >
            {title}
            {jumlah[value] > 0 && ` (${jumlah[value]})`}
          </button>
        ))}
      </div>
      {message && (
        <p className="live-success" role="status">
          {message}
        </p>
      )}

      {tab === "laporan" && (
        <>
          {saring("selesai", "Tampilkan yang sudah dijawab")}
          <Daftar
            path="laporan"
            query={selesai && { selesai: 1 }}
            version={version}
            empty={
              selesai
                ? "Belum ada laporan yang dijawab"
                : "Semua laporan sudah dijawab"
            }
          >
            {(l) => (
              <li key={l.id}>
                <div>
                  <strong>
                    {label(l.jenis)} #{l.targetId}
                  </strong>
                  <p className="preserve-lines">{l.alasan}</p>
                  {l.jawaban && (
                    <p className="preserve-lines">Jawaban: {l.jawaban}</p>
                  )}
                  <small>
                    {l.pelapor.nama} · {l.pelapor.email} · {date(l.createdAt)}
                  </small>
                </div>
                <div className="live-actions">
                  {sasaran(l) && (
                    <Link className="outline" to={sasaran(l)}>
                      Buka
                    </Link>
                  )}
                  {l.ulasan && (
                    <button
                      className="outline"
                      onClick={() =>
                        buka(
                          l.ulasan.disembunyikan
                            ? {
                                title: "Tampilkan lagi ulasan ini?",
                                button: "Tampilkan ulasan",
                                hint: "Tersimpan di Riwayat admin",
                                path: `ulasan/${l.targetId}/tampilkan`,
                              }
                            : {
                                title: "Sembunyikan ulasan ini?",
                                button: "Sembunyikan ulasan",
                                path: `ulasan/${l.targetId}/sembunyikan`,
                              },
                        )
                      }
                    >
                      {l.ulasan.disembunyikan
                        ? "Tampilkan ulasan"
                        : "Sembunyikan ulasan"}
                    </button>
                  )}
                  {!l.selesaiPada && (
                    <button
                      className="primary"
                      onClick={() =>
                        buka({
                          title: "Jawab laporan ini",
                          button: "Kirim jawaban",
                          reason: "Jawaban",
                          hint: "Masuk ke Notifikasi pelapor",
                          path: `laporan/${l.id}/selesai`,
                        })
                      }
                    >
                      Jawab
                    </button>
                  )}
                </div>
              </li>
            )}
          </Daftar>
        </>
      )}

      {tab === "pesanan" && (
        <>
          {saring("ditinjau", "Hanya pembayaran yang perlu ditinjau")}
          <Daftar
            path="pesanan"
            query={ditinjau && { ditinjau: 1 }}
            version={version}
            placeholder={ditinjau ? "" : "Nomor, judul, pembeli, atau artis"}
            empty={
              ditinjau
                ? "Tidak ada pembayaran yang perlu ditinjau"
                : "Belum ada pesanan"
            }
          >
            {(o) => (
              <li key={o.id}>
                <div>
                  <strong>{o.judul}</strong>
                  <small>
                    #{o.id} · {o.buyer.nama} memesan ke {o.artis.nama} ·{" "}
                    {rupiah(o.totalHarga)} · {date(o.createdAt)}
                  </small>
                </div>
                <div className="live-actions">
                  <Badge status={o.status} />
                  <Link className="outline" to={"/orders/" + o.id}>
                    Buka
                  </Link>
                </div>
              </li>
            )}
          </Daftar>
        </>
      )}

      {tab === "akun" && (
        <Daftar
          path="akun"
          version={version}
          placeholder="Nama atau email"
          empty="Belum ada akun"
        >
          {(u) => (
            <li key={u.id}>
              <Avatar artist={u} size={40} />
              <div>
                <strong>{u.nama}</strong>
                <small>
                  {PERAN[u.role]} · {u.email}
                </small>
                {u.pesananBerjalan > 0 && (
                  <small>{u.pesananBerjalan} pesanan masih berjalan</small>
                )}
                {u.ditutupPada && (
                  <small>
                    Ditutup {date(u.ditutupPada)} · {u.alasanTutup}
                  </small>
                )}
              </div>
              <div className="live-actions">
                {u.role === "ARTIS" && !u.ditutupPada && (
                  <>
                    <Link className="outline" to={"/artis/" + u.id}>
                      Buka profil
                    </Link>
                    <button
                      className="text danger"
                      onClick={() =>
                        buka({
                          title: `Hapus isi profil ${u.nama}?`,
                          button: "Hapus isi profil",
                          note: "Bio, ketentuan, avatar, sampul, galeri, dan kode halaman terhapus permanen. Listing dan pesanan tidak berubah.",
                          path: `profil/${u.id}/kosongkan`,
                        })
                      }
                    >
                      Hapus isi profil
                    </button>
                  </>
                )}
                {u.role !== "ADMIN" && (
                  <button
                    className={u.ditutupPada ? "outline" : "text danger"}
                    onClick={() =>
                      buka(
                        u.ditutupPada
                          ? {
                              title: `Buka lagi akun ${u.nama}?`,
                              button: "Buka akun",
                              hint: "Tersimpan di Riwayat admin",
                              note: "Listingnya tetap tertutup sampai artis menerbitkannya sendiri.",
                              path: `akun/${u.id}/buka`,
                            }
                          : {
                              title: `Tutup akun ${u.nama}?`,
                              button: "Tutup akun",
                              hint: "Tampil saat pemilik akun mencoba masuk",
                              note:
                                "Pemilik akun langsung keluar dan semua listingnya tertutup." +
                                (u.pesananBerjalan
                                  ? ` ${u.pesananBerjalan} pesanan masih berjalan. Tangani satu per satu di bagian Pesanan.`
                                  : ""),
                              path: `akun/${u.id}/tutup`,
                            },
                      )
                    }
                  >
                    {u.ditutupPada ? "Buka akun" : "Tutup akun"}
                  </button>
                )}
              </div>
            </li>
          )}
        </Daftar>
      )}

      {tab === "listing" && (
        <Daftar
          path="listing"
          version={version}
          placeholder="Nama listing atau artis"
          empty="Belum ada listing"
        >
          {(p) => (
            <li key={p.id}>
              <span className="admin-thumb">
                {p.gambar[0] && (
                  <img src={berkas(p.gambar[0])} alt="" loading="lazy" />
                )}
              </span>
              <div>
                <strong>{p.nama}</strong>
                <small>
                  {p.artis.nama} ·{" "}
                  {p.ditahan
                    ? "Diturunkan: " + p.ditahan
                    : p.terbit
                      ? "Tampil di Jelajah"
                      : "Ditutup artis"}
                </small>
              </div>
              <div className="live-actions">
                {p.terbit && (
                  <Link className="outline" to={"/listing/" + p.id}>
                    Buka
                  </Link>
                )}
                <button
                  className={p.ditahan ? "outline" : "text danger"}
                  onClick={() =>
                    buka(
                      p.ditahan
                        ? {
                            title: `Izinkan ${p.nama} terbit lagi?`,
                            button: "Izinkan terbit",
                            hint: "Tersimpan di Riwayat admin",
                            path: `listing/${p.id}/pulihkan`,
                          }
                        : {
                            title: `Turunkan ${p.nama}?`,
                            button: "Turunkan listing",
                            note: "Listing hilang dari Jelajah dan artis tidak bisa menerbitkannya sampai kamu mengizinkan. Pesanan yang sudah ada tetap berjalan.",
                            path: `listing/${p.id}/turunkan`,
                          },
                    )
                  }
                >
                  {p.ditahan ? "Izinkan terbit" : "Turunkan"}
                </button>
              </div>
            </li>
          )}
        </Daftar>
      )}

      {tab === "riwayat" && (
        <Daftar
          path="riwayat"
          version={version}
          empty="Belum ada tindakan admin"
        >
          {(r) => (
            <li key={r.id}>
              <div>
                <strong>
                  {label(r.aksi)} · {r.sasaran}
                </strong>
                <p className="preserve-lines">{r.alasan}</p>
                <small>
                  {r.admin.nama} · {date(r.waktu)}
                </small>
              </div>
            </li>
          )}
        </Daftar>
      )}

      {aksi && (
        <Tindakan
          aksi={aksi}
          onClose={() => setAksi(null)}
          onDone={() => {
            setAksi(null);
            setMessage("Tersimpan dan tercatat di Riwayat.");
            setVersion((n) => n + 1);
          }}
        />
      )}
    </main>
  );
}

/** Panel di halaman pesanan, menggantikan tombol pembeli dan artis. */
export function AdminOrder({ order, paid, reload }) {
  const [aksi, setAksi] = useState(null);
  const kembali = order.pengembalian.reduce((n, p) => n + Number(p.nominal), 0);
  const sisa = paid - kembali;
  const berjalan = !["SELESAI", "DITOLAK", "DIBATALKAN"].includes(order.status);
  return (
    <section className="live-panel live-stack">
      <h2>Tindakan admin</h2>
      <div className="pair">
        <span>Dana masuk</span>
        <b>{rupiah(paid)}</b>
      </div>
      <div className="pair">
        <span>Sudah dikembalikan</span>
        <b>{rupiah(kembali)}</b>
      </div>
      <div className="live-actions">
        {sisa > 0 && (
          <button
            className="primary"
            onClick={() =>
              setAksi({
                title: "Catat pengembalian dana",
                button: "Catat pengembalian",
                note: `Isi setelah uangnya kamu transfer. Komisio hanya mencatat. Maksimal ${rupiah(sisa)}.`,
                reason: "Catatan",
                fields: [
                  [
                    "nominal",
                    "Nominal dalam rupiah",
                    {
                      type: "number",
                      min: 1,
                      max: sisa,
                      step: 1,
                      inputMode: "numeric",
                    },
                  ],
                  [
                    "nomorReferensi",
                    "Nomor referensi transfer",
                    { maxLength: 80 },
                  ],
                ],
                path: `pesanan/${order.id}/pengembalian`,
              })
            }
          >
            Catat pengembalian dana
          </button>
        )}
        {berjalan && (
          <button
            className="outline"
            onClick={() =>
              setAksi({
                title: "Batalkan pesanan ini?",
                button: "Batalkan pesanan",
                note:
                  "Pesanan tidak bisa dilanjutkan dan slot artis kosong lagi." +
                  (sisa > 0
                    ? ` Dana ${rupiah(sisa)} tidak kembali sendiri. Transfer ke pembeli, lalu catat di halaman ini.`
                    : ""),
                path: `pesanan/${order.id}/batalkan`,
              })
            }
          >
            Batalkan pesanan
          </button>
        )}
      </div>
      {aksi && (
        <Tindakan
          aksi={aksi}
          onClose={() => setAksi(null)}
          onDone={() => {
            setAksi(null);
            reload();
          }}
        />
      )}
    </section>
  );
}
