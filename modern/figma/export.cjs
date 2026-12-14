// Run with Node, playwright-core and local Chrome from the project root.
const fs = require("fs"),
  { chromium } = require("playwright-core"),
  url = require("url").pathToFileURL(process.cwd() + "/modern/index.html").href;
function capture({ prefix, key, label }) {
  const round = (v) => Math.round(v * 100) / 100;
  const color = (s) =>
    s && s !== "rgba(0, 0, 0, 0)" ? s.match(/[\d.]+/g)?.map(Number) : undefined;
  const rect = (r, a) => ({
    x: round(r.x - a.x),
    y: round(r.y - a.y),
    w: round(r.width),
    h: round(r.height),
  });
  function line(t, r, a, s) {
    return {
      ...rect(r, a),
      text: t,
      color: color(s.color),
      size: parseFloat(s.fontSize),
      spacing: parseFloat(s.letterSpacing) || 0,
      weight: Math.min(
        800,
        Math.max(400, Math.round(Number(s.fontWeight) / 100) * 100),
      ),
    };
  }
  function walk(e, parent) {
    const s = getComputedStyle(e),
      r = e.getBoundingClientRect();
    if (
      !r.width ||
      !r.height ||
      s.display === "none" ||
      s.visibility === "hidden"
    )
      return null;
    const node = {
      ...rect(r, parent),
      label:
        e.getAttribute("aria-label") ||
        e.className?.baseVal ||
        String(e.className || e.localName),
    };
    if (e.localName === "svg") {
      node.svg = e.outerHTML
        .replaceAll("currentColor", s.color)
        .replace('fill="none"', 'fill="' + s.fill + '"')
        .replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
      node.label = "Ikon";
      return node;
    }
    if (e.localName === "img") {
      node.pic = e.src.includes("work.png") ? 1 : 0;
      node.label = "Ilustrasi contoh";
      return node;
    }
    const to = e.getAttribute("href")?.slice(1);
    const act = e.dataset.act;
    if (to && to !== key) node.to = (to === "studio" ? "D" : prefix) + to;
    if (e.matches("#brief button")) node.to = prefix + "pesanan";
    if (act === "apply") node.to = prefix + "jelajah";
    if (act === "finish" || act === "reject") node.to = "Dstudio";
    if (act === "yes" || e.matches("#revision button"))
      node.to = prefix + "pesanan";
    if (
      act === "compare" ||
      act === "revise" ||
      act === "approve" ||
      act === "filter"
    )
      node.to = prefix + act;
    if (act === "close")
      node.to = prefix + (key === "filter" ? "jelajah" : "review");
    if (act === "stage:0") node.to = prefix + "sketsa";
    if (act === "stage:1") node.to = prefix + "review";
    if (act === "task:0") node.to = "Dtask";
    if (act === "task:1") node.to = "Ddp";
    if (act === "task:2") node.to = "Daccept";
    if (act === "task:3") node.to = "Dbalance";
    if (act === "close" && ["task", "dp", "accept", "balance"].includes(key))
      node.to = "Dstudio";
    node.bg = color(s.backgroundColor);
    node.radius = parseFloat(s.borderRadius) || 0;
    if (s.borderRadius.includes("%"))
      node.radius = Math.min(r.width, r.height) / 2;
    node.clip = s.overflowX !== "visible";
    const children = (node.children = []);
    if (e.matches(".outline")) node.stroke = [223, 224, 231];
    if (s.borderWidth === "1px") node.stroke = color(s.borderColor);
    else
      for (const [k, x, y, w, h] of [
        ["Bottom", 0, r.height - 1, r.width, 1],
        ["Top", 0, 0, r.width, parseFloat(s.borderTopWidth)],
        ["Left", 0, 0, 1, r.height],
        ["Right", r.width - 1, 0, 1, r.height],
      ])
        if (parseFloat(s["border" + k + "Width"]))
          children.push({
            x,
            y,
            w,
            h,
            label: "Garis",
            bg: color(s["border" + k + "Color"]),
          });
    if (e.matches("header .active,.tabs .active"))
      children.push({
        x: 0,
        y: r.height - 2,
        w: r.width,
        h: 3,
        bg: [101, 71, 232],
        label: "Aktif",
      });
    if (e.matches(".bell"))
      children.push({
        x: 24,
        y: 6,
        w: 8,
        h: 8,
        radius: 4,
        bg: [101, 71, 232],
        label: "Notifikasi",
      });
    if (e.matches(".saved svg")) node.bg = [101, 71, 232];
    if (e.matches("input,textarea,select")) {
      let t = e.placeholder || e.value || " ";
      if (e.localName === "select") t = e.selectedOptions[0].textContent;
      if (e.type === "checkbox") {
        node.stroke = [165, 165, 175];
        return node;
      }
      let l = line(t, r, r, s);
      l.x = parseFloat(s.paddingLeft);
      l.h = l.size * 1.3;
      l.y = e.localName === "textarea" ? 12 : (r.height - l.h) / 2;
      l.color = [101, 104, 120];
      children.push(l);
    }
    for (const c of e.childNodes) {
      if (c.nodeType === 1) {
        const sub = walk(c, r);
        if (sub && (!node.clip || sub.x < node.w)) children.push(sub);
      } else if (c.nodeType === 3 && c.data.trim()) {
        const range = document.createRange();
        let row, prev;
        for (let j = 0; j < c.length; j++) {
          range.setStart(c, j);
          range.setEnd(c, j + 1);
          const cr = range.getBoundingClientRect();
          if (!cr.height) continue;
          if (!row || Math.abs(cr.y - prev) > 1) {
            row = line(c.data[j], cr, r, s);
            children.push(row);
            prev = cr.y;
          } else {
            row.text += c.data[j];
            row.w = round(cr.right - r.x - row.x);
          }
        }
      }
    }
    return node;
  }
  const root = walk(document.getElementById("app"), { x: 0, y: 0 });
  root.h = Math.max(root.h, innerHeight);
  root.label = prefix + "  /  " + label;
  root.bg = [255, 255, 255];
  root.clip = true;
  root.key = prefix + key;
  if (document.querySelector("dialog[open]")) {
    root.children.push({
      x: 0,
      y: 0,
      w: root.w,
      h: root.h,
      bg: [16, 17, 33, 0.44],
      label: "Overlay",
    });
    const modal = walk(document.querySelector("dialog"), { x: 0, y: 0 });
    modal.x = (root.w - modal.w) / 2;
    modal.y = Math.max(8, (root.h - modal.h) / 2);
    root.children.push(modal);
  }
  return root;
}
(async () => {
  const b = await chromium.launch({ channel: "chrome" }),
    p = await b.newPage();
  p.on("pageerror", (e) => console.log(e.message));
  const groups = [],
    art = ["gallery", "work"].map((x) =>
      fs.readFileSync("modern/assets/" + x + ".png").toString("base64"),
    );
  const buyer = {
    jelajah: "Jelajah",
    "paket/0": "Paket",
    "brief/0": "Brief",
    pesanan: "Pesanan saya",
    review: "Tinjau lineart",
    compare: "Bandingkan",
    revise: "Revisi",
    approve: "Persetujuan",
    sketsa: "Sketsa",
    tersimpan: "Tersimpan",
    filter: "Filter",
  };
  for (let i = 1; i < 6; i++) {
    buyer["paket/" + i] = "Paket " + (i + 1);
    buyer["brief/" + i] = "Brief " + (i + 1);
  }
  const desk = {
    studio: "Meja kerja",
    antrean: "Semua pesanan",
    task: "Kirim revisi",
    dp: "Periksa DP",
    accept: "Tinjau brief",
    balance: "Pelunasan",
    harga: "Paket & tambahan",
    rekap: "Rekap",
  };
  const actions = {
    compare: "compare",
    revise: "revise",
    approve: "approve",
    sketsa: "stage:0",
    filter: "filter",
    task: "task:0",
    dp: "task:1",
    accept: "task:2",
    balance: "task:3",
  };
  for (const [prefix, pages] of [
    ["D", buyer],
    ["M", buyer],
    ["D", desk],
  ]) {
    let row = [];
    for (const [key, label] of Object.entries(pages)) {
      const w = prefix === "M" ? 390 : 1440;
      await p.setViewportSize({ width: w, height: w === 390 ? 844 : 980 });
      const page = actions[key]
        ? pages === desk
          ? "studio"
          : key === "filter"
            ? "jelajah"
            : "review"
        : key;
      await p.goto(url + "#" + page);
      await p.reload();
      await p.waitForFunction(() => window.document.fonts.status === "loaded");
      await p.addStyleTag({
        content:
          "*{transition:none!important}.mobile,.actions{position:static!important}.actions{padding-inline:0}.mobile{order:3}#app{display:flex;flex-direction:column}footer{padding:20px!important}.review,.gallery,.narrow{margin-top:0;margin-bottom:0}.top{flex-shrink:0}.art.avatar{align-self:center}",
      });
      if (actions[key])
        await p
          .locator('[data-act="' + actions[key] + '"]')
          .first()
          .click();
      await p.evaluate(() => document.fonts.ready);
      if (prefix === "M" && key === "review")
        await p.screenshot({ path: "modern/review.png", fullPage: true });
      const d = await p.evaluate(capture, { prefix, key, label });
      row.push(d);
      if (row.length === 5) {
        groups.push(row);
        row = [];
      }
    }
    if (row.length) groups.push(row);
  }
  await b.close();
  const data = { art, groups };
  fs.writeFileSync(
    "modern/figma/plugin.js",
    "const MODEL=" +
      JSON.stringify(data) +
      ";\n" +
      fs.readFileSync("modern/figma/import.js", "utf8"),
  );
  console.log(
    groups
      .flat()
      .map((r) => r.key + " " + r.w + "x" + r.h)
      .join(", "),
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
