import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  ImagePlus,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { berkas, label, MAKS_MB, request } from "./api";

/** keep: tampilkan hasil sebelumnya selagi filter baru dimuat, supaya halaman tidak berkedip. */
export function useApi(
  path,
  { interval = 0, version = 0, token, keep = false } = {},
) {
  const [state, setState] = useState({ path: null });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let active = false;
    async function load() {
      if (active || controller.signal.aborted) return;
      active = true;
      try {
        const next = await request(path, { signal: controller.signal, token });
        if (!controller.signal.aborted)
          setState({ path, data: next.data, meta: next.meta });
      } catch (error) {
        if (!controller.signal.aborted)
          setState((previous) => ({
            ...(previous.path === path ? previous : {}),
            path,
            error,
          }));
      } finally {
        active = false;
      }
    }
    load();
    const timer =
      interval &&
      setInterval(() => {
        if (!document.hidden) load();
      }, interval);
    window.addEventListener("focus", load);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [path, interval, retry, version, token]);
  return {
    ...(state.path === path
      ? state
      : keep && state.data
        ? { data: state.data, meta: state.meta, stale: true }
        : { loading: true }),
    retry: () => setRetry((n) => n + 1),
  };
}

/** Judul tab dan keterangan untuk mesin pencari. Kembali ke bawaan saat halaman ditutup. */
export function useTitle(title, description) {
  useEffect(() => {
    if (!title) return;
    const meta = document.querySelector('meta[name="description"]');
    const before = [document.title, meta?.content];
    document.title = title + " | Komisio";
    if (description && meta) meta.content = description.slice(0, 160);
    return () => {
      document.title = before[0];
      if (meta) meta.content = before[1];
    };
  }, [title, description]);
}

export function ApiState({ state, children }) {
  return (
    <>
      {state.error && (
        <Notice error={state.error}>
          <button className="outline" onClick={state.retry}>
            Coba lagi
          </button>
        </Notice>
      )}
      {state.loading && (
        <div className="loading-outline" role="status">
          <span>Memuat data…</span>
        </div>
      )}
      {state.data != null && children(state.data)}
    </>
  );
}

export function Notice({ error, children }) {
  if (!error) return children || null;
  return (
    <div className="notice" role="alert">
      <AlertCircle size={18} />
      <div>
        <strong>{error.message}</strong>
        {error.details &&
          Object.entries(error.details)
            .filter(([, value]) => typeof value === "string")
            .map(([key, value]) => <div key={key}>{value}</div>)}
        {children}
      </div>
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="live-empty">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Field({ title, hint, children }) {
  return (
    <label className="field">
      <span>
        {title}
        {hint && <small>{hint}</small>}
      </span>
      {children}
    </label>
  );
}

export function Avatar({ artist, size = 28 }) {
  const file = artist.profil?.avatar;
  return (
    <span
      className="avatar-face"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden="true"
    >
      {file ? <img src={berkas(file)} alt="" /> : artist.nama[0]}
    </span>
  );
}

/** Status slot dengan kata-kata, bukan angka saja. */
export function Slot({ artist }) {
  const sisa = Math.max(0, artist.slotMaks - artist.slotTerpakai);
  return (
    <span className={"slot " + (sisa ? "ready" : "queue")}>
      {sisa ? sisa + " slot tersedia" : "Slot penuh, bisa antre"}
    </span>
  );
}

export function Counter({ name, value, onChange, max = 20 }) {
  const set = (next) => onChange(Math.min(max, Math.max(0, next || 0)));
  return (
    <span className="counter">
      <button
        type="button"
        aria-label={"Kurangi " + name}
        disabled={value <= 0}
        onClick={() => set(value - 1)}
      >
        <Minus size={16} />
      </button>
      <input
        aria-label={"Jumlah " + name}
        type="number"
        min={0}
        max={max}
        value={value}
        onChange={(event) => set(Math.trunc(event.target.valueAsNumber))}
      />
      <button
        type="button"
        aria-label={"Tambah " + name}
        disabled={value >= max}
        onClick={() => set(value + 1)}
      >
        <Plus size={16} />
      </button>
    </span>
  );
}

export function CopyButton({ text, children = "Salin" }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Salin teks ini:", text);
    }
  }
  return (
    <button type="button" className="text" onClick={copy}>
      {copied ? <Check size={16} /> : <Copy size={16} />}
      <span role="status">{copied ? "Tersalin" : children}</span>
    </button>
  );
}

function Thumb({ source, alt, onRemove }) {
  const [url, setUrl] = useState(
    typeof source === "string" ? berkas(source) : undefined,
  );
  useEffect(() => {
    const next =
      typeof source === "string" ? berkas(source) : URL.createObjectURL(source);
    setUrl(next);
    return () => {
      if (next.startsWith("blob:")) URL.revokeObjectURL(next);
    };
  }, [source]);
  return (
    <li>
      {url && <img src={url} alt={alt} />}
      <button type="button" aria-label={"Hapus " + alt} onClick={onRemove}>
        <X size={16} />
      </button>
    </li>
  );
}

/**
 * Pemilih gambar dengan pratinjau. `images` berisi File (dikirim bersama form)
 * atau path di server (sudah diunggah). `onAdd` menerima File[] yang lolos pemeriksaan.
 */
export function ImagePicker({
  id,
  images,
  max,
  onAdd,
  onRemove,
  text,
  busy,
  describedBy,
}) {
  const [error, setError] = useState("");
  const left = max - images.length;
  function pick(event) {
    const files = [...event.target.files];
    event.target.value = "";
    const valid = files.filter(
      (file) =>
        /^image\/(png|jpeg|webp)$/.test(file.type) &&
        file.size <= MAKS_MB * 1024 * 1024,
    );
    setError(
      valid.length < files.length
        ? `Gunakan PNG, JPG, atau WebP maksimal ${MAKS_MB} MB.`
        : valid.length > left
          ? `Maksimal ${max} gambar. Sisanya tidak ditambahkan.`
          : "",
    );
    if (valid.length) onAdd(valid.slice(0, left));
  }
  return (
    <div className="image-picker">
      {images.length > 0 && (
        <ul>
          {images.map((source, index) => (
            <Thumb
              key={
                typeof source === "string"
                  ? source
                  : source.name + source.lastModified + index
              }
              source={source}
              alt={"Gambar " + (index + 1)}
              onRemove={() => onRemove(index)}
            />
          ))}
        </ul>
      )}
      {left > 0 && (
        <label className="drop">
          <ImagePlus size={20} />
          <span>
            {busy ? "Mengunggah…" : text || "Pilih atau tarik gambar ke sini"}
            <small>
              PNG, JPG, atau WebP. Maks. {MAKS_MB} MB
              {max > 1 &&
                (images.length
                  ? `, ${images.length} dari ${max} gambar`
                  : `, sampai ${max} gambar`)}
            </small>
          </span>
          <input
            id={id}
            type="file"
            aria-describedby={describedBy}
            accept="image/png,image/jpeg,image/webp"
            multiple={max > 1}
            disabled={busy}
            onChange={pick}
          />
        </label>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Unggah gambar publik milik artis. Mengembalikan path untuk disimpan di listing atau profil. */
export async function uploadPublic(files) {
  const body = new FormData();
  files.forEach((file) => body.append("publik", file));
  return (await request("gambar", { method: "POST", body })).data;
}

export function Badge({ status }) {
  const color = ["SELESAI", "SETUJU", "TERVERIFIKASI"].includes(status)
    ? "green"
    : /MENUNGGU/.test(status)
      ? "amber"
      : status === "DIKERJAKAN"
        ? "blue"
        : ["DITOLAK", "DIBATALKAN", "KEDALUWARSA"].includes(status)
          ? "grey"
          : "";
  return <span className={"badge " + color}>{label(status)}</span>;
}

export function Back({ to, children }) {
  return (
    <Link className="back" to={to}>
      <ArrowLeft size={16} />
      {children}
    </Link>
  );
}

export function Brand() {
  return (
    <Link className="logo" to="/" aria-label="Komisio">
      <svg aria-hidden="true" width="34" height="34" viewBox="0 0 40 40">
        <path
          fill="#6547e8"
          d="M3 10Q3 4 9 4H15V18L26 6Q28 4 32 4H39L25 20L39 36H29Q26 36 24 34L15 24V30Q15 36 9 36H3Z"
        />
        <path
          fill="white"
          d="M15 11Q15 20 24 20Q15 20 15 29Q15 20 6 20Q15 20 15 11"
        />
      </svg>
      komisio
    </Link>
  );
}

export function SecureImage({ file, alt, download }) {
  const [source, setSource] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let url;
    setSource(null);
    setFailed(false);
    if (file)
      request("media?" + new URLSearchParams({ file }), {
        binary: true,
        signal: controller.signal,
      })
        .then((response) => response.blob())
        .then((blob) => {
          if (!controller.signal.aborted) {
            url = URL.createObjectURL(blob);
            setSource(url);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);
  if (!file || failed)
    return <p className="media-missing">Berkas pratinjau belum tersedia.</p>;
  return source ? (
    <>
      <img className="live-media" src={source} alt={alt} />
      {download && (
        <a className="text" href={source} download={download}>
          <Download size={16} />
          Simpan gambar
        </a>
      )}
    </>
  ) : (
    <p role="status">Memuat gambar…</p>
  );
}

export function Pagination({ meta, go }) {
  return (
    meta?.totalPages > 1 && (
      <div className="pager">
        <button
          className="outline"
          onClick={() => go(meta.page - 1)}
          disabled={meta.page <= 1}
          aria-label="Halaman sebelumnya"
        >
          <ArrowLeft size={16} />
        </button>
        <span>
          Halaman {meta.page} dari {meta.totalPages}
        </span>
        <button
          className="outline"
          onClick={() => go(meta.page + 1)}
          disabled={meta.page >= meta.totalPages}
          aria-label="Halaman berikutnya"
        >
          <ArrowRight size={16} />
        </button>
      </div>
    )
  );
}

export function Confirm({
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
  busy,
  error,
}) {
  const dialog = useRef();
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="live-dialog"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id="confirm-title">{title}</h2>
      {children}
      <Notice error={error} />
      <div className="live-actions">
        <button
          type="button"
          className="outline"
          autoFocus
          disabled={busy}
          onClick={onClose}
        >
          Kembali
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? "Memproses…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
