import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Pencil } from "lucide-react";
import {
  ApiState,
  Avatar,
  Back,
  Confirm,
  Empty,
  Field,
  ImagePicker,
  Notice,
  Slot,
  uploadPublic,
  useApi,
  useTitle,
} from "./ui";
import { API, berkas, jalurBerkas, request } from "./api";
import { ListingCard } from "./listing";
import { PaymentMethods } from "./payment";
import { Rating, Report, Reviews, Share } from "./percakapan";

// ---------------------------------------------------------------------
// Kode buatan kreator
//   Berjalan di iframe sandbox tanpa allow-same-origin: tidak bisa membaca sesi login,
//   halaman Komisio, atau mengirim data ke server lain. Harga dan tombol pesan selalu
//   dirender Komisio di luar iframe, jadi tidak bisa dipalsukan dari sini.
// ---------------------------------------------------------------------
const bridge = `(() => {
  const kirim = (data) => parent.postMessage({ komisio: true, ...data }, "*");
  const ukur = () => kirim({ tinggi: document.body.scrollHeight });
  new ResizeObserver(ukur).observe(document.body);
  addEventListener("load", ukur);
  addEventListener("error", (e) => e.message && kirim({ galat: e.message }));
  addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.getAttribute("href").startsWith("#")) return;
    e.preventDefault();
    kirim({ buka: a.getAttribute("href") });
  });
})();`;

// Kode artis menulis gambar sebagai /api/berkas/..., sedangkan server bisa beda alamat.
const denganServer = (code) =>
  code.replace(/(^|["'(=,\s`])\/api\/berkas\//g, `$1${API}/api/berkas/`);

function buildPage(code) {
  const [html, css, js] = [code.html, code.css, code.js].map(denganServer);
  const policy = [
    "default-src 'none'",
    `img-src ${API || location.origin}/api/berkas/ data: blob:`,
    "media-src data: blob:",
    "font-src data:",
    "style-src 'unsafe-inline'",
    "script-src 'unsafe-inline'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join("; ");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>*{box-sizing:border-box}body{margin:0;position:relative;font-family:system-ui,sans-serif}img{max-width:100%}</style>
<style>${css}</style></head><body>${html}<script>${bridge}</script><script>${js}</script></body></html>`;
}

function CreatorFrame({ code, name, onError }) {
  const frame = useRef(null);
  const navigate = useNavigate();
  const [height, setHeight] = useState(420);
  const [outside, setOutside] = useState(null);
  const page = useMemo(() => buildPage(code), [code.html, code.css, code.js]);
  useEffect(() => {
    onError?.("");
    function receive(event) {
      const data = event.data;
      if (event.source !== frame.current?.contentWindow || !data?.komisio)
        return;
      if (Number.isFinite(data.tinggi))
        setHeight(Math.min(4000, Math.max(160, Math.ceil(data.tinggi))));
      if (typeof data.galat === "string") onError?.(data.galat.slice(0, 300));
      // Tautan hanya dibuka setelah pengunjung benar-benar mengeklik sesuatu.
      if (typeof data.buka === "string" && navigator.userActivation?.isActive) {
        if (/^\/(listing|artis)\/\d+$/.test(data.buka)) navigate(data.buka);
        else if (URL.canParse(data.buka) && data.buka.startsWith("https://"))
          setOutside(new URL(data.buka));
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [page]);
  return (
    <>
      <iframe
        ref={frame}
        className="creator-frame"
        title={"Halaman buatan " + name}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        srcDoc={page}
        style={{ height }}
      />
      {outside && (
        <Confirm
          title={"Buka " + outside.host + "?"}
          confirmLabel="Buka situs"
          onClose={() => setOutside(null)}
          onConfirm={() => {
            window.open(outside.href, "_blank", "noopener,noreferrer");
            setOutside(null);
          }}
        >
          <p>
            Tautan ini dibuat oleh {name} dan mengarah ke luar Komisio. Jangan
            membayar pesanan di sana.
          </p>
        </Confirm>
      )}
    </>
  );
}

const empty = {
  bio: "",
  ketentuan: "",
  avatar: null,
  banner: null,
  warna: "#6041dc",
  galeri: [],
  html: "",
  css: "",
  js: "",
};
const hasCode = (p) => !!(p.html.trim() || p.css.trim() || p.js.trim());
/** Teks putih atau gelap, mana yang lebih terbaca di atas warna pilihan kreator. */
function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#191a23" : "#ffffff";
}

export function Artist({ user }) {
  const { id } = useParams();
  const state = useApi("profil/" + encodeURIComponent(id), { token: null });
  return (
    <main className="wrap live-shell">
      <Back to="/">Semua listing</Back>
      <ApiState state={state}>
        {(artist) => (
          <ProfileView
            key={artist.id}
            artist={artist}
            user={user}
          />
        )}
      </ApiState>
    </main>
  );
}

function ProfileView({ artist, user }) {
  const mine = user?.id === artist.id;
  const [params, setParams] = useSearchParams();
  const profile = artist.profil ?? empty;
  const custom = hasCode(profile);
  const plain = params.get("polos") === "1";
  useTitle("Komisi gambar " + artist.nama, profile.bio);
  return (
    <div
      className="live-stack creator-page"
      style={{ "--aksen": profile.warna, "--aksen-ink": inkOn(profile.warna) }}
    >
      {(!custom || plain) && (
        <div className="profile-banner">
          {profile.banner && <img src={berkas(profile.banner)} alt="" />}
        </div>
      )}
      <header className="profile-head">
        <Avatar artist={artist} size={84} />
        <div>
          <h1>{artist.nama}</h1>
          {profile.bio && <p className="preserve-lines">{profile.bio}</p>}
          <span className="profile-facts">
            <Slot artist={artist} />
            <Rating rating={artist.rating} />
          </span>
        </div>
        {mine ? (
          <Link className="outline" to="/profil">
            <Pencil size={17} />
            Atur profil
          </Link>
        ) : (
          artist.paket.length > 0 && (
            <button
              className="primary accent"
              onClick={() =>
                document
                  .getElementById("listing")
                  .scrollIntoView({ behavior: "smooth" })
              }
            >
              Lihat {artist.paket.length} listing
            </button>
          )
        )}
      </header>
      {custom && !plain && <CreatorFrame code={profile} name={artist.nama} />}
      {custom && (
        <button
          className="text frame-toggle"
          onClick={() =>
            setParams(plain ? {} : { polos: "1" }, { replace: true })
          }
        >
          {plain
            ? "Tampilkan halaman buatan kreator"
            : "Pakai tampilan sederhana"}
        </button>
      )}
      <section className="live-stack" id="listing">
        <h2>Listing</h2>
        {artist.paket.length ? (
          <div className="grid listing-grid">
            {artist.paket.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        ) : (
          <Empty title="Belum ada listing">
            <p>Artis ini belum membuka komisi.</p>
          </Empty>
        )}
      </section>
      {profile.galeri.length > 0 && (
        <section className="live-stack">
          <h2>Galeri</h2>
          <div className="profile-gallery">
            {profile.galeri.map((g) => (
              <figure key={g.file}>
                <img
                  src={berkas(g.file)}
                  alt={g.judul || "Karya " + artist.nama}
                  loading="lazy"
                />
                {g.judul && <figcaption>{g.judul}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}
      {profile.ketentuan && (
        <section className="live-stack profile-terms">
          <h2>Ketentuan komisi</h2>
          <p className="preserve-lines">{profile.ketentuan}</p>
        </section>
      )}
      <Reviews artist={artist} user={user} />
      <Share jenis="artis" id={artist.id} title={artist.nama} />
      {user && !mine && (
        <Report
          jenis="PROFIL"
          targetId={artist.id}
          title={"Laporkan profil " + artist.nama}
          label="Laporkan profil"
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Editor profil
// ---------------------------------------------------------------------
const tabs = [
  ["tampilan", "Tampilan"],
  ["galeri", "Galeri"],
  ["kode", "Kode"],
  ["pembayaran", "Pembayaran"],
];

export function ProfileEditor({ user }) {
  const state = useApi("profil/" + user.id);
  return (
    <main className="wrap live-shell">
      <div className="live-heading">
        <h1>Atur profil</h1>
        <Link className="outline" to={"/artis/" + user.id}>
          Lihat profil publik
        </Link>
      </div>
      <ApiState state={state}>
        {(artist) => <EditorTabs key={artist.id} artist={artist} />}
      </ApiState>
    </main>
  );
}

function EditorTabs({ artist }) {
  const [params, setParams] = useSearchParams();
  const tab = params.get("bagian") ?? "tampilan";
  const [form, setForm] = useState({ ...empty, ...artist.profil });
  const [saved, setSaved] = useState(form);
  const [status, setStatus] = useState({});
  const dirty = form !== saved;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function upload(files, apply) {
    setStatus({ uploading: true });
    try {
      apply(await uploadPublic(files));
      setStatus({});
    } catch (error) {
      setStatus({ error });
    }
  }
  const addToGallery = (files) =>
    upload(files, (paths) =>
      setForm((f) => ({
        ...f,
        galeri: [...f.galeri, ...paths.map((file) => ({ file, judul: "" }))],
      })),
    );
  async function save(event) {
    event.preventDefault();
    setStatus({ busy: true });
    const sent = form;
    try {
      const { artisId, ...body } = sent;
      await request("profil", { method: "PUT", body });
      setSaved(sent);
      setStatus({ message: "Profil disimpan." });
    } catch (error) {
      setStatus({ error });
    }
  }
  const single = (key, text) => (
    <ImagePicker
      images={form[key] ? [form[key]] : []}
      max={1}
      text={text}
      busy={status.uploading}
      onAdd={(files) => upload(files, ([file]) => set({ [key]: file }))}
      onRemove={() => set({ [key]: null })}
    />
  );

  return (
    <>
      <div className="tabs scroll" role="group" aria-label="Bagian profil">
        {tabs.map(([value, title]) => (
          <button
            key={value}
            className={tab === value ? "active" : ""}
            aria-pressed={tab === value}
            onClick={() => setParams({ bagian: value }, { replace: true })}
          >
            {title}
          </button>
        ))}
      </div>
      {tab === "pembayaran" ? (
        <PaymentMethods />
      ) : (
        <form className="live-stack" onSubmit={save}>
          {tab === "tampilan" && (
            <div className="live-stack profile-form">
              <div className="field" role="group" aria-labelledby="avatar-title">
                <span id="avatar-title">Foto profil</span>
                {single("avatar", "Pilih gambar persegi")}
              </div>
              <div className="field" role="group" aria-labelledby="banner-title">
                <span id="banner-title">
                  Banner
                  <small>
                    Tampil di Jelajah, dan di profil kalau kamu tidak memakai
                    kode sendiri
                  </small>
                </span>
                {single("banner", "Pilih gambar lebar")}
              </div>
              <Field title="Warna aksen">
                <span className="color-input">
                  <input
                    type="color"
                    value={form.warna}
                    onChange={(e) => set({ warna: e.target.value })}
                  />
                  <code>{form.warna}</code>
                </span>
              </Field>
              <Field title="Bio" hint={form.bio.length + " dari 500 karakter"}>
                <textarea
                  maxLength={500}
                  value={form.bio}
                  onChange={(e) => set({ bio: e.target.value })}
                  placeholder="Apa yang paling kamu suka gambar?"
                />
              </Field>
              <Field
                title="Ketentuan komisi"
                hint="Apa yang kamu mau dan tidak mau gambar. Tampil juga di setiap listing."
              >
                <textarea
                  maxLength={2000}
                  value={form.ketentuan}
                  onChange={(e) => set({ ketentuan: e.target.value })}
                />
              </Field>
            </div>
          )}
          {tab === "galeri" && (
            <Gallery
              list={form.galeri}
              busy={status.uploading}
              onAdd={addToGallery}
              onChange={(galeri) => set({ galeri })}
            />
          )}
          {tab === "kode" && (
            <CodeEditor
              form={form}
              set={set}
              artist={artist}
              busy={status.uploading}
              onUpload={addToGallery}
            />
          )}
          <div className="save-bar">
            <Notice error={status.error} />
            <span role="status">
              {status.message && !dirty
                ? status.message
                : dirty
                  ? "Ada perubahan yang belum disimpan."
                  : ""}
            </span>
            <button className="primary" disabled={status.busy || !dirty}>
              {status.busy ? "Menyimpan…" : "Simpan profil"}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

function Gallery({ list, busy, onAdd, onChange }) {
  return (
    <div className="live-stack">
      <p>Pilih sampai 24 karya. Semua gambar di sini bisa dipakai di kodemu.</p>
      {list.length > 0 && (
        <ul className="gallery-edit">
          {list.map((g, index) => (
            <li key={g.file}>
              <img src={berkas(g.file)} alt="" />
              <Field title={"Judul karya " + (index + 1)}>
                <input
                  maxLength={100}
                  value={g.judul}
                  onChange={(e) =>
                    onChange(
                      list.map((x, i) =>
                        i === index ? { ...x, judul: e.target.value } : x,
                      ),
                    )
                  }
                />
              </Field>
              <button
                type="button"
                className="text danger"
                aria-label={"Hapus karya " + (index + 1)}
                onClick={() => onChange(list.filter((_, i) => i !== index))}
              >
                Hapus
              </button>
            </li>
          ))}
        </ul>
      )}
      <ImagePicker
        images={[]}
        max={24 - list.length}
        busy={busy}
        onAdd={onAdd}
        text="Tambah karya"
      />
    </div>
  );
}

// Titik awal supaya kreator tidak mulai dari halaman kosong. Boleh diubah sesukanya.
const templates = {
  "Dinding karya": ({ images, name }) => ({
    html: `<h2>${name}</h2>\n<div class="dinding">\n${images
      .map((src, i) => `  <img src="${src}" alt="Karya ${i + 1}">`)
      .join("\n")}\n</div>`,
    css: `body { padding: 32px; background: #14213d; color: #fff; }
h2 { font-size: 48px; margin: 0 0 24px; }
.dinding { columns: 3 220px; column-gap: 16px; }
.dinding img {
  width: 100%;
  margin-bottom: 16px;
  border-radius: 4px;
  transition: scale 0.25s;
}
.dinding img:hover { scale: 1.03; }`,
    js: "",
  }),
  "Pita berjalan": ({ images, name }) => ({
    html: `<h2>${name}</h2>\n<div class="pita"><div class="isi">\n${[
      ...images,
      ...images,
    ]
      .map((src) => `  <img src="${src}" alt="">`)
      .join("\n")}\n</div></div>`,
    css: `body { padding: 40px 0; background: #ffd23f; color: #1d1d1d; overflow: hidden; }
h2 { font-size: 56px; margin: 0 32px 28px; }
.isi { display: flex; gap: 18px; width: max-content; animation: jalan 24s linear infinite; }
.isi img { height: 260px; border: 4px solid #1d1d1d; border-radius: 18px; }
.pita:hover .isi { animation-play-state: paused; }
@keyframes jalan { to { translate: -50% 0; } }
@media (prefers-reduced-motion: reduce) { .isi { animation: none; } }`,
    js: "",
  }),
  "Kanvas coretan": ({ name }) => ({
    html: `<h2>Coret-coret di sini</h2>\n<canvas></canvas>\n<p>Halaman ${name}. Geser untuk menggambar.</p>`,
    css: `body { padding: 28px; background: #fff; color: #222; text-align: center; }
h2 { margin: 0 0 16px; }
canvas {
  width: 100%;
  height: 320px;
  border: 3px dashed #222;
  border-radius: 12px;
  touch-action: none;
  cursor: crosshair;
}`,
    js: `const c = document.querySelector("canvas");
c.width = c.clientWidth;
c.height = c.clientHeight;
const g = c.getContext("2d");
let warna = 0;
c.onpointermove = (e) => {
  if (!e.buttons) return;
  g.strokeStyle = "hsl(" + (warna += 3) + " 85% 50%)";
  g.lineWidth = 8;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(e.offsetX - e.movementX, e.offsetY - e.movementY);
  g.lineTo(e.offsetX, e.offsetY);
  g.stroke();
};`,
  }),
};
const escapeHtml = (value) =>
  value.replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
const languages = [
  ["html", "HTML"],
  ["css", "CSS"],
  ["js", "JavaScript"],
];

function CodeEditor({ form, set, artist, busy, onUpload }) {
  const [language, setLanguage] = useState("html");
  const [shown, setShown] = useState(form);
  const [problem, setProblem] = useState("");
  const [template, setTemplate] = useState(null);
  const area = useRef(null);
  const images = form.galeri.map((g) => jalurBerkas(g.file));

  useEffect(() => {
    const timer = setTimeout(() => setShown(form), 500);
    return () => clearTimeout(timer);
  }, [form.html, form.css, form.js]);

  function apply(name) {
    set(templates[name]({ images, name: escapeHtml(artist.nama) }));
    setTemplate(null);
  }
  function insert(src) {
    const code =
      language === "css" ? `url("${src}")` : `<img src="${src}" alt="">`;
    const { selectionStart: start, selectionEnd: end } = area.current;
    const value = form[language];
    set({ [language]: value.slice(0, start) + code + value.slice(end) });
    area.current.focus();
  }
  return (
    <div className="live-stack">
      <p>
        Tulis HTML, CSS, dan JavaScript sendiri. Hasilnya tampil paling atas di
        profilmu, dan listing tetap muncul di bawahnya.
      </p>
      <div className="suggestions" role="group" aria-label="Mulai dari contoh">
        <span>Mulai dari contoh:</span>
        {Object.keys(templates).map((name) => (
          <button
            type="button"
            className="pill"
            key={name}
            onClick={() => (hasCode(form) ? setTemplate(name) : apply(name))}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="code-split">
        <div className="code-pane">
          <div className="code-tabs" role="group" aria-label="Bahasa">
            {languages.map(([value, title]) => (
              <button
                type="button"
                key={value}
                aria-pressed={language === value}
                onClick={() => setLanguage(value)}
              >
                {title}
              </button>
            ))}
          </div>
          <textarea
            ref={area}
            className="code"
            aria-label={
              "Kode " + languages.find(([value]) => value === language)[1]
            }
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
            maxLength={30000}
            value={form[language]}
            onChange={(e) => set({ [language]: e.target.value })}
          />
        </div>
        <div className="code-result">
          <h2>Pratinjau</h2>
          {hasCode(shown) ? (
            <CreatorFrame
              code={shown}
              name={artist.nama}
              onError={setProblem}
            />
          ) : (
            <p className="media-missing">
              Pilih contoh di atas atau mulai menulis kode.
            </p>
          )}
          {problem && (
            <p className="field-error" role="status">
              {problem}
            </p>
          )}
        </div>
      </div>
      <div className="live-stack tight">
        <h2>Gambar untuk kodemu</h2>
        <p>
          Klik gambar untuk menyisipkannya di posisi kursor. Gambar dari situs
          lain tidak akan tampil, jadi unggah dulu ke sini.
        </p>
        {images.length > 0 && (
          <div className="insert-images">
            {images.map((src, index) => (
              <button
                type="button"
                key={src}
                aria-label={
                  "Sisipkan " +
                  (form.galeri[index].judul || "gambar " + (index + 1))
                }
                onClick={() => insert(src)}
              >
                <img src={API + src} alt="" />
              </button>
            ))}
          </div>
        )}
        <ImagePicker
          images={[]}
          max={24 - images.length}
          busy={busy}
          onAdd={onUpload}
          text="Unggah gambar baru"
        />
      </div>
      <details className="code-rules">
        <summary>Yang bisa dan tidak bisa dilakukan kodemu</summary>
        <ul>
          <li>
            Animasi, kanvas, font yang disematkan, dan interaksi bebas dipakai.
          </li>
          <li>
            Tautan ke <code>/listing/nomor</code> membuka listing. Tautan{" "}
            <code>https://</code> meminta persetujuan pengunjung dulu.
          </li>
          <li>
            Kode tidak bisa membaca akun pengunjung, mengirim data, atau memuat
            skrip dan gambar dari situs lain.
          </li>
          <li>
            Pakai satuan <code>px</code> untuk tinggi halaman, bukan{" "}
            <code>vh</code>.
          </li>
        </ul>
      </details>
      {template && (
        <Confirm
          title={`Pakai contoh “${template}”?`}
          confirmLabel="Ganti kode"
          onClose={() => setTemplate(null)}
          onConfirm={() => apply(template)}
        >
          <p>Kode yang sedang kamu tulis akan diganti.</p>
        </Confirm>
      )}
    </div>
  );
}
