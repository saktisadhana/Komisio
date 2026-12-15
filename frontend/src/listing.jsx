import { useEffect, useRef, useState } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Check, ImageIcon, List, MessageSquareText } from "lucide-react";
import {
  ApiState,
  Avatar,
  Back,
  Counter,
  Field,
  ImagePicker,
  Notice,
  Slot,
  useApi,
  useTitle,
} from "./ui";
import { berkas, request, rupiah } from "./api";
import { Rating, Report, Share } from "./percakapan";

const STAGES = 4; // sketsa, lineart, pewarnaan, final
export const dpOf = (total, percent) => Math.round((total * percent) / 100);
const revisions = (n) => (n ? n + " revisi" : "Tanpa revisi");

export function ListingCard({ listing, preview = false }) {
  const cover = listing.gambar[0];
  const body = (
    <>
      <span className="cover">
        {cover ? (
          <img src={berkas(cover)} alt="" loading="lazy" />
        ) : (
          <ImageIcon size={28} aria-hidden="true" />
        )}
      </span>
      <h3>{listing.nama || "Nama listing"}</h3>
      <span className="by">
        <Avatar artist={listing.artis} size={24} />
        {listing.artis.nama}
      </span>
      <span className="pair">
        <strong className="price">{rupiah(listing.harga || 0)}</strong>
        <small>
          {listing.targetHariPerTahap} hari ·{" "}
          {revisions(listing.kuotaRevisiPerTahap)} per tahap
        </small>
      </span>
      <span className="pair">
        <Slot artist={listing.artis} />
        <Rating rating={listing.artis.rating} />
      </span>
    </>
  );
  return (
    <article className="card listing-card">
      {preview ? (
        <div>{body}</div>
      ) : (
        <Link to={"/listing/" + listing.id}>{body}</Link>
      )}
    </article>
  );
}

const questionIcon = {
  TEKS: MessageSquareText,
  PILIHAN: List,
  GAMBAR: ImageIcon,
};

export function Listing({ user }) {
  const { id } = useParams();
  const state = useApi("listings/" + encodeURIComponent(id), { token: null });
  return (
    <main className="wrap live-shell">
      <Back to="/">Semua listing</Back>
      <ApiState state={state}>
        {(listing) => (
          <ListingContent key={listing.id} listing={listing} user={user} />
        )}
      </ApiState>
    </main>
  );
}

function ListingContent({ listing, user }) {
  const [shown, setShown] = useState(0);
  const { artis } = listing;
  const full = artis.slotTerpakai >= artis.slotMaks;
  const mine = user?.id === listing.artisId;
  useTitle(
    `${listing.nama} oleh ${artis.nama}`,
    `${listing.nama} mulai ${rupiah(listing.harga)}. ${listing.deskripsi ?? ""}`,
  );
  return (
    <div className="listing-detail">
      <div className="listing-media">
        {listing.gambar.length > 0 ? (
          <img
            className="listing-main"
            src={berkas(listing.gambar[shown])}
            alt={`Contoh karya ${shown + 1} untuk ${listing.nama}`}
          />
        ) : (
          <p className="media-missing">Artis belum menambahkan contoh karya.</p>
        )}
        {listing.gambar.length > 1 && (
          <div className="listing-thumbs" role="group" aria-label="Contoh karya">
            {listing.gambar.map((file, index) => (
              <button
                key={file}
                aria-label={"Lihat contoh karya " + (index + 1)}
                aria-pressed={index === shown}
                onClick={() => setShown(index)}
              >
                <img src={berkas(file)} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>

      <section className="live-stack listing-buy">
        <div>
          {listing.kategori && (
            <Link className="badge" to={"/?kategoriId=" + listing.kategori.id}>
              {listing.kategori.nama}
            </Link>
          )}
          <h1>{listing.nama}</h1>
          <Link className="by" to={"/artis/" + artis.id}>
            <Avatar artist={artis} size={28} />
            {artis.nama}
            <Rating rating={artis.rating} />
          </Link>
        </div>
        <p className="listing-price">{rupiah(listing.harga)}</p>
        <dl className="listing-facts">
          <div>
            <dt>Waktu pengerjaan</dt>
            <dd>
              {listing.targetHariPerTahap} hari per tahap, total{" "}
              {listing.targetHariPerTahap * STAGES} hari
            </dd>
          </div>
          <div>
            <dt>Jatah revisi</dt>
            <dd>{revisions(listing.kuotaRevisiPerTahap)} per tahap</dd>
          </div>
          <div>
            <dt>Bayar di awal</dt>
            <dd>
              {rupiah(dpOf(Number(listing.harga), listing.persenDP))} (DP{" "}
              {listing.persenDP}%)
            </dd>
          </div>
          <div>
            <dt>Ketersediaan</dt>
            <dd>
              <Slot artist={artis} />
            </dd>
          </div>
        </dl>
        {mine ? (
          <Link className="primary full" to={"/katalog/listing/" + listing.id}>
            Ubah listing
          </Link>
        ) : user && user.role !== "BUYER" ? (
          <p className="hint">Masuk dengan akun pembeli untuk memesan.</p>
        ) : (
          <Link
            className="primary full"
            to={"/orders/new?listing=" + listing.id}
          >
            {full ? "Masuk antrean" : "Pesan listing ini"}
          </Link>
        )}
        <p className="hint">
          {full
            ? `Artis sedang mengerjakan ${listing.antrean} pesanan. Pengajuanmu ditinjau setelah ada slot kosong.`
            : "Belum ada pembayaran sekarang. Kamu membayar setelah artis menerima brief."}
        </p>
      </section>

      <div className="live-stack listing-info">
        <section>
          <h2>Tentang listing ini</h2>
          <p className="preserve-lines">
            {listing.deskripsi || "Artis belum menulis deskripsi."}
          </p>
        </section>
        {listing.termasuk && (
          <section>
            <h2>Yang kamu dapat</h2>
            <ul className="ticks">
              {listing.termasuk
                .split("\n")
                .filter((line) => line.trim())
                .map((line) => (
                  <li key={line}>
                    <Check size={17} aria-hidden="true" />
                    {line}
                  </li>
                ))}
            </ul>
          </section>
        )}
        {listing.pertanyaan.length > 0 && (
          <section>
            <h2>Yang perlu kamu siapkan</h2>
            <p>Artis menanyakan ini saat kamu memesan.</p>
            <ul className="ticks">
              {listing.pertanyaan.map((q) => {
                const Icon = questionIcon[q.tipe];
                return (
                  <li key={q.id}>
                    <Icon size={17} aria-hidden="true" />
                    <span>
                      {q.teks}
                      {!q.wajib && <small>Boleh dilewati</small>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <section>
          <h2>Setelah memesan</h2>
          <ol className="steps">
            <li>
              <strong>Artis meninjau brief</strong>
              <span>Kamu bisa mengubah atau membatalkan sebelum diterima.</span>
            </li>
            <li>
              <strong>Bayar DP {listing.persenDP}%</strong>
              <span>Artis mulai menggambar setelah DP masuk.</span>
            </li>
            <li>
              <strong>Tinjau empat tahap</strong>
              <span>
                Sketsa, lineart, pewarnaan, lalu final. Setujui atau minta
                revisi di tiap tahap.
              </span>
            </li>
            <li>
              <strong>Lunasi dan unduh</strong>
              <span>File resolusi penuh terbuka setelah pelunasan.</span>
            </li>
          </ol>
        </section>
        {listing.hakPakai && (
          <section>
            <h2>Hak pakai</h2>
            <p className="preserve-lines">{listing.hakPakai}</p>
          </section>
        )}
        {artis.profil?.ketentuan && (
          <section>
            <h2>Ketentuan {artis.nama}</h2>
            <p className="preserve-lines">{artis.profil.ketentuan}</p>
          </section>
        )}
        <Share jenis="listing" id={listing.id} title={listing.nama} />
        {user && !mine && (
          <Report
            jenis="LISTING"
            targetId={listing.id}
            title="Laporkan listing ini"
            label="Laporkan listing"
          />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Form pemesanan: pertanyaan datang dari listing
// ---------------------------------------------------------------------
export function CreateOrder({ options }) {
  const [params] = useSearchParams();
  const id = params.get("listing") || params.get("paket");
  const state = useApi(id && "listings/" + encodeURIComponent(id), {
    token: null,
  });
  if (!id) return <Navigate replace to="/" />;
  return (
    <main className="wrap live-shell">
      <Back to={"/listing/" + id}>Kembali ke listing</Back>
      <ApiState state={state}>
        {(listing) => (
          <OrderForm
            key={listing.id}
            listing={listing}
            categories={options.data?.kategori ?? []}
          />
        )}
      </ApiState>
    </main>
  );
}

const draftKey = (id) => "komisio-brief-" + id;
function readDraft(id) {
  try {
    return JSON.parse(sessionStorage.getItem(draftKey(id))) ?? {};
  } catch {
    return {};
  }
}

function OrderForm({ listing, categories }) {
  const navigate = useNavigate();
  const errorBox = useRef(null);
  const [draft, setDraft] = useState(() => ({
    judul: "",
    catatan: "",
    kategoriId: "",
    jawaban: {},
    jumlah: {},
    ...readDraft(listing.id),
  }));
  const [images, setImages] = useState({}); // File per pertanyaan, tidak ikut draf
  const [status, setStatus] = useState({});
  const errors = status.error?.details ?? {};
  const questions = listing.pertanyaan;
  const addons = listing.artis.addOns.filter((a) => draft.jumlah[a.id] > 0);
  const total =
    Number(listing.harga) +
    addons.reduce((sum, a) => sum + Number(a.harga) * draft.jumlah[a.id], 0);
  const dp = dpOf(total, listing.persenDP);

  useEffect(() => {
    sessionStorage.setItem(draftKey(listing.id), JSON.stringify(draft));
  }, [draft]);
  useEffect(() => {
    if (status.attempt) errorBox.current?.focus();
  }, [status.attempt]);

  const change = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  // Pesan salah hilang begitu jawabannya diubah.
  const clearError = (id) =>
    setStatus(({ error, ...rest }) => {
      if (!error?.details) return { error, ...rest };
      const { [id]: _, ["ref_" + id]: __, ...details } = error.details;
      if (!Object.keys(details).length) return rest;
      return { ...rest, error: Object.assign(new Error(error.message), { details }) };
    });
  const answer = (id, value) => {
    setDraft((d) => ({ ...d, jawaban: { ...d.jawaban, [id]: value } }));
    clearError(id);
  };

  async function submit(event) {
    event.preventDefault();
    const missing = questions.filter(
      (q) =>
        q.wajib &&
        (q.tipe === "GAMBAR"
          ? !images[q.id]?.length
          : !draft.jawaban[q.id]?.trim()),
    );
    if (missing.length) {
      const error = new Error("Lengkapi brief sebelum mengirim.");
      error.details = Object.fromEntries(
        missing.map((q) => [q.id, q.teks + ": wajib diisi."]),
      );
      return setStatus({ error, attempt: Date.now() });
    }
    setStatus({ busy: true });
    const body = new FormData();
    body.set(
      "data",
      JSON.stringify({
        judul: draft.judul,
        deskripsiBrief: draft.catatan,
        paketId: listing.id,
        kategoriId: Number(draft.kategoriId) || undefined,
        jawaban: draft.jawaban,
        addOns: addons.map((a) => ({
          addOnId: a.id,
          jumlah: draft.jumlah[a.id],
        })),
      }),
    );
    for (const [id, files] of Object.entries(images))
      files.forEach((file) => body.append("ref_" + id, file));
    try {
      const { data } = await request("orders", { method: "POST", body });
      sessionStorage.removeItem(draftKey(listing.id));
      navigate("/orders/" + data.id, { replace: true });
    } catch (error) {
      setStatus({ error, attempt: Date.now() });
    }
  }

  return (
    <form className="order-form" onSubmit={submit}>
      <div className="live-stack">
        <div>
          <h1>Ceritakan idemu</h1>
          <p>{listing.artis.nama} memakai jawaban ini untuk mulai menggambar.</p>
        </div>
        <Field title="Judul pesanan">
          <input
            required
            maxLength={120}
            value={draft.judul}
            onChange={(e) => change("judul", e.target.value)}
            placeholder="Misalnya, Avatar karakter Laras"
          />
        </Field>
        {questions.map((q) => (
          <Question
            key={q.id}
            question={q}
            value={draft.jawaban[q.id] ?? ""}
            onChange={(value) => answer(q.id, value)}
            images={images[q.id] ?? []}
            setImages={(next) => {
              setImages((all) => ({ ...all, [q.id]: next }));
              clearError(q.id);
            }}
            error={errors[q.id] ?? errors["ref_" + q.id]}
          />
        ))}
        {!listing.kategoriId && (
          <Field title="Gaya gambar">
            <select
              required
              value={draft.kategoriId}
              onChange={(e) => change("kategoriId", e.target.value)}
            >
              <option value="">Pilih gaya</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field
          title={questions.length ? "Catatan tambahan" : "Brief untuk artis"}
          hint={questions.length ? "Boleh dikosongkan" : undefined}
        >
          <textarea
            required={!questions.length}
            maxLength={4000}
            value={draft.catatan}
            onChange={(e) => change("catatan", e.target.value)}
            placeholder={
              questions.length
                ? "Hal lain yang perlu diketahui artis"
                : "Ceritakan pose, warna, dan detail yang kamu inginkan."
            }
          />
        </Field>
        {listing.artis.addOns.length > 0 && (
          <fieldset className="live-stack">
            <legend>Tambahan</legend>
            {listing.artis.addOns.map((item) => (
              <div className="addon-line" key={item.id}>
                <span>
                  {item.nama}
                  <small>{rupiah(item.harga)} per unit</small>
                </span>
                <Counter
                  name={item.nama}
                  value={draft.jumlah[item.id] ?? 0}
                  onChange={(n) =>
                    change("jumlah", { ...draft.jumlah, [item.id]: n })
                  }
                />
              </div>
            ))}
          </fieldset>
        )}
      </div>

      <section className="live-panel live-stack order-summary">
        <div className="summary-listing">
          {listing.gambar[0] && <img src={berkas(listing.gambar[0])} alt="" />}
          <div>
            <strong>{listing.nama}</strong>
            <small>{listing.artis.nama}</small>
          </div>
        </div>
        <div className="pair">
          <span>Harga listing</span>
          <b>{rupiah(listing.harga)}</b>
        </div>
        {addons.map((item) => (
          <div className="pair" key={item.id}>
            <span>
              {item.nama} × {draft.jumlah[item.id]}
            </span>
            <b>{rupiah(Number(item.harga) * draft.jumlah[item.id])}</b>
          </div>
        ))}
        <div className="pair live-total">
          <strong>Total</strong>
          <b>{rupiah(total)}</b>
        </div>
        <div className="pair">
          <span>DP setelah brief diterima</span>
          <b>{rupiah(dp)}</b>
        </div>
        <div className="pair">
          <span>Pelunasan setelah final disetujui</span>
          <b>{rupiah(total - dp)}</b>
        </div>
        {listing.hakPakai && (
          <p className="hint">Hak pakai: {listing.hakPakai}</p>
        )}
        <div ref={errorBox} tabIndex={-1}>
          <Notice error={status.error} />
        </div>
        <button className="primary full" disabled={status.busy}>
          {status.busy ? "Mengirim brief…" : "Ajukan pesanan"}
        </button>
        <p className="hint">Belum ada biaya sampai artis menerima brief.</p>
        <p className="agree">
          Dengan mengajukan pesanan, kamu menyetujui{" "}
          <a href="/syarat" target="_blank" rel="noopener">
            Syarat &amp; Ketentuan
          </a>{" "}
          dan{" "}
          <a href="/pengembalian-dana" target="_blank" rel="noopener">
            Kebijakan Pengembalian Dana
          </a>
          .
        </p>
      </section>
    </form>
  );
}

function Question({ question: q, value, onChange, images, setImages, error }) {
  const id = "q-" + q.id;
  const errorId = error ? id + "-error" : undefined;
  const title = (
    <>
      {q.teks}
      {!q.wajib && <small>Boleh dilewati</small>}
    </>
  );
  const message = error && (
    <p className="field-error" id={errorId}>
      {error.replace(q.teks + ": wajib", "Wajib").replace(q.teks + ": ", "")}
    </p>
  );
  if (q.tipe === "GAMBAR")
    return (
      <div className="field" role="group" aria-labelledby={id + "-title"}>
        <span id={id + "-title"}>{title}</span>
        <ImagePicker
          id={id}
          images={images}
          max={5}
          describedBy={errorId}
          onAdd={(files) => setImages([...images, ...files])}
          onRemove={(index) => setImages(images.filter((_, i) => i !== index))}
        />
        {message}
      </div>
    );
  if (q.tipe === "PILIHAN")
    return (
      <fieldset className="field" aria-describedby={errorId}>
        <legend>{title}</legend>
        <div className="choices">
          {q.opsi.map((option) => (
            <label key={option}>
              <input
                type="radio"
                name={id}
                checked={value === option}
                onChange={() => onChange(option)}
              />
              {option}
            </label>
          ))}
        </div>
        {message}
      </fieldset>
    );
  return (
    <div className="field">
      <label htmlFor={id}>{title}</label>
      <textarea
        id={id}
        rows={3}
        maxLength={4000}
        value={value}
        aria-invalid={!!error}
        aria-describedby={errorId}
        onChange={(e) => onChange(e.target.value)}
      />
      {message}
    </div>
  );
}
