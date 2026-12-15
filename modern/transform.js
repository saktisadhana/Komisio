// Preview a move on a separate bitmap. Commit once, so undo is atomic.
export function transformLayer(dialog, source, composite, commit) {
  const w = source.width,
    h = source.height;
  dialog.className = "pc-transform";
  dialog.innerHTML = `<div class="row"><h2>Transformasi</h2><button type="button" data-x="close" aria-label="Batal">Batal</button></div>
 <div class="pc-transform-grid"><div class="pc-transform-stage"><canvas width="${w}" height="${h}"></canvas></div>
 <div class="pc-transform-options">
 <div class="pc-pair-actions"><button data-x="box" class="outline">Pilih area</button><button data-x="all" class="outline">Semua</button></div>
 <p>Seret untuk memindahkan area di layer aktif.</p>
 <label>Skala <output>100%</output><input aria-label="Skala transformasi" type="range" min="10" max="300" value="100"></label>
 <label>Putaran <output>0°</output><input aria-label="Putaran transformasi" type="range" min="-180" max="180" value="0"></label>
 <label class="pc-check"><input type="checkbox" data-x="flip">Balik horizontal</label>
 <label class="pc-check"><input type="checkbox" data-x="flip-y">Balik vertikal</label>
 <label class="pc-check"><input type="checkbox" data-x="copy">Pertahankan aslinya</label>
 <button class="primary" data-x="apply">Terapkan</button></div></div>`;
  const view = dialog.querySelector("canvas"),
    g = view.getContext("2d"),
    work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const ctx = work.getContext("2d");
  const find = (name) => dialog.querySelector('[data-x="' + name + '"]');
  const [scale, angle] = dialog.querySelectorAll("input[type=range]");
  let box = { x: 0, y: 0, w, h },
    tx = 0,
    ty = 0,
    picking = false,
    start = null;
  const draw = () => {
    const factor = +scale.value / 100,
      rotation = (+angle.value * Math.PI) / 180;
    scale.previousElementSibling.value = scale.value + "%";
    angle.previousElementSibling.value = angle.value + "°";
    const cx = box.x + box.w / 2 + tx,
      cy = box.y + box.h / 2 + ty;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0);
    if (!find("copy").checked) ctx.clearRect(box.x, box.y, box.w, box.h);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.scale(find("flip").checked ? -factor : factor, find("flip-y").checked ? -factor : factor);
    ctx.drawImage(
      source,
      box.x,
      box.y,
      box.w,
      box.h,
      -box.w / 2,
      -box.h / 2,
      box.w,
      box.h,
    );
    ctx.restore();
    composite(view, work);
    g.save();
    g.translate(cx, cy);
    g.rotate(rotation);
    g.lineWidth = 4;
    g.strokeStyle = "#6547e8";
    g.setLineDash([14, 9]);
    const a = box.w * factor,
      b = box.h * factor;
    g.strokeRect(-a / 2, -b / 2, a, b);
    g.restore();
  };
  function reset(select) {
    tx = ty = 0;
    scale.value = 100;
    angle.value = 0;
    find("flip").checked = false;
    find("flip-y").checked = false;
    box = { x: 0, y: 0, w, h };
    mode(select);
    draw();
  }
  function mode(select) {
    picking = select;
    find("box").classList.toggle("engaged", select);
    dialog.querySelector("p").textContent = select
      ? "Seret kotak di kanvas untuk memilih bagian yang akan diubah."
      : "Seret untuk memindahkan area di layer aktif.";
    view.style.cursor = select ? "crosshair" : "move";
  }
  function point(e) {
    const r = view.getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(w, Math.round(((e.clientX - r.left) * w) / r.width)),
      ),
      y: Math.max(
        0,
        Math.min(h, Math.round(((e.clientY - r.top) * h) / r.height)),
      ),
    };
  }
  view.onpointerdown = (e) => {
    if (start) return;
    view.setPointerCapture(e.pointerId);
    start = { ...point(e), tx, ty, id: e.pointerId };
  };
  view.onpointermove = (e) => {
    if (start?.id !== e.pointerId) return;
    const { x, y } = point(e);
    if (picking)
      box = {
        x: Math.min(x, start.x),
        y: Math.min(y, start.y),
        w: Math.max(1, Math.abs(x - start.x)),
        h: Math.max(1, Math.abs(y - start.y)),
      };
    else {
      tx = start.tx + x - start.x;
      ty = start.ty + y - start.y;
    }
    draw();
  };
  view.onlostpointercapture = (e) => {
    if (start?.id !== e.pointerId) return;
    start = null;
    mode(false);
  };
  dialog.querySelectorAll("input").forEach((n) => (n.oninput = draw));
  find("close").onclick = () => dialog.close();
  find("box").onclick = () => reset(true);
  find("all").onclick = () => reset(false);
  find("apply").onclick = () => {
    if (start) return;
    commit(work);
    dialog.close();
  };
  reset(false);
  dialog.showModal();
}
