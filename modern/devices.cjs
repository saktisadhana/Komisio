// Transient, single-project relay for a trusted LAN. No uploads to external services.
const http = require("node:http"),
  fs = require("node:fs"),
  os = require("node:os"),
  crypto = require("node:crypto");
const QRCode = require("qrcode");
const port = Number(process.env.STUDIO_PORT || 4173);
const ips = Object.entries(os.networkInterfaces())
  .flatMap(([name, addresses]) =>
    addresses
      .filter(
        (a) =>
          a.family === "IPv4" &&
          !a.internal &&
          /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
      )
      .map((a) => ({ name, ip: a.address })),
  )
  .sort(
    (a, b) =>
      Number(/wi-fi|wlan/i.test(b.name)) - Number(/wi-fi|wlan/i.test(a.name)),
  );
const testing = process.env.STUDIO_LOOPBACK === "1";
const ip = testing ? "127.0.0.1" : process.env.STUDIO_IP || ips[0]?.ip;
if (!testing && !ips.some((a) => a.ip === ip))
  throw Error("Hubungkan komputer ke Wi-Fi lokal lebih dulu.");
const host = "127.0.0.1",
  limit = 96 * 1024 * 1024,
  token = crypto.randomBytes(24).toString("hex");
const target = "http://" + ip + ":" + port + "/studio#pair=" + token;
let version = 0,
  payload = null,
  writing = false,
  home = "";
const script = fs.readFileSync(__dirname + "/Komisio.html");
const servers = [];
function stop() {
  for (const server of servers) {
    server.close();
    server.closeIdleConnections();
  }
  setTimeout(() => process.exit(), 500).unref();
}
async function handle(req, res) {
  const local = req.socket.localAddress === host;
  const expected = (local ? host : ip) + ":" + port;
  function reply(code, body = "", type = "text/plain") {
    res.writeHead(code, {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "X-Version": version,
    });
    res.end(body);
  }
  if (
    req.headers.host !== expected ||
    (req.headers.origin && req.headers.origin !== "http://" + expected)
  )
    return reply(403);
  if (req.method === "GET" && local && req.url === "/")
    return reply(200, home, "text/html; charset=utf-8");
  if (req.method === "GET" && req.url === "/studio")
    return reply(200, script, "text/html; charset=utf-8");
  if (req.headers.authorization !== "Bearer " + token) return reply(403);
  if (local && req.method === "POST" && req.url === "/end") {
    reply(200);
    stop();
    return;
  }
  if (req.url !== "/transfer") return reply(404);
  if (req.method === "GET")
    return payload
      ? reply(200, payload, "application/octet-stream")
      : reply(204);
  if (req.method === "HEAD") return reply(200);
  if (req.method !== "PUT") return reply(405);
  if (writing || req.headers["if-match"] !== String(version)) return reply(409);
  if (
    !Number(req.headers["content-length"]) ||
    Number(req.headers["content-length"]) > limit
  )
    return reply(413);
  writing = true;
  try {
    const parts = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) return reply(413);
      parts.push(chunk);
    }
    const next = Buffer.concat(parts);
    if (next.subarray(0, 5).toString() !== "KMS01") return reply(400);
    payload = next;
    version++;
    reply(200);
  } catch {
    if (!res.headersSent) reply(400);
  } finally {
    writing = false;
  }
}
async function start() {
  const qr = await QRCode.toDataURL(target, {
    width: 304,
    margin: 2,
    color: { dark: "#242139" },
  });
  home = `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Komisio · Perangkat</title>
 <style>
 @font-face{font-family:Jakarta;src:url(data:font/woff2;base64,${fs.readFileSync(__dirname + "/assets/jakarta.woff2").toString("base64")})}
 *{box-sizing:border-box}
 body{background:#fff;color:#191a23;font:500 15px/1.6 Jakarta,system-ui;margin:0;min-height:100dvh;display:grid;place-items:center}
 main{width:min(92%,960px);display:grid;grid-template-columns:minmax(0,1fr) min(36%,336px);align-items:center;gap:clamp(24px,6vw,88px);padding:40px 12px}
 img{width:100%;border-radius:18px;border:1px solid #e6e6ed;padding:12px;background:white;box-shadow:0 10px 40px #2619570c}
 h1{font-size:clamp(28px,4vw,42px);line-height:1.17;letter-spacing:-.04em;text-wrap:balance;margin:20px 0}
 b{color:#6041dc;font-size:21px;font-weight:800;letter-spacing:-.04em}
 p,small{color:#555866}strong{color:#252333}
 a,button{border:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-height:46px;font:inherit;font-size:14px;font-weight:700;padding:10px 16px;border-radius:10px}
 a{color:white;background:#6041dc;text-decoration:none}
 :focus-visible{outline:3px solid #8063ff;outline-offset:3px}
 a:hover{background:#4b30bf}
 button{color:#a33026;background:white}
 button:hover{background:#fcf1f1}
 .actions{display:flex;flex-wrap:wrap;gap:8px;margin:24px 0}
 small{display:block;border-top:1px solid #e6e6ed;padding-top:18px}
 @media(max-width:720px){main{grid-template-columns:1fr;padding:22px 8px;gap:12px;max-width:490px}img{grid-row:1;max-width:240px;justify-self:center}h1{margin:10px 0}.actions{margin:16px 0}button,a{flex:1 0 auto}}
 </style>
 <main><section><b>komisio</b><h1>Lanjutkan di perangkat lain</h1><p>Hubungkan ponsel atau tablet ke Wi-Fi yang sama, lalu pindai kode ini dengan kamera.</p><p>Pilih <strong>Perangkat → Kirim layer</strong> di perangkat asal. Di perangkat tujuan, pilih <strong>Ambil layer</strong>.</p>
 <div class="actions"><a href="/studio#pair=${token}" target="_blank" rel="noopener">Buka kanvas di laptop ↗</a><button id="stop">Akhiri sesi</button></div><p role="alert"></p>
 <small>HTTP lokal · ${ip} · Maksimal 2 jam. Gunakan Wi-Fi tepercaya. Siapa pun yang memindai kode dapat membaca dan mengganti salinan sementara. Simpan proyek sebelum menutup.</small></section>
 <img alt="Pindai untuk membuka studio" src="${qr}"></main>
 <script>document.querySelector('#stop').onclick=async(e)=>{const button=e.currentTarget;button.disabled=true;button.textContent="Menutup…";try{const result=await fetch('/end',{method:'POST',headers:{Authorization:'Bearer ${token}'}});if(!result.ok)throw Error();document.body.innerHTML='<main><section><b>komisio</b><h1>Sesi ditutup</h1><p>Untuk menyambungkan perangkat lagi, buka Perangkat.cmd di laptop.</p></section></main>'}catch{button.disabled=false;button.textContent="Coba lagi";document.querySelector('[role=alert]').textContent="Sesi tidak bisa dihubungi. Periksa jendela Perangkat di laptop."}}</script></html>`;
  for (const address of new Set([host, ip])) {
    const server = http.createServer(handle);
    servers.push(server);
    await new Promise((resolve, reject) =>
      server.once("error", reject).listen(port, address, resolve),
    );
  }
  console.log(
    "Komisio siap. Buka http://127.0.0.1:" +
      port +
      "/ di komputer ini. Ctrl+C untuk menutup.",
  );
  if (process.argv.includes("--open") && process.platform === "win32")
    require("node:child_process")
      .spawn("explorer.exe", ["http://127.0.0.1:" + port + "/"], {
        windowsHide: true,
        stdio: "ignore",
      })
      .unref();
  setTimeout(stop, 2 * 60 * 60 * 1000).unref();
}
start().catch((e) => {
  console.error(e.message);
  stop();
  process.exitCode = 1;
});
