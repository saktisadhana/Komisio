import { useEffect, useRef, useState } from "react";
import { Flag, Send, Share2, Star } from "lucide-react";
import { ApiState, Confirm, Field, Notice, useApi } from "./ui";
import { API, date, request } from "./api";
import { segarkanNotifikasi } from "./notifikasi";

/** Gulir ke bagian yang disebut di alamat (#percakapan, #ulasan) setelah isinya dimuat. */
function useJangkar(id) {
  const ref = useRef(null);
  useEffect(() => {
    if (location.hash === "#" + id)
      ref.current?.scrollIntoView({ block: "start" });
  }, []);
  return ref;
}

// ---------------------------------------------------------------------
// Percakapan di halaman pesanan
// ---------------------------------------------------------------------
export function Chat({ order, user }) {
  const section = useJangkar("percakapan");
  const path = `orders/${order.id}/pesan`;
  const state = useApi(path, { interval: 5000 });
  const log = useRef(null);
  const [status, setStatus] = useState({});
  const [isi, setIsi] = useState("");
  const terakhir = state.data?.at(-1)?.id;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
    if (terakhir) segarkanNotifikasi(); // membuka percakapan menandai notifikasinya sudah dibaca
  }, [terakhir]);

  async function kirim(event) {
    event.preventDefault();
    if (!isi.trim() || status.busy) return;
    setStatus({ busy: true });
    try {
      await request(path, { method: "POST", body: { isi } });
      setIsi("");
      setStatus({});
      state.retry();
    } catch (error) {
      setStatus({ error });
    }
  }
  const admin = user.role === "ADMIN";
  const lawan = user.role === "ARTIS" ? order.buyer.nama : order.artis.nama;
  return (
    <section
      className="live-panel live-stack chat"
      id="percakapan"
      ref={section}
    >
      <h2>Percakapan</h2>
      <ApiState state={state}>
        {(list) =>
          list.length ? (
            <ol
              className="chat-log"
              ref={log}
              tabIndex={0}
              aria-label="Isi percakapan"
              aria-live="polite"
            >
              {list.map(({ id, pengirim, isi, createdAt }) => {
                const saya = pengirim.id === user.id;
                const staf = pengirim.role === "ADMIN";
                return (
                  <li key={id} className={saya ? "mine" : staf ? "staff" : ""}>
                    <small>
                      {saya
                        ? "Kamu"
                        : staf
                          ? "Pengelola Komisio"
                          : pengirim.nama}{" "}
                      · {date(createdAt)}
                    </small>
                    <p className="preserve-lines">{isi}</p>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p>
              {admin
                ? "Pembeli dan artis belum saling berkirim pesan."
                : `Belum ada pesan. Tanyakan detail brief atau jadwal ke ${lawan}.`}
            </p>
          )
        }
      </ApiState>
      <form className="chat-form" onSubmit={kirim}>
        <textarea
          aria-label="Tulis pesan"
          placeholder={
            admin ? "Pesan ke pembeli dan artis" : "Tulis pesan ke " + lawan
          }
          rows={2}
          maxLength={1000}
          value={isi}
          onChange={(e) => setIsi(e.target.value)}
          onKeyDown={(e) => {
            // Di ponsel Enter tetap membuat baris baru.
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              matchMedia("(pointer: fine)").matches
            )
              kirim(e);
          }}
        />
        <button className="primary" disabled={status.busy || !isi.trim()}>
          <Send size={17} />
          Kirim pesan
        </button>
      </form>
      <Notice error={status.error} />
      {user.role === "BUYER" && (
        <p className="hint">
          Bayar hanya ke tujuan yang tampil di bagian pembayaran, bukan ke nomor
          yang dikirim lewat percakapan.
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------
// Ulasan
// ---------------------------------------------------------------------
/** Rata-rata singkat untuk kartu, listing, dan profil. */
export function Rating({ rating }) {
  if (!rating) return null;
  return (
    <span className="rating">
      <Star size={15} aria-hidden="true" />
      <span className="sr-only">Nilai </span>
      <b>{rating.rata.toLocaleString("id-ID")}</b>
      <span>({rating.jumlah} ulasan)</span>
    </span>
  );
}

function Stars({ nilai }) {
  return (
    <span className="stars" role="img" aria-label={nilai + " dari 5 bintang"}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={16} className={n <= nilai ? "on" : ""} />
      ))}
    </span>
  );
}

export function ReviewPanel({ order, buyer, reload }) {
  const { ulasan } = order;
  const [ubah, setUbah] = useState(!ulasan);
  const [nilai, setNilai] = useState(ulasan?.nilai ?? 0);
  const [status, setStatus] = useState({});
  async function simpan(event) {
    event.preventDefault();
    const isi = new FormData(event.currentTarget).get("isi");
    if (!nilai)
      return setStatus({ error: new Error("Pilih jumlah bintang dulu.") });
    setStatus({ busy: true });
    try {
      await request(`orders/${order.id}/ulasan`, {
        method: "PUT",
        body: { nilai, isi },
      });
      setStatus({});
      setUbah(false);
      reload();
    } catch (error) {
      setStatus({ error });
    }
  }
  if (!ulasan && (!buyer || !ubah)) return null;
  if (!buyer || !ubah)
    return (
      <section className="live-panel live-stack">
        <h2>{buyer ? "Ulasanmu" : "Ulasan pembeli"}</h2>
        <Stars nilai={ulasan.nilai} />
        {ulasan.isi && <p className="preserve-lines">{ulasan.isi}</p>}
        {ulasan.disembunyikan && (
          <p className="hint">
            Pengelola Komisio menyembunyikan ulasan ini dari profil artis.
          </p>
        )}
        {buyer && (
          <div className="live-actions">
            <button className="outline" onClick={() => setUbah(true)}>
              Ubah ulasan
            </button>
          </div>
        )}
      </section>
    );
  return (
    <form className="live-panel live-stack" onSubmit={simpan}>
      <h2>Nilai {order.artis.nama}</h2>
      <fieldset className="star-input">
        <legend className="sr-only">Jumlah bintang</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= nilai ? "on" : ""}>
            <input
              type="radio"
              name="nilai"
              value={n}
              checked={n === nilai}
              onChange={() => setNilai(n)}
            />
            <Star size={30} aria-hidden="true" />
            <span className="sr-only">{n} bintang</span>
          </label>
        ))}
      </fieldset>
      <Field
        title="Ceritakan pengalamanmu"
        hint="Boleh dilewati. Tampil di profil artis dengan nama depanmu."
      >
        <textarea
          name="isi"
          rows={3}
          maxLength={1000}
          defaultValue={ulasan?.isi}
        />
      </Field>
      <Notice error={status.error} />
      <div className="live-actions">
        <button className="primary" disabled={status.busy}>
          {status.busy ? "Menyimpan…" : "Simpan ulasan"}
        </button>
        {ulasan && (
          <button
            type="button"
            className="outline"
            onClick={() => setUbah(false)}
          >
            Batal
          </button>
        )}
      </div>
    </form>
  );
}

export function Reviews({ artist, user }) {
  const ref = useJangkar("ulasan");
  if (!artist.ulasan.length) return null;
  return (
    <section className="live-stack" id="ulasan" ref={ref}>
      <h2>Ulasan pembeli</h2>
      <ul className="review-list">
        {artist.ulasan.map((u) => (
          <li key={u.orderId}>
            <Stars nilai={u.nilai} />
            {u.isi && <p className="preserve-lines">{u.isi}</p>}
            <small>
              {u.nama} · {u.listing} · {date(u.createdAt)}
            </small>
            {user && (
              <Report
                jenis="ULASAN"
                targetId={u.orderId}
                title="Laporkan ulasan ini"
                label="Laporkan"
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Tautan bagikan dilayani server API supaya WhatsApp menampilkan judul dan gambar listing atau profil. */
export function Share({ jenis, id, title }) {
  const [tersalin, setTersalin] = useState(false);
  const url = (API || location.origin) + `/api/bagikan/${jenis}/${id}`;
  async function bagikan() {
    if (navigator.share)
      return navigator.share({ title, url }).catch(() => {}); // dibatalkan pengguna
    await navigator.clipboard.writeText(url);
    setTersalin(true);
    setTimeout(() => setTersalin(false), 3000);
  }
  return (
    <button type="button" className="text report-link" onClick={bagikan}>
      <Share2 size={15} />
      <span aria-live="polite">{tersalin ? "Tautan tersalin" : "Bagikan"}</span>
    </button>
  );
}

// ---------------------------------------------------------------------
// Laporan ke pengelola
// ---------------------------------------------------------------------
export function Report({ jenis, targetId, title, label, children }) {
  const [buka, setBuka] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [status, setStatus] = useState({});
  async function kirim() {
    setStatus({ busy: true });
    try {
      const { message } = await request("laporan", {
        method: "POST",
        body: { jenis, targetId, alasan },
      });
      setBuka(false);
      setAlasan("");
      setStatus({ message });
    } catch (error) {
      setStatus({ error });
    }
  }
  if (status.message)
    return (
      <p className="live-success" role="status">
        {status.message}
      </p>
    );
  return (
    <>
      <button
        type="button"
        className="text report-link"
        onClick={() => setBuka(true)}
      >
        <Flag size={15} />
        {label}
      </button>
      {buka && (
        <Confirm
          title={title}
          confirmLabel="Kirim"
          busy={status.busy}
          error={status.error}
          onClose={() => {
            setBuka(false);
            setStatus({});
          }}
          onConfirm={kirim}
        >
          {children ?? (
            <p>
              Pengelola Komisio membaca laporan ini. Namamu tidak ditampilkan ke
              pihak yang dilaporkan.
            </p>
          )}
          <Field title="Apa masalahnya?" hint="Minimal 10 karakter">
            <textarea
              rows={4}
              maxLength={2000}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
            />
          </Field>
        </Confirm>
      )}
    </>
  );
}
