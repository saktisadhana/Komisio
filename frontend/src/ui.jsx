import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { label, request } from "./api";

export function useApi(path, { interval = 0, version = 0, token } = {}) {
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
    ...(state.path === path ? state : { loading: true }),
    retry: () => setRetry((n) => n + 1),
  };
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

export function Field({ title, children }) {
  return (
    <label className="field">
      {title}
      {children}
    </label>
  );
}

export function Badge({ status }) {
  const color = ["SELESAI", "SETUJU", "TERVERIFIKASI"].includes(status)
    ? "green"
    : /MENUNGGU/.test(status)
      ? "amber"
      : status === "DIKERJAKAN"
        ? "blue"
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

export function SecureImage({ file, alt }) {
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
    <img className="live-media" src={source} alt={alt} />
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
        <button className="outline" autoFocus disabled={busy} onClick={onClose}>
          Kembali
        </button>
        <button className="primary" disabled={busy} onClick={onConfirm}>
          {busy ? "Memproses…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
