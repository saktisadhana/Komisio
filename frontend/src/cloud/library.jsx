import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CloudCheck, PenLine, Plus } from "lucide-react";
import { Confirm, Empty, Field, Notice } from "../ui";
import { deleteDrawing, ensureProfile, listDrawings, slots } from "./drawings";
import { displayError } from "./firebase-client";

const readyProfiles = new Set();
const formattedDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });

export default function Library({ user }) {
  const [state, setState] = useState({ loading: true });
  const [reload, setReload] = useState(0);
  const [creating, setCreating] = useState(false);
  const [remove, setRemove] = useState(null);
  const [action, setAction] = useState({});
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (!readyProfiles.has(user.uid)) {
          await ensureProfile(user);
          readyProfiles.add(user.uid);
        }
        const entries = await listDrawings(user.uid);
        if (active) setState({ entries });
      } catch (error) {
        if (active) setState({ error: new Error(displayError(error)) });
      }
    }
    load();
    return () => { active = false; };
  }, [user.uid, reload]);
  const entries = state.entries ?? [];
  const free = Array.from({ length: slots }, (_, index) => String(index + 1))
    .find((slot) => !entries.some((entry) => entry.slot === slot));

  function start(event) {
    event.preventDefault();
    const title = new FormData(event.currentTarget).get("title").trim();
    if (!title) {
      setAction({ error: new Error("Masukkan judul gambar.") });
      return;
    }
    if (!free) return;
    navigate("/gambar/" + free + "/studio", {
      state: { draft: { title, slot: free, revision: 0, projectId: crypto.randomUUID() } },
    });
  }
  async function confirmDelete() {
    setAction({ busy: true });
    try {
      await deleteDrawing(user.uid, remove);
      setState({ entries: entries.filter((entry) => entry.slot !== remove.slot) });
      setRemove(null);
      setAction({ message: "Gambar dihapus dari cloud." });
    } catch (error) {
      setAction({ error: new Error(displayError(error)) });
    }
  }
  return <main className="wrap live-shell cloud-library">
    <div className="live-heading">
      <div><h1>Gambar saya</h1><p>Pustaka gambar pribadi milik akunmu.</p></div>
      <div className="live-actions">
        <button className="outline" onClick={() => { setState({ loading: true }); setReload((value) => value + 1); }}>Muat ulang</button>
        <button className="primary" disabled={!state.entries || !free} onClick={() => { setCreating(!creating); setAction({}); }}><Plus size={18}/>Gambar baru</button>
      </div>
    </div>
    <div className="cloud-quota">
      <CloudCheck size={21} />
      <div>
        <strong>{state.entries ? entries.length + " dari " + slots + " slot terpakai" : slots + " slot penyimpanan"}</strong>
        <p>Simpan hingga 768 KiB per gambar berlayer.</p>
      </div>
      {state.entries && <progress max={slots} value={entries.length} aria-label="Slot cloud terpakai"/>}
    </div>
    {creating && free && <form className="live-panel live-stack cloud-new" onSubmit={start}>
      <h2>Gambar baru</h2>
      <Field title="Judul gambar"><input name="title" maxLength={80} placeholder="Misalnya, Cahaya sore" required autoFocus/></Field>
      <Notice error={action.error}/>
      <div className="live-actions"><button className="primary" type="submit"><PenLine size={17}/>Buka kanvas</button>
        <button className="outline" type="button" onClick={() => setCreating(false)}>Batal</button></div>
    </form>}
    <Notice error={state.error}/>
    {state.loading && <div className="loading-outline" role="status">Memuat pustaka…</div>}
    {action.message && <p className="live-success" role="status">{action.message}</p>}
    {state.entries && (entries.length ? <div className="cloud-drawings">
      {entries.map((entry) => <article className="cloud-drawing" key={entry.projectId}>
        <span className="drawing-mark" aria-hidden="true"><PenLine size={21}/></span>
        <Link to={"/gambar/" + entry.slot + "/studio"}><h2>{entry.title}</h2>
          <small>Disimpan {formattedDate.format(entry.updatedAt.toDate())} · {Math.ceil(entry.byteSize / 1024)} KiB</small>
        </Link>
        <button className="text" aria-label={"Hapus " + entry.title} onClick={() => { setRemove(entry); setAction({}); }}>Hapus</button>
      </article>)}
    </div> : !creating && <Empty title="Belum ada gambar di cloud"><p>Buka kanvas baru, lalu pilih Simpan cloud untuk menyimpan semua layer.</p></Empty>)}
    {state.entries && !free && <div className="message">Slot penuh. Ekspor gambar yang ingin disimpan sebagai berkas sebelum menghapusnya dari pustaka.</div>}
    <Link className="back" to="/studio">Buka kanvas lokal</Link>
    {remove && <Confirm title={"Hapus " + remove.title + "?"} confirmLabel="Hapus gambar" busy={action.busy} error={action.error}
      onClose={() => { setRemove(null); setAction({}); }} onConfirm={confirmDelete}>
      <p>Salinan cloud dan layer di dalamnya akan dihapus.</p>
    </Confirm>}
  </main>;
}
