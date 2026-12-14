import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, Download, PenLine } from "lucide-react";
import {
  ApiState,
  Back,
  Badge,
  Confirm,
  Field,
  Notice,
  SecureImage,
  useApi,
} from "./ui";
import { date, label, request, rupiah } from "./api";

const stages = ["SKETSA", "LINEART", "PEWARNAAN", "FINAL"];
const instructions = {
  DIAJUKAN: [
    "Tinjau brief sebelum mengambil slot.",
    "Menunggu artis menanggapi brief.",
  ],
  MENUNGGU_DP: [
    "Periksa bukti DP sebelum mulai menggambar.",
    "Unggah bukti DP untuk memulai pesanan.",
  ],
  DIKERJAKAN: [
    "Gambar di studio atau unggah karya dari perangkat.",
    "Artis sedang mengerjakan tahap ini.",
  ],
  MENUNGGU_REVIEW: [
    "Menunggu keputusan pemesan untuk tahap ini.",
    "Periksa pratinjau, lalu setujui atau kirim masukan.",
  ],
  MENUNGGU_PELUNASAN: [
    "Periksa bukti pelunasan untuk membuka file final.",
    "Unggah bukti pelunasan untuk membuka file final.",
  ],
  SELESAI: [
    "Pelunasan sudah terverifikasi.",
    "File resolusi penuh siap diunduh.",
  ],
  DITOLAK: ["Pengajuan sudah ditolak.", "Artis menolak pengajuan ini."],
  DIBATALKAN: ["Pesanan sudah dibatalkan.", "Pesanan sudah dibatalkan."],
};
const lock = (value) => value && new Date(value).getTime() <= Date.now();
const imageTypes = ".jpg,.jpeg,.png,.webp";

export function OrderDetail({ user }) {
  const { id } = useParams();
  const state = useApi("orders/" + encodeURIComponent(id), { interval: 10000 });
  return (
    <main className="wrap live-shell">
      <Back to="/orders">Daftar pesanan</Back>
      <ApiState state={state}>
        {(order) => (
          <OrderContent
            key={order.id}
            order={order}
            artist={user.role === "ARTIS"}
            reload={state.retry}
          />
        )}
      </ApiState>
    </main>
  );
}

function OrderContent({ order, artist, reload }) {
  const [mode, setMode] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [result, setResult] = useState({});
  const [version, setVersion] = useState(null);
  const path = "orders/" + order.id;
  const pending = order.pembayaran.find((p) => p.status === "MENUNGGU");
  const status = order.status;
  const paying = status === "MENUNGGU_DP" || status === "MENUNGGU_PELUNASAN";
  const isReview = status === "MENUNGGU_REVIEW";
  const drawing = artist && status === "DIKERJAKAN";
  const latest = order.progress.at(-1);
  const preview = order.progress.find((p) => p.id === version) || latest;
  const prior = preview
    ? order.progress[order.progress.indexOf(preview) - 1]
    : null;
  const quota = Math.max(
    0,
    order.kuotaRevisiSaatPesan -
      order.progress.filter(
        (p) => p.tahap === order.tahap && p.keputusan === "REVISI",
      ).length,
  );
  const paid = order.pembayaran
    .filter((p) => p.status === "TERVERIFIKASI")
    .reduce((sum, p) => sum + Number(p.nominal), 0);
  const due =
    status === "MENUNGGU_DP"
      ? Math.round(Number(order.totalHarga) * order.persenDPSaatPesan) / 100
      : Math.max(0, Number(order.totalHarga) - paid);
  const overdue =
    ["DIKERJAKAN", "MENUNGGU_REVIEW"].includes(status) &&
    order.tahapDimulaiPada &&
    Date.now() - new Date(order.tahapDimulaiPada).getTime() >
      order.targetHariSaatPesan * 86400000;

  async function action(suffix, body, method = "POST") {
    setResult({ busy: true });
    try {
      const response = await request(path + suffix, { method, body });
      setMode("");
      setConfirmation(null);
      setResult({ message: response?.message || "Perubahan disimpan." });
      reload();
    } catch (error) {
      setResult({ error });
      if (error.status === 409) reload();
    }
  }
  function choose(title, detail, button, suffix, body, method) {
    setResult({});
    setConfirmation({ title, detail, button, suffix, body, method });
  }
  function formMode(value) {
    setResult({});
    setMode(mode === value ? "" : value);
  }
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (mode === "edit") return action("", Object.fromEntries(form), "PATCH");
    if (mode === "progress") {
      form.set("tahap", order.tahap);
      form.set("versi", latest?.id ?? 0);
    }
    if (mode === "revision") {
      if (!form.get("gambar")?.size) form.delete("gambar");
      form.set("versi", latest.id);
    }
    return action(
      { payment: "/payments", progress: "/progress", revision: "/revise" }[
        mode
      ],
      form,
    );
  }
  async function download() {
    setResult({ busy: true });
    try {
      const response = await request(path + "/final", { binary: true });
      const filename = response.headers
        .get("content-disposition")
        ?.match(/filename="?([^";]+)"?/i)?.[1]
        ?.trim();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename || "komisio-final";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setResult({ message: "File final diunduh." });
    } catch (error) {
      setResult({ error });
    }
  }

  const previewPanel = (
    <section className="live-stack live-panel wip-section">
      <h2>Progres gambar</h2>
      {preview ? (
        <>
          <div className={prior && mode === "compare" ? "wip-compare" : ""}>
            {prior && mode === "compare" && (
              <figure>
                <SecureImage
                  file={prior.gambarPreviewPath}
                  alt="Progres sebelumnya"
                />
                <figcaption>Sebelumnya</figcaption>
              </figure>
            )}
            <figure>
              <SecureImage
                file={preview.gambarPreviewPath}
                alt={"Progres " + label(preview.tahap)}
              />
              <figcaption>
                {label(preview.tahap)} · {label(preview.keputusan)}
              </figcaption>
            </figure>
          </div>
          <Field title="Pilih versi">
            <select
              value={preview.id}
              onChange={(e) => {
                setVersion(Number(e.target.value));
                setMode(mode === "compare" ? "" : mode);
              }}
            >
              {[...order.progress].reverse().map((p, i) => (
                <option value={p.id} key={p.id}>
                  {label(p.tahap)} · {order.progress.length - i}
                </option>
              ))}
            </select>
          </Field>
          {prior && (
            <button className="outline" onClick={() => formMode("compare")}>
              {mode === "compare"
                ? "Tutup perbandingan"
                : "Bandingkan versi sebelumnya"}
            </button>
          )}
          {preview.catatanArtis && <p>{preview.catatanArtis}</p>}
          {preview.catatanBuyer && (
            <p>Catatan pemesan · {preview.catatanBuyer}</p>
          )}
          {preview.gambarRevisiPath && (
            <figure>
              <SecureImage
                file={preview.gambarRevisiPath}
                alt="Masukan visual pemesan"
              />
              <figcaption>Layer masukan</figcaption>
            </figure>
          )}
        </>
      ) : (
        <p>Progres pertama akan tampil setelah artis mengirim sketsa.</p>
      )}
    </section>
  );

  return (
    <div className="live-stack">
      <div className="live-heading">
        <div>
          <small>
            Pesanan #{order.id} · {order.kategori.nama}
          </small>
          <h1>{order.judul}</h1>
          <p>
            {artist ? "Pembeli" : "Artis"} ·{" "}
            {artist ? order.buyer.nama : order.artis.nama}
          </p>
        </div>
        <div className="live-actions">
          <Badge status={status} />
          {overdue && <span className="badge amber">Terlambat</span>}
        </div>
      </div>
      <ol className="live-stages" aria-label="Tahap pengerjaan">
        {stages.map((stage, index) => {
          const current = order.tahap === stage;
          return (
            <li key={stage} aria-current={current ? "step" : undefined}>
              <span>
                {index < stages.indexOf(order.tahap) || status === "SELESAI" ? (
                  <Check size={15} aria-label="Selesai" />
                ) : (
                  index + 1
                )}
              </span>
              {label(stage)}
            </li>
          );
        })}
      </ol>
      <div className="order-workspace">
        <section className="live-stack">
          {isReview && previewPanel}
          <div className="live-panel order-action">
            <div className="live-stack">
              <h2>
                {status === "MENUNGGU_REVIEW"
                  ? "Tinjau " + label(order.tahap).toLowerCase()
                  : label(status)}
              </h2>
              <p>
                {pending && paying
                  ? artist
                    ? "Bukti pembayaran siap diperiksa."
                    : "Bukti sudah dikirim. Menunggu verifikasi artis."
                  : instructions[status]?.[artist ? 0 : 1]}
              </p>
              {paying && (
                <div className="pair">
                  <span>{status === "MENUNGGU_DP" ? "DP" : "Pelunasan"}</span>
                  <b>{rupiah(due)}</b>
                </div>
              )}
              {status === "MENUNGGU_DP" && (
                <div className="pair">
                  <span>Batas DP</span>
                  <b>{date(order.batasDP)}</b>
                </div>
              )}
              {isReview && (
                <>
                  <div className="pair">
                    <span>Batas review</span>
                    <b>{date(order.batasReview)}</b>
                  </div>
                  <div className="pair">
                    <span>Sisa revisi</span>
                    <b>
                      {quota} dari {order.kuotaRevisiSaatPesan}
                    </b>
                  </div>
                </>
              )}
              {!confirmation && <Notice error={result.error} />}
              {result.message && (
                <p className="live-success" role="status">
                  {result.message}
                </p>
              )}
              <div className="live-actions">
                {artist && status === "DIAJUKAN" && (
                  <>
                    <button
                      className="primary"
                      disabled={result.busy}
                      onClick={() =>
                        choose(
                          "Terima pesanan?",
                          "Satu slot akan terisi dan pembeli bisa mengirim bukti DP.",
                          "Terima pesanan",
                          "/accept",
                        )
                      }
                    >
                      Terima pesanan
                    </button>
                    <button
                      className="outline"
                      onClick={() =>
                        choose(
                          "Tolak pesanan?",
                          "Pengajuan ditutup dan tidak bisa diterima lagi.",
                          "Tolak pesanan",
                          "/reject",
                        )
                      }
                    >
                      Tolak
                    </button>
                  </>
                )}
                {!artist && status === "DIAJUKAN" && (
                  <>
                    <button
                      className="primary"
                      onClick={() => formMode("edit")}
                    >
                      Ubah brief
                    </button>
                    <button
                      className="outline"
                      onClick={() =>
                        choose(
                          "Batalkan pengajuan?",
                          "Riwayat pengajuan tetap terlihat.",
                          "Batalkan pengajuan",
                          "",
                          undefined,
                          "DELETE",
                        )
                      }
                    >
                      Batalkan
                    </button>
                  </>
                )}
                {artist &&
                  status === "MENUNGGU_DP" &&
                  lock(order.batasDP) &&
                  !pending && (
                    <button
                      className="outline"
                      onClick={() =>
                        choose(
                          "Batalkan karena DP lewat tenggat?",
                          "Slot komisi akan kembali tersedia.",
                          "Batalkan pesanan",
                          "/cancel",
                        )
                      }
                    >
                      Batalkan
                    </button>
                  )}
                {!artist && paying && !pending && (
                  <button
                    className="primary"
                    onClick={() => formMode("payment")}
                  >
                    Unggah bukti {status === "MENUNGGU_DP" ? "DP" : "pelunasan"}
                  </button>
                )}
                {artist && paying && pending && (
                  <>
                    <button
                      className="primary"
                      onClick={() =>
                        choose(
                          "Verifikasi pembayaran?",
                          "Pastikan bukti dan nominal " +
                            rupiah(pending.nominal) +
                            " sesuai.",
                          "Verifikasi",
                          "/payments/" + pending.id + "/verify",
                        )
                      }
                    >
                      Verifikasi bukti
                    </button>
                    <button
                      className="outline"
                      onClick={() =>
                        choose(
                          "Tolak bukti pembayaran?",
                          "Pembeli dapat mengunggah bukti baru.",
                          "Tolak bukti",
                          "/payments/" + pending.id + "/reject",
                        )
                      }
                    >
                      Tolak bukti
                    </button>
                  </>
                )}
                {drawing && (
                  <>
                    <Link className="primary" to={"/" + path + "/studio"}>
                      <PenLine size={17} />
                      Buka kanvas
                    </Link>
                    <button
                      className="outline"
                      onClick={() => formMode("progress")}
                    >
                      Unggah progres
                    </button>
                  </>
                )}
                {!artist &&
                  status === "DIKERJAKAN" &&
                  order.tahap === "SKETSA" && (
                    <button
                      className="outline"
                      onClick={() =>
                        choose(
                          "Batalkan pesanan sketsa?",
                          "DP yang sudah dibayar akan hangus.",
                          "Batalkan pesanan",
                          "/cancel",
                        )
                      }
                    >
                      Batalkan
                    </button>
                  )}
                {!artist && isReview && latest && preview?.id === latest.id && (
                  <>
                    <button
                      className="primary"
                      onClick={() =>
                        choose(
                          "Setujui tahap " +
                            label(order.tahap).toLowerCase() +
                            "?",
                          order.tahap === "FINAL"
                            ? "Pesanan akan masuk ke pelunasan."
                            : "Artis akan melanjutkan ke tahap berikutnya.",
                          "Setujui tahap",
                          "/approve",
                          { versi: latest.id },
                        )
                      }
                    >
                      Setujui
                    </button>
                    {quota > 0 && (
                      <>
                        <Link className="outline" to={"/" + path + "/studio"}>
                          <PenLine size={17} />
                          Beri masukan di kanvas
                        </Link>
                        <button
                          className="text"
                          onClick={() => formMode("revision")}
                        >
                          Kirim catatan revisi
                        </button>
                      </>
                    )}
                  </>
                )}
                {isReview && preview?.id !== latest?.id && (
                  <button className="outline" onClick={() => setVersion(null)}>
                    Buka progres terbaru
                  </button>
                )}
                {artist &&
                  isReview &&
                  lock(order.batasReview) &&
                  latest &&
                  preview?.id === latest.id && (
                    <button
                      className="primary"
                      onClick={() =>
                        choose(
                          "Setujui setelah tenggat?",
                          "Batas waktu review sudah lewat.",
                          "Setujui otomatis",
                          "/auto-approve",
                          { versi: latest.id },
                        )
                      }
                    >
                      Setujui otomatis
                    </button>
                  )}
                {!artist && status === "SELESAI" && (
                  <button
                    className="primary"
                    disabled={result.busy}
                    onClick={download}
                  >
                    <Download size={18} />
                    Unduh file final
                  </button>
                )}
              </div>
            </div>
            {mode && mode !== "compare" && (
              <form
                className="live-stack action-form"
                onSubmit={submit}
                key={mode}
              >
                {mode === "edit" && (
                  <>
                    <Field title="Judul">
                      <input
                        name="judul"
                        defaultValue={order.judul}
                        required
                        maxLength={120}
                      />
                    </Field>
                    <Field title="Brief">
                      <textarea
                        name="deskripsiBrief"
                        defaultValue={order.deskripsiBrief}
                        required
                        maxLength={4000}
                      />
                    </Field>
                  </>
                )}
                {mode === "payment" && (
                  <>
                    <p>
                      Unggah bukti transfer yang sudah dilakukan sesuai
                      kesepakatan dengan artis.
                    </p>
                    <Field title="Nomor referensi">
                      <input required name="nomorReferensi" maxLength={120} />
                    </Field>
                    <Field title="Bukti transfer">
                      <input
                        name="bukti"
                        type="file"
                        accept={imageTypes}
                        required
                      />
                    </Field>
                  </>
                )}
                {mode === "progress" && (
                  <>
                    <Field title="Gambar pratinjau">
                      <input
                        type="file"
                        accept={imageTypes}
                        name="gambar"
                        required
                      />
                    </Field>
                    {order.tahap === "FINAL" && (
                      <Field title="File final resolusi penuh">
                        <input
                          name="fileFinal"
                          type="file"
                          required
                          accept={imageTypes + ",.pdf,.zip,.psd"}
                        />
                      </Field>
                    )}
                    <Field title="Catatan untuk pemesan">
                      <textarea name="catatanArtis" maxLength={1500} />
                    </Field>
                  </>
                )}
                {mode === "revision" && (
                  <>
                    <Field title="Catatan revisi">
                      <textarea name="catatanBuyer" required maxLength={1500} />
                    </Field>
                    <Field title="Gambar masukan (opsional)">
                      <input name="gambar" type="file" accept={imageTypes} />
                    </Field>
                  </>
                )}
                <div className="live-actions">
                  <button className="primary" disabled={result.busy}>
                    {result.busy
                      ? "Mengirim…"
                      : mode === "edit"
                        ? "Simpan brief"
                        : "Kirim"}
                  </button>
                  <button
                    type="button"
                    className="outline"
                    disabled={result.busy}
                    onClick={() => formMode(mode)}
                  >
                    Batal
                  </button>
                </div>
              </form>
            )}
          </div>
          {!isReview && previewPanel}
        </section>
        <aside className="live-stack order-side">
          <section className="live-panel live-stack">
            <h2>Brief & biaya</h2>
            <p className="preserve-lines">{order.deskripsiBrief}</p>
            <div className="pair">
              <span>{order.paket.nama}</span>
              <b>{rupiah(order.hargaSaatPesan)}</b>
            </div>
            {order.addOns.map((a) => (
              <div className="pair" key={a.addOnId}>
                <span>
                  {a.addOn.nama} × {a.jumlah}
                </span>
                <b>{rupiah(Number(a.hargaSaatPesan) * a.jumlah)}</b>
              </div>
            ))}
            <div className="pair live-total">
              <strong>Total</strong>
              <b>{rupiah(order.totalHarga)}</b>
            </div>
            {paid > 0 && (
              <div className="pair">
                <span>Terverifikasi</span>
                <b>{rupiah(paid)}</b>
              </div>
            )}
            {order.antrean && (
              <>
                <div className="pair">
                  <span>Posisi antrean</span>
                  <b>{order.antrean.posisi}</b>
                </div>
                <div className="pair">
                  <span>Estimasi selesai</span>
                  <b>{date(order.antrean.estimasiSelesai)}</b>
                </div>
              </>
            )}
          </section>
          <section className="live-panel live-stack">
            <h2>Pembayaran</h2>
            {!order.pembayaran.length && <p>Belum ada bukti pembayaran.</p>}
            {[...order.pembayaran].reverse().map((payment) => (
              <details
                key={payment.id}
                open={pending?.id === payment.id || undefined}
              >
                <summary>
                  {payment.jenis === "DP" ? "DP" : "Pelunasan"} ·{" "}
                  {rupiah(payment.nominal)}
                </summary>
                <div className="live-stack payment-proof">
                  <Badge status={payment.status} />
                  <small>Referensi {payment.nomorReferensi}</small>
                  <SecureImage
                    file={payment.buktiPath}
                    alt={"Bukti " + payment.jenis}
                  />
                </div>
              </details>
            ))}
          </section>
          <section className="live-panel">
            <h2>Riwayat aktivitas</h2>
            <ol className="activity">
              {[...order.logs].reverse().map((item) => (
                <li key={item.id}>
                  <strong>{label(item.aksi)}</strong>
                  <small>
                    {item.user.nama} · {date(item.waktu)}
                  </small>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
      {confirmation && (
        <Confirm
          title={confirmation.title}
          confirmLabel={confirmation.button}
          onClose={() => {
            setConfirmation(null);
            setResult({});
          }}
          busy={result.busy}
          error={result.error}
          onConfirm={() =>
            action(confirmation.suffix, confirmation.body, confirmation.method)
          }
        >
          <p>{confirmation.detail}</p>
        </Confirm>
      )}
    </div>
  );
}
