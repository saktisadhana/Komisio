// The archive contains only layer pixels and properties. No account tokens or order decisions.
import { normalizeText } from "./editor-tools.js";
const limit = 96 * 1024 * 1024;
export const blendModes = {
  "source-over": "Normal",
  multiply: "Multiply",
  screen: "Screen",
  overlay: "Overlay",
  "soft-light": "Soft light",
  "hard-light": "Hard light",
  darken: "Darken",
  lighten: "Lighten",
  difference: "Difference",
  color: "Color",
  "color-dodge": "Color dodge",
  "color-burn": "Color burn",
};
let key = "";
if (location.pathname === "/studio") {
  const match = location.hash.match(/^#pair=([a-f0-9]{48})$/);
  if (match) {
    sessionStorage.setItem("komisio-peer", match[1]);
    history.replaceState(null, "", "/studio#bebas");
  }
  key = sessionStorage.getItem("komisio-peer") || "";
}
export const paired = !!key;
let version = 0;
async function transfer(method, body) {
  const response = await fetch("/transfer", {
    method,
    body,
    headers: { Authorization: "Bearer " + key, "If-Match": String(version) },
  });
  if (response.status === 409)
    throw Error(
      "Versi lain sudah dikirim. Simpan proyek ini ke file sebelum mengambil versi terbaru.",
    );
  if (response.status === 403) throw Error("Sesi berakhir. Pindai QR baru.");
  if (response.status === 204)
    throw Error("Belum ada kiriman. Pilih Kirim layer di perangkat asal.");
  if (!response.ok)
    throw Error("Transfer gagal. Pastikan sesi laptop masih aktif.");
  const number = Number(response.headers.get("X-Version"));
  return { number, file: method === "GET" ? await response.blob() : null };
}
export async function pack(layers, current, encode) {
  const files = await Promise.all(layers.map((l) => encode(l.c)));
  const manifest = layers.map(
    ({ name, alpha, show, blend, lock, protect, text }, i) => ({
      name,
      alpha,
      show,
      blend,
      lock,
      protect,
      ...(normalizeText(text) ? { text: normalizeText(text) } : {}),
      size: files[i].size,
    }),
  );
  const header = new TextEncoder().encode(
    JSON.stringify({ current, manifest }),
  );
  if (header.length + 11 >= 65536) throw Error("Metadata proyek terlalu besar.");
  const file = new Blob(
    ["KMS01", String(header.length).padStart(6, "0"), header, ...files],
    { type: "application/octet-stream" },
  );
  if (file.size > limit) throw Error("Proyek melebihi 96 MB.");
  return file;
}
export async function unpack(file, decode) {
  function ensure(condition) {
    if (!condition) throw Error("Berkas .komisio rusak atau tidak didukung.");
  }
  ensure(file.size <= limit);
  const signature = await file.slice(0, 11).text();
  ensure(/^KMS01\d{6}$/.test(signature));
  let cursor = 11 + Number(signature.slice(5));
  ensure(cursor < 65536);
  const { current, manifest } = JSON.parse(await file.slice(11, cursor).text());
  ensure(
    Array.isArray(manifest) &&
      manifest.length &&
      manifest.length <= 12 &&
      Number.isInteger(current) &&
      current >= 0 &&
      current < manifest.length,
  );
  const layers = [];
  for (const l of manifest) {
    ensure(
      Number.isSafeInteger(l.size) &&
        l.size > 32 &&
        cursor + l.size <= file.size,
    );
    const png = file.slice(cursor, cursor + l.size, "image/png");
    cursor += l.size;
    const bytes = new DataView(await png.slice(0, 24).arrayBuffer());
    ensure(
      bytes.getUint32(0) === 0x89504e47 &&
        bytes.getUint32(16) === 1600 &&
        bytes.getUint32(20) === 1200,
    );
    ensure(
      typeof l.name === "string" &&
        l.name.length <= 80 &&
        Number.isFinite(l.alpha) &&
        l.alpha >= 0 &&
        l.alpha <= 1,
    );
    layers.push({
      name: l.name,
      alpha: l.alpha,
      show: !!l.show,
      blend: Object.hasOwn(blendModes, l.blend) ? l.blend : "source-over",
      lock: !!l.lock,
      protect: !!l.protect,
      ...(normalizeText(l.text) ? { text: normalizeText(l.text) } : {}),
      c: await decode(png),
    });
  }
  ensure(cursor === file.size);
  return { current, layers };
}
export function devices({
  dialog,
  encodeProject,
  decode,
  replace,
  title,
  editable,
}) {
  dialog.className = "pc-pop";
  dialog.innerHTML = `<div class="row"><h2>Perangkat & proyek</h2><button type="button" aria-label="Tutup" data-close>×</button></div>
 ${
   paired
     ? `<p>Kirim semua layer ke sesi Wi-Fi. Ambil versi terakhir sebelum berpindah perangkat. Sesi ini untuk perangkat artis sendiri.</p>
 <div class="pc-pair-actions"><button class="primary" data-push>Kirim layer</button>${editable ? '<button class="outline" data-pull>Ambil layer</button>' : ""}</div>
 ${location.hostname === "127.0.0.1" ? '<a class="text" href="/" target="_blank" rel="noopener">Tampilkan QR di laptop ↗</a>' : ""}`
     : "<p>Di laptop Windows, buka <b>Perangkat.cmd</b> untuk memulai sesi QR. Simpan proyek ini dan buka filenya di sesi tersebut. Gunakan jaringan Wi-Fi tepercaya.</p>"
 }
 <div class="pc-pair-actions"><button class="outline" data-export>Simpan .komisio</button>${editable ? '<button class="outline" data-import>Buka file</button>' : ""}</div>
 <input hidden type="file" accept=".komisio"><p class="pc-feedback" role="status"></p>`;
  const find = (q) => dialog.querySelector(q),
    form = find("[role=status]"),
    say = (s) => (form.textContent = s);
  const work = async (fn) => {
    const buttons = dialog.querySelectorAll("button");
    buttons.forEach((el) => (el.disabled = true));
    say("Memproses layer…");
    try {
      await fn();
    } catch (e) {
      say(e.message);
    } finally {
      buttons.forEach((el) => (el.disabled = false));
    }
  };
  find("[data-close]").onclick = () => dialog.close();
  find("[data-export]").onclick = () =>
    work(async () => {
      const url = URL.createObjectURL(await encodeProject()),
        a = document.createElement("a");
      a.href = url;
      a.download = title + ".komisio";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      say("File proyek siap.");
    });
  async function load(file, number) {
    const next = await unpack(file, decode);
    if (!dialog.open || !form.isConnected) return;
    say("");
    const panel = document.createElement("div");
    panel.className = "replace-project";
    panel.innerHTML = `<h3>Buka ${next.layers.length} layer?</h3>
      <p>Semua isi kanvas dan draf lokal ini akan diganti. Simpan proyek sekarang jika masih diperlukan.</p>
      <div class="pc-pair-actions"><button class="outline" data-keep>Batal</button>
      <button class="primary" data-replace>Ganti kanvas</button></div>`;
    dialog.append(panel);
    const replaceCanvas = await new Promise((resolve) => {
      function decide(value) {
        dialog.removeEventListener("close", cancel);
        resolve(value);
      }
      const cancel = () => decide(false);
      dialog.addEventListener("close", cancel, { once: true });
      panel.querySelector("[data-keep]").onclick = cancel;
      panel.querySelector("[data-replace]").onclick = () => decide(true);
      panel.querySelector("[data-keep]").focus();
    });
    panel.remove();
    if (!form.isConnected || !dialog.open) return;
    if (!replaceCanvas) {
      say("Kanvas tidak diubah.");
      return;
    }
    await replace(next);
    if (number) version = number;
    say("Layer dibuka.");
    dialog.close();
  }
  const picker = find("input");
  if (editable) {
    find("[data-import]").onclick = () => picker.click();
    picker.onchange = () => {
      const file = picker.files[0];
      picker.value = "";
      if (file) work(() => load(file));
    };
  }
  if (paired) {
    find("[data-push]").onclick = () =>
      work(async () => {
        const next = await transfer("PUT", await encodeProject());
        version = next.number;
        say(
          "Versi " +
            version +
            " terkirim. Pilih Ambil layer di perangkat lain.",
        );
      });
    if (editable)
      find("[data-pull]").onclick = () =>
        work(async () => {
          const { number, file } = await transfer("GET");
          await load(file, number);
        });
  }
  dialog.showModal();
}
