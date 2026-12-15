import { useEffect, useState } from "react";
import { Building2, Landmark, QrCode, Trash2 } from "lucide-react";
import {
  ApiState,
  Confirm,
  CopyButton,
  Field,
  ImagePicker,
  Notice,
  SecureImage,
  useApi,
} from "./ui";
import { date, request, rupiah } from "./api";

const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n) => String(n).padStart(2, "0");
  const hours = Math.floor(s / 3600);
  return (
    (hours ? hours + ":" : "") +
    two(Math.floor(s / 60) % 60) +
    ":" +
    two(s % 60)
  );
};

/** Panel pembayaran untuk pembeli: pilih metode, atau selesaikan tagihan yang sedang aktif. */
export function PaymentPanel({ order, pending, reload }) {
  if (pending?.cara === "MANUAL") return null;
  return pending ? (
    <Bill key={pending.id} order={order} bill={pending} reload={reload} />
  ) : (
    <Choose order={order} reload={reload} />
  );
}

function Choose({ order, reload }) {
  const path = "orders/" + order.id;
  const state = useApi(path + "/cara-bayar", { version: order.status });
  const [method, setMethod] = useState("");
  const [bank, setBank] = useState("bca");
  const [proof, setProof] = useState([]);
  const [status, setStatus] = useState({});

  async function send(suffix, body) {
    setStatus({ busy: true });
    try {
      await request(path + suffix, { method: "POST", body });
      reload();
    } catch (error) {
      setStatus({ error });
      if (error.status === 409) reload();
    }
  }
  function submit(event, chosen) {
    event.preventDefault();
    if (chosen !== "MANUAL")
      return send("/tagihan", {
        cara: chosen,
        bank: chosen === "VA" ? bank : undefined,
      });
    if (!proof.length)
      return setStatus({ error: new Error("Unggah bukti transfer dulu.") });
    const form = new FormData();
    form.set(
      "nomorReferensi",
      new FormData(event.currentTarget).get("nomorReferensi"),
    );
    form.set("bukti", proof[0]);
    send("/payments", form);
  }

  return (
    <ApiState state={state}>
      {(data) => {
        const methods = [
          data.gateway && {
            value: "QRIS",
            icon: QrCode,
            title: "QRIS",
            text: "Pindai dengan e-wallet atau m-banking. Terverifikasi otomatis.",
          },
          data.gateway && {
            value: "VA",
            icon: Building2,
            title: "Virtual account",
            text: "Transfer lewat BCA, BNI, atau BRI. Terverifikasi otomatis.",
          },
          {
            value: "MANUAL",
            icon: Landmark,
            title: "Transfer ke artis",
            text: "Kirim langsung, lalu unggah bukti untuk diperiksa artis.",
          },
        ].filter(Boolean);
        const chosen = method || methods[0].value;
        return (
          <form
            className="live-stack pay"
            onSubmit={(event) => submit(event, chosen)}
          >
            <fieldset>
              <legend>Cara membayar</legend>
              <div className="pay-methods">
                {methods.map(({ value, icon: Icon, title, text }) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name="cara"
                      value={value}
                      checked={chosen === value}
                      onChange={() => {
                        setMethod(value);
                        setStatus({});
                      }}
                    />
                    <Icon size={22} aria-hidden="true" />
                    <span>
                      <strong>{title}</strong>
                      <small>{text}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {chosen === "VA" && (
              <fieldset>
                <legend>Bank</legend>
                <div className="choices">
                  {data.bank.map((name) => (
                    <label key={name}>
                      <input
                        type="radio"
                        name="bank"
                        checked={bank === name}
                        onChange={() => setBank(name)}
                      />
                      {name.toUpperCase()}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {chosen === "MANUAL" && (
              <>
                <Destinations list={data.metode} nominal={data.nominal} />
                <Field
                  title="Nomor referensi"
                  hint="Ada di struk atau riwayat transaksi"
                >
                  <input required name="nomorReferensi" maxLength={120} />
                </Field>
                <div
                  className="field"
                  role="group"
                  aria-labelledby="proof-title"
                >
                  <span id="proof-title">Bukti transfer</span>
                  <ImagePicker
                    images={proof}
                    max={1}
                    onAdd={setProof}
                    onRemove={() => setProof([])}
                    text="Pilih foto atau tangkapan layar"
                  />
                </div>
              </>
            )}
            <Notice error={status.error} />
            <button className="primary" disabled={status.busy}>
              {status.busy
                ? "Memproses…"
                : chosen === "MANUAL"
                  ? "Kirim bukti"
                  : "Bayar " + rupiah(data.nominal)}
            </button>
          </form>
        );
      }}
    </ApiState>
  );
}

function Destinations({ list, nominal }) {
  if (!list.length)
    return (
      <p className="media-missing">
        Artis belum menambahkan rekening atau QRIS.
      </p>
    );
  return (
    <ul className="destinations">
      {list.map((m) => (
        <li key={m.id}>
          <strong>{m.penyedia}</strong>
          <span>a.n. {m.atasNama}</span>
          {m.nomor && (
            <span className="pay-number">
              <b>{m.nomor}</b>
              <CopyButton text={m.nomor}>Salin nomor</CopyButton>
            </span>
          )}
          {m.qrisPath && (
            <>
              <SecureImage
                file={m.qrisPath}
                alt={"QRIS " + m.atasNama}
                download="qris-komisio.png"
              />
              <small>
                Masukkan nominal {rupiah(nominal)}, lalu pastikan nama penerima
                sama.
              </small>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function Bill({ order, bill, reload }) {
  const path = `orders/${order.id}/payments/${bill.id}/`;
  const { tagihan } = bill;
  const [status, setStatus] = useState({});
  const [now, setNow] = useState(Date.now);
  const left = new Date(bill.kedaluwarsaPada).getTime() - now;

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    // Halaman pesanan mengecek status ke server, yang lalu menanyakannya ke Midtrans.
    const poll = setInterval(() => !document.hidden && reload(), 4000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, []);

  async function act(name) {
    setStatus({ busy: name });
    try {
      const { message } = await request(path + name, { method: "POST" });
      setStatus({ message });
      reload();
    } catch (error) {
      setStatus({ error });
      if (error.status === 409) reload();
    }
  }
  return (
    <div className="live-stack pay bill">
      {tagihan.mode === "simulasi" && (
        <p className="sim-note">
          <strong>Mode latihan.</strong> Tagihan ini tidak bisa dibayar dengan
          uang sungguhan.
        </p>
      )}
      {tagihan.qrUrl && (
        <>
          <img
            className="bill-qr"
            src={tagihan.qrUrl}
            alt={"Kode QRIS untuk " + rupiah(bill.nominal)}
          />
          <p>
            Pindai dari aplikasi e-wallet atau m-banking. Di ponsel yang sama,
            simpan gambar lalu unggah lewat menu pindai.
          </p>
        </>
      )}
      {tagihan.nomorVa && (
        <div className="live-stack tight">
          <span>Nomor virtual account {tagihan.bank.toUpperCase()}</span>
          <span className="pay-number">
            <b>{tagihan.nomorVa}</b>
            <CopyButton text={tagihan.nomorVa}>Salin nomor</CopyButton>
          </span>
          <p>Bayar sesuai nominal dari m-banking atau ATM.</p>
        </div>
      )}
      <div className="pair">
        <span>Nominal</span>
        <span className="pay-number">
          <b>{rupiah(bill.nominal)}</b>
          <CopyButton text={String(Number(bill.nominal))}>
            Salin nominal
          </CopyButton>
        </span>
      </div>
      <div className="pair">
        <span>Berlaku sampai</span>
        <b>
          {left > 0
            ? `${date(bill.kedaluwarsaPada)} (${clock(left)})`
            : "Tagihan kedaluwarsa"}
        </b>
      </div>
      <Notice error={status.error} />
      <p className="hint" role="status">
        {status.message ??
          "Menunggu pembayaran. Halaman ini diperbarui otomatis."}
      </p>
      <div className="live-actions">
        {tagihan.mode === "simulasi" && left > 0 && (
          <button
            className="primary"
            disabled={!!status.busy}
            onClick={() => act("simulasi")}
          >
            Simulasikan pembayaran berhasil
          </button>
        )}
        {tagihan.mode !== "simulasi" && (
          <button
            className="primary"
            disabled={!!status.busy}
            onClick={() => act("cek")}
          >
            {status.busy === "cek" ? "Mengecek…" : "Cek status pembayaran"}
          </button>
        )}
        <button
          className="outline"
          disabled={!!status.busy}
          onClick={() => act("tutup")}
        >
          Ganti metode
        </button>
      </div>
    </div>
  );
}

const kinds = [
  ["QRIS", "QRIS"],
  ["BANK", "Rekening bank"],
  ["EWALLET", "E-wallet"],
];

/** Tujuan transfer langsung milik artis. */
export function PaymentMethods() {
  const [version, refresh] = useState(0);
  const state = useApi("metode-bayar", { version });
  const [kind, setKind] = useState("QRIS");
  const [image, setImage] = useState([]);
  const [remove, setRemove] = useState(null);
  const [status, setStatus] = useState({});

  async function add(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    form.set("jenis", kind);
    if (kind === "QRIS" && image[0]) form.set("qris", image[0]);
    setStatus({ busy: true });
    try {
      await request("metode-bayar", { method: "POST", body: form });
      element.reset();
      setImage([]);
      setStatus({ message: "Tujuan transfer ditambahkan." });
      refresh((n) => n + 1);
    } catch (error) {
      setStatus({ error });
    }
  }
  async function confirmRemove() {
    setStatus({ busy: true });
    try {
      await request("metode-bayar/" + remove.id, { method: "DELETE" });
      setRemove(null);
      setStatus({ message: "Tujuan transfer dihapus." });
      refresh((n) => n + 1);
    } catch (error) {
      setStatus({ error });
    }
  }
  return (
    <div className="live-split">
      <section className="live-stack">
        <div>
          <h2>Tujuan transfer</h2>
          <p>
            Hanya terlihat oleh pembeli yang pesanannya sudah kamu terima dan
            sedang menunggu pembayaran.
          </p>
        </div>
        <ApiState state={state}>
          {(list) =>
            list.length ? (
              <ul className="destinations">
                {list.map((m) => (
                  <li key={m.id}>
                    <strong>{m.penyedia}</strong>
                    <span>a.n. {m.atasNama}</span>
                    {m.nomor && <b>{m.nomor}</b>}
                    {m.qrisPath && (
                      <SecureImage
                        file={m.qrisPath}
                        alt={"QRIS " + m.atasNama}
                      />
                    )}
                    <button
                      className="text danger"
                      aria-label={"Hapus " + m.penyedia + " " + m.atasNama}
                      onClick={() => {
                        setStatus({});
                        setRemove(m);
                      }}
                    >
                      <Trash2 size={16} />
                      Hapus
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="media-missing">
                Belum ada. Tambahkan QRIS atau rekening supaya pembeli tahu ke
                mana harus transfer.
              </p>
            )
          }
        </ApiState>
      </section>
      <form className="live-panel live-stack" onSubmit={add}>
        <h2>Tambah tujuan transfer</h2>
        <fieldset className="field">
          <legend>Jenis</legend>
          <div className="choices">
            {kinds.map(([value, title]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="pilihan"
                  checked={kind === value}
                  onChange={() => setKind(value)}
                />
                {title}
              </label>
            ))}
          </div>
        </fieldset>
        {kind === "QRIS" ? (
          <div className="field" role="group" aria-labelledby="qris-title">
            <span id="qris-title">Gambar QRIS</span>
            <ImagePicker
              images={image}
              max={1}
              onAdd={setImage}
              onRemove={() => setImage([])}
              text="Pilih gambar QRIS dari aplikasi merchant"
            />
          </div>
        ) : (
          <>
            <Field title={kind === "BANK" ? "Nama bank" : "Nama e-wallet"}>
              <input required name="penyedia" maxLength={80} />
            </Field>
            <Field title={kind === "BANK" ? "Nomor rekening" : "Nomor akun"}>
              <input required name="nomor" inputMode="numeric" maxLength={30} />
            </Field>
          </>
        )}
        <Field title="Atas nama" hint="Sama seperti yang tampil saat transfer">
          <input required name="atasNama" maxLength={80} />
        </Field>
        {!remove && <Notice error={status.error} />}
        {status.message && (
          <p className="live-success" role="status">
            {status.message}
          </p>
        )}
        <button className="primary" disabled={status.busy}>
          {status.busy ? "Menyimpan…" : "Tambah"}
        </button>
      </form>
      {remove && (
        <Confirm
          title={"Hapus " + remove.penyedia + "?"}
          confirmLabel="Hapus"
          busy={status.busy}
          error={status.error}
          onClose={() => {
            setRemove(null);
            setStatus({});
          }}
          onConfirm={confirmRemove}
        >
          <p>Pembeli tidak akan melihat tujuan transfer ini lagi.</p>
        </Confirm>
      )}
    </div>
  );
}
