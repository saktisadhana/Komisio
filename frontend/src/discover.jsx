import { Artwork } from "./artwork";
import { useEffect, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { ArrowRight, PenLine, Search } from "lucide-react";
import { ApiState, Back, Empty, Field, Notice } from "./ui";
import { request, rupiah, label } from "./api";

export function Access({ onSession, options, register }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [status, setStatus] = useState({});
  const [role, setRole] = useState("BUYER");
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (register) data.role = role;
    if (data.slotMaks) data.slotMaks = Number(data.slotMaks);
    setStatus({ busy: true });
    try {
      const { data: session } = await request(
        "auth/" + (register ? "register" : "login"),
        { token: null, method: "POST", body: data },
      );
      onSession(session);
      const next = params.get("next");
      navigate(
        next && /^\/(?![\/\\])/.test(next)
          ? next
          : session.user.role === "ARTIS"
            ? "/dashboard"
            : "/orders",
        { replace: true },
      );
    } catch (error) {
      setStatus({ error });
    }
  }
  const target = register ? "/masuk" : "/daftar";
  return (
    <main className="wrap live-shell access-layout">
      <div className="access-art">
        <Artwork index={0} />
        <span>Ilustrasi contoh</span>
      </div>
      <section className="access-form">
        <Back to="/">Jelajah</Back>
        <h1>{register ? "Buat akun Komisio" : "Masuk ke Komisio"}</h1>
        <p>
          {register
            ? "Pilih peran untuk mulai menggunakan Komisio."
            : "Lanjutkan pesanan, lihat progres, atau buka studio gambarmu."}
        </p>
        <form onSubmit={submit}>
          {register && (
            <Field title="Nama">
              <input required autoComplete="name" name="nama" maxLength={100} />
            </Field>
          )}
          <Field title="Email">
            <input required autoComplete="username" name="email" type="email" />
          </Field>
          <Field title="Kata sandi">
            <input
              required
              autoComplete={register ? "new-password" : "current-password"}
              minLength={register ? 8 : undefined}
              name="password"
              type="password"
            />
          </Field>
          {register && (
            <>
              <ApiState state={options}>
                {(data) => (
                  <Field title="Peran">
                    <select
                      value={role}
                      onChange={(event) => setRole(event.target.value)}
                    >
                      {data.role.map((value) => (
                        <option key={value} value={value}>
                          {value === "BUYER" ? "Pembeli" : "Artis"}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
              </ApiState>
              {role === "ARTIS" && (
                <Field title="Slot komisi">
                  <input
                    name="slotMaks"
                    type="number"
                    min={1}
                    max={20}
                    defaultValue={3}
                    required
                  />
                </Field>
              )}
            </>
          )}
          <Notice error={status.error} />
          <button
            className="primary"
            disabled={status.busy || (register && !options.data)}
          >
            {status.busy ? "Memproses…" : register ? "Buat akun" : "Masuk"}
          </button>
        </form>
        <p>
          {register ? "Sudah punya akun?" : "Belum punya akun?"}{" "}
          <Link
            className="text"
            to={target + (params.size ? "?" + params : "")}
          >
            {register ? "Masuk" : "Daftar"}
          </Link>
        </p>
      </section>
    </main>
  );
}

export function Discover({ options }) {
  const banner = useRef(null);
  const [query, setQuery] = useState("");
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
  return (
    <main className="wrap gallery live-shell">
      <section className="paint-hero" ref={banner}>
        <div className="sculpt" aria-hidden="true"></div>
        <h2>Studio Komisio</h2>
        <p>Gambar dan tinjau revisi bersama di satu kanvas.</p>
        <div className="hero-actions">
          <Link to="/studio">
            <PenLine size={18} />
            Gambar bebas
          </Link>
        </div>
      </section>
      <div className="live-heading">
        <h1>Jelajah komisi</h1>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Cari artis atau paket"
            placeholder="Cari artis atau paket"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <ApiState state={options}>
        {(data) => {
          const artists = data.artis.filter((a) =>
            [a.nama, ...a.paket.map((p) => p.nama)]
              .join(" ")
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
          );
          if (!artists.length)
            return (
              <Empty title="Belum ada artis yang cocok">
                <button className="outline" onClick={() => setQuery("")}>
                  Tampilkan semua artis
                </button>
              </Empty>
            );
          return (
            <>
              <div className="grid live-artists">
                {data.artis.map(
                  (artist, index) =>
                    artists.includes(artist) && (
                      <article className="card" key={artist.id}>
                        <Link to={"/artis/" + artist.id}>
                          <Artwork index={index % 6} />
                          <div className="row title">
                            <h3>{artist.nama}</h3>
                            <ArrowRight size={17} />
                          </div>
                          <div className="row">
                            <span>
                              {artist.paket.length
                                ? "Mulai " +
                                  rupiah(
                                    Math.min(
                                      ...artist.paket.map((p) =>
                                        Number(p.harga),
                                      ),
                                    ),
                                  )
                                : "Paket belum tersedia"}
                            </span>
                            <small>
                              {Math.max(
                                0,
                                artist.slotMaks - artist.slotTerpakai,
                              )}{" "}
                              slot tersedia
                            </small>
                          </div>
                        </Link>
                      </article>
                    ),
                )}
              </div>
              <p className="sample-note">
                Gambar di galeri adalah ilustrasi contoh.
              </p>
            </>
          );
        }}
      </ApiState>
    </main>
  );
}

export function Artist({ options }) {
  const { id } = useParams();
  return (
    <main className="wrap live-shell">
      <Back to="/">Jelajah komisi</Back>
      <ApiState state={options}>
        {(data) => {
          const index = data.artis.findIndex(
            (artist) => artist.id === Number(id),
          );
          if (index === -1)
            return <Empty title="Profil artis tidak ditemukan" />;
          const artist = data.artis[index];
          return (
            <div className="live-split">
              <div>
                <Artwork index={index % 6} />
                <small className="sample-note">Ilustrasi contoh</small>
              </div>
              <section className="live-stack">
                <div>
                  <h1>{artist.nama}</h1>
                  <p>
                    {artist.slotMaks - artist.slotTerpakai} dari{" "}
                    {artist.slotMaks} slot tersedia
                  </p>
                </div>
                <h2>Paket komisi</h2>
                {!artist.paket.length && <p>Artis belum menerbitkan paket.</p>}
                {artist.paket.map((pkg) => (
                  <article className="catalog-line" key={pkg.id}>
                    <div>
                      <h3>{pkg.nama}</h3>
                      <small>
                        {pkg.targetHariPerTahap} hari dan{" "}
                        {pkg.kuotaRevisiPerTahap} revisi per tahap
                      </small>
                    </div>
                    <strong>{rupiah(pkg.harga)}</strong>
                    <Link
                      className="outline"
                      to={"/orders/new?artis=" + artist.id + "&paket=" + pkg.id}
                    >
                      Pilih paket
                    </Link>
                  </article>
                ))}
                {artist.addOns.length > 0 && (
                  <div>
                    <h2>Tambahan</h2>
                    {artist.addOns.map((item) => (
                      <div key={item.id} className="pair catalog-line">
                        <span>{item.nama}</span>
                        <b>{rupiah(item.harga)}</b>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          );
        }}
      </ApiState>
    </main>
  );
}

export function CreateOrder({ options }) {
  const [params] = useSearchParams();
  return (
    <main className="wrap live-shell">
      <Back to={params.get("artis") ? "/artis/" + params.get("artis") : "/"}>
        Kembali ke katalog
      </Back>
      <h1>Buat pesanan</h1>
      <ApiState state={options}>
        {(data) => (
          <OrderForm
            options={data}
            initialArtist={params.get("artis")}
            initialPackage={params.get("paket")}
          />
        )}
      </ApiState>
    </main>
  );
}

function OrderForm({ options, initialArtist, initialPackage }) {
  const navigate = useNavigate();
  const [artistId, setArtistId] = useState(initialArtist || "");
  const [packageId, setPackageId] = useState(initialPackage || "");
  const [counts, setCounts] = useState({});
  const [status, setStatus] = useState({});
  const artist = options.artis.find((a) => a.id === Number(artistId));
  const pkg = artist?.paket.find((p) => p.id === Number(packageId));
  const addons =
    artist?.addOns.filter((item) => Number(counts[item.id]) > 0) ?? [];
  const total =
    Number(pkg?.harga ?? 0) +
    addons.reduce(
      (sum, item) => sum + Number(item.harga) * Number(counts[item.id]),
      0,
    );
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setStatus({ busy: true });
    try {
      const { data } = await request("orders", {
        method: "POST",
        body: {
          judul: form.get("judul"),
          deskripsiBrief: form.get("deskripsiBrief"),
          artisId: Number(artistId),
          paketId: Number(packageId),
          kategoriId: Number(form.get("kategoriId")),
          addOns: addons.map((item) => ({
            addOnId: item.id,
            jumlah: Number(counts[item.id]),
          })),
        },
      });
      navigate("/orders/" + data.id);
    } catch (error) {
      setStatus({ error });
    }
  }
  return (
    <form className="live-split live-form" onSubmit={submit}>
      <div className="live-stack">
        <Field title="Artis">
          <select
            required
            value={artistId}
            onChange={(e) => {
              setArtistId(e.target.value);
              setPackageId("");
              setCounts({});
            }}
          >
            <option value="">Pilih artis</option>
            {options.artis.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nama}
              </option>
            ))}
          </select>
        </Field>
        <div className="field-pair">
          <Field title="Paket">
            <select
              required
              disabled={!artist}
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
            >
              <option value="">Pilih paket</option>
              {artist?.paket.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama}
                </option>
              ))}
            </select>
          </Field>
          <Field title="Gaya gambar">
            <select required name="kategoriId">
              <option value="">Pilih gaya</option>
              {options.kategori.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field title="Judul pesanan">
          <input
            required
            maxLength={120}
            name="judul"
            placeholder="Misalnya, Potret karakter game"
          />
        </Field>
        <Field title="Brief untuk artis">
          <textarea
            required
            maxLength={4000}
            name="deskripsiBrief"
            placeholder="Ceritakan pose, warna, dan detail yang kamu inginkan."
          />
        </Field>
        {!!artist?.addOns.length && (
          <fieldset className="live-stack">
            <legend>Tambahan</legend>
            {artist.addOns.map((item) => (
              <label className="addon-line" key={item.id}>
                <span>
                  {item.nama}
                  <small>{rupiah(item.harga)} per unit</small>
                </span>
                <input
                  aria-label={"Jumlah " + item.nama}
                  type="number"
                  min={0}
                  max={20}
                  value={counts[item.id] ?? "0"}
                  onChange={(e) =>
                    setCounts({ ...counts, [item.id]: e.target.value })
                  }
                />
              </label>
            ))}
          </fieldset>
        )}
      </div>
      <section className="live-panel live-stack">
        <h2>Rincian harga</h2>
        {pkg ? (
          <>
            <div className="pair">
              <span>{pkg.nama}</span>
              <b>{rupiah(pkg.harga)}</b>
            </div>
            {addons.map((item) => (
              <div className="pair" key={item.id}>
                <span>
                  {item.nama} × {counts[item.id]}
                </span>
                <b>{rupiah(Number(item.harga) * Number(counts[item.id]))}</b>
              </div>
            ))}
            <div className="pair live-total">
              <strong>Total</strong>
              <b>{rupiah(total)}</b>
            </div>
            <div className="pair">
              <span>DP setelah diterima</span>
              <b>{rupiah((total * pkg.persenDP) / 100)}</b>
            </div>
          </>
        ) : (
          <p>Pilih paket untuk melihat total dan DP.</p>
        )}
        <Notice error={status.error} />
        <button className="primary full" disabled={!pkg || status.busy}>
          {status.busy ? "Mengajukan…" : "Ajukan pesanan"}
        </button>
      </section>
    </form>
  );
}
