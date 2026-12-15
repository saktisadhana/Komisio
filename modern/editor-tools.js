// Studio-specific tools. Text is kept alongside its bitmap so .komisio files
// remain compatible with older studios, while new studios can edit the text.
export const fonts = {
  Jakarta: "Jakarta, sans-serif",
  "sans-serif": "Arial, sans-serif",
  serif: "Georgia, serif",
  monospace: "monospace",
};
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function normalizeText(value) {
  if (
    !value ||
    typeof value.content !== "string" ||
    value.content.length > 1000 ||
    !Object.hasOwn(fonts, value.font) ||
    !["left", "center", "right"].includes(value.align) ||
    !/^#[a-f\d]{6}$/i.test(value.color) ||
    !Number.isFinite(value.size) ||
    value.size < 8 ||
    value.size > 320 ||
    !Number.isFinite(value.x) ||
    value.x < 0 ||
    value.x > 1600 ||
    !Number.isFinite(value.y) ||
    value.y < 0 ||
    value.y > 1200
  )
    return null;
  return {
    content: value.content,
    font: value.font,
    size: value.size,
    color: value.color,
    align: value.align,
    x: value.x,
    y: value.y,
    bold: !!value.bold,
    italic: !!value.italic,
  };
}

export function renderText(target, text) {
  const g = target.getContext("2d");
  g.clearRect(0, 0, target.width, target.height);
  g.fillStyle = text.color;
  g.font = `${text.italic ? "italic " : ""}${text.bold ? "700" : "400"} ${text.size}px ${fonts[text.font]}`;
  g.textAlign = text.align;
  g.textBaseline = "top";
  text.content
    .split("\n")
    .forEach((line, i) =>
      g.fillText(line, text.x, text.y + i * text.size * 1.3),
    );
}

export function shapePath(g, tool, a, b, constrain = false) {
  let dx = b.x - a.x,
    dy = b.y - a.y;
  if (constrain) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = (dx < 0 ? -1 : 1) * side;
    dy = (dy < 0 ? -1 : 1) * side;
  }
  const cx = a.x + dx / 2,
    cy = a.y + dy / 2;
  g.beginPath();
  if (tool === "Square") g.rect(a.x, a.y, dx, dy);
  else if (tool === "Circle")
    g.ellipse(cx, cy, Math.abs(dx / 2), Math.abs(dy / 2), 0, 0, Math.PI * 2);
  else {
    const star = tool === "Star",
      points = star ? 10 : 3;
    for (let i = 0; i < points; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / points;
      const inner = star && i % 2 ? 0.44 : 1;
      const x = cx + Math.cos(angle) * Math.abs(dx / 2) * inner;
      const y = cy + Math.sin(angle) * Math.abs(dy / 2) * inner;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
  }
}

export function editText(
  dialog,
  { initial, editing = false, preview, commit },
) {
  dialog.className = "pc-transform pc-text-editor";
  dialog.innerHTML = `<form>
    <div class="row"><h2>${editing ? "Edit teks" : "Tambah teks"}</h2><button type="button" data-close>Batal</button></div>
    <div class="pc-transform-grid"><div class="pc-transform-stage"><canvas width="1600" height="1200" aria-label="Pratinjau teks"></canvas></div>
    <div class="pc-transform-options">
      <label>Isi teks<textarea name="content" required maxlength="1000" rows="4"></textarea></label>
      <label>Font<select name="font">${Object.keys(fonts)
        .map(
          (f) =>
            `<option value="${f}">${f === "Jakarta" ? "Plus Jakarta Sans" : f}</option>`,
        )
        .join("")}</select></label>
      <div class="pc-field-grid"><label>Ukuran (px)<input name="size" type="number" min="8" max="320" required></label>
      <label>Warna<input name="color" type="color"></label></div>
      <label>Perataan<select name="align"><option value="left">Kiri</option><option value="center">Tengah</option><option value="right">Kanan</option></select></label>
      <div class="pc-field-grid"><label>Posisi X<input name="x" type="number" min="0" max="1600" required></label>
      <label>Posisi Y<input name="y" type="number" min="0" max="1200" required></label></div>
      <label class="pc-check"><input name="bold" type="checkbox">Tebal</label>
      <label class="pc-check"><input name="italic" type="checkbox">Miring</label>
      <p>Posisi dihitung dari kiri atas kanvas. Klik pratinjau untuk memindahkan teks.</p>
      <p role="alert"></p><button class="primary" type="submit">Terapkan teks</button>
    </div></div></form>`;
  const form = dialog.querySelector("form"),
    view = dialog.querySelector("canvas");
  const values = initial ?? {
    content: "",
    font: "Jakarta",
    size: 64,
    color: "#6547e8",
    align: "left",
    x: 120,
    y: 120,
  };
  for (const [key, value] of Object.entries(values)) {
    const input = form.elements.namedItem(key);
    if (!input) continue;
    if (input.type === "checkbox") input.checked = !!value;
    else input.value = value;
  }
  const read = () =>
    normalizeText(
      Object.fromEntries(
        [...form.elements]
          .filter((el) => el.name)
          .map((el) => [
            el.name,
            el.type === "checkbox"
              ? el.checked
              : el.type === "number"
                ? el.valueAsNumber
                : el.value,
          ]),
      ),
    );
  const bitmap = document.createElement("canvas");
  bitmap.width = 1600;
  bitmap.height = 1200;
  function draw() {
    const text = read();
    if (!text) return;
    renderText(bitmap, text);
    preview(view, bitmap);
  }
  form.oninput = draw;
  view.onpointerdown = (e) => {
    const r = view.getBoundingClientRect();
    form.elements.x.value = Math.max(
      0,
      Math.min(1600, Math.round(((e.clientX - r.x) / r.width) * 1600)),
    );
    form.elements.y.value = Math.max(
      0,
      Math.min(1200, Math.round(((e.clientY - r.y) / r.height) * 1200)),
    );
    draw();
  };
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  form.onsubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = read();
    if (!text || !text.content.trim()) {
      dialog.querySelector("[role=alert]").textContent =
        "Isi teks dan periksa nilai pengaturannya.";
      return;
    }
    renderText(bitmap, text);
    commit(text, bitmap);
    dialog.close();
  };
  draw();
  dialog.showModal();
  form.elements.content.focus();
}

export function downloadFile(file, name) {
  const url = URL.createObjectURL(file),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function exportImage(dialog, { title, render }) {
  dialog.className = "pc-pop pc-export";
  dialog.innerHTML = `<form><div class="row"><h2>Ekspor gambar</h2><button type="button" data-close>Batal</button></div>
    <p>Gabungkan layer yang terlihat. Masukan pemesan tidak disertakan.</p>
    <label>Format<select name="format"><option value="png">PNG</option><option value="jpeg">JPG</option><option value="webp">WebP</option></select></label>
    <label>Ukuran<select name="scale"><option value="1">1× — 1600 × 1200</option><option value="2">2× — 3200 × 2400</option></select></label>
    <label class="pc-check"><input name="transparent" type="checkbox">Latar transparan</label>
    <p class="pc-export-note">Ekspor 2× memperbesar piksel; tidak menambahkan detail.</p>
    <p role="status"></p><button type="submit" class="primary">Unduh gambar</button></form>`;
  const form = dialog.querySelector("form"),
    { format, transparent, scale } = form.elements;
  format.onchange = () => {
    transparent.disabled = format.value === "jpeg";
    if (transparent.disabled) transparent.checked = false;
  };
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const button = form.querySelector("[type=submit]"),
      status = form.querySelector("[role=status]");
    button.disabled = true;
    try {
      const target = document.createElement("canvas");
      target.width = 1600 * Number(scale.value);
      target.height = 1200 * Number(scale.value);
      render(target, transparent.checked && format.value !== "jpeg");
      const mime = "image/" + format.value;
      const file = await new Promise((resolve) =>
        target.toBlob(resolve, mime, 0.92),
      );
      if (!file || file.type !== mime)
        throw Error("Format ini tidak didukung browser. Pilih PNG.");
      downloadFile(
        file,
        title + "." + (format.value === "jpeg" ? "jpg" : format.value),
      );
      status.textContent = "Gambar siap diunduh.";
    } catch (err) {
      status.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  dialog.showModal();
}

export function shortcutHelp(dialog) {
  const rows = [
    ["B / P / I / A", "Kuas / pensil / pena / airbrush"],
    ["E / F / K", "Penghapus / isi warna / pipet"],
    ["R / O / U / S", "Persegi / elips / segitiga / bintang"],
    ["T / V", "Teks / seleksi dan transformasi"],
    ["Shift + seret", "Bentuk proporsional"],
    ["H / Spasi + seret", "Geser kanvas"],
    ["Ctrl atau ⌘ + Z", "Urungkan"],
    ["Ctrl atau ⌘ + Shift + Z", "Ulangi"],
    ["[ / ]", "Ukuran kuas"],
    ["G / Esc", "Mode fokus / keluar"],
    ["?", "Panduan pintasan"],
  ];
  dialog.className = "pc-pop";
  dialog.innerHTML = `<div class="row"><h2>Pintasan studio</h2><button type="button" data-close>Tutup</button></div>
    <dl class="pc-shortcuts">${rows.map(([key, label]) => `<div><dt><kbd>${escape(key)}</kbd></dt><dd>${label}</dd></div>`).join("")}</dl>`;
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  dialog.showModal();
}
