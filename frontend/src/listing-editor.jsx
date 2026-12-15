import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Check, Circle, Plus, Trash2 } from "lucide-react";
import {
  ApiState,
  Back,
  Field,
  ImagePicker,
  Notice,
  uploadPublic,
  useApi,
} from "./ui";
import { request, rupiah } from "./api";
import { dpOf, ListingCard } from "./listing";

const MAX_QUESTIONS = 10;
const newId = () => Math.random().toString(36).slice(2, 10);
const ask = (teks, tipe = "TEKS", wajib = false, opsi = []) => ({
  teks,
  tipe,
  wajib,
  opsi,
});
const suggestions = [
  ask("Project-mu tentang apa?", "TEKS", true),
  ask("Unggah gambar referensi", "GAMBAR"),
  ask("Gambarnya dipakai untuk apa?", "PILIHAN", true, [
    "Koleksi pribadi",
    "Foto profil",
    "Kado",
    "Cetak atau dijual",
  ]),
  ask("Pose dan ekspresi seperti apa yang kamu mau?"),
  ask("Palet warna atau suasana yang kamu suka?"),
  ask("Ada yang harus dihindari?"),
  ask("Ada tanggal yang harus dikejar?"),
];
const blank = () => ({
  nama: "",
  harga: "",
  kategoriId: "",
  deskripsi: "",
  termasuk: "",
  hakPakai: "Pemakaian pribadi. Untuk dijual atau iklan, hubungi artis dulu.",
  gambar: [],
  kuotaRevisiPerTahap: 2,
  targetHariPerTahap: 3,
  persenDP: 50,
  pertanyaan: suggestions.slice(0, 3).map((q) => ({ ...q, id: newId() })),
  terbit: false,
});
const cleanOptions = (q) =>
  q.tipe === "PILIHAN"
    ? [...new Set(q.opsi.map((o) => o.trim()).filter(Boolean))]
    : [];

export function ListingEditor({ user, options }) {
  const { id } = useParams();
  const isNew = id === "baru";
  const state = useApi(
    isNew ? null : "listings/saya/" + encodeURIComponent(id),
  );
  const artist = options.data?.artis.find((a) => a.id === user.id) ?? user;
  return (
    <main className="wrap live-shell">
      <Back to="/katalog">Listing saya</Back>
      {isNew ? (
        <Editor initial={blank} artist={artist} options={options} />
      ) : (
        <ApiState state={state}>
          {(data) => (
            <Editor
              key={data.id}
              initial={{
                ...data,
                harga: Number(data.harga),
                kategoriId: data.kategoriId ?? "",
              }}
              artist={artist}
              options={options}
            />
          )}
        </ApiState>
      )}
    </main>
  );
}

function Editor({ initial, artist, options }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(form);
  // Setelah simpan pertama URL berganti ke nomor listing; pesannya ikut lewat state rute.
  const [status, setStatus] = useState({ message: location.state?.message });
  const dirty = form !== saved;
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key) => ({
    name: key,
    value: form[key],
    onChange: (e) => set(key, e.target.value),
  });
  const number = (key) => ({
    name: key,
    type: "number",
    inputMode: "numeric",
    required: true,
    value: form[key],
    onChange: (e) =>
      set(key, e.target.value === "" ? "" : Number(e.target.value)),
  });

  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const checks = [
    ["Contoh karya", form.gambar.length > 0],
    ["Nama dan harga", !!form.nama.trim() && form.harga > 0],
    ["Gaya gambar", !!form.kategoriId],
    ["Deskripsi", !!form.deskripsi.trim()],
    [
      "Pertanyaan untuk pembeli",
      form.pertanyaan.length > 0 &&
        form.pertanyaan.every(
          (q) =>
            q.teks.trim() &&
            (q.tipe !== "PILIHAN" || cleanOptions(q).length > 1),
        ),
    ],
  ];
  const ready = checks.every(([, done]) => done);

  async function upload(files) {
    setStatus({ uploading: true });
    try {
      const paths = await uploadPublic(files);
      setForm((f) => ({ ...f, gambar: [...f.gambar, ...paths] }));
      setStatus({});
    } catch (error) {
      setStatus({ error });
    }
  }
  async function save(terbit) {
    setStatus({ busy: true });
    const body = {
      nama: form.nama,
      harga: Number(form.harga),
      kategoriId: Number(form.kategoriId) || null,
      deskripsi: form.deskripsi,
      termasuk: form.termasuk,
      hakPakai: form.hakPakai,
      gambar: form.gambar,
      kuotaRevisiPerTahap: form.kuotaRevisiPerTahap,
      targetHariPerTahap: form.targetHariPerTahap,
      persenDP: form.persenDP,
      pertanyaan: form.pertanyaan.map((q) => ({ ...q, opsi: cleanOptions(q) })),
      terbit,
    };
    const message = terbit
      ? "Listing tampil di Jelajah."
      : "Draf disimpan. Hanya kamu yang bisa melihatnya.";
    try {
      const { data } = await request(
        "packages" + (form.id ? "/" + form.id : ""),
        { method: form.id ? "PATCH" : "POST", body },
      );
      options.retry();
      if (!form.id)
        return navigate("/katalog/listing/" + data.id, {
          replace: true,
          state: { message },
        });
      const next = { ...form, terbit };
      setForm(next);
      setSaved(next);
      setStatus({ message });
    } catch (error) {
      setStatus({ error });
    }
  }

  return (
    <form
      className="order-form editor"
      // Enter di kolom isian tidak boleh menerbitkan draf secara tidak sengaja.
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target.tagName === "INPUT")
          event.preventDefault();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        save(event.nativeEvent.submitter?.value === "terbit");
      }}
    >
      <div className="live-stack">
        <div className="live-heading">
          <h1>{form.id ? "Ubah listing" : "Buat listing"}</h1>
          {form.id && (
            <span className={"badge " + (form.terbit ? "green" : "grey")}>
              {form.terbit ? "Terbit" : "Draf"}
            </span>
          )}
        </div>

        <section className="form-section">
          <h2>Contoh karya</h2>
          <p>
            Gambar pertama menjadi sampul. Pilih karya dengan gaya yang sama.
          </p>
          <ImagePicker
            images={form.gambar}
            max={8}
            busy={status.uploading}
            onAdd={upload}
            onRemove={(index) =>
              set(
                "gambar",
                form.gambar.filter((_, i) => i !== index),
              )
            }
          />
        </section>

        <section className="form-section">
          <h2>Penawaran</h2>
          <Field title="Nama listing">
            <input
              {...text("nama")}
              required
              maxLength={100}
              placeholder="Misalnya, Halfbody karakter anime"
            />
          </Field>
          <div className="field-pair">
            <Field title="Harga (Rp)">
              <input {...number("harga")} min={1} max={999999999} step={1} />
            </Field>
            <Field title="Gaya gambar">
              <select {...text("kategoriId")}>
                <option value="">Pilih gaya</option>
                {options.data?.kategori.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nama}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field title="Deskripsi">
            <textarea
              {...text("deskripsi")}
              maxLength={2000}
              placeholder="Apa yang kamu gambar, dan cocok untuk siapa?"
            />
          </Field>
          <Field title="Yang didapat pembeli" hint="Satu hal per baris">
            <textarea
              {...text("termasuk")}
              maxLength={1000}
              placeholder={"1 karakter sampai pinggang\nPNG 4000 × 4000 piksel"}
            />
          </Field>
        </section>

        <section className="form-section">
          <h2>Waktu dan aturan</h2>
          <p>
            Setiap pesanan melewati empat tahap: sketsa, lineart, pewarnaan, dan
            final.
          </p>
          <div className="field-trio">
            <Field title="Hari per tahap">
              <input {...number("targetHariPerTahap")} min={1} max={365} />
            </Field>
            <Field title="Revisi per tahap">
              <input {...number("kuotaRevisiPerTahap")} min={0} max={30} />
            </Field>
            <Field title="DP (%)">
              <input {...number("persenDP")} min={1} max={99} />
            </Field>
          </div>
          {form.harga > 0 && form.persenDP > 0 && (
            <p>
              Pembeli membayar {rupiah(dpOf(form.harga, form.persenDP))} di awal
              dan {rupiah(form.harga - dpOf(form.harga, form.persenDP))} setelah
              final disetujui.
            </p>
          )}
          <Field title="Hak pakai" hint="Boleh dipakai untuk apa gambarnya?">
            <input {...text("hakPakai")} maxLength={300} />
          </Field>
        </section>

        <Questions
          list={form.pertanyaan}
          onChange={(next) => set("pertanyaan", next)}
        />
      </div>

      <aside className="live-stack order-summary editor-side">
        <div>
          <h2>Pratinjau</h2>
          <p className="hint">Kartu ini yang dilihat pembeli di Jelajah.</p>
        </div>
        <ListingCard preview listing={{ ...form, artis: artist }} />
        <ul className="checks">
          {checks.map(([name, done]) => (
            <li key={name} className={done ? "done" : ""}>
              {done ? (
                <Check size={17} aria-label="Sudah" />
              ) : (
                <Circle size={17} aria-label="Belum" />
              )}
              {name}
            </li>
          ))}
        </ul>
        <Notice error={status.error} />
        {status.message && !dirty && (
          <p className="live-success" role="status">
            {status.message}{" "}
            {form.terbit && (
              <Link className="inline-link" to={"/listing/" + form.id}>
                Lihat listing
              </Link>
            )}
          </p>
        )}
        <div className="live-stack tight">
          <button
            className="primary full"
            value="terbit"
            disabled={!ready || status.busy || (form.terbit && !dirty)}
          >
            {status.busy
              ? "Menyimpan…"
              : form.terbit
                ? "Simpan perubahan"
                : "Terbitkan listing"}
          </button>
          <button className="outline full" value="draf" disabled={status.busy}>
            {form.terbit ? "Tutup sementara" : "Simpan draf"}
          </button>
        </div>
        {!ready && (
          <p className="hint">Lengkapi daftar di atas untuk menerbitkan.</p>
        )}
      </aside>
    </form>
  );
}

function Questions({ list, onChange }) {
  const change = (index, patch) =>
    onChange(list.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  const add = (q) => onChange([...list, { ...q, id: newId() }]);
  function move(index, step) {
    const next = [...list];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange(next);
  }
  const full = list.length >= MAX_QUESTIONS;
  const unused = suggestions.filter(
    (s) => !list.some((q) => q.teks === s.teks),
  );
  return (
    <section className="form-section">
      <h2>Pertanyaan untuk pembeli</h2>
      <p>
        Pembeli menjawab ini saat memesan, jadi kamu tidak perlu bertanya ulang.
      </p>
      <ol className="questions">
        {list.map((q, index) => {
          const name = "pertanyaan " + (index + 1);
          return (
            <li key={q.id}>
              <div className="question-row">
                <Field title={"Pertanyaan " + (index + 1)}>
                  <input
                    required
                    maxLength={200}
                    value={q.teks}
                    onChange={(e) => change(index, { teks: e.target.value })}
                    placeholder="Tulis pertanyaanmu"
                  />
                </Field>
                <Field title="Jenis jawaban">
                  <select
                    value={q.tipe}
                    onChange={(e) => change(index, { tipe: e.target.value })}
                  >
                    <option value="TEKS">Teks</option>
                    <option value="PILIHAN">Pilihan</option>
                    <option value="GAMBAR">Unggah gambar</option>
                  </select>
                </Field>
              </div>
              {q.tipe === "PILIHAN" && (
                <Field title="Pilihan jawaban" hint="Satu pilihan per baris">
                  <textarea
                    rows={3}
                    value={q.opsi.join("\n")}
                    onChange={(e) =>
                      change(index, { opsi: e.target.value.split("\n") })
                    }
                  />
                </Field>
              )}
              <div className="question-tools">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={q.wajib}
                    onChange={(e) => change(index, { wajib: e.target.checked })}
                  />
                  Wajib dijawab
                </label>
                <button
                  type="button"
                  className="icon"
                  aria-label={"Naikkan " + name}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={17} />
                </button>
                <button
                  type="button"
                  className="icon"
                  aria-label={"Turunkan " + name}
                  disabled={index === list.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={17} />
                </button>
                <button
                  type="button"
                  className="icon"
                  aria-label={"Hapus " + name}
                  onClick={() => onChange(list.filter((_, i) => i !== index))}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      {full ? (
        <p className="hint">
          Sudah {MAX_QUESTIONS} pertanyaan, batas maksimal.
        </p>
      ) : (
        <div className="suggestions">
          <button
            type="button"
            className="outline"
            onClick={() => add(ask("", "TEKS", true))}
          >
            <Plus size={17} />
            Pertanyaan baru
          </button>
          {unused.map((q) => (
            <button
              type="button"
              className="pill"
              key={q.teks}
              onClick={() => add(q)}
            >
              <Plus size={15} />
              {q.teks}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
