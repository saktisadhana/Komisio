import { transformLayer } from "./transform.js";
import { editText, exportImage, shapePath, shortcutHelp } from "./editor-tools.js";
import { studioPalettes, toolDescriptions, toolPreview, setupTooltips } from "./atelier.js";
import { blendModes, devices, paired, pack, unpack } from "./transfer.js";
import {
  Brush,
  Pencil,
  PenTool,
  Eraser,
  Pipette,
  PaintBucket,
  Slash,
  Hand,
  Undo2,
  Redo2,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Layers,
  Trash2,
  ArrowUp,
  ArrowDown,
  ImagePlus,
  Upload,
  Download,
  ChevronLeft,
  Check,
  Maximize,
  Send,
  X,
  Copy,
  Palette,
  RefreshCw,
  ArrowRight,
  Paintbrush,
  Lock,
  CornerDownRight,
  PanelRight,
  CloudCheck,
  MousePointer2,
  Settings2,
  Smartphone,
  SprayCan,
  Square,
  Circle,
  FlipHorizontal2,
  Expand,
  Minimize,
  LockKeyhole,
  Blend,
  PencilLine,
  Scan,
  Type,
  Triangle,
  Star,
  HelpCircle,
  Sparkles,
  Sun,
  Moon,
  FolderOpen,
} from "lucide";
const icons = {
  Brush,
  Pencil,
  PenTool,
  Eraser,
  Pipette,
  PaintBucket,
  Slash,
  Hand,
  Undo2,
  Redo2,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Layers,
  Trash2,
  ArrowUp,
  ArrowDown,
  ImagePlus,
  Upload,
  Download,
  ChevronLeft,
  Check,
  Maximize,
  Send,
  X,
  Copy,
  Palette,
  RefreshCw,
  ArrowRight,
  Paintbrush,
  Lock,
  CornerDownRight,
  PanelRight,
  CloudCheck,
  MousePointer2,
  Settings2,
  Smartphone,
  SprayCan,
  Square,
  Circle,
  FlipHorizontal2,
  Expand,
  Minimize,
  LockKeyhole,
  Blend,
  PencilLine,
  Scan,
  Type,
  Triangle,
  Star,
  HelpCircle,
  Sparkles,
  Sun,
  Moon,
  FolderOpen,
};
const icon = (id, w = 19) =>
  '<svg width="' +
  w +
  '" height="' +
  w +
  '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  icons[id]
    .map(
      ([t, a]) =>
        "<" +
        t +
        " " +
        Object.entries(a)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ") +
        "/>",
    )
    .join("") +
  "</svg>";
const html = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const action = (op, name, ic = "", cls = "", mini = false) =>
  `<button type="button" class="${cls}" data-op="${op}" data-tip="${html(name)}" aria-label="${html(name)}">${ic ? icon(ic) : ""}${mini ? "" : "<span>" + name + "</span>"}</button>`;
const small = (op, label, ic, cls = "") =>
  action(op, label, ic, "pc-icon " + cls, true);
const $ = (s) => document.querySelector(s);
const tools = [
  ["Brush", "Kuas", "B"],
  ["Pencil", "Pensil", "P"],
  ["PenTool", "Pena tinta", "I"],
  ["SprayCan", "Airbrush", "A"],
  ["Eraser", "Penghapus", "E"],
  ["Square", "Persegi", "R"],
  ["Circle", "Elips", "O"],
  ["Triangle", "Segitiga", "U"],
  ["Star", "Bintang", "S"],
  ["Type", "Teks", "T"],
  ["PaintBucket", "Isi warna", "F"],
  ["Pipette", "Pipet", "K"],
  ["Slash", "Garis", "L"],
  ["Hand", "Geser", "H"],
];
const shapeTools = ["Square", "Circle", "Triangle", "Star"];
const stages = ["Sketsa", "Lineart", "Pewarnaan", "Final"];
const W = 1600,
  H = 1200;
const canvas = (w = W, h = H) => {
  let c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
const encoded = new WeakMap();
const painted = new WeakMap();
function containsInk(c) {
  if (!painted.has(c)) {
    const pixels = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let found = false;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) { found = true; break; }
    painted.set(c, found);
  }
  return painted.get(c);
}
function encode(c) {
  if (!encoded.has(c)) encoded.set(c, blob(c));
  return encoded.get(c);
}
const blob = (c) =>
  new Promise((resolve, reject) =>
    c.toBlob((v) => (v ? resolve(v) : reject(Error("PNG gagal disimpan")))),
  );
function clone(c) {
  const b = canvas();
  b.getContext("2d").drawImage(c, 0, 0);
  return b;
}
async function image(src) {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
}
let database;
function storage(id, val) {
  database ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("komisio-paint", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("paint");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return database.then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction("paint", val ? "readwrite" : "readonly"),
          store = tx.objectStore("paint"),
          request = val ? store.put(val, id) : store.get(id);
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      }),
  );
}
let auth,
  writeQueue = Promise.resolve();
async function api(path, body) {
  const headers = auth ? { Authorization: "Bearer " + auth.token } : {};
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const r = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    body,
    headers,
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.message);
  return result.data;
}
async function projects(root) {
  root.innerHTML = `<main class="pc-login"><a href="#jelajah" class="back">${icon("ChevronLeft")} Kembali ke Komisio</a><h1>Pesanan studio</h1><section></section><p role="alert"></p></main>`;
  const section = root.querySelector("section"),
    error = root.querySelector("p");
  if (location.protocol === "file:" || location.pathname === "/studio") {
    section.innerHTML =
      '<p>Di studio lokal, kamu bisa bergantian sebagai artis dan pemesan. Untuk bekerja dengan dua akun, masuk lewat server Komisio.</p><a class="primary" href="#kanvas">Buka studio lokal</a><a class="outline" href="#bebas">Gambar di kanvas kosong</a>';
    return;
  }
  if (!auth) {
    section.innerHTML =
      '<p>Masuk untuk melihat pesanan dan progres karyamu.</p><form><label class="field">Email<input required autocomplete="username" type="email" name="email"></label><label class="field">Kata sandi<input name="password" required autocomplete="current-password" type="password"></label><button class="primary">Masuk</button></form>';
    section.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const submit = e.target.querySelector("button");
      submit.disabled = true;
      submit.textContent = "Memeriksa akun…";
      error.textContent = "";
      try {
        auth = await api(
          "auth/login",
          Object.fromEntries(new FormData(e.target)),
        );
        if (section.isConnected) await projects(root);
      } catch (ex) {
        error.textContent = ex.message;
      } finally {
        submit.disabled = false;
        submit.textContent = "Masuk";
      }
    };
    return;
  }
  section.innerHTML =
    '<div class="row"><b>' +
    html(auth.user.nama) +
    '</b><button class="text">Keluar</button></div>';
  section.querySelector("button").onclick = () => {
    auth = null;
    projects(root);
  };
  section.insertAdjacentHTML(
    "beforeend",
    '<p role="status">Memuat pesanan…</p>',
  );
  let orders;
  try {
    orders = await api("orders?limit=50");
  } catch (ex) {
    error.textContent = ex.message;
    const retry = document.createElement("button");
    retry.className = "outline";
    retry.textContent = "Coba lagi";
    retry.onclick = () => projects(root);
    section.append(retry);
    return;
  } finally {
    section.querySelector('[role="status"]').remove();
  }
  const jobs = orders.filter((o) =>
    ["DIKERJAKAN", "MENUNGGU_REVIEW", "MENUNGGU_PELUNASAN", "SELESAI"].includes(
      o.status,
    ),
  );
  section.insertAdjacentHTML(
    "beforeend",
    jobs
      .map(
        (o) =>
          `<a class="pc-job" href="#proyek/${o.id}"><div><b>${html(o.judul)}</b><small>${o.tahap} · ${o.status.replaceAll("_", " ")}</small></div>${icon("ArrowRight")}</a>`,
      )
      .join("") || "<p>Belum ada pesanan aktif.</p>",
  );
}
async function init(root, route, arg, controller, source, project, integration) {
  const signal = controller.signal,
    listen = (n, event, fn, opts = {}) =>
      n.addEventListener(event, fn, { ...opts, signal });
  const live = route === "proyek";
  const session = integration?.session ?? auth;
  const cloud = integration?.cloud;
  let cloudRevision = cloud?.revision ?? 0;
  if (route === "akun-studio" || (live && !session)) return projects(root);
  const call = integration?.request ?? api;
  const refresh = integration?.refresh ?? (() => window.dispatchEvent(new Event("hashchange")));
  const personal = route === "bebas",
    buyer = live ? session.user.role === "BUYER" : route === "tinjau";
  const id = live
    ? "api:" + session.user.id + ":" + arg
    : personal
      ? cloud ? "cloud:" + cloud.key : "scratch"
      : project
        ? "order:" + project.key
        : "demo";
  const order = live ? await call("orders/" + arg) : null;
  await writeQueue.catch(() => {});
  const local = await storage(id);
  const restoreLocal = !cloud || local?.cloudRevision === cloudRevision;
  let cloudDirty = Boolean(cloud && (!cloudRevision || (restoreLocal && local?.cloudDirty)));
  const suffix = project ? "/" + project.key : "";
  const title =
    order?.judul ||
    project?.title ||
    cloud?.title ||
    (personal ? "Kanvas bebas" : "Angin sore");
  let meta = local?.meta || {
    step: project ? 0 : 1,
    state: "draw",
    version: 1,
    revisions: 0,
    artist: project
      ? "Menunggu sketsa dari artis."
      : "Cek arah rambut dan posisi headphone, ya.",
    buyer: "",
  };
  if (live) {
    const latest = order.progress.at(-1);
    meta = {
      version: latest?.id || 0,
      state:
        order.status === "DIKERJAKAN"
          ? "draw"
          : order.status === "MENUNGGU_REVIEW"
            ? "review"
            : "done",
      step: stages.findIndex((n) => n.toUpperCase() === order.tahap),
      artist: latest?.catatanArtis || "",
      buyer: latest?.keputusan === "REVISI" ? latest.catatanBuyer : "",
      revisions: order.progress.filter(
        (v) => v.tahap === order.tahap && v.keputusan === "REVISI",
      ).length,
      previous: order.progress.at(-2)?.gambarPreviewPath,
      preview: latest?.gambarPreviewPath,
      overlay: latest?.gambarRevisiPath,
    };
  }
  const left =
    (order?.kuotaRevisiSaatPesan ?? order?.paket.kuotaRevisiPerTahap ??
      (project?.id === 3 ? 3 : project?.id === 5 ? 1 : 2)) - meta.revisions;
  let editable =
    personal ||
    (buyer ? meta.state === "review" && left > 0 : meta.state === "draw");
  const layer = (name, c = canvas()) => ({
    name,
    c,
    show: true,
    alpha: 1,
    blend: "source-over",
    lock: false,
    protect: false,
  });
  let layers = [],
    base = canvas(),
    overlay = null,
    overlayVisible = true,
    current = 0;
  const decode = async (v) => {
    let c = canvas(),
      img =
        typeof v === "string"
          ? await fetch((integration?.server ?? "") + "/api/media?" + new URLSearchParams({ file: v }), {
              headers: { Authorization: "Bearer " + session.token }, signal,
            }).then(async (response) => {
              if (!response.ok) throw Error("Berkas pratinjau belum tersedia.");
              return createImageBitmap(await response.blob());
            })
          : await createImageBitmap(v);
    c.getContext("2d").drawImage(img, 0, 0, W, H);
    img.close?.();
    return c;
  };
  const sample = async () => {
    const c = canvas(),
      im = await image(source),
      w = im.width / 2,
      h = im.height / 2;
    c.getContext("2d").drawImage(im, w + 3, 3, w - 6, h - 6, 0, 0, W, H);
    return c;
  };
  if (buyer) {
    if (meta.preview) {
      try {
        base = await decode(meta.preview);
      } catch {
        throw Error(
          "Pratinjau tidak tersedia. Minta artis mengirim gambar dari studio.",
        );
      }
    } else if (!live && !project) base = await sample();
    if (
      !live &&
      !project &&
      meta.step === 1 &&
      meta.version === 1 &&
      !meta.preview &&
      !meta.buyer &&
      meta.state === "draw"
    ) {
      meta = { ...meta, state: "review", sampleOnly: true };
      editable = true;
    }
    // Only the buyer's transparent contribution is editable.
    const draft = await storage(id + ":overlay:" + meta.version);
    layers = [
      layer(
        "Masukan saya",
        draft
          ? await decode(draft)
          : meta.overlay
            ? await decode(meta.overlay)
            : canvas(),
      ),
    ];
  } else {
    if (restoreLocal && local?.layers?.length) {
      for (const l of local.layers) layers.push({ ...l, c: await decode(l.c) });
      current = Math.min(local.current, layers.length - 1);
    } else if (cloud?.file) {
      ({ layers, current } = await unpack(cloud.file, decode));
    } else {
      if (live && meta.preview) {
        try {
          layers.push(layer("Pratinjau terdahulu", await decode(meta.preview)));
        } catch {
          /* Older seed orders have no preview assets. */
        }
      }
      if (!personal && !live && !project)
        layers.push(layer("Lineart contoh", await sample()));
      layers.push(layer("Gambar 1"));
      current = layers.length - 1;
    }
    if (meta.overlay) overlay = await decode(meta.overlay);
  }
  if (signal.aborted) return;
  let shapeStyle = "stroke";
  let constrained = false;
  let tool = "Brush",
    size = 18,
    opacity = 100,
    color = buyer ? "#f24355" : "#6547e8",
    zoom = 1,
    dx = 0,
    dy = 0,
    gesture = null,
    space = false,
    busy = false;
  let prefs = {
    stabilizer: 35,
    pressure: 100,
    penOnly: false,
    mirror: false,
    dark: false,
  };
  try {
    Object.assign(
      prefs,
      JSON.parse(localStorage.getItem("komisio-tools") || "{}"),
    );
  } catch {}
  function persist() {
    try {
      localStorage.setItem("komisio-tools", JSON.stringify(prefs));
    } catch {}
  }
  let undo = [],
    redo = [],
    saved = 0,
    serial = 0;
  const compareSrc = buyer ? meta.previous : meta.preview;
  const label = personal
    ? "Pribadi"
    : stages[meta.step] +
      " · V" +
      (live ? Math.max(1, order.progress.length) : meta.version);
  const who = buyer ? "Pemesan" : "Artis",
    back = integration?.back ?? (live ? "#akun-studio" : project ? "#pesanan" : "#jelajah");
  const switcher = personal
    ? ""
    : live
      ? action("refresh", "Muat ulang", "RefreshCw", "pc-neutral")
      : `<div class="roles"><a href="#kanvas${suffix}" class="${buyer ? "" : "chosen"}">Artis</a><a href="#tinjau${suffix}" class="${buyer ? "chosen" : ""}">Pemesan</a></div>`;
  const send = personal
    ? action("download", "Ekspor", "Download", "primary")
    : buyer && meta.state === "review"
      ? (editable
          ? action("revision", "Kirim revisi", "Send", "primary")
          : "") + action("approve", "Setujui", "Check", "pc-neutral")
      : editable
        ? action("submit", "Kirim progres", "Send", "primary")
        : action(
            "info",
            meta.state === "done" ? "Disetujui" : "Menunggu",
            "Lock",
            "pc-neutral",
          );
  const info = personal
    ? cloud ? "Draf tersimpan di browser ini. Pilih Simpan cloud untuk menyimpan versi berlayer ke akunmu." : "Kanvas bebas. Draf disimpan di browser ini."
    : buyer
      ? meta.artist || "Belum ada pesan artis."
      : meta.buyer ||
        order?.deskripsiBrief ||
        project?.text ||
        "Potret karakter berjaket merah dengan headphone. Tambahkan aksen warna pada lineart.";
  const showWelcome = personal && !local && !cloud?.file;
  const screenColorSupported = typeof window.EyeDropper === "function" && window.isSecureContext;
  let screenPicking = false;
  root.innerHTML = `<div class="paint pc-atelier${cloud ? " pc-cloud" : ""}">
 <div class="pc-top"><a class="pc-back" href="${html(back)}" title="Kembali" aria-label="Kembali">${icon("ChevronLeft", 20)}</a><a class="pc-studio-brand" href="${html(back)}" aria-label="Komisio, kembali"><span class="pc-brand-mark">${icon("Sparkles", 21)}</span><span>komisio<small>STUDIO</small></span></a><div class="pc-name"><small>${cloud ? "Pustaka cloud" : live ? "Pesanan / " + who : "Ruang kreatif / " + label}</small><h1>${html(title)}</h1></div>${switcher}<div class="pc-end"><span id="saving" data-state="ready" role="status">Draf lokal</span>${small("theme", "Ganti tema", "Moon", "pc-theme")}${!buyer ? action("devices", paired ? "Wi-Fi" : "File proyek", "FolderOpen", "pc-devices") : ""}${!buyer && !personal ? small("download", "Ekspor gambar", "Download") : ""}${cloud ? action("cloud-save", "Simpan cloud", "CloudCheck", "primary pc-cloud-save") : ""}${send}</div></div>
 <div class="pc-controls"><div class="pc-history">${small("undo", "Urungkan (Ctrl Z)", "Undo2")}${small("redo", "Ulangi (Ctrl Y)", "Redo2")}</div>
 <button data-op="options" class="brush-setup" aria-label="Pengaturan kuas">${icon("Settings2")}<b id="brushname"></b></button><label>Ukuran<input id="size" aria-label="Ukuran kuas" type="range" min="1" max="160" value="${size}"><output>18 px</output></label>
 <label>Opasitas<input id="opacity" aria-label="Opasitas kuas" type="range" min="1" max="100" value="100"><output>100%</output></label>
 <div class="pc-end">${small("mirror", "Simetri vertikal", "FlipHorizontal2")}${small("focus", "Mode fokus (G)", "Expand")}${small("minus", "Perkecil", "Minus")}<button data-op="fit" id="percent">100%</button>${small("plus", "Perbesar", "Plus")}${small("fit", "Pas di layar", "Maximize")}</div></div>
 <div class="pc-main">
 <aside class="pc-document" aria-label="Panel layer"><div class="pc-document-heading"><span>DOKUMEN</span><strong>${html(title)}</strong><div class="pc-document-meta"><small>1600 × 1200 px</small><span id="document-layers"></span></div><div class="pc-document-cover"><canvas width="208" height="156" id="document-preview" aria-label="Pratinjau dokumen"></canvas></div><span class="pc-local-badge">${icon("CloudCheck", 13)} ${cloud ? "Draf lokal, simpan cloud manual" : "Draf disimpan di perangkat"}</span></div></aside>
 <div class="pc-tools"><div class="pc-tool-strip" role="group" aria-label="Alat gambar">${small("transform", "Seleksi dan transformasi (V)", "MousePointer2")}${tools.map(([ic, s, k], i) => small("tool:" + ic, s + " (" + k + ")", ic, [0, 5, 9, 10].includes(i) ? "pc-tool-group" : "")).join("")}</div><button data-op="palette" data-tip="Warna aktif" id="swatch" aria-label="Pilih warna"></button>${editable ? small("reset", buyer ? "Hapus semua coretan" : "Reset kanvas", "Trash2", "pc-reset-dock") : ""}${small("panel", "Layer dan warna", "Layers", "pc-toggle")}</div>
 <div class="pc-space"><div class="pc-canvas-caption"><span>${icon("Square", 12)} ${html(title)}</span><small>${buyer ? "MASUKAN PEMBELI" : "1600 × 1200"}</small></div><div class="axis" hidden></div>${small("focus", "Keluar dari fokus", "Minimize", "pc-unfocus")}${compareSrc ? action("compare", "Bandingkan", "ArrowRight", "pc-compare") : ""}<canvas width="${W}" height="${H}" id="sheet" aria-label="Kanvas gambar"></canvas><div class="pc-welcome" ${showWelcome ? "" : "hidden"}><div class="pc-welcome-art" aria-hidden="true"><svg viewBox="0 0 240 115"><circle cx="111" cy="56" r="45" fill="#e3d9ff"/><path d="M27 90C61 92 43 16 94 33S154 95 196 50" fill="none" stroke="#6547e8" stroke-width="9" stroke-linecap="round"/><path d="m177 9 6 17 18 5-18 6-6 18-6-18-18-6 18-5Z" fill="#272332"/><circle cx="51" cy="26" r="5" fill="#eda476"/><path d="m196 91 17 9m-7-20 7 20-21 2" fill="none" stroke="#272332" stroke-width="2" stroke-linecap="round"/></svg></div><span>RUANG UNTUK IMAJINASIMU</span><h2>Setiap karya dimulai<br>dari <em>satu goresan.</em></h2><p>Ambil kuas, tulis ide, atau bawa gambarmu ke sini.</p><div class="pc-welcome-actions">${action("start-drawing", "Mulai menggambar", "Pencil", "primary")}${action("import", "Impor gambar", "ImagePlus", "outline")}</div><small><kbd>B</kbd> Kuas <kbd>T</kbd> Teks <kbd>V</kbd> Transformasi</small></div><div id="cursor"></div></div>
 <div class="pc-side" id="drawing-panel"><div class="pc-sidebar-head"><strong>${buyer ? "Masukan visual" : "Properti gambar"}</strong>${small("panel", "Tutup panel", "X")}</div>
 <div class="pc-inspector-heading"><b>Properti</b><span>DESAIN</span></div>
 <section class="pc-active-tool"><div class="pc-active-tool-head"><span id="active-tool-icon"></span><div><small>ALAT AKTIF</small><strong id="active-tool-name"></strong></div><kbd id="active-tool-key" title="Pintasan keyboard untuk alat aktif"></kbd></div><div class="pc-preview-label"><span>Pratinjau goresan</span><span>Contoh alat</span></div><canvas width="440" height="148" id="tool-preview" aria-label="Pratinjau alat aktif"></canvas><p id="active-tool-description"></p><span class="pc-size-label">Ukuran cepat · piksel</span><div class="pc-size-presets" role="group" aria-label="Ukuran cepat">${[4, 12, 24, 64].map(n => `<button type="button" data-op="preset:${n}" aria-label="Ukuran ${n} piksel"><i style="--dab:${Math.min(14, n / 3 + 2)}px"></i>${n}</button>`).join("")}</div></section>
 <section class="pc-shape-settings" hidden><b>Bentuk</b><label>Tampilan<select id="shape-style" aria-label="Tampilan bentuk"><option value="stroke">Garis tepi</option><option value="fill">Isi penuh</option><option value="both">Isi dan garis tepi</option></select></label><p>Tahan Shift saat menyeret untuk menjaga proporsi. Warna mengikuti warna aktif.</p></section>
 <section class="pc-text-settings" hidden><b>Tipografi</b><p id="text-summary"></p>${action("edit-text", "Edit teks", "Type", "outline")}</section>
 <section class="pc-color"><div class="row"><b>Warna aktif</b><input type="text" maxlength="7" aria-label="Kode warna" id="hex"></div><div class="pc-color-actions">${action("screen-color", "Ambil warna layar", "Pipette", "outline")}${small("copy-color", "Salin kode warna HEX", "Copy")}</div><small class="pc-screen-note" hidden></small>
 <canvas width="300" height="106" id="spectrum" aria-label="Saturasi dan terang"></canvas><input type="range" id="hue" min="0" max="359" aria-label="Hue">
 <label class="pc-palette-label">Palet<select id="studio-palette" aria-label="Palet warna">${Object.keys(studioPalettes).map(n => `<option>${n}</option>`).join("")}</select></label><div class="palette">${studioPalettes.Komisio.map((c) => `<button aria-label="Warna ${c}" data-tip="${c}" data-op="color:${c}" style="background:${c}"></button>`).join("")}</div></section>
 <section class="pc-layer-section"><div class="row"><b>Susunan layer</b><div class="pc-inline">${!buyer && editable ? small("import", "Impor PNG, JPG, atau WebP", "ImagePlus") + small("add", "Tambah layer", "Plus") : ""}</div></div>
 ${
   !buyer && editable
     ? '<div class="pc-blend"><select id="mode" aria-label="Mode pencampuran">' +
       Object.entries(blendModes)
         .map(([v, n]) => '<option value="' + v + '">' + n + "</option>")
         .join("") +
       "</select>" +
       small("protect", "Kunci transparansi", "Blend") +
       small("lock", "Kunci layer", "LockKeyhole") +
       small("rename", "Ubah nama layer", "PencilLine") +
       "</div>"
     : ""
 }
 <p class="pc-layer-hint" id="layer-hint" role="status" hidden></p><p class="pc-layer-hint" id="stack-hint" role="status" hidden></p><div id="layers"></div>
 ${!buyer && editable ? action("draw-over", "Coret di atas gambar", "PencilLine", "outline pc-draw-over") : ""}
 ${!buyer && editable ? `<div class="pc-layer-actions">${small("up", "Naikkan", "ArrowUp")}${small("down", "Turunkan", "ArrowDown")}${small("copy", "Duplikat", "Copy")}${small("clear", "Bersihkan layer", "Eraser")}${small("remove", "Hapus layer", "Trash2")}</div><label class="pc-opacity">Opasitas<input type="range" id="alpha" aria-label="Opasitas layer" min="0" max="100"></label>` : ""}
 ${editable ? action("reset", buyer ? "Hapus semua coretan" : "Reset kanvas", "Trash2", "pc-reset-button") : ""}
 </section>
 <section class="pc-note"><strong>${buyer ? "Catatan artis" : meta.buyer ? "Masukan pemesan" : personal ? "Ruang milikmu" : "Brief"}</strong><p>${html(info)}</p>
 ${buyer ? "<p>" + (editable ? "Coret di atas pratinjau. Sisa revisi " + left + ". Gambar asli tetap aman." : meta.state === "review" ? "Kuota revisi habis." : "Belum ada review aktif.") + "</p>" : ""}
 ${overlay && editable ? action("accept", "Salin ke layer baru", "Copy", "text") : ""}
 ${!live && !personal ? '<a href="#bebas">Kanvas kosong →</a>' : ""}
 </section></div></div>
 <div class="pc-foot"><span id="toolstatus"></span><button data-op="options" class="pc-foot-settings">Pengaturan pena</button><button data-op="shortcuts" class="pc-help">${icon("HelpCircle", 14)} Pintasan</button><span>${buyer ? "Pratinjau" : "1600 × 1200 px"} · ${live ? "Pesanan #" + order.id : cloud ? "Cloud" : "Lokal"}</span></div><input type="file" id="imagefile" hidden accept="image/png,image/jpeg,image/webp"><div class="pc-tooltip" id="pc-tool-tip" role="tooltip" hidden><span></span><kbd></kbd></div>
 </div>`;
  const sheet = $("#sheet"),
    spaceEl = $(".pc-space"),
    ctx = sheet.getContext("2d", { willReadFrequently: true });
  const active = () => layers[current];
  if (signal.aborted) return;
  for (const button of root.querySelectorAll('[data-op="screen-color"]')) button.disabled = !screenColorSupported;
  for (const note of root.querySelectorAll('.pc-screen-note')) {
    note.hidden = screenColorSupported;
    note.textContent = "Pipet layar perlu browser yang mendukung, seperti Chrome/Edge desktop. Pipet kanvas tetap tersedia.";
  }
  setupTooltips(root, signal);
  function dismissWelcome() {
    $(".pc-welcome").hidden = true;
  }
  const desktop = matchMedia("(min-width: 1101px)");
  function arrangePanels() {
    const section = root.querySelector(".pc-layer-section");
    if (desktop.matches) root.querySelector(".pc-document").append(section);
    else root.querySelector(".pc-side").insertBefore(section, root.querySelector(".pc-note"));
  }
  listen(desktop, "change", arrangePanels);
  arrangePanels();
  function compose(target, withOverlay = true, replacement = null, transparent = false) {
    const g = target.getContext("2d");
    g.save();
    g.clearRect(0, 0, target.width, target.height);
    if (!transparent) {
      g.fillStyle = "white";
      g.fillRect(0, 0, target.width, target.height);
    }
    if (buyer) g.drawImage(base, 0, 0, target.width, target.height);
    for (const l of layers)
      if (l.show) {
        g.globalAlpha = l.alpha;
        g.globalCompositeOperation = l.blend || "source-over";
        g.drawImage(
          replacement && l === active() ? replacement : l.c,
          0,
          0,
          target.width,
          target.height,
        );
      }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    if (withOverlay && overlayVisible && overlay)
      g.drawImage(overlay, 0, 0, target.width, target.height);
    g.restore();
  }
  function draw() {
    compose(sheet);
    compose($("#document-preview"));
    $("#document-layers").textContent = layers.length + " layer";
  }
  function message(s) {
    $("#toolstatus").textContent = s;
  }
  function notify(s) {
    const t = $("#toast");
    t.textContent = s;
    clearTimeout(t.timer);
    t.timer = setTimeout(() => (t.textContent = ""), 3200);
  }
  function place() {
    const { width: w, height: h } = spaceEl.getBoundingClientRect();
    const factor = Math.max(0.05, Math.min((w - 42) / W, (h - (desktop.matches ? 136 : 52)) / H)) * zoom;
    dx = Math.max((-W * factor) / 2, Math.min(dx, (W * factor) / 2));
    dy = Math.max((-H * factor) / 2, Math.min(dy, (H * factor) / 2));
    sheet.style.width = W * factor + "px";
    sheet.style.height = H * factor + "px";
    $(".axis").style.left = "calc(50% + " + dx + "px)";
    sheet.style.transform =
      "translate(calc(-50% + " + dx + "px),calc(-50% + " + dy + "px))";
    $("#percent").textContent = Math.round(factor * 100) + "%";
  }
  const fingers = new Map();
  let pinch = null;
  function pair() {
    const [a, b] = [...fingers.values()],
      r = spaceEl.getBoundingClientRect();
    return {
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      x: (a.x + b.x) / 2 - r.x - r.width / 2,
      y: (a.y + b.y) / 2 - r.y - r.height / 2,
    };
  }
  listen(spaceEl, "pointerdown", (e) => {
    if (e.pointerType !== "touch" || gesture?.pen || e.target.closest("button"))
      return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    spaceEl.setPointerCapture(e.pointerId);
    if (fingers.size === 2) {
      if (gesture && !gesture.pan) {
        const old = undo.pop();
        layers = old.layers;
        current = old.current;
        list();
      }
      gesture = null;
      pinch = pair();
    }
  });
  listen(spaceEl, "pointermove", (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size === 2) {
      const p = pair();
      dx += p.x - pinch.x;
      dy += p.y - pinch.y;
      magnify(p.distance / pinch.distance, p.x, p.y);
      pinch = p;
    }
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    listen(spaceEl, event, (e) => {
      fingers.delete(e.pointerId);
      if (fingers.size < 2) pinch = null;
    });
  const resize = new ResizeObserver(place);
  resize.observe(spaceEl);
  signal.addEventListener("abort", () => resize.disconnect());
  function refreshTool() {
    const spec = tools.find(([id]) => id === tool);
    $("#active-tool-name").textContent = spec[1];
    $("#active-tool-key").textContent = spec[2];
    $("#active-tool-icon").innerHTML = icon(tool, 22);
    $("#active-tool-description").textContent = toolDescriptions[tool];
    toolPreview($("#tool-preview"), { tool, color, size, opacity, fill: shapeStyle });
    for (const button of root.querySelectorAll('[data-op^="preset:"]')) {
      const selected = +button.dataset.op.split(":")[1] === size;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    }
  }
  function setPalette(name) {
    const selected = Object.hasOwn(studioPalettes, name) ? name : "Komisio";
    prefs.palette = selected;
    $("#studio-palette").value = selected;
    $(".palette").innerHTML = studioPalettes[selected].map(c =>
      `<button type="button" aria-label="Warna ${c}" data-tip="${c}" data-op="color:${c}" style="background:${c}"></button>`).join("");
  }
  function colorSet(hex, update = true) {
    color = hex;
    $("#swatch").style.background = color;
    $("#hex").value = color.toUpperCase();
    let rgb = hex.match(/[a-f\d]{2}/gi).map((x) => parseInt(x, 16) / 255),
      [r, g, b] = rgb,
      m = Math.max(...rgb),
      d = m - Math.min(...rgb);
    if (d && update)
      $("#hue").value =
        (360 +
          60 *
            (m === r
              ? (g - b) / d
              : m === g
                ? 2 + (b - r) / d
                : 4 + (r - g) / d)) %
        360;
    const grad = $("#spectrum").getContext("2d"),
      x = grad.createLinearGradient(0, 0, 300, 0),
      y = grad.createLinearGradient(0, 0, 0, 106);
    x.addColorStop(0, "white");
    x.addColorStop(1, "hsl(" + $("#hue").value + ",100%,50%)");
    y.addColorStop(0, "transparent");
    y.addColorStop(1, "black");
    for (const f of [x, y]) {
      grad.fillStyle = f;
      grad.fillRect(0, 0, 300, 106);
    }
    refreshTool();
  }
  async function screenColor() {
    if (!screenColorSupported || screenPicking) return;
    screenPicking = true;
    const buttons = [...root.querySelectorAll('[data-op="screen-color"]')];
    buttons.forEach(button => { button.disabled = true; });
    try {
      // open() must run directly from the user's click, before any await.
      const result = await new window.EyeDropper().open({ signal });
      if (!signal.aborted && /^#[\da-f]{6}$/i.test(result.sRGBHex)) {
        colorSet(result.sRGBHex);
        notify("Warna layar " + result.sRGBHex.toUpperCase() + " siap dipakai.");
      }
    } catch (error) {
      if (!signal.aborted) notify(error.name === "AbortError" ? "Pengambilan warna dibatalkan. Warna sebelumnya tetap dipakai." : "Pipet layar tidak dapat dibuka. Coba pipet kanvas.");
    } finally {
      screenPicking = false;
      if (!signal.aborted) buttons.forEach(button => { button.disabled = false; });
    }
  }
  function list() {
    $("#layers").innerHTML =
      (overlay
        ? row("overlay", "Pemesan", overlay, overlayVisible, true)
        : "") +
      layers
        .map((l, j) => row(j, l.name, l.c, l.show, false))
        .reverse()
        .join("") +
      (buyer ? row("base", "Karya artis", base, true, true) : "");
    function row(j, name, c, show, lock) {
      return `<div class="pc-layer ${j === current ? "selected" : ""}"><button data-op="pick:${j}" ${lock ? "disabled" : `aria-pressed="${j === current}"`}><canvas width="48" height="36" data-thumb="${j}"></canvas><span>${html(name)}${Number.isInteger(j) && layers[j].text ? '<small>Teks</small>' : ''}</span></button>${j === "base" ? icon("Lock", 15) : small("eye:" + j, show ? "Sembunyikan" : "Tampilkan", show ? "Eye" : "EyeOff")}</div>`;
    }
    for (const node of root.querySelectorAll("[data-thumb]")) {
      const k = node.dataset.thumb;
      node
        .getContext("2d")
        .drawImage(
          k === "base" ? base : k === "overlay" ? overlay : layers[k].c,
          0,
          0,
          48,
          36,
        );
    }
    if ($("#alpha")) {
      $("#alpha").value = active().alpha * 100;
      $("#mode").value = active().blend || "source-over";
      for (const op of ["lock", "protect"]) {
        const el = root.querySelector("[data-op=" + op + "]");
        el.classList.toggle("engaged", !!active()[op]);
        el.setAttribute("aria-pressed", String(!!active()[op]));
      }
      for (const [op, disabled] of [
        ["up", current === layers.length - 1],
        ["down", current === 0],
        ["remove", layers.length === 1 || !!active().lock],
        ["clear", !!active().lock],
      ]) {
        root.querySelector("[data-op=" + op + "]").disabled = disabled;
      }
    }
    const layerHint = $("#layer-hint");
    layerHint.textContent = active().lock
      ? "Layer terkunci. Buka kunci untuk mengubah gambarnya."
      : active().protect
        ? containsInk(active().c)
          ? "Kunci transparansi aktif: warna hanya menimpa bagian layer yang sudah berisi gambar. Area kosong tetap transparan."
          : "Layer ini masih kosong. Matikan kunci transparansi untuk menggambar warna dasar terlebih dahulu."
        : "";
    if (active().protect && !active().lock) {
      const unlock = document.createElement("button");
      unlock.type = "button";
      unlock.dataset.op = "unlock-alpha";
      unlock.textContent = "Matikan kunci transparansi";
      layerHint.append(unlock);
    }
    layerHint.hidden = !layerHint.textContent;
    const above = layers.slice(current + 1).filter(l => l.show && l.alpha > 0 && containsInk(l.c));
    const stackHint = $("#stack-hint");
    stackHint.hidden = buyer || !editable || !above.length;
    stackHint.textContent = above.length
      ? `Layer aktif berada di bawah ${above.length} layer bergambar. Coretan bisa tertutup. Pilih layer teratas atau gunakan Coret di atas gambar.`
      : "";
    const drawOver = root.querySelector('[data-op="draw-over"]');
    if (drawOver) {
      drawOver.disabled = layers.length >= 12;
      drawOver.dataset.tip = layers.length >= 12 ? "Maksimal 12 layer. Pilih layer teratas yang bisa digambar." : "Buat layer kosong paling atas agar coretan terlihat dan gambar asli tetap utuh";
    }
    $(".pc-text-settings").hidden = !(active().text && editable && !buyer);
    if (active().text) $("#text-summary").textContent = `${active().text.font} · ${active().text.size} px`;
    for (const k of ["undo", "redo"])
      root.querySelector('[data-op="' + k + '"]').disabled = !(
        k === "undo" ? undo : redo
      ).length;
    message(
      editable
        ? active().name +
            " · " +
            (buyer ? "Kontribusi terpisah" : "Draf di perangkat ini")
        : meta.state === "done"
          ? "Tahap akhir disetujui"
          : "Hanya lihat · " + (buyer ? "Menunggu artis" : "Menunggu pemesan"),
    );
    draw();
  }
  function select(t) {
    tool = t;
    for (const el of root.querySelectorAll('[data-op^="tool:"]')) {
      const chosen = el.dataset.op === "tool:" + t;
      el.classList.toggle("chosen", chosen);
      el.setAttribute("aria-pressed", String(chosen));
      if (chosen) el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    $("#brushname").textContent = tools.find((v) => v[0] === t)[1];
    $(".pc-shape-settings").hidden = !shapeTools.includes(t);
    sheet.style.cursor = t === "Hand" ? "grab" : t === "Type" ? "text" : "crosshair";
    refreshTool();
  }
  function save(changed = true) {
    if (cloud && changed) cloudDirty = true;
    const seq = ++serial;
    $("#saving").textContent = "Menyimpan…";
    $("#saving").dataset.state = "saving";
    const index = current;
    const snapshot = layers.map((l) => ({ ...l, c: encode(l.c) }));
    const key = buyer ? id + ":overlay:" + meta.version : id;
    const state = live ? {} : { ...meta };
    const cloudState = cloud ? { cloudRevision, cloudDirty } : {};
    const job = async () => {
      const pics = await Promise.all(
        snapshot.map(async (l) => ({ ...l, c: await l.c })),
      );
      await storage(
        key,
        buyer ? pics[0].c : { meta: state, layers: pics, current: index, ...cloudState },
      );
      if (!signal.aborted && seq === serial) {
        saved = seq;
        $("#saving").textContent = cloud ? "Draf lokal tersimpan" : "Tersimpan";
        $("#saving").dataset.state = "saved";
      }
    };
    writeQueue = writeQueue.catch(() => {}).then(job);
    writeQueue.catch(() => {
      if (!signal.aborted) {
        $("#saving").textContent = "Gagal menyimpan";
        $("#saving").dataset.state = "error";
        notify(
          "Penyimpanan browser tidak tersedia. Ekspor PNG sebelum keluar.",
        );
      }
    });
    return writeQueue;
  }
  function checkpoint() {
    // Immutable layer references. Only the layer being painted gets copied.
    const old = { layers: layers.map((l) => ({ ...l })), current };
    undo.push(old);
    if (undo.length > 12) undo.shift();
    redo = [];
  }
  function restore(from, to) {
    if (!from.length) return;
    to.push({ layers, current });
    const prev = from.pop();
    layers = prev.layers;
    current = prev.current;
    list();
    save();
  }
  function add(name, pic, properties = {}) {
    if (layers.length >= 12) { notify("Maksimal 12 layer"); return false; }
    dismissWelcome();
    checkpoint();
    layers.push({ ...layer(name, pic), ...properties });
    current = layers.length - 1;
    list();
    save();
    return true;
  }
  function change(operation) {
    checkpoint();
    operation();
    list();
    save();
  }
  function applyPrefs() {
    $(".paint").classList.toggle("pc-dark", prefs.dark);
    const theme = root.querySelector('[data-op="theme"]');
    theme.innerHTML = icon(prefs.dark ? "Sun" : "Moon");
    const themeLabel = prefs.dark ? "Gunakan tema terang" : "Gunakan tema gelap";
    theme.setAttribute("aria-label", themeLabel);
    theme.setAttribute("aria-pressed", String(prefs.dark));
    theme.dataset.tip = themeLabel;
    setPalette(prefs.palette);
    $(".axis").hidden = !prefs.mirror;
    root
      .querySelector("[data-op=mirror]")
      .setAttribute("aria-pressed", String(prefs.mirror));
    root
      .querySelector("[data-op=mirror]")
      .classList.toggle("engaged", prefs.mirror);
    $(".pc-foot-settings").textContent = prefs.penOnly
      ? "Hanya pena"
      : "Pena & sentuh";
    persist();
  }
  applyPrefs();
  colorSet(color);
  select(editable ? "Brush" : "Hand");
  list();
  place();

  function rgbHex(data) {
    return (
      "#" +
      Array.from(data)
        .slice(0, 3)
        .map((n) => n.toString(16).padStart(2, "0"))
        .join("")
    );
  }
  function point(e) {
    const r = sheet.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * W) / r.width,
      y: ((e.clientY - r.top) * H) / r.height,
      p:
        e.pointerType === "pen"
          ? Math.pow(Math.max(0.08, e.pressure), prefs.pressure / 100)
          : 1,
    };
  }
  function flood(p) {
    const g = active().c.getContext("2d"),
      data = g.getImageData(0, 0, W, H),
      pixels = new Uint32Array(data.data.buffer);
    const start = (p.y | 0) * W + (p.x | 0),
      old = pixels[start],
      hex = parseInt(color.slice(1), 16);
    const fill =
      ((Math.round(opacity * 2.55) << 24) |
        ((hex & 255) << 16) |
        (hex & 65280) |
        (hex >> 16)) >>>
      0;
    if (fill === old) return;
    const queue = new Int32Array(W * H);
    let head = 0,
      tail = 0;
    function push(n) {
      if (pixels[n] === old) {
        pixels[n] = fill;
        queue[tail++] = n;
      }
    }
    push(start);
    while (head < tail) {
      const i = queue[head++];
      if (i % W) push(i - 1);
      if (i % W < W - 1) push(i + 1);
      if (i >= W) push(i - W);
      if (i < W * (H - 1)) push(i + W);
    }
    g.putImageData(data, 0, 0);
  }
  const stroke = canvas(),
    ink = stroke.getContext("2d");
  function segment(a, b) {
    dab(a, b);
    if (prefs.mirror) {
      ink.save();
      ink.translate(W, 0);
      ink.scale(-1, 1);
      dab(a, b);
      ink.restore();
    }
  }
  let sprayKey = "",
    spray;
  function dab(a, b) {
    if (shapeTools.includes(tool)) {
      ink.lineWidth = size;
      ink.strokeStyle = color;
      ink.fillStyle = color;
      ink.lineJoin = "round";
      shapePath(ink, tool, a, b, constrained);
      if (shapeStyle !== "stroke") ink.fill();
      if (shapeStyle !== "fill") ink.stroke();
      return;
    }
    if (tool === "SprayCan") {
      if (sprayKey !== color) {
        sprayKey = color;
        spray = canvas(128, 128);
        const g = spray.getContext("2d"),
          f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        f.addColorStop(0, color + "55");
        f.addColorStop(0.45, color + "25");
        f.addColorStop(1, color + "00");
        g.fillStyle = f;
        g.fillRect(0, 0, 128, 128);
      }
      const count = Math.max(
        1,
        Math.ceil(
          Math.hypot(a.x - b.x, a.y - b.y) / Math.max(0.5, size * 0.09),
        ),
      );
      for (let i = 1; i <= count; i++) {
        const t = i / count,
          d = size * (a.p + (b.p - a.p) * t);
        ink.drawImage(
          spray,
          a.x + (b.x - a.x) * t - d / 2,
          a.y + (b.y - a.y) * t - d / 2,
          d,
          d,
        );
      }
      return;
    }
    const r = Math.max(
      0.5,
      size *
        0.5 *
        (tool === "Pencil" ? 0.4 : 1) *
        (tool === "PenTool" ? b.p * b.p : b.p),
    );
    ink.lineCap = "round";
    ink.lineJoin = "round";
    ink.lineWidth = r * 2;
    ink.strokeStyle = color;
    ink.fillStyle = color;
    ink.beginPath();
    ink.moveTo(a.x, a.y);
    ink.lineTo(b.x, b.y);
    ink.stroke();
    if (a === b) {
      ink.beginPath();
      ink.arc(b.x, b.y, r, 0, Math.PI * 2);
      ink.fill();
    }
    if (tool === "Pencil") {
      const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      for (let i = 0; i < len * 3; i++) {
        const t = Math.random();
        ink.fillRect(
          a.x + (b.x - a.x) * t + (Math.random() - 0.5) * r * 4,
          a.y + (b.y - a.y) * t + (Math.random() - 0.5) * r * 4,
          1,
          1,
        );
      }
    }
  }
  function paint() {
    const g = active().c.getContext("2d");
    g.clearRect(0, 0, W, H);
    g.drawImage(gesture.before, 0, 0);
    g.save();
    g.globalAlpha = (opacity / 100) * (tool === "Pencil" ? 0.68 : 1);
    if (tool === "Eraser") g.globalCompositeOperation = "destination-out";
    else if (active().protect) g.globalCompositeOperation = "source-atop";
    g.drawImage(stroke, 0, 0);
    g.restore();
    draw();
  }
  function end(e) {
    if (!gesture || e.pointerId !== gesture.id) return;
    if (gesture.raw && e.type === "pointerup" && !gesture.pan) {
      segment(gesture.last, gesture.raw);
      paint();
    }
    const dirty = !gesture.pan;
    gesture = null;
    if (dirty) {
      list();
      save();
    }
  }
  listen(spaceEl, "pointerdown", (e) => {
    if (e.target.closest("button")) return;
    if (e.pointerType === "pen" && gesture?.touch && gesture.pan) {
      gesture = null;
      fingers.clear();
    }
    if (gesture || pinch || busy || e.button === 2) return;
    let p = point(e);
    if (
      tool === "Hand" ||
      space ||
      e.button === 1 ||
      (prefs.penOnly && e.pointerType === "touch")
    ) {
      spaceEl.setPointerCapture(e.pointerId);
      gesture = {
        id: e.pointerId,
        pan: true,
        touch: e.pointerType === "touch",
        pen: e.pointerType === "pen",
        x: e.clientX - dx,
        y: e.clientY - dy,
      };
      return;
    }
    if (p.x < 0 || p.x >= W || p.y < 0 || p.y >= H) return;
    if (tool === "Pipette") {
      colorSet(rgbHex(ctx.getImageData(p.x, p.y, 1, 1).data));
      select("Brush");
      return;
    }
    if (!editable) return notify("Tahap ini hanya bisa dilihat.");
    if (active().lock)
      return notify("Layer terkunci. Buka kunci untuk menggambar.");
    if (active().protect && (tool === "Eraser" || tool === "PaintBucket"))
      return notify("Nonaktifkan kunci transparansi untuk alat ini.");
    if (!active().show || active().alpha === 0)
      return notify("Tampilkan layer aktif untuk menggambar.");
    if (active().protect && !containsInk(active().c))
      return notify("Layer ini masih kosong. Matikan Kunci transparansi agar bisa menggambar.");
    if (tool === "Type") {
      textEditor(p);
      return;
    }
    dismissWelcome();
    constrained = e.shiftKey;
    checkpoint();
    delete active().text; // Painting on a text layer explicitly rasterizes it.
    const before = active().c;
    active().c = clone(before);
    if (tool === "PaintBucket") {
      flood(p);
      if (prefs.mirror) flood({ ...p, x: W - 1 - Math.floor(p.x) });
      list();
      save();
      return;
    }
    spaceEl.setPointerCapture(e.pointerId);
    gesture = {
      id: e.pointerId,
      first: p,
      last: p,
      before,
      pen: e.pointerType === "pen",
      touch: e.pointerType === "touch",
    };
    ink.clearRect(0, 0, W, H);
    segment(p, p);
    paint();
  });
  listen(spaceEl, "pointermove", (e) => {
    const cursor = $("#cursor"),
      r = spaceEl.getBoundingClientRect(),
      s = Math.max(3, (size * sheet.getBoundingClientRect().width) / W);
    cursor.style.cssText =
      "display:" +
      (tool === "Hand" || tool === "Type" || e.pointerType === "touch" ? "none" : "block") +
      ";left:" +
      (e.clientX - r.x) +
      "px;top:" +
      (e.clientY - r.y) +
      "px;width:" +
      s +
      "px;height:" +
      s +
      "px";
    if (!gesture || gesture.id !== e.pointerId) return;
    if (gesture.pan) {
      dx = e.clientX - gesture.x;
      dy = e.clientY - gesture.y;
      place();
      return;
    }
    const points = e.getCoalescedEvents?.() || [];
    for (const move of points.length ? points : [e]) {
      const p = point(move);
      if (tool === "Slash" || shapeTools.includes(tool)) {
        constrained = e.shiftKey;
        ink.clearRect(0, 0, W, H);
        segment(gesture.first, p);
      } else {
        const raw = { ...p };
        const f = Math.pow(1 - prefs.stabilizer / 110, 1.45),
          old = gesture.last;
        p.x = old.x + (p.x - old.x) * f;
        p.y = old.y + (p.y - old.y) * f;
        p.p = old.p + (p.p - old.p) * Math.max(0.35, f);
        gesture.raw = raw;
        segment(old, p);
      }
      gesture.last = p;
    }
    paint();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    listen(spaceEl, event, end);
  listen(spaceEl, "pointerleave", () => ($("#cursor").style.display = "none"));
  function magnify(amount, x = 0, y = 0) {
    let next = Math.max(0.3, Math.min(8, zoom * amount));
    dx = x - ((x - dx) * next) / zoom;
    dy = y - ((y - dy) * next) / zoom;
    zoom = next;
    place();
  }
  listen(
    spaceEl,
    "wheel",
    (e) => {
      e.preventDefault();
      const r = spaceEl.getBoundingClientRect();
      magnify(
        Math.exp(-e.deltaY * 0.0015),
        e.clientX - r.x - r.width / 2,
        e.clientY - r.y - r.height / 2,
      );
    },
    { passive: false },
  );
  const spectrum = $("#spectrum");
  function pick(e) {
    const r = spectrum.getBoundingClientRect(),
      x = Math.min(299, Math.max(0, (300 * (e.clientX - r.left)) / r.width)),
      y = Math.min(105, Math.max(0, (106 * (e.clientY - r.top)) / r.height));
    colorSet(
      rgbHex(spectrum.getContext("2d").getImageData(x, y, 1, 1).data),
      false,
    );
  }
  listen(spectrum, "pointerdown", (e) => {
    spectrum.setPointerCapture(e.pointerId);
    pick(e);
  });
  listen(spectrum, "pointermove", (e) => {
    if (spectrum.hasPointerCapture(e.pointerId)) pick(e);
  });
  listen($("#hue"), "input", () => {
    colorSet(color, false);
    colorSet(
      rgbHex(spectrum.getContext("2d").getImageData(270, 9, 1, 1).data),
      false,
    );
  });
  listen($("#hex"), "change", (e) =>
    colorSet(/^#[\da-f]{6}$/i.test(e.target.value) ? e.target.value : color),
  );
  listen($("#size"), "input", (e) => {
    size = Number(e.target.value);
    e.target.nextElementSibling.value = size + " px";
    refreshTool();
  });
  listen($("#opacity"), "input", (e) => {
    opacity = Number(e.target.value);
    e.target.nextElementSibling.value = opacity + "%";
    refreshTool();
  });
  if ($("#mode"))
    listen($("#mode"), "change", (e) =>
      change(() => (active().blend = e.target.value)),
    );
  if ($("#alpha")) {
    let original = null;
    listen($("#alpha"), "input", (e) => {
      original ??= active().alpha;
      active().alpha = +e.target.value / 100;
      draw();
    });
    listen($("#alpha"), "change", (e) => {
      if (original == null) return;
      active().alpha = original;
      original = null;
      change(() => (active().alpha = +e.target.value / 100));
    });
  }
  listen($("#imagefile"), "change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    try {
      if (file.size > 20 * 1024 * 1024) throw Error("Gambar maksimal 20 MB.");
      const img = await createImageBitmap(file),
        ratio = Math.min(W / img.width, H / img.height),
        w = img.width * ratio,
        h = img.height * ratio,
        c = canvas();
      c.getContext("2d").drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      img.close();
      if (!signal.aborted) {
        if (add(file.name.slice(0, 70), c)) notify("Gambar diimpor ke layer teratas. Untuk coretan terpisah, pilih Coret di atas gambar.");
      }
    } catch (error) {
      if (!signal.aborted) notify(error.message === "Gambar maksimal 20 MB." ? error.message : "Gambar tidak dapat dibuka.");
    }
  });
  const dialog = $("dialog");
  listen($("#shape-style"), "change", (e) => { shapeStyle = e.target.value; refreshTool(); });
  listen($("#studio-palette"), "change", (e) => { setPalette(e.target.value); persist(); });
  function textEditor(at = null) {
    const editing = !at && !!active().text;
    if (!editable || active().lock || active().protect || !active().show)
      return notify("Pilih layer terlihat yang tidak terkunci.");
    if (!editing && !buyer && layers.length >= 12) return notify("Maksimal 12 layer");
    editText(dialog, {
      editing,
      initial: editing ? { ...active().text } : {
        content: "", font: "Jakarta", size: 64, color, align: "left",
        x: Math.round(at?.x ?? 120), y: Math.round(at?.y ?? 120),
      },
      preview: (view, bitmap) => {
        compose(view, true, editing ? bitmap : null);
        if (!editing) {
          const g = view.getContext("2d");
          g.save(); g.globalAlpha = opacity / 100; g.drawImage(bitmap, 0, 0); g.restore();
        }
      },
      commit: (text, bitmap) => {
        if (editing) change(() => { active().c = bitmap; active().text = text; });
        else if (buyer) change(() => {
          const c = clone(active().c), g = c.getContext("2d");
          g.globalAlpha = opacity / 100; g.drawImage(bitmap, 0, 0); active().c = c;
        });
        else add("Teks: " + text.content.split("\n")[0].slice(0, 36), bitmap, { text, alpha: opacity / 100 });
      },
    });
  }
  function setup() {
    dialog.className = "pc-pop";
    dialog.innerHTML =
      '<div class="row"><h2>Kuas & perangkat</h2>' +
      small("close", "Tutup", "X") +
      '</div><canvas id="brush-test" width="720" height="156"></canvas>' +
      [
        ["stabilizer", "Stabilisasi garis", 0, 90],
        ["pressure", "Kurva tekanan", 35, 200],
      ]
        .map(
          ([k, name, min, max]) =>
            '<label class="pc-range">' +
            name +
            " <output>" +
            prefs[k] +
            '%</output><input type="range" data-pref="' +
            k +
            '" min="' +
            min +
            '" max="' +
            max +
            '" value="' +
            prefs[k] +
            '"></label>',
        )
        .join("") +
      "<small>Kurva rendah memberi garis tebal dengan sentuhan ringan.</small>" +
      [
        ["penOnly", "Hanya pena untuk menggambar"],
        ["mirror", "Simetri vertikal"],
        ["dark", "Ruang kerja gelap"],
      ]
        .map(
          ([k, name]) =>
            '<label class="pc-check"><input data-pref="' +
            k +
            '" type="checkbox" ' +
            (prefs[k] ? "checked" : "") +
            ">" +
            name +
            "</label>",
        )
        .join("") +
      '<p class="pc-hint">Saat mode pena aktif, satu jari menggeser kanvas dan dua jari mengatur zoom. Mouse tetap bisa dipakai.</p>';
    const demo = $("#brush-test"),
      g = demo.getContext("2d");
    function preview() {
      g.fillStyle = color === "#ffffff" ? "#292934" : "#f0eff6";
      g.fillRect(0, 0, 720, 156);
      g.fillStyle = color;
      let y = 78;
      for (let x = 0; x <= 630; x++) {
        y +=
          (78 + 32 * Math.sin(x / 49) + 6 * Math.sin(x * 0.25) - y) *
          (0.04 + (90 - prefs.stabilizer) * 0.008);
        g.beginPath();
        g.arc(
          x + 45,
          y,
          Math.max(
            1,
            Math.sin((x / 630) * Math.PI) ** (prefs.pressure / 100) * 24,
          ),
          0,
          Math.PI * 2,
        );
        g.fill();
      }
    }
    dialog.querySelector("button").onclick = () => dialog.close();
    dialog.querySelectorAll("[data-pref]").forEach(
      (el) =>
        (el.oninput = () => {
          const toggle = el.type === "checkbox";
          prefs[el.dataset.pref] = toggle ? el.checked : +el.value;
          if (!toggle) el.previousElementSibling.value = el.value + "%";
          applyPrefs();
          preview();
        }),
    );
    preview();
    dialog.showModal();
  }
  function ask(title, desc, next, field = false) {
    dialog.innerHTML = `<form><div class="row"><h2>${title}</h2>${small("exit", "Tutup", "X")}</div><p>${desc}</p>${field ? '<label class="field">Catatan<textarea maxlength="1500" placeholder="Tulis pesan untuk ' + (buyer ? "artis" : "pemesan") + '" ' + (buyer ? "required" : "") + "></textarea></label>" : ""}<p role="alert"></p><button class="primary">${title}</button></form>`;
    dialog.className = "";
    dialog.showModal();
    dialog.querySelector("[data-op=exit]").onclick = () => dialog.close();
    dialog.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (busy) return;
      const text = dialog.querySelector("textarea")?.value.trim() || "";
      if (field && buyer && !text) {
        dialog.querySelector("[role=alert]").textContent =
          "Tulis catatan revisi dulu.";
        return;
      }
      busy = true;
      e.submitter.disabled = true;
      try {
        await next(text);
        dialog.close();
      } catch (err) {
        dialog.querySelector("[role=alert]").textContent = err.message;
      } finally {
        busy = false;
        e.submitter.disabled = false;
      }
    };
  }
  async function publish(kind, text) {
    const form = new FormData();
    form.set("versi", meta.version);
    if (kind === "submit") {
      const pic = canvas(800, 600);
      compose(pic, false);
      const preview = await blob(pic);
      form.set("gambar", preview, "preview.png");
      form.set("catatanArtis", text);
      form.set("tahap", stages[meta.step].toUpperCase());
      if (live && meta.step === 3) {
        const final = canvas();
        compose(final, false);
        form.set("fileFinal", await blob(final), "final.png");
      }
    } else if (kind === "revision") {
      form.set("catatanBuyer", text);
      form.set("gambar", await blob(active().c), "masukan.png");
    }
    await writeQueue;
    if (live) {
      await call(
        "orders/" +
          arg +
          "/" +
          { submit: "progress", approve: "approve", revision: "revise" }[kind],
        kind === "approve" ? { versi: meta.version } : form,
      );
    } else {
      const data = (await storage(id)) || { meta: { ...meta } };
      const m = data.meta;
      if (
        m.version !== meta.version ||
        (buyer && m.state !== "review" && !meta.sampleOnly) ||
        (!buyer && m.state !== "draw")
      )
        throw Error("Versi sudah berubah. Muat ulang studio.");
      if (kind === "submit") {
        data.layers = await Promise.all(
          layers.map(async (l) => ({ ...l, c: await blob(l.c) })),
        );
        data.current = current;
        m.previous = m.preview;
        m.preview = form.get("gambar");
        m.version++;
        m.state = "review";
        m.overlay = null;
        m.artist = text;
        m.buyer = "";
      } else if (kind === "revision") {
        m.overlay = form.get("gambar");
        m.buyer = text;
        m.revisions++;
        m.state = "draw";
      } else {
        m.state = m.step === 3 ? "done" : "draw";
        if (m.step < 3) m.step++;
        m.revisions = 0;
        m.overlay = null;
        m.buyer = "";
      }
      await storage(id, data);
      // The list only needs a compact status, never a copy of the artwork.
      try {
        localStorage.setItem(
          "kom7-canvas-" + id,
          JSON.stringify({
            step: m.step,
            state: m.state,
            revision: Boolean(m.buyer),
          }),
        );
      } catch {}
    }
    notify(
      kind === "submit"
        ? "Progres dikirim"
        : kind === "approve"
          ? "Tahap disetujui"
          : "Masukan terkirim",
    );
    if (live || (kind === "approve" && meta.step === 3))
      refresh();
    else location.hash = (buyer ? "kanvas" : "tinjau") + suffix;
  }
  async function run(code) {
    if (busy || gesture || dialog.open || screenPicking) return;
    const [op, value] = code.split(":"),
      n = +value;
    if (op === "options") setup();
    if (op === "screen-color") return screenColor();
    if (op === "copy-color") {
      try {
        await navigator.clipboard.writeText(color.toUpperCase());
        if (!signal.aborted) notify("Kode warna " + color.toUpperCase() + " disalin.");
      } catch {
        if (!signal.aborted) {
          togglePanel(true, false);
          $("#hex").focus(); $("#hex").select();
          notify("Kode warna dipilih. Tekan Ctrl+C atau gunakan menu Salin.");
        }
      }
    }
    if (op === "theme") { prefs.dark = !prefs.dark; applyPrefs(); }
    if (op === "start-drawing") { dismissWelcome(); select("Brush"); }
    if (op === "preset" && [4, 12, 24, 64].includes(n)) {
      $("#size").value = n;
      $("#size").dispatchEvent(new Event("input"));
    }
    if (op === "shortcuts") shortcutHelp(dialog);
    if (op === "edit-text" && active().text) textEditor();
    if (op === "cloud-save" && cloud) {
      if (!cloudDirty) return notify("Versi ini sudah tersimpan di cloud.");
      busy = true;
      const button = root.querySelector('[data-op="cloud-save"]');
      button.disabled = true;
      try {
        const draftSerial = serial;
        cloudRevision = await cloud.save(await pack(layers, current, encode), cloudRevision);
        cloudDirty = serial !== draftSerial;
        if (!signal.aborted) {
          save(false);
          notify("Gambar tersimpan di cloud.");
        }
      } catch (error) {
        if (!signal.aborted) {
          dialog.className = "pc-pop";
          dialog.innerHTML = '<div class="row"><h2>Gambar belum tersimpan</h2>' +
            small("exit", "Tutup", "X") + "</div><p>" + html(error.message) + "</p>";
          dialog.querySelector("button").onclick = () => dialog.close();
          dialog.showModal();
        }
      } finally {
        busy = false;
        button.disabled = false;
      }
      return;
    }
    if (op === "mirror") {
      prefs.mirror = !prefs.mirror;
      applyPrefs();
    }
    if (op === "focus") {
      const focused = $(".paint").classList.toggle("pc-focus");
      $(focused ? ".pc-unfocus" : '.pc-controls [data-op="focus"]').focus({
        preventScroll: true,
      });
    }
    if (op === "devices" && !buyer)
      devices({
        dialog,
        editable,
        title,
        encodeProject: () => pack(layers, current, encode),
        decode,
        replace: async (next) => {
          checkpoint();
          layers = next.layers;
          current = next.current;
          list();
          await save();
        },
      });
    if (op === "tool") {
      select(value);
      if ($(".pc-side").classList.contains("expanded"))
        togglePanel(false, false);
    }
    if (op === "color") colorSet(value);
    if (op === "panel" || op === "palette") {
      if (op === "palette" && !$(".pc-toggle").offsetWidth) {
        $("#hex").select();
        return;
      }
      const opening = !$(".pc-side").classList.contains("expanded");
      togglePanel(opening);
      if (opening) {
        const panel = $(".pc-side");
        const target =
          op === "palette" ? $(".pc-color") : $(".pc-color").nextElementSibling;
        panel.scrollTop = Math.max(
          0,
          target.offsetTop - $(".pc-sidebar-head").offsetHeight,
        );
      }
    }
    if (op === "minus" || op === "plus") magnify(op === "minus" ? 0.8 : 1.25);
    if (op === "fit") {
      zoom = 1;
      dx = dy = 0;
      place();
    }
    if (op === "pick" && layers[n]) {
      current = n;
      list();
      root
        .querySelector(`[data-op="pick:${n}"]`)
        ?.focus({ preventScroll: true });
    }
    if (op === "eye") {
      if (value === "overlay") overlayVisible = !overlayVisible;
      else layers[n].show = !layers[n].show;
      list();
      root
        .querySelector(`[data-op="eye:${value}"]`)
        ?.focus({ preventScroll: true });
      if (editable && !buyer) save();
    }
    if (op === "download" && !buyer) {
      exportImage(dialog, { title, render: (target, transparent) => compose(target, false, null, transparent) });
    }
    if (op === "refresh") refresh();
    if (op === "compare") {
      const previous = await decode(compareSrc).catch(() => null);
      if (!previous) return notify("Versi lama tidak tersedia.");
      dialog.className = "wide";
      dialog.innerHTML =
        '<div class="row"><h2>Bandingkan versi</h2>' +
        small("exit", "Tutup", "X") +
        '</div><div class="row"><b>Sebelumnya</b><b>Sekarang</b></div><canvas id="difference" width="1600" height="1200"></canvas><input type="range" aria-label="Batas perbandingan" id="divider" min="0" max="100" value="50">';
      dialog.querySelector("button").onclick = () => dialog.close();
      const target = $("#difference"),
        slider = $("#divider"),
        g = target.getContext("2d");
      function compare() {
        const x = Math.round((+slider.value * W) / 100);
        compose(target, false);
        if (buyer) g.drawImage(base, 0, 0);
        g.save();
        g.beginPath();
        g.rect(0, 0, x, H);
        g.clip();
        g.drawImage(previous, 0, 0);
        g.restore();
        g.fillStyle = "#6547e8";
        g.fillRect(x - 3, 0, 6, H);
      }
      slider.oninput = compare;
      compare();
      dialog.showModal();
    }
    if (op === "info")
      notify(
        meta.state === "done"
          ? "Semua tahap sudah disetujui."
          : buyer
            ? "Belum ada versi untuk disetujui."
            : "Menunggu keputusan pemesan.",
      );
    if (op === "approve")
      ask(
        "Setujui tahap",
        "Coretan pemesan tidak masuk ke karya. " +
          (meta.step === 3
            ? "Lanjut ke pelunasan."
            : "Setelah disetujui, tahap ini tidak bisa direvisi lagi."),
        () => publish("approve", ""),
      );
    if (!editable) return;
    if (op === "transform") {
      if (active().lock || active().protect || !active().show)
        return notify("Pilih layer yang terlihat dan tidak terkunci.");
      transformLayer(
        dialog,
        active().c,
        (target, work) => compose(target, true, work),
        (work) => change(() => { active().c = work; delete active().text; }),
      );
    }
    if (op === "undo") restore(undo, redo);
    if (op === "redo") restore(redo, undo);
    if (op === "revision")
      ask(
        "Kirim revisi",
        "Coretan dan catatan dikirim sebagai masukan terpisah. Memakai satu dari " +
          left +
          " revisi.",
        (text) => publish("revision", text),
        true,
      );
    if (op === "reset") {
      ask(
        buyer ? "Hapus semua coretan?" : "Reset kanvas?",
        buyer
          ? "Semua coretanmu pada kanvas ini akan dihapus. Gambar asli artis tetap ada. Kamu dapat membatalkannya dengan Undo selama studio ini masih terbuka."
          : `Semua ${layers.length} layer pada kanvas ini akan diganti dengan satu layer kosong, termasuk layer tersembunyi dan terkunci. Kamu dapat membatalkannya dengan Undo selama studio ini masih terbuka. File proyek dan progres yang sudah dikirim tidak dihapus.`,
        async () => {
          change(() => {
            layers = [layer(buyer ? "Masukan saya" : "Gambar 1")];
            current = 0;
          });
          dismissWelcome();
          await writeQueue;
          notify(buyer ? "Coretan dihapus. Undo untuk mengembalikan." : "Kanvas dikosongkan. Undo untuk mengembalikan.");
        },
      );
      dialog.classList.add("pc-reset-confirm");
      const confirm = dialog.querySelector("form > .primary");
      confirm.textContent = buyer ? "Hapus coretan" : "Hapus semua gambar";
      const cancel = dialog.querySelector('[data-op="exit"]');
      cancel.textContent = "Batal";
      cancel.classList.add("pc-reset-cancel");
      cancel.setAttribute("aria-label", "Batal");
      cancel.focus();
    }
    if (buyer) return;
    if (op === "draw-over" && editable) {
      if (layers.length >= 12) return notify("Maksimal 12 layer. Pilih layer teratas yang bisa digambar.");
      add("Coretan di atas");
      select("Brush");
      togglePanel(false, false);
      notify("Layer coretan paling atas siap. Gambar asli tetap utuh.");
    }
    if (
      op === "submit" &&
      !layers.some(
        (l) =>
          l.show &&
          l.alpha > 0 &&
          new Uint32Array(
            l.c.getContext("2d").getImageData(0, 0, W, H).data.buffer,
          ).some((p) => p !== 0),
      )
    )
      return notify("Gambar sesuatu sebelum mengirim progres.");
    if (op === "submit")
      ask(
        "Kirim progres",
        "Semua layer yang terlihat akan dikirim sebagai pratinjau. Layer masukan pemesan tidak disertakan." +
          (meta.step === 3 && live ? " File penuh disimpan sampai lunas." : ""),
        (text) => publish("submit", text),
        true,
      );
    if (op === "lock") change(() => (active().lock = !active().lock));
    if (op === "protect") change(() => (active().protect = !active().protect));
    if (op === "unlock-alpha" && active().protect) change(() => (active().protect = false));
    if (op === "rename") {
      dialog.className = "";
      dialog.innerHTML = `<form><div class="row"><h2>Ubah nama layer</h2>${small("exit", "Tutup", "X")}</div>
        <label class="field">Nama layer<input autofocus required maxlength="50" value="${html(active().name)}"></label>
        <button class="primary">Simpan nama</button></form>`;
      const field = dialog.querySelector("input");
      field.oninput = () => field.setCustomValidity("");
      dialog.querySelector("[data-op=exit]").onclick = () => dialog.close();
      dialog.querySelector("form").onsubmit = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const name = field.value.trim();
        if (!name) {
          field.setCustomValidity("Isi nama layer.");
          return field.reportValidity();
        }
        if (active().name !== name) change(() => (active().name = name));
        dialog.close();
      };
      dialog.showModal();
      field.select();
    }
    if (active().lock && ["clear", "remove"].includes(op))
      return notify("Buka kunci layer dahulu.");
    if (op === "import") $("#imagefile").click();
    if (op === "add") add("Gambar " + (layers.length + 1));
    if (op === "accept") {
      if (layers.length >= 12) return notify("Maksimal 12 layer");
      if (layers.length < 12) {
        overlayVisible = false;
        add("Dari pemesan", clone(overlay));
      }
    }
    if (op === "copy") {
      if (layers.length >= 12) return notify("Maksimal 12 layer");
      change(() => {
        layers.splice(current + 1, 0, {
          ...active(),
          name: "Salinan",
          lock: false,
          c: clone(active().c),
        });
        current++;
      });
    }
    if (op === "remove" && layers.length === 1)
      notify("Sisakan satu layer. Gunakan Bersihkan untuk mengosongkannya.");
    if (op === "remove" && layers.length > 1)
      change(() => {
        layers.splice(current, 1);
        current = Math.min(current, layers.length - 1);
      });
    if (op === "clear") change(() => { active().c = canvas(); delete active().text; });
    if (op === "up" || op === "down") {
      const j = current + (op === "up" ? 1 : -1);
      if (layers[j])
        change(() => {
          [layers[current], layers[j]] = [layers[j], layers[current]];
          current = j;
        });
    }
  }
  function togglePanel(open, focus = true) {
    $(".pc-side").classList.toggle("expanded", open);
    $(".pc-toggle").setAttribute("aria-expanded", String(open));
    if (focus)
      $(open ? ".pc-sidebar-head button" : ".pc-toggle").focus({
        preventScroll: true,
      });
  }
  $(".pc-toggle").setAttribute("aria-controls", "drawing-panel");
  $(".pc-toggle").setAttribute("aria-expanded", "false");
  $(".roles .chosen")?.setAttribute("aria-current", "page");
  listen(root, "click", (e) => {
    const el = e.target.closest("[data-op]");
    if (el) run(el.dataset.op).catch((err) => notify(err.message));
  });
  listen(window, "keydown", (e) => {
    if (dialog.open || e.target.matches("input,textarea,select") || gesture)
      return;
    if (
      e.key.toLowerCase() === "g" &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.repeat
    ) {
      e.preventDefault();
      run("focus");
      return;
    }
    if (e.key === "Escape") {
      if ($(".paint").classList.contains("pc-focus")) run("focus");
      else if ($(".pc-side").classList.contains("expanded")) togglePanel(false);
    }
    if (e.key === "[" || e.key === "]") {
      const range = $("#size");
      range.value =
        size + (e.key === "[" ? -1 : 1) * Math.max(1, Math.round(size * 0.1));
      range.dispatchEvent(new Event("input"));
      return;
    }
    const k = e.key.toUpperCase();
    if (k === " " && !e.target.closest("button,a")) {
      space = true;
      e.preventDefault();
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      if (k === "Z" || k === "Y") {
        e.preventDefault();
        run(k === "Y" || e.shiftKey ? "redo" : "undo");
      }
      return;
    }
    if (k === "V") { e.preventDefault(); run("transform"); }
    if (e.key === "?") { e.preventDefault(); run("shortcuts"); }
    const t = tools.find((v) => v[2] === k);
    if (t) select(t[0]);
  });
  listen(window, "keyup", (e) => {
    if (e.key === " ") space = false;
  });
  listen(window, "blur", () => (space = false));
  listen(window, "beforeunload", (e) => {
    if (saved < serial) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}
export function openPaint(root, route, arg, src, project, integration) {
    const controller = new AbortController();
    root.innerHTML = '<p class="pc-loading">Menyiapkan kanvas…</p>';
    init(root, route, arg, controller, src, project, integration).catch((err) => {
      if (!controller.signal.aborted)
        root.innerHTML =
          '<main class="pc-login"><h1>Studio</h1><p>' +
          html(err.message) +
          '</p><a href="' + html(integration?.back ?? "#jelajah") + '">Kembali ke Komisio</a></main>';
    });
    return () => controller.abort();
}
