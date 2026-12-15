// Reference images belong to the workspace, never to the exported artwork.
const limit = 6;
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export async function referencePanel(
  panel,
  { root, host, signal, load, save },
) {
  let stored;
  try {
    stored = await load();
  } catch {
    /* References are optional. */
  }
  if (signal.aborted) return { toggle() {}, isSaving: () => false };
  let entries = (Array.isArray(stored?.entries) ? stored.entries : [])
    .slice(0, limit)
    .filter(
      (e) =>
        e.blob instanceof Blob &&
        e.blob.size <= 8 * 1024 * 1024 &&
        ["image/png", "image/jpeg", "image/webp"].includes(e.blob.type),
    )
    .map((e) => ({
      name: String(e.name).slice(0, 80),
      blob: e.blob,
      url: URL.createObjectURL(e.blob),
    }));
  let current = Math.max(
    0,
    Math.min(
      entries.length - 1,
      Number.isInteger(stored?.current) ? stored.current : 0,
    ),
  );
  let opened = !!stored?.opened,
    grey = !!stored?.grey,
    zoom = 1,
    dx = 0,
    dy = 0;
  let position = null,
    working = false,
    writeQueue = Promise.resolve();
  let revision = 0,
    saved = 0;
  const parent = host;
  panel.innerHTML = `<div class="pc-ref-heading"><button type="button" class="pc-ref-drag" aria-label="Pindahkan panel referensi"><span aria-hidden="true">⠿</span><strong>Referensi</strong><small id="ref-count"></small></button><button type="button" data-ref="close" aria-label="Tutup referensi">×</button></div>
    <div class="pc-ref-body"><div class="pc-ref-empty"><span aria-hidden="true">▧</span><strong>Gambar acuanmu, di sini.</strong><p>Lihat referensi sambil menggambar. Tidak ikut masuk ke karya.</p></div>
    <div class="pc-ref-thumbs" aria-label="Daftar referensi"></div>
    <div class="pc-ref-view" tabindex="0" aria-label="Pratinjau referensi"><img draggable="false" alt=""></div>
    <p class="pc-ref-name"></p><div class="pc-ref-controls"><label>Zoom<input type="range" min="100" max="300" value="100" aria-label="Zoom referensi"></label><button type="button" data-ref="fit">Pas</button><button type="button" data-ref="remove" aria-label="Hapus referensi ini">Hapus</button></div>
    <label class="pc-ref-grey"><input type="checkbox">Hitam-putih</label>
    <button type="button" class="outline pc-ref-add" data-ref="add">+ Tambah referensi</button><input type="file" accept="image/png,image/jpeg,image/webp" hidden>
    <p class="pc-ref-feedback" role="status"></p><small class="pc-ref-note">Disimpan di browser ini. Tidak ikut diekspor.</small></div>`;
  const find = (q) => panel.querySelector(q),
    image = find(".pc-ref-view img"),
    view = image.parentElement;
  const listen = (el, type, fn, options = {}) =>
    el.addEventListener(type, fn, { ...options, signal });
  function persist() {
    const seq = ++revision;
    const data = {
      entries: entries.map(({ name, blob }) => ({ name, blob })),
      current,
      opened,
      grey,
    };
    writeQueue = writeQueue
      .catch(() => {})
      .then(() => save(data))
      .then(() => {
        saved = seq;
        if (!signal.aborted && seq === revision)
          find(".pc-ref-feedback").textContent =
            "Referensi tersimpan di browser.";
      });
    writeQueue.catch(() => {
      if (!signal.aborted)
        find(".pc-ref-feedback").textContent =
          "Referensi belum tersimpan. Penyimpanan browser tidak tersedia.";
    });
  }
  function fitPosition() {
    if (!opened) return;
    panel.style.maxHeight = Math.max(70, parent.clientHeight - 20) + "px";
    const w = panel.offsetWidth,
      h = panel.offsetHeight;
    const origin = position || { x: parent.clientWidth - w - 14, y: 48 };
    const x = Math.max(8, Math.min(parent.clientWidth - w - 8, origin.x));
    const y = Math.max(8, Math.min(parent.clientHeight - h - 8, origin.y));
    panel.style.left = parent.offsetLeft + x + "px";
    panel.style.top = parent.offsetTop + y + "px";
  }
  function transform() {
    image.style.transform = `translate(${dx}px, ${dy}px) scale(${zoom})`;
    image.style.filter = grey ? "grayscale(1)" : "none";
    find('[type="range"]').value = Math.round(zoom * 100);
  }
  function render() {
    const entry = entries[current],
      hasImage = !!entry;
    panel.hidden = !opened;
    find("#ref-count").textContent = `${entries.length}/${limit}`;
    for (const el of root.querySelectorAll('[data-op="references"]')) {
      el.setAttribute("aria-expanded", String(opened));
      el.classList.toggle("engaged", opened);
      if (el.classList.contains("outline")) {
        const label = opened ? "Tutup referensi" : "Buka referensi";
        el.querySelector("span").textContent = label;
        el.setAttribute("aria-label", label);
        el.dataset.tip = label;
      }
    }
    const counter = root.querySelector("#reference-count");
    if (counter)
      counter.textContent = entries.length
        ? entries.length + " gambar acuan"
        : "Pisahkan acuan dari karya";
    find(".pc-ref-empty").hidden = hasImage;
    for (const selector of [
      ".pc-ref-view",
      ".pc-ref-name",
      ".pc-ref-controls",
      ".pc-ref-grey",
      ".pc-ref-thumbs",
    ])
      find(selector).hidden = !hasImage;
    find('[data-ref="add"]').disabled = working || entries.length >= limit;
    find('[data-ref="add"]').textContent =
      entries.length >= limit ? "Maksimal 6 referensi" : "+ Tambah referensi";
    find('[data-ref="remove"]').disabled = working;
    find(".pc-ref-thumbs").innerHTML = entries
      .map(
        (e, i) =>
          `<button type="button" data-index="${i}" aria-label="Pilih referensi ${escape(e.name)}" aria-pressed="${i === current}"><img src="${e.url}" alt=""></button>`,
      )
      .join("");
    find(".pc-ref-name").textContent = entry?.name || "";
    if (entry) {
      image.src = entry.url;
      image.alt = "Referensi: " + entry.name;
    } else {
      image.removeAttribute("src");
      image.alt = "";
    }
    find('[type="checkbox"]').checked = grey;
    transform();
    fitPosition();
  }
  function fit() {
    zoom = 1;
    dx = dy = 0;
    transform();
  }
  function toggle() {
    opened = !opened;
    render();
    persist();
  }
  listen(panel, "click", (e) => {
    const button = e.target.closest("button");
    if (!button || button.disabled) return;
    if (button.dataset.ref === "close") toggle();
    if (button.dataset.ref === "add") find('[type="file"]').click();
    if (button.dataset.ref === "fit") fit();
    if (button.dataset.ref === "remove") {
      URL.revokeObjectURL(entries[current].url);
      entries.splice(current, 1);
      current = Math.max(0, current - 1);
      fit();
      render();
      persist();
    }
    if (button.dataset.index !== undefined) {
      current = Number(button.dataset.index);
      fit();
      render();
      persist();
    }
  });
  listen(find('[type="range"]'), "input", (e) => {
    zoom = Number(e.target.value) / 100;
    transform();
  });
  listen(find('[type="checkbox"]'), "change", (e) => {
    grey = e.target.checked;
    transform();
    persist();
  });
  listen(find('[type="file"]'), "change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || working) return;
    working = true;
    render();
    find(".pc-ref-feedback").textContent = "Menyiapkan referensi…";
    try {
      if (entries.length >= limit)
        throw Error("Maksimal 6 referensi per kanvas.");
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
        throw Error("Gunakan gambar PNG, JPG, atau WebP.");
      if (file.size > 20 * 1024 * 1024)
        throw Error("Gambar referensi maksimal 20 MB.");
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
      const thumb = document.createElement("canvas");
      thumb.width = Math.max(1, Math.round(bitmap.width * scale));
      thumb.height = Math.max(1, Math.round(bitmap.height * scale));
      const g = thumb.getContext("2d");
      g.fillStyle = "white";
      g.fillRect(0, 0, thumb.width, thumb.height);
      g.drawImage(bitmap, 0, 0, thumb.width, thumb.height);
      bitmap.close();
      const blob = await new Promise((resolve) =>
        thumb.toBlob(resolve, "image/jpeg", 0.9),
      );
      if (signal.aborted) return;
      if (!blob) throw Error("Gambar referensi tidak dapat dibuka.");
      entries.push({
        name: file.name.slice(0, 80),
        blob,
        url: URL.createObjectURL(blob),
      });
      current = entries.length - 1;
      fit();
      persist();
      find(".pc-ref-feedback").textContent =
        "Referensi ditambahkan. Karyamu tidak berubah.";
    } catch (err) {
      if (!signal.aborted)
        find(".pc-ref-feedback").textContent =
          err.message || "Gambar referensi tidak dapat dibuka.";
    } finally {
      working = false;
      if (!signal.aborted) render();
    }
  });
  let pan = null,
    drag = null;
  listen(view, "pointerdown", (e) => {
    if (e.button !== 0 || !entries.length) return;
    view.setPointerCapture(e.pointerId);
    pan = { id: e.pointerId, x: e.clientX - dx, y: e.clientY - dy };
  });
  listen(view, "pointermove", (e) => {
    if (pan?.id !== e.pointerId) return;
    dx = Math.max(
      -view.clientWidth,
      Math.min(view.clientWidth, e.clientX - pan.x),
    );
    dy = Math.max(
      -view.clientHeight,
      Math.min(view.clientHeight, e.clientY - pan.y),
    );
    transform();
  });
  listen(view, "lostpointercapture", () => {
    pan = null;
  });
  const handle = find(".pc-ref-drag");
  listen(handle, "pointerdown", (e) => {
    if (e.button !== 0) return;
    handle.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX - panel.offsetLeft + parent.offsetLeft,
      y: e.clientY - panel.offsetTop + parent.offsetTop,
    };
  });
  listen(handle, "pointermove", (e) => {
    if (drag?.id !== e.pointerId) return;
    position = { x: e.clientX - drag.x, y: e.clientY - drag.y };
    fitPosition();
  });
  listen(handle, "lostpointercapture", () => {
    drag = null;
  });
  listen(handle, "keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
      return;
    e.preventDefault();
    e.stopPropagation();
    const step = e.shiftKey ? 20 : 5;
    position = {
      x:
        panel.offsetLeft -
        parent.offsetLeft +
        (e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0),
      y:
        panel.offsetTop -
        parent.offsetTop +
        (e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0),
    };
    fitPosition();
  });
  // Pointer and wheel gestures here must never reach the drawing surface.
  for (const type of [
    "pointerdown",
    "pointermove",
    "pointerup",
    "pointercancel",
    "wheel",
    "keydown",
  ])
    listen(panel, type, (e) => e.stopPropagation());
  listen(panel, "pointerenter", () => {
    root.querySelector("#cursor").style.display = "none";
  });
  const resize = new ResizeObserver(fitPosition);
  resize.observe(parent);
  signal.addEventListener(
    "abort",
    () => {
      resize.disconnect();
      entries.forEach((e) => URL.revokeObjectURL(e.url));
    },
    { once: true },
  );
  render();
  return { toggle, isSaving: () => working || revision !== saved };
}
