import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { openPaint } from "../../../modern/paint.js";
import { displayError } from "./firebase-client";
import { openDrawing, saveDrawing, validSlot } from "./drawings";

export default function CloudStudio({ user, guest = false }) {
  const { slot } = useParams();
  const location = useLocation();
  const pendingDraft = location.state?.draft;
  const root = useRef(null);
  const [state, setState] = useState({ loading: !guest });
  useEffect(() => {
    if (guest) return;
    let active = true;
    setState({ loading: true });
    async function prepare() {
      try {
        if (!validSlot(slot)) throw new Error("Slot gambar tidak ditemukan.");
        const draft = pendingDraft?.slot === slot ? pendingDraft : null;
        const entry = await openDrawing(user.uid, slot, draft?.projectId, draft);
        if (active) setState({ entry });
      } catch (error) {
        if (active) setState({ error: displayError(error) });
      }
    }
    prepare();
    return () => { active = false; };
  }, [guest, user?.uid, slot, pendingDraft]);

  useEffect(() => {
    if (!guest && !state.entry) return;
    const canvasRoot = root.current;
    const dialog = canvasRoot.nextElementSibling;
    const names = new MutationObserver(() => {
      const heading = dialog.querySelector("h2,h3");
      if (heading) {
        heading.id = "cloud-studio-dialog";
        dialog.setAttribute("aria-labelledby", heading.id);
      }
    });
    names.observe(dialog, { childList: true, attributes: true, attributeFilter: ["open"] });
    const entry = state.entry;
    const cloud = entry && {
      key: user.uid + ":" + entry.projectId,
      title: entry.title,
      file: entry.file,
      revision: entry.revision,
      async save(file, revision) {
        try { return await saveDrawing(user.uid, { ...entry, revision }, file); }
        catch (error) { throw new Error(displayError(error)); }
      },
    };
    const dispose = openPaint(canvasRoot, "bebas", undefined, null, null, {
      back: guest ? "/" : "/gambar",
      cloud,
    });
    return () => {
      names.disconnect();
      dialog.close();
      dispose();
    };
  }, [guest, state.entry, user?.uid]);
  if (state.error || state.loading) return <main className="wrap live-shell cloud-narrow">
    {state.error ? <><h1>Gambar belum terbuka</h1><p role="alert">{state.error}</p><Link to="/gambar" className="outline">Kembali ke pustaka</Link></>
      : <p role="status">Memuat layer gambar…</p>}
  </main>;
  return <><main ref={root}/><dialog/><div id="toast" role="status"/></>;
}
