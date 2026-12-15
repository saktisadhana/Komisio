import { shapePath } from "./editor-tools.js";

export const studioPalettes = {
  Komisio: [
    "#272332",
    "#ffffff",
    "#6547e8",
    "#b9a4ff",
    "#eee7ff",
    "#287d73",
    "#bce1d2",
    "#f4bd71",
    "#e77d75",
    "#bd6197",
  ],
  Senja: [
    "#342536",
    "#fff4e6",
    "#654366",
    "#a75d67",
    "#df7d66",
    "#f1ac7b",
    "#f3d7a5",
    "#d9a8b8",
    "#8d8fab",
    "#4d617b",
  ],
  Hutan: [
    "#1b3732",
    "#f3f4e7",
    "#3a6b55",
    "#7b9b77",
    "#b6c4a1",
    "#d8d2a3",
    "#c19466",
    "#a6614d",
    "#7a9191",
    "#c8dddd",
  ],
  Monokrom: [
    "#18181b",
    "#ffffff",
    "#303038",
    "#494953",
    "#62626c",
    "#7b7b87",
    "#9696a1",
    "#b6b6be",
    "#d7d7de",
    "#ededf1",
  ],
};

export const toolDescriptions = {
  Brush: "Goresan lembut untuk ide yang mengalir.",
  Pencil: "Tekstur ringan untuk sketsa pertamamu.",
  PenTool: "Garis tegas dengan respons tekanan pena.",
  SprayCan: "Bangun warna dan bayangan secara perlahan.",
  Eraser: "Hapus bagian di layer yang sedang dipilih.",
  Square: "Seret persegi. Tahan Shift untuk bentuk proporsional.",
  Circle: "Seret elips. Tahan Shift untuk lingkaran.",
  Triangle: "Bangun komposisi dengan bentuk segitiga.",
  Star: "Satu aksen kecil untuk ide yang besar.",
  Type: "Klik kanvas, lalu tulis dengan gayamu sendiri.",
  PaintBucket: "Isi area berwarna serupa di layer aktif.",
  Pipette: "Klik warna pada kanvas. Untuk area lain, gunakan Ambil warna layar di Properti warna.",
  Slash: "Seret dari satu titik ke titik lainnya.",
  Hand: "Geser ruang kerja. Scroll untuk mengatur zoom.",
};

export function toolPreview(target, { tool, color, size, opacity, fill }) {
  const g = target.getContext("2d"),
    w = target.width,
    h = target.height;
  g.clearRect(0, 0, w, h);
  g.save();
  g.globalAlpha = opacity / 100;
  g.fillStyle = g.strokeStyle = color;
  g.lineCap = g.lineJoin = "round";
  g.lineWidth = Math.max(1, Math.min(28, size / 2));
  if (["Square", "Circle", "Triangle", "Star"].includes(tool)) {
    shapePath(g, tool, { x: w / 2 - 32, y: 18 }, { x: w / 2 + 32, y: h - 18 });
    if (fill !== "stroke") g.fill();
    if (fill !== "fill") g.stroke();
  } else if (tool === "Type") {
    g.font = "italic 48px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("Aa", w / 2, h / 2);
  } else if (["PaintBucket", "Pipette"].includes(tool)) {
    g.beginPath();
    g.arc(w / 2, h / 2, 22, 0, Math.PI * 2);
    g.fill();
  } else {
    if (tool === "SprayCan") {
      g.shadowColor = color;
      g.shadowBlur = 14;
    }
    if (tool === "Eraser" || tool === "Hand") g.setLineDash([4, 9]);
    if (tool === "Pencil") g.globalAlpha *= 0.65;
    g.beginPath();
    g.moveTo(28, h * 0.66);
    if (tool === "Slash") g.lineTo(w - 28, h * 0.34);
    else
      g.bezierCurveTo(w * 0.32, -h * 0.12, w * 0.63, h * 1.05, w - 28, h * 0.3);
    g.stroke();
  }
  g.restore();
}

export function setupTooltips(root, signal) {
  const tip = root.querySelector(".pc-tooltip");
  let active;
  const hide = () => {
    tip.hidden = true;
    active?.removeAttribute("aria-describedby");
    active = null;
  };
  function show(event) {
    const button = event.target.closest?.("button[data-tip]");
    if (!button || button.disabled || button === active) return;
    hide();
    active = button;
    const match = button.dataset.tip.match(/^(.*?)\s*\(([^)]+)\)$/);
    tip.querySelector("span").textContent = match
      ? match[1]
      : button.dataset.tip;
    const key = tip.querySelector("kbd");
    key.hidden = !match;
    key.textContent = match?.[2] ?? "";
    tip.hidden = false;
    const anchor = button.getBoundingClientRect(),
      box = tip.getBoundingClientRect();
    tip.style.left =
      Math.max(
        10,
        Math.min(
          innerWidth - box.width - 10,
          anchor.x + anchor.width / 2 - box.width / 2,
        ),
      ) + "px";
    tip.style.top =
      (anchor.y > box.height + 12
        ? anchor.y - box.height - 9
        : anchor.bottom + 9) + "px";
    button.setAttribute("aria-describedby", tip.id);
  }
  for (const type of ["pointerover", "focusin"])
    root.addEventListener(type, show, { signal });
  for (const type of ["pointerout", "focusout"])
    root.addEventListener(
      type,
      (e) => {
        if (!active?.contains(e.relatedTarget)) hide();
      },
      { signal },
    );
  window.addEventListener("pointerdown", hide, { signal });
  window.addEventListener("resize", hide, { signal });
}
