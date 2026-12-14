const $ = (s) => document.querySelector(s);
const I = (name, size = 19) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  icons[name] +
  "</svg>";
const logo =
  '<a href="#jelajah" class="logo" aria-label="Komisio"><svg width="36" height="36" viewBox="0 0 40 40"><path fill="#6547e8" d="M3 10Q3 4 9 4H15V18L26 6Q28 4 32 4H39L25 20L39 36H29Q26 36 24 34L15 24V30Q15 36 9 36H3Z"/><path fill="white" d="M15 11Q15 20 24 20Q15 20 15 29Q15 20 6 20Q15 20 15 11"/></svg>komisio</a>';
const art = (i, cls = "") =>
  `<span class="art ${cls}" data-img="${i}" style="--col:${i >= 6 ? 2 : 3};--x:${i >= 6 ? (i - 6) % 2 : i % 3};--y:${i >= 6 ? Math.floor((i - 6) / 2) : Math.floor(i / 3)}"><img alt="${i >= 6 ? stages[i - 6] : items[i][0]}" src="assets/${i >= 6 ? "work" : "gallery"}.png"></span>`;
const items = [
  ["Potret anime", "Rina Ilustrasi", 200, "Anime", 1],
  ["Lanskap gouache", "Bima Art", 150, "Lanskap", 2],
  ["Chibi hewan", "Rina Ilustrasi", 100, "Chibi", 1],
  ["Potret floral", "Rina Ilustrasi", 350, "Semi-realis", 1],
  ["Kota dalam piksel", "Bima Art", 150, "Pixel art", 2],
  ["Maskot kucing", "Bima Art", 80, "Kartun", 2],
];
const stages = ["Sketsa", "Lineart", "Pewarnaan", "Final"];
const cats = [
  "Semua",
  "Anime",
  "Semi-realis",
  "Chibi",
  "Lanskap",
  "Pixel art",
  "Kartun",
];
const money = (v) => "Rp" + (1000 * v).toLocaleString("id-ID");
const avatar = (i = 5) => art(i, "avatar");
const btn = (text, act, c = "", icon = "") =>
  `<button type="button" class="${c}" data-act="${act}">${icon ? I(icon) : ""}${text}</button>`;
const iconBtn = (name, act, label, c = "") =>
  `<button class="icon ${c}" data-act="${act}" aria-label="${label}" title="${label}">${I(name, 21)}</button>`;
const link = (label, to, c = "", icon = "") =>
  `<a class="${c}" href="#${to}">${icon ? I(icon) : ""}${label}</a>`;
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem("kom7-" + k)) ?? d;
  } catch {
    return d;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem("kom7-" + k, JSON.stringify(v));
  } catch {}
};
let fav = read("fav", [2]),
  cat = "Semua",
  query = "",
  sort = "",
  price = 0,
  page = "",
  idx = 0,
  shown = 1,
  stage = 1,
  quota = 2,
  note = "",
  tab = 0,
  filter = "",
  status = "review",
  pending = read("orders", []),
  task = 0;
const navLinks = [
  ["Jelajah", "jelajah", "Compass"],
  ["Pesanan", "pesanan", "ShoppingBag"],
  ["Tersimpan", "tersimpan", "Heart"],
];
function nav(active) {
  const links = navLinks
    .map(([s, t, n]) => link(s, t, t === active ? "active" : "", n))
    .join("");
  return `<header><div class="wrap top">${logo}<nav>${links}</nav><div class="tools">${["jelajah", "tersimpan"].includes(page) ? `<label class="search">${I("Search")}<input type="search" id="query" aria-label="Cari karya atau artis" placeholder="Cari karya atau artis" value="${esc(query)}"><kbd>/</kbd></label>` : ""}${iconBtn("Bell", "notif", "Notifikasi", "bell")}<button class="profile" data-act="account" aria-label="Menu akun">${avatar()}${I("ChevronDown", 16)}</button></div></div></header><nav class="mobile">${links}</nav>`;
}
function studioBanner() {
  const local =
    location.protocol === "file:" || location.pathname === "/studio";
  return `<section class="paint-hero"><div class="sculpt" aria-hidden="true"></div>
    <h2>Studio Komisio</h2>
    <p>Gambar dan tinjau revisi bersama di satu kanvas.</p>
    <div class="hero-actions">${link("Buka kanvas", "kanvas", "", "PenLine")}
      ${local ? link("Gambar bebas", "bebas") : link("Masuk studio", "akun-studio")}</div></section>`;
}
function gallery() {
  return (
    nav(page) +
    `<main class="wrap gallery">${page === "jelajah" ? studioBanner() : ""}<div class="row heading"><h1>${page === "tersimpan" ? "Tersimpan" : "Jelajah komisi"}</h1>${link("Meja artis", "studio", "switch", "PanelsTopLeft")}</div>
<div class="categories"><div class="scroll">${cats.map((s, i) => btn(s, "cat:" + i, "pill " + (cat === s ? "on" : ""), i ? "" : "LayoutGrid")).join("")}</div>${btn("Filter", "filter", "outline filter " + (price !== 0 || sort ? "purple" : ""), "SlidersHorizontal")}</div><div id="count" class="sr-only" role="status"></div><section class="grid" id="results" aria-label="Daftar karya">${cards()}</section></main>`
  );
}
function markSelection(selector, activeClass) {
  document
    .querySelectorAll(selector)
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.classList.contains(activeClass))),
    );
}
function updateGallery() {
  document
    .querySelectorAll(".pill")
    .forEach((b, i) => b.classList.toggle("on", cats[i] === cat));
  markSelection(".pill", "on");
  $(".filter").classList.toggle("purple", Boolean(price || sort));
  $("#results").innerHTML = cards();
  $("#count").textContent =
    document.querySelectorAll(".card").length + " karya ditemukan";
}
function cards() {
  const ids = items
    .map((_, i) => i)
    .filter(
      (i) =>
        (page !== "tersimpan" || fav.includes(i)) &&
        (cat === "Semua" || items[i][3] === cat) &&
        (!price || items[i][2] <= price) &&
        items[i].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
    );
  if (sort)
    ids.sort((a, b) => (items[a][2] - items[b][2]) * (sort === "low" ? 1 : -1));
  return (
    ids
      .map((i) => {
        const [s, a, p, , slots] = items[i];
        return `<article class="card"><a href="#paket/${i}">${art(i, "cover")}<div class="row title"><h3>${s}</h3><strong>${money(p)}</strong></div><div class="by">${avatar(a === "Bima Art" ? 4 : 3)}${a}<span class="slots"><i></i>${slots} slot</span></div></a>${heart(i)}</article>`;
      })
      .join("") ||
    `<div class="empty"><h2>${page === "tersimpan" && !fav.length ? "Belum ada karya tersimpan" : "Tidak ada karya yang cocok"}</h2>${page === "tersimpan" && !fav.length ? link("Lihat karya", "jelajah", "primary") : btn("Reset pencarian", "reset", "outline")}</div>`
  );
}
function heart(i) {
  return iconBtn(
    "Heart",
    "fav:" + i,
    fav.includes(i) ? "Hapus dari tersimpan" : "Simpan karya",
    "heart " + (fav.includes(i) ? "saved" : ""),
  );
}
const back = (s, t) => link(s, t, "back", "ArrowLeft");
const pair = (s, v) => `<div class="pair"><span>${s}</span><b>${v}</b></div>`;
const message = (t, ic = "Info") =>
  `<div class="message">${I(ic)}<span>${t}</span></div>`;
const who = (a = "Rina Ilustrasi", s = "Ilustrator") =>
  `<div class="who">${avatar(a === "Rina Ilustrasi" ? 3 : 4)}<div><b>${a}</b><small>${s}</small></div></div>`;
const statusLabel = (s, c = "") => `<span class="badge ${c}">${s}</span>`;
function progressLabel(project) {
  const m = read("canvas-" + (project ? "order:" + project.key : "demo"), null);
  if (!m) return project ? "Sketsa · Menunggu artis" : "";
  const phase =
    m.state === "done"
      ? "Disetujui"
      : m.state === "review"
        ? "Siap ditinjau"
        : m.revision
          ? "Dalam revisi"
          : "Menunggu artis";
  return stages[m.step] + " · " + phase;
}
function orders() {
  return (
    nav("pesanan") +
    `<main class="wrap narrow">${back("Jelajah", "jelajah")}<h1>Pesanan saya</h1>
${pending.map((p, i) => `<section class="order">${art(p.id)}<div>${statusLabel(p.active ? progressLabel(p) : "Diajukan")}<h2>${esc(p.title)}</h2><p>${items[p.id][1]}${p.cost ? " · " + money(p.cost) : ""}</p><div class="pc-projects">${btn("Lihat brief", "pending:" + i, "outline")}${p.active ? link("Buka kanvas", "tinjau/" + p.key, "primary") : btn("Simulasi terima DP", "start:" + i, "primary")}</div></div></section>`).join("")}
<section class="order">${art(6 + stage)}<div>${statusLabel(status === "done" ? "Selesai" : status === "balance" ? "Menunggu pelunasan" : status === "review" ? "Menunggu review" : "Menunggu artis")}<h2>Angin sore</h2><p>Rina Ilustrasi &nbsp; / &nbsp; ${stages[stage]}</p>${status !== "done" ? pair("Posisi antrean", "1 dari 5") + pair("Estimasi selesai", "23 Des 2026") : ""}<div class="pc-projects">${link(status === "review" ? "Tinjau " + stages[stage].toLowerCase() : "Lihat pesanan", "review", "primary")}${link(progressLabel() ? "Buka kanvas" : "Beri masukan", "tinjau", "outline", "PenLine")}</div>${progressLabel() ? `<small class="canvas-status">Kanvas lokal · ${progressLabel()}</small>` : ""}</div></section></main>`
  );
}
const notes = [
  "Aku coba pose menyamping supaya arah anginnya terlihat. Bagaimana menurutmu?",
  "Coba cek posisi headphone dan arah rambutnya, ya. Kalau sudah pas, aku lanjut mewarnai.",
  "Merah jaketnya sengaja aku buat kontras dengan langit. Gimana menurutmu?",
  "Detail awan dan pantulan cahaya sudah selesai. Coba cek sekali lagi, ya.",
];
function review() {
  const now = shown === stage,
    reviewing = now && status === "review";
  return (
    nav("pesanan") +
    `<main class="wrap review">${back("Pesanan saya", "pesanan")}<div class="row reviewtitle"><h1>Angin sore</h1><span class="sub">#0142</span></div>
<div class="split"><section class="visual"><div class="preview">${art(6 + shown)}${iconBtn("Maximize2", "zoom", "Perbesar karya", "zoom")}</div>
<div class="progress">${stages.map((s, j) => `<button data-act="stage:${j}" class="${j === shown ? "current" : ""}" ${j > stage ? "disabled" : ""}>${j < stage || status === "done" ? I("CircleCheck", 17) : '<span class="num">' + (j + 1) + "</span>"}${s}</button>`).join("")}</div></section>
<section class="details"><div class="row"><h2>${reviewing ? "Tinjau " : ""}${reviewing ? stages[shown].toLowerCase() : stages[shown]}</h2>${stage > 0 ? btn("Bandingkan", "compare", "text", "Columns2") : ""}</div>
<div class="quote">${who("Rina Ilustrasi", "Halfbody dengan latar")}<p>${notes[shown]}</p>${reviewing ? link("Beri masukan di kanvas", "tinjau", "text", "PenLine") : ""}</div>
${!now ? message("Tahap ini sudah kamu setujui.", "CircleCheck") + btn("Kembali ke " + stages[stage], "stage:" + stage, "primary full") : reviewing ? `<div class="facts">${pair("Batas review", ["12", "15", "19", "22"][stage] + " Des, 18.00 WIB")}${pair("Sisa revisi", quota + " dari 2")}${pair("Antrean", "1 dari 5")}${pair("Estimasi selesai", "23 Des 2026")}</div><p class="hint">Setelah batas review, Rina bisa menyetujui tahap ini tanpa konfirmasimu.</p><div class="actions">${quota ? btn("Minta revisi", "revise", "outline", "MessageSquare") : ""}${btn("Setujui", "approve", "primary", "Check")}</div>` : waiting()}
</section></div></main>`
  );
}
function waiting() {
  if (status === "balance")
    return (
      pair("Total pesanan", money(250)) +
      pair("DP terverifikasi", money(125)) +
      pair("Sisa pelunasan", money(125)) +
      message("File penuh terbuka setelah Rina memverifikasi pelunasan.") +
      btn("Kirim bukti pelunasan", "transfer", "primary full")
    );
  if (status === "done")
    return (
      message("Lunas. Pesanan selesai.", "CircleCheck") +
      btn("Unduh contoh final", "download", "primary full", "Download")
    );
  return (
    message(
      status === "sent"
        ? "Bukti pelunasan sedang diperiksa Rina."
        : status === "revision"
          ? "Catatan terkirim. Sisa revisi tahap ini " + quota + " dari 2."
          : "Disetujui. Rina akan mengirim " +
            stages[stage + 1].toLowerCase() +
            ".",
      "CircleCheck",
    ) +
    (status === "revision" ? "<p>" + esc(note) + "</p>" : "") +
    btn(
      status === "sent" ? "Demo verifikasi artis" : "Demo update dari Rina",
      "advance",
      "outline full",
    )
  );
}
const jobs = [
  [
    0,
    "Angin sore",
    "Andi Pratama",
    "Lineart",
    "Terlambat 1 hari",
    "Buka kanvas",
  ],
  [2, "Mochi", "Sari Lestari", "Menunggu DP", "Hari ini, 14.00", "Periksa DP"],
  [
    3,
    "Lili putih",
    "Dewi Anggraini",
    "Diajukan",
    "Hari ini, 17.00",
    "Tinjau brief",
  ],
  [5, "Soda pop", "Andi Pratama", "Final", "Besok, 10.00", "Periksa pelunasan"],
  [1, "Bukit musim panas", "Sari Lestari", "Sketsa", "17 Des", "Lihat progres"],
  [4, "Jalan pulang", "Dewi Anggraini", "Pewarnaan", "19 Des", "Lihat progres"],
];
let finished = new Set(),
  prices = [100, 200, 350, 50],
  slot = 5,
  earned = 825;
function desk() {
  const canvas = read("canvas-demo", null);
  if (canvas) {
    jobs[0][3] = stages[canvas.step];
    if (canvas.state === "draw") finished.delete(0);
    else finished.add(0);
  }
  const side = [
    ["studio", "Meja kerja", "LayoutDashboard"],
    ["kanvas", "Studio gambar", "PenLine"],
    ["antrean", "Pesanan", "ShoppingBag"],
    ["harga", "Paket & tambahan", "Package"],
    ["rekap", "Rekap", "ChartNoAxesColumn"],
  ];
  return `<div class="desk"><aside>${logo}<div class="identity">${who("Rina Ilustrasi", "Akun artis")}</div><nav>${side.map(([t, s, ic], i) => link(`<span class="wide-label">${s}</span><span class="short-label">${["Meja", "Kanvas", "Pesanan", "Paket", "Rekap"][i]}</span>`, t, page === t ? "active" : "", ic)).join("")}</nav>${link("Mode pembeli", "jelajah", "back", "ArrowLeftRight")}</aside>
<main><div class="row heading"><h1>${side.find((v) => v[0] === page)[1]}</h1>${iconBtn("Bell", "notif", "Notifikasi", "bell")}</div>
${
  page === "studio"
    ? pending
        .filter((p) => p.active)
        .map((p) =>
          link(
            esc(p.title) + " · " + progressLabel(p),
            "kanvas/" + p.key,
            "outline pc-entry",
            "PenLine",
          ),
        )
        .join("")
    : ""
}
${
  page === "harga"
    ? packages()
    : `<section class="stats">${[
        ["Slot terisi", slot + " / 6", "Layers"],
        [
          "Perlu tindakan",
          4 - [...finished].filter((n) => n < 4).length,
          "Inbox",
        ],
        ["Terlambat", finished.has(0) ? 0 : 1, "Clock3"],
        ["Terverifikasi", money(earned), "Wallet"],
      ]
        .map(
          ([s, v, ic], i) =>
            `<div><span>${I(ic, 17)}${s}</span><strong class="${i === 2 ? "late" : ""}">${v}</strong>${i === 0 ? '<div class="meter">' + Array.from({ length: 6 }, (_, j) => '<i class="' + (j < slot ? "filled" : "") + '"></i>').join("") + "</div>" : ""}</div>`,
        )
        .join("")}</section>
${
  page === "rekap"
    ? recap()
    : `<div class="row titlebar"><h2>${page === "studio" ? "Antrean kerja" : "Semua pesanan"}</h2><label class="search">${I("Search")}<input type="search" id="job" placeholder="Cari pesanan" aria-label="Cari pesanan" value="${esc(filter)}"></label></div>
<div class="tabs">${["Semua", "Perlu tindakan", "Menunggu pembeli"].map((s, i) => btn(s, "tab:" + i, i === tab ? "active" : "")).join("")}</div>
<div class="table" id="list">${jobList()}</div>`
}`
}
</main></div>`;
}
function jobList() {
  return (
    '<div class="tr th"><span>Pesanan</span><span>Pembeli</span><span>Tahap / status</span><span>Tenggat</span><span>Tindakan</span></div>' +
    (jobs
      .map(([pic, s, a, t, date, act], j) => {
        const done = finished.has(j),
          waiting = j >= 4 || done;
        if (
          (tab === 1 && waiting) ||
          (tab === 2 &&
            (!waiting ||
              (done &&
                (j === 3 ||
                  j === 1 ||
                  t === "Ditolak" ||
                  (j === 0 && read("canvas-demo", {}).state === "done"))))) ||
          ![s, a, t].join(" ").toLowerCase().includes(filter.toLowerCase())
        )
          return "";
        return `<div class="tr"><div class="job">${art(pic)}<div><b>${s}</b><small>#0${142 + j}<span class="job-buyer"> · ${a}</span></small></div></div><span>${a}</span><span>${statusLabel(j === 0 && done ? (read("canvas-demo", {}).state === "done" ? "Disetujui" : "Menunggu review") : done ? (t === "Ditolak" ? "Ditolak" : j === 3 ? "Lunas" : j === 2 ? "Menunggu DP" : j === 1 ? "Sketsa" : "Menunggu review") : t, ["blue", "amber", "", "green", "blue", "green"][j])}</span><span class="${!j && !done ? "late" : ""}">${done ? "—" : date}</span>${btn(done && j ? "Lihat detail" : act, "task:" + j, !j && !done ? "primary" : "outline")}</div>`;
      })
      .join("") ||
      '<div class="empty"><p>Tidak ada pesanan yang cocok.</p><button data-act="reset-jobs" class="text">Tampilkan semua pesanan</button></div>')
  );
}
function recap() {
  const counts = [1, 1, 1, 2, 1, 2, 0, 0];
  for (const id of finished) {
    const from = [2, 1, 0, 4][id],
      to = [
        read("canvas-demo", {}).state === "done" ? 4 : 3,
        2,
        jobs[2][3] === "Ditolak" ? 6 : 1,
        5,
      ][id];
    counts[from]--;
    counts[to]++;
  }
  return `<div class="report"><section><h2>Status pesanan</h2>${["Diajukan", "Menunggu DP", "Dikerjakan", "Menunggu review", "Menunggu pelunasan", "Selesai", "Ditolak", "Dibatalkan"].map((s, i) => pair(s, counts[i])).join("")}</section><section><h2>Rata-rata per tahap</h2>${stages.map((s, j) => `<div class="duration" style="--duration:${[50, 75, 100, 25][j]}%">${pair(s, [2, 3, 4, 1][j] + " hari")}</div>`).join("")}${message("Rekap contoh per 14 Desember 2026.")}</section></div>`;
}
function packages() {
  return `<div class="table">${["Headshot", "Halfbody", "Fullbody", "Latar"].map((s, i) => `<div class="row package"><div><b>${s}</b><small>${i === 3 ? "Tambahan" : 3 + i + " hari per tahap"}</small></div><strong>${money(prices[i] || 50)}</strong>${btn("Ubah", "edit:" + i, "outline")}</div>`).join("")}</div>`;
}
const input = (s, id, v = "", type = "text") =>
  `<label class="field">${s}<input required id="${id}" type="${type}" value="${esc(v)}"></label>`;
// Keep each package's brief while the buyer compares prices in this tab.
const drafts = new Map();
function draft() {
  if (!drafts.has(idx)) {
    let value;
    try {
      value = JSON.parse(sessionStorage.getItem("kom7-brief-" + idx));
    } catch {}
    drafts.set(idx, value || { title: "", description: "", extra: false });
  }
  return drafts.get(idx);
}
function storeDraft() {
  try {
    sessionStorage.setItem("kom7-brief-" + idx, JSON.stringify(draft()));
  } catch {}
}
const backgroundPrice = () => (items[idx][1] === "Bima Art" ? 40 : prices[3]);
function orderForm() {
  const [s, a, p, c, n] = items[idx],
    addPrice = backgroundPrice(),
    { title, description, extra } = draft(),
    cost = p + (extra ? addPrice : 0),
    brief = page === "brief";
  return (
    nav("jelajah") +
    `<main class="wrap review ${brief ? "brief-view" : "package-view"}">${brief ? back("Kembali ke paket", "paket/" + idx) : back("Jelajah", "jelajah")}<div class="split"><div class="visual">${art(idx, "cover")}</div><div class="details"><h1>${s}</h1>${who(a, n + " slot tersedia")}${brief ? `<form id="brief" data-cost="${cost}">${input("Judul pesanan", "title", title).replace("<input", '<input maxlength="80" placeholder="Misalnya, Angin sore"')} <label class="field">Brief<textarea required id="description" placeholder="Ceritakan pose, warna, dan detail yang kamu inginkan." maxlength="4000">${esc(description)}</textarea></label><div class="costs">${pair(s, money(p))}${extra ? pair("Latar", "+ " + money(addPrice)) : ""}${pair("Total", money(cost))}</div>${pair("DP setelah diterima", money(cost / 2))}<div class="submit-brief"><button class="primary full">Ajukan pesanan</button></div></form>` : `<div class="facts">${pair("Gaya", c)}${pair("Paket", ["Halfbody", "Halfbody", "Headshot", "Fullbody", "Halfbody", "Headshot"][idx])}${pair("Target per tahap", [4, 3, 3, 5, 3, 2][idx] + " hari")}${pair("Revisi per tahap", idx === 3 ? "3 kali" : idx === 5 ? "1 kali" : "2 kali")}</div>${[0, 2, 3, 5].includes(idx) ? `<label class="addon"><input type="checkbox" id="add" ${extra ? "checked" : ""}>Tambah latar <b>+ ${money(addPrice)}</b></label>` : ""}<div class="checkout"><div class="total" aria-live="polite">${pair("Total", money(cost))}</div>${link("Tulis brief", "brief/" + idx, "primary full", "PenLine")}</div>`}</div></div></main>`
  );
}
const dialog = $("dialog");
new MutationObserver(() => {
  const heading = dialog.querySelector("h2,h3");
  if (heading) {
    heading.id ||= "dialog-title";
    dialog.setAttribute("aria-labelledby", heading.id);
  } else dialog.removeAttribute("aria-labelledby");
}).observe(dialog, {
  childList: true,
  attributes: true,
  attributeFilter: ["open"],
});
function modal(title, inside, wide = "") {
  dialog.className = wide;
  dialog.innerHTML = `<div class="row"><h2>${title}</h2>${iconBtn("X", "close", "Tutup")}</div>${inside}`;
  dialog.showModal();
}
function toast(s) {
  $("#toast").textContent = s;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($("#toast").textContent = ""), 2300);
}
let disposeView = () => {};
function render() {
  disposeView();
  disposeView = () => {};
  dialog.close();
  let [dest, arg] = location.hash.slice(1).split("/");
  page = dest || "jelajah";
  if (["kanvas", "bebas", "tinjau", "proyek", "akun-studio"].includes(page)) {
    document.title = "Studio — Komisio";
    disposeView = KomisioPaint.open(
      $("#app"),
      page,
      arg,
      typeof images === "undefined" ? "assets/work.png" : images[1],
      pending.find((p) => p.key === arg && p.active),
    );
    return;
  }
  idx = /^\d+$/.test(arg) && items[Number(arg)] ? Number(arg) : 0;
  const studio = ["studio", "antrean", "harga", "rekap"].includes(page);
  $("#app").innerHTML =
    (studio
      ? desk()
      : page === "review"
        ? review()
        : page === "pesanan"
          ? orders()
          : ["paket", "brief"].includes(page)
            ? orderForm()
            : gallery()) +
    "<footer>Prototipe Komisio · Data simulasi dan ilustrasi contoh buatan AI</footer>";
  document
    .querySelectorAll("nav a.active")
    .forEach((a) => a.setAttribute("aria-current", "page"));

  markSelection(".pill", "on");
  markSelection(".tabs button", "active");
  markSelection(".progress button", "current");
  if (read($(".desk") ? "seen-artist" : "seen-buyer", false))
    $(".bell")?.classList.add("read");
  if ($(".filter")) $(".filter").setAttribute("aria-label", "Filter karya");
  document.title = "Komisio — " + $("h1").textContent;
  if ($(".paint-hero")) disposeView = KomisioPaint.paintScene($(".paint-hero"));
}
window.onhashchange = () => {
  query = "";
  filter = "";
  shown = stage;
  render();
  window.scrollTo(0, 0);
};
document.oninput = (e) => {
  if (e.target.matches("#brief input, #brief textarea, #note")) {
    e.target.setCustomValidity("");
    if (e.target.id !== "note") {
      draft()[e.target.id] = e.target.value;
      storeDraft();
    }
  }
  if (e.target.id === "query") {
    query = e.target.value;
    updateGallery();
  }
  if (e.target.id === "job") {
    filter = e.target.value;
    $("#list").innerHTML = jobList();
  }
};
document.onchange = (e) => {
  if (e.target.id === "add") {
    draft().extra = e.target.checked;
    storeDraft();
    $(".total b").textContent = money(
      items[idx][2] + (draft().extra ? backgroundPrice() : 0),
    );
  }
};
document.onkeydown = (e) => {
  if (
    e.key === "/" &&
    !dialog.open &&
    $("#query") &&
    document.activeElement !== $("#query")
  ) {
    e.preventDefault();
    $("#query").focus();
  }
};
document.onsubmit = (e) => {
  e.preventDefault();
  let id = e.target.id;
  if (id === "brief" || id === "revision") {
    for (const field of e.target.querySelectorAll("[required]")) {
      if (!field.value.trim()) {
        field.setCustomValidity("Isi bagian ini sebelum mengirim.");
        field.reportValidity();
        return;
      }
    }
  }
  if (id === "brief") {
    pending.unshift({
      key:
        crypto.randomUUID?.() ??
        Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
      id: idx,
      title: $("#title").value.trim(),
      text: $("#description").value.trim(),
      cost: Number(e.target.dataset.cost),
      extra: draft().extra,
    });
    save("orders", pending);
    drafts.delete(idx);
    try {
      sessionStorage.removeItem("kom7-brief-" + idx);
    } catch {}
    location.hash = "pesanan";
    toast("Brief dikirim");
  }
  if (id === "revision") {
    note = $("#note").value;
    quota--;
    status = "revision";
    render();
  }
  if (id === "upload") {
    status = "sent";
    render();
  }
  if (id === "saveprice") {
    prices[task] = Number($("#amount").value);
    if (task < 3) items[[2, 0, 3][task]][2] = prices[task];
    render();
  }
};
document.onclick = (e) => {
  if (e.target.closest("dialog a")) dialog.close();
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const [act, val] = el.dataset.act.split(":"),
    n = Number(val);
  switch (act) {
    case "close":
      dialog.close();
      break;
    case "account":
      modal(
        "Andi Pratama",
        link("Pesanan saya", "pesanan", "outline full", "ShoppingBag") +
          link("Studio gambar", "kanvas", "primary full", "PenLine") +
          link("Gambar bebas", "bebas", "outline full", "Image") +
          link("Akun studio", "akun-studio", "outline full", "Layers") +
          link("Meja artis", "studio", "outline full", "PanelsTopLeft") +
          btn("Mulai ulang demo", "restart", "text"),
      );
      break;
    case "restart":
      location.reload();
      break;
    case "notif":
      el.classList.add("read");
      save($(".desk") ? "seen-artist" : "seen-buyer", true);
      modal(
        "Notifikasi",
        page === "studio" || $(".desk")
          ? link("Periksa antrean kerja", "antrean", "outline full")
          : link(
              "Angin sore · " + stages[stage],
              "review",
              "outline full",
              "Image",
            ),
      );
      break;
    case "cat":
      cat = cats[n];
      updateGallery();
      el.scrollIntoView({ inline: "nearest", block: "nearest" });
      break;
    case "fav":
      fav = fav.includes(n) ? fav.filter((j) => j !== n) : [...fav, n];
      save("fav", fav);
      if (page === "tersimpan") {
        updateGallery();
        ($("#results button") || $("#results a"))?.focus({
          preventScroll: true,
        });
      } else {
        el.outerHTML = heart(n);
        $(`[data-act="fav:${n}"]`).focus({ preventScroll: true });
      }
      toast(fav.includes(n) ? "Karya disimpan" : "Dihapus dari tersimpan");
      break;
    case "reset":
      query = "";
      cat = "Semua";
      sort = "";
      price = 0;
      dialog.close();
      $("#query").value = "";
      $(".scroll").scrollLeft = 0;
      updateGallery();
      $(".pill").focus({ preventScroll: true });
      break;
    case "filter":
      modal(
        "Filter karya",
        `<label class="field">Harga maksimum<select id="price">${[0, 100, 150, 200, 350].map((v) => '<option value="' + v + '" ' + (price === v ? "selected" : "") + ">" + (v === 0 ? "Semua harga" : money(v)) + "</option>").join("")}</select></label><label class="field">Urutkan<select id="sort"><option value="">Rekomendasi</option><option value="low" ${sort === "low" ? "selected" : ""}>Harga terendah</option><option value="high" ${sort === "high" ? "selected" : ""}>Harga tertinggi</option></select></label>` +
          btn("Terapkan", "apply", "primary full") +
          btn("Reset", "reset", "text"),
      );
      break;
    case "apply":
      price = Number($("#price").value);
      sort = $("#sort").value;
      dialog.close();
      updateGallery();
      break;
    case "pending":
      modal(
        esc(pending[n].title),
        "<p>" +
          esc(pending[n].text) +
          "</p>" +
          (pending[n].cost
            ? pair(
                items[pending[n].id][0] + (pending[n].extra ? " + latar" : ""),
                money(pending[n].cost),
              )
            : "") +
          (pending[n].active
            ? link("Buka sebagai artis", "kanvas/" + pending[n].key, "primary")
            : btn("Batalkan pengajuan", "cancel:" + n, "outline")),
      );
      break;
    case "start":
      pending[n].active = true;
      save("orders", pending);
      location.hash = "kanvas/" + pending[n].key;
      break;
    case "cancel":
      pending.splice(n, 1);
      save("orders", pending);
      render();
      toast("Pengajuan dibatalkan");
      break;
    case "zoom":
      modal(stages[shown], art(6 + shown), "wide");
      break;
    case "compare":
      modal(
        "Bandingkan tahap",
        '<div class="compare">' +
          [stage - 1, stage]
            .map(
              (i) => "<div>" + art(6 + i) + "<h3>" + stages[i] + "</h3></div>",
            )
            .join("") +
          "</div>",
        "wide",
      );
      break;
    case "stage":
      shown = n;
      render();
      $(`[data-act="stage:${n}"]`).focus({ preventScroll: true });
      break;
    case "approve":
      modal(
        "Setujui " + stages[stage].toLowerCase() + "?",
        message(
          stage === 3
            ? "Lanjut ke pelunasan."
            : "Setelah disetujui, tahap ini tidak bisa direvisi lagi. Rina bisa mulai " +
                stages[stage + 1].toLowerCase() +
                ".",
        ) + btn("Ya, setujui", "yes", "primary full"),
      );
      break;
    case "yes":
      status = stage === 3 ? "balance" : "approved";
      render();
      break;
    case "revise":
      modal(
        "Minta revisi",
        '<form id="revision"><label class="field">Catatan untuk Rina<textarea id="note" required placeholder="Bagian mana yang perlu diubah?"></textarea></label><p>Menggunakan 1 dari ' +
          quota +
          ' revisi tersisa.</p><button class="primary full">Kirim revisi</button></form>',
      );
      break;
    case "advance":
      if (status === "approved") {
        shown = ++stage;
        quota = 2;
      }
      status = status === "sent" ? "done" : "review";
      render();
      break;
    case "transfer":
      modal(
        "Pelunasan demo",
        '<form id="upload">' +
          input("Nomor referensi contoh", "ref", "KMS014202") +
          message("Simulasi dengan bukti contoh. Jangan transfer uang asli.") +
          '<button class="primary full">Kirim bukti contoh</button></form>',
      );
      break;
    case "download": {
      const c = document.createElement("canvas"),
        img = $(".preview img");
      c.width = img.naturalWidth / 2 - 4;
      c.height = img.naturalHeight / 2 - 4;
      c.getContext("2d").drawImage(img, -c.width - 6, -c.height - 6);
      let a = document.createElement("a");
      a.download = "Angin-sore-demo.png";
      try {
        a.href = c.toDataURL();
        a.click();
      } catch {
        toast("Unduhan demo perlu dibuka lewat localhost.");
      }
      break;
    }
    case "reset-jobs":
      filter = $("#job").value = "";
      $('[data-act="tab:0"]').click();
      $("#job").focus();
      break;
    case "tab":
      tab = n;
      document
        .querySelectorAll(".tabs button")
        .forEach((b, i) => b.classList.toggle("active", i === n));
      markSelection(".tabs button", "active");
      $("#list").innerHTML = jobList();
      break;
    case "task": {
      if (n === 0) {
        location.hash = "kanvas";
        break;
      }
      task = n;
      let [pic, s, a, t, d, action] = jobs[n];
      modal(
        s,
        art(n ? pic : 7, "mini") +
          pair("Pembeli", a) +
          pair("Tenggat", d) +
          (finished.has(n)
            ? message("Tindakan tercatat.")
            : n >= 4
              ? message("Menunggu persetujuan pembeli.")
              : n === 2
                ? message(
                    "Brief untuk potret dengan bunga lili putih. Pesanan ini memakai satu slot.",
                  ) +
                  btn("Terima pesanan", "finish", "primary full") +
                  btn("Tolak", "reject", "outline full")
                : n === 0
                  ? message("“Boleh geser headphone sedikit ke bawah?”") +
                    input(
                      "Catatan untuk Andi",
                      "msg",
                      "Posisi headphone sudah disesuaikan.",
                    ) +
                    btn("Kirim contoh revisi", "finish", "primary full")
                  : pair("Nominal", money(n === 1 ? 50 : 40)) +
                    pair("Referensi", "KMS014" + (2 + n)) +
                    message(
                      "Bukti transfer simulasi. " +
                        (n === 3
                          ? "Verifikasi membuka file penuh dan satu slot."
                          : "Verifikasi untuk mulai sketsa."),
                    ) +
                    btn("Verifikasi", "finish", "primary full")),
      );
      break;
    }
    case "reject":
      jobs[task][3] = "Ditolak";
      finished.add(task);
      render();
      toast("Brief ditolak");
      break;
    case "finish":
      finished.add(task);
      if (task === 1) earned += 50;
      if (task === 2) slot++;
      if (task === 3) {
        earned += 40;
        slot--;
      }
      render();
      toast("Perubahan disimpan");
      break;
    case "edit":
      task = n;
      modal(
        "Ubah harga",
        '<form id="saveprice">' +
          input(
            "Harga dalam ribuan rupiah",
            "amount",
            prices[n] || 50,
            "number",
          ) +
          '<button class="primary full">Simpan</button></form>',
      );
      $("#amount").min = 1;
      $("#amount").max = 9999;
      break;
  }
};
render();
