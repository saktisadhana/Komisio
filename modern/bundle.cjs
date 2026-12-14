const fs = require("node:fs");
const file = (name) => fs.readFileSync(__dirname + "/" + name, "utf8");
const asset = (name, mime) =>
  "data:" +
  mime +
  ";base64," +
  fs.readFileSync(__dirname + "/assets/" + name).toString("base64");
require("esbuild").buildSync({
  entryPoints: [__dirname + "/paint-entry.js"],
  bundle: true,
  minify: true,
  target: "es2022",
  outfile: __dirname + "/paint.bundle.js",
});
const css =
  file("style.css").replace(
    "assets/jakarta.woff2",
    asset("jakarta.woff2", "font/woff2"),
  ) +
  file("paint.css").replace(
    "assets/sculpt.png",
    fs.existsSync(__dirname + "/assets/sculpt.png")
      ? asset("sculpt.png", "image/png")
      : "",
  );
const imgs = ["gallery", "work"].map((n) => asset(n + ".png", "image/png"));
const js = file("app.js").replace(
  'assets/${i >= 6 ? "work" : "gallery"}.png',
  "${images[i>=6?1:0]}",
);
if (js.includes('src="assets/')) throw Error("Missing embedded artwork");
const html = file("index.html")
  .replace(/<link rel="stylesheet"[^>]+>/g, "")
  .replace("</head>", () => "<style>" + css + "</style></head>")
  .replace(/<script defer.*?<\/script>/g, "")
  .replace(
    "</body>",
    () =>
      "<script>const images=" +
      JSON.stringify(imgs) +
      ";\n" +
      file("assets/icons.js") +
      ";\n" +
      file("paint.bundle.js").replace(/<\/script/gi, "<\\/script") +
      ";\n" +
      js +
      "</script><!--\n" +
      file("assets/font-license.txt") +
      file("assets/icons-license.txt") +
      file("node_modules/three/LICENSE") +
      "-->\n</body>",
  );
fs.writeFileSync(__dirname + "/Komisio.html", html);
fs.writeFileSync(
  __dirname + "/Studio.html",
  '<!doctype html><html lang="id"><meta charset="utf-8"><title>Studio Komisio</title><meta http-equiv="refresh" content="0;url=Komisio.html#kanvas"><a href="Komisio.html#kanvas">Buka studio</a></html>',
);
