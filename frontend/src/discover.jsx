import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import {
  ApiState,
  Avatar,
  Empty,
  Pagination,
  useApi,
} from "./ui";
import { berkas, rupiah } from "./api";
import { ListingCard } from "./listing";

const prices = [100000, 200000, 350000, 500000, 1000000];
const sorts = [
  ["terbaru", "Terbaru"],
  ["termurah", "Harga terendah"],
  ["termahal", "Harga tertinggi"],
  ["tercepat", "Paling cepat"],
];

export function Discover({ options }) {
  const banner = useRef(null);
  const [params, setParams] = useSearchParams();
  const get = (key) => params.get(key) ?? "";
  const [query, setQuery] = useState(get("search"));
  const state = useApi("listings?" + params, { token: null, keep: true });

  function set(changes) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("page");
        for (const [key, value] of Object.entries(changes))
          value ? next.set(key, value) : next.delete(key);
        return next;
      },
      { replace: true },
    );
  }
  // Tombol kembali atau tautan lain mengubah URL, jadi isi kolom ikut disamakan.
  useEffect(() => setQuery(get("search")), [params.get("search")]);
  useEffect(() => {
    if (query.trim() === get("search")) return;
    const timer = setTimeout(() => set({ search: query.trim() }), 350);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    let stop;
    let disposed = false;
    import("../../modern/scene.js")
      .then(({ paintScene }) => {
        if (!disposed && banner.current) stop = paintScene(banner.current);
      })
      .catch(() => {
        /* The stylesheet provides a still image while WebGL is unavailable. */
      });
    return () => {
      disposed = true;
      stop?.();
    };
  }, []);

  const filtered = ["search", "kategoriId", "hargaMaks", "tersedia"].some(get);
  const reset = () => {
    setQuery("");
    setParams({}, { replace: true });
  };
  return (
    <main className="wrap gallery live-shell">
      <section className="paint-hero find-hero" ref={banner}>
        <div className="sculpt" aria-hidden="true"></div>
        <h1>Pesan gambar dari ilustrator</h1>
        <p>Bandingkan harga, waktu, dan jatah revisi sebelum memesan.</p>
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            set({ search: query.trim() });
            document
              .getElementById("hasil")
              .scrollIntoView({ block: "start", behavior: "smooth" });
          }}
        >
          <Search size={20} aria-hidden="true" />
          <input
            type="search"
            aria-label="Cari listing, gaya, atau artis"
            placeholder="Chibi, maskot, nama artis…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button className="primary">Cari</button>
        </form>
      </section>

      <section className="live-stack" id="hasil" aria-label="Daftar listing">
        <div className="find-bar">
          <div className="scroll" role="group" aria-label="Gaya gambar">
            {[{ id: "", nama: "Semua gaya" }, ...(options.data?.kategori ?? [])].map(
              (item) => {
                const on = get("kategoriId") === String(item.id);
                return (
                  <button
                    key={item.id}
                    className={"pill" + (on ? " on" : "")}
                    aria-pressed={on}
                    onClick={() => set({ kategoriId: item.id })}
                  >
                    {item.nama}
                  </button>
                );
              },
            )}
          </div>
          <div className="find-filters">
            <label className="check">
              <input
                type="checkbox"
                checked={get("tersedia") === "1"}
                onChange={(e) => set({ tersedia: e.target.checked && "1" })}
              />
              Slot tersedia
            </label>
            <select
              aria-label="Harga maksimal"
              value={get("hargaMaks")}
              onChange={(e) => set({ hargaMaks: e.target.value })}
            >
              <option value="">Semua harga</option>
              {prices.map((value) => (
                <option key={value} value={value}>
                  Sampai {rupiah(value)}
                </option>
              ))}
            </select>
            <select
              aria-label="Urutkan"
              value={get("urut") || "terbaru"}
              onChange={(e) => set({ urut: e.target.value })}
            >
              {sorts.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="live-heading">
          <h2 aria-live="polite">
            {state.meta
              ? state.meta.total +
                " listing" +
                (get("search") ? ` untuk “${get("search")}”` : "")
              : "Listing komisi"}
          </h2>
          {filtered && (
            <button className="text" onClick={reset}>
              Hapus semua filter
            </button>
          )}
        </div>
        <ApiState state={state}>
          {(list) =>
            list.length ? (
              <div className={"grid listing-grid" + (state.stale ? " stale" : "")}>
                {list.map((item) => (
                  <ListingCard key={item.id} listing={item} />
                ))}
              </div>
            ) : !params.size ? (
              <Empty title="Belum ada listing">
                <p>Listing dari artis akan tampil di sini.</p>
                <Link className="outline" to="/daftar">
                  Daftar sebagai artis
                </Link>
              </Empty>
            ) : (
              <Empty title="Belum ada listing yang cocok">
                <p>Coba kata yang lebih umum atau naikkan batas harga.</p>
                <button className="outline" onClick={reset}>
                  Tampilkan semua listing
                </button>
              </Empty>
            )
          }
        </ApiState>
        <Pagination
          meta={state.meta}
          go={(page) => {
            setParams((current) => {
              const next = new URLSearchParams(current);
              next.set("page", page);
              return next;
            });
            document.getElementById("hasil").scrollIntoView();
          }}
        />
      </section>

      {!filtered && options.data?.artis.length > 0 && (
        <section className="live-stack creators">
          <h2>Kreator</h2>
          <div className="grid">
            {options.data.artis.map((artist) => (
              <Link
                className="creator"
                key={artist.id}
                to={"/artis/" + artist.id}
              >
                <span
                  className="creator-banner"
                  style={{ background: artist.profil?.warna }}
                >
                  {artist.profil?.banner && (
                    <img src={berkas(artist.profil.banner)} alt="" loading="lazy" />
                  )}
                </span>
                <Avatar artist={artist} size={52} />
                <strong>{artist.nama}</strong>
                <small>
                  {artist.profil?.bio || artist.paket.length + " listing"}
                </small>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
