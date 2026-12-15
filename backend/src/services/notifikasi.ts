import webpush from "web-push";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";

type Tx = Prisma.TransactionClient;
const JAM = 60 * 60 * 1000;

// Aksi di LogAktivitas → kalimat untuk pihak lain di pesanan itu. Aksi yang tidak ada di sini
// (misalnya membuat tagihan) tidak mengirim notifikasi. Urutan penting: awalan yang cocok pertama dipakai.
const KALIMAT: [RegExp, string, string][] = [
  [/^BUAT_PESANAN$/, "Pesanan baru masuk", "Baca brief, lalu terima atau tolak."],
  [/^UBAH_PESANAN$/, "Brief diubah pembeli", "Baca lagi sebelum menerima pesanan."],
  [/^TERIMA_PESANAN$/, "Artis menerima pesananmu", "Bayar DP dalam 2 hari supaya pengerjaan dimulai."],
  [/^TOLAK_PESANAN$/, "Artis menolak pesananmu", "Kamu bisa memesan listing lain."],
  [/^BATALKAN_DP_LEWAT$/, "Pesanan dibatalkan artis", "Batas pembayaran DP sudah lewat."],
  [/^BATALKAN_PELUNASAN_LEWAT$/, "Pesanan dibatalkan artis", "Batas pelunasan sudah lewat. File final tetap terkunci."],
  [/^BATALKAN_/, "Pesanan dibatalkan pembeli", "Slotmu tidak terpakai lagi."],
  [/^ADMIN_BATALKAN$/, "Pesanan dibatalkan pengelola Komisio", "Buka pesanan untuk melihat alasannya di percakapan."],
  [/^ADMIN_PENGEMBALIAN$/, "Pengembalian dana dicatat", "Rinciannya ada di bagian Pembayaran."],
  [/^UNGGAH_BUKTI_/, "Bukti transfer dikirim", "Periksa uangnya, lalu verifikasi."],
  [/^TOLAK_BUKTI_/, "Bukti transfer ditolak artis", "Periksa nominal dan nomor referensi, lalu kirim ulang."],
  [/^VERIFIKASI_DP_OTOMATIS$/, "DP sudah dibayar", "Kamu bisa mulai dari sketsa."],
  [/^VERIFIKASI_DP$/, "DP terverifikasi", "Artis mulai dari sketsa."],
  [/^VERIFIKASI_PELUNASAN_OTOMATIS$/, "Pesanan sudah dilunasi", "File final terbuka untuk pembeli."],
  [/^VERIFIKASI_PELUNASAN$/, "Pelunasan terverifikasi", "File final siap diunduh."],
  [/^UNGGAH_WIP_/, "Progres baru menunggu tinjauanmu", "Setujui atau minta revisi dalam 3 hari."],
  [/^SETUJUI_WIP_FINAL$/, "Gambar final disetujui", "Pembeli punya waktu 3 hari untuk melunasi pesanan."],
  [/^SETUJUI_WIP_/, "Tahap disetujui pembeli", "Lanjutkan ke tahap berikutnya."],
  [/^SETUJUI_OTOMATIS_FINAL$/, "Tahap final disetujui setelah tenggat", "Lunasi pesanan dalam 3 hari untuk membuka file final."],
  [/^SETUJUI_OTOMATIS_/, "Tahap disetujui otomatis", "Batas waktu tinjauan sudah lewat."],
  [/^MINTA_REVISI_/, "Pembeli meminta revisi", "Baca catatannya di halaman pesanan."],
];

let adaBaru = true; // true saat start: kirim sisa yang belum terkirim sebelum server mati

type Baru = { userId: number; judul: string; isi?: string; tautan: string; kunci?: string };
/** Simpan notifikasi. Yang `kunci`-nya sudah ada dilewati. */
export async function beriTahu(tx: Tx, data: Baru[]) {
  if (!data.length) return;
  await tx.notifikasi.createMany({ data, skipDuplicates: true });
  adaBaru = true;
}

export async function beriTahuAdmin(tx: Tx, data: Omit<Baru, "userId">) {
  const admin = await tx.user.findMany({ where: { role: "ADMIN", ditutupPada: null }, select: { id: true } });
  await beriTahu(tx, admin.map(({ id }) => ({ ...data, userId: id })));
}

/** Dipanggil catatLog: setiap aksi penting langsung menjadi notifikasi untuk pihak lain. */
export async function beriTahuDariLog(tx: Tx, log: { orderId: number; userId: number; aksi: string }) {
  const tautan = "/orders/" + log.orderId;
  if (log.aksi === "PEMBAYARAN_PERLU_DITINJAU") {
    const { buyerId } = await tx.order.findUniqueOrThrow({ where: { id: log.orderId }, select: { buyerId: true } });
    await beriTahu(tx, [{ userId: buyerId, judul: "Pembayaranmu masuk setelah pesanan berubah", isi: "Pengelola Komisio akan memeriksa pengembalian dananya.", tautan }]);
    return beriTahuAdmin(tx, { judul: "Pembayaran perlu ditinjau", isi: "Pesanan #" + log.orderId, tautan });
  }
  const kalimat = KALIMAT.find(([pola]) => pola.test(log.aksi));
  if (!kalimat) return;
  const order = await tx.order.findUniqueOrThrow({ where: { id: log.orderId }, select: { buyerId: true, artisId: true, judul: true } });
  const [, judul, isi] = kalimat;
  await beriTahu(
    tx,
    [order.buyerId, order.artisId]
      .filter((id) => id !== log.userId)
      .map((userId) => ({ userId, judul, isi: `${order.judul}. ${isi}`, tautan })),
  );
}

/** Pesan beruntun di satu pesanan cukup satu notifikasi: yang lama diperbarui dan dianggap belum dibaca. */
export async function beriTahuPesan(tx: Tx, p: { orderId: number; penerimaId: number; nama: string; isi: string }) {
  const data = {
    judul: "Pesan dari " + p.nama,
    isi: p.isi.length > 120 ? p.isi.slice(0, 119) + "…" : p.isi,
    tautan: `/orders/${p.orderId}#percakapan`,
    createdAt: new Date(),
    dibacaPada: null,
    dikirimPada: null,
  };
  const kunci = kunciPesan(p.orderId, p.penerimaId);
  await tx.notifikasi.upsert({ where: { kunci }, update: data, create: { ...data, userId: p.penerimaId, kunci } });
  adaBaru = true;
}
export const kunciPesan = (orderId: number, userId: number) => `pesan-${orderId}-${userId}`;

// ---------------------------------------------------------------------
// Pengingat tenggat. Dijalankan berkala (Neon Function Trigger, atau timer di server lokal).
// ---------------------------------------------------------------------
const tanggal = (d: Date) =>
  new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(d) + " WIB";

export async function kirimPengingat(sekarang = new Date()) {
  const besok = new Date(+sekarang + 24 * JAM);
  const pilih = { id: true, judul: true, buyerId: true, artisId: true, batasDP: true, batasReview: true, batasPelunasan: true } as const;
  const tanpaTagihan = { none: { status: "MENUNGGU" } } as const;
  const [pelunasan, dp, review] = await Promise.all([
    prisma.order.findMany({
      where: { status: "MENUNGGU_PELUNASAN", batasPelunasan: { lte: besok }, pembayaran: tanpaTagihan },
      select: pilih,
    }),
    prisma.order.findMany({ where: { status: "MENUNGGU_DP", batasDP: { lte: besok }, pembayaran: tanpaTagihan }, select: pilih }),
    prisma.order.findMany({ where: { status: "MENUNGGU_REVIEW", batasReview: { lte: besok } }, select: pilih }),
  ]);
  const buat = (o: (typeof dp)[number], jenis: "dp" | "pelunasan" | "review", batas: Date): Baru => {
    const lewat = batas <= sekarang;
    const nama = { dp: "DP", pelunasan: "pelunasan", review: "tinjauan" }[jenis];
    return {
      userId: lewat ? o.artisId : o.buyerId,
      tautan: "/orders/" + o.id,
      kunci: `${jenis}-${lewat ? "lewat" : "dekat"}-${o.id}-${+batas}`,
      judul: lewat ? `Batas ${nama} sudah lewat` : `Batas ${nama} dalam 24 jam`,
      isi: lewat
        ? `${o.judul}. ${jenis === "review" ? "Kamu boleh menyetujui tahap ini dan lanjut." : "Kamu boleh membatalkan jika tidak ada pembayaran yang menunggu."}`
        : `${o.judul}. Batasnya ${tanggal(batas)}.`,
    };
  };
  await beriTahu(prisma, [
    ...dp.map((o) => buat(o, "dp", o.batasDP!)),
    ...pelunasan.map((o) => buat(o, "pelunasan", o.batasPelunasan!)),
    ...review.map((o) => buat(o, "review", o.batasReview!)),
  ]);
  await prisma.notifikasi.deleteMany({ where: { createdAt: { lt: new Date(+sekarang - 90 * 24 * JAM) } } });
  adaBaru = true;
  await kirimPush();
}

// ---------------------------------------------------------------------
// Web Push: notifikasi di perangkat walaupun situs tidak dibuka
// ---------------------------------------------------------------------
const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
export const kunciPush = VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY ? VAPID_PUBLIC_KEY : null;

// Alamat langganan datang dari browser pengguna dan server ini mengirim permintaan ke sana,
// jadi hanya layanan push milik pembuat browser yang diterima.
const LAYANAN_PUSH = /^(fcm\.googleapis\.com|(.+\.)?push\.services\.mozilla\.com|(.+\.)?notify\.windows\.com|(.+\.)?push\.apple\.com)$/;
export function alamatPushSah(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !URL.canParse(endpoint)) return false;
  const url = new URL(endpoint);
  return url.protocol === "https:" && !url.port && !url.username && LAYANAN_PUSH.test(url.hostname);
}

// ---------------------------------------------------------------------
// Email lewat Brevo (paket gratis 300 per hari). Mati selama BREVO_API_KEY atau EMAIL_PENGIRIM kosong.
// Pesan percakapan tidak ikut dikirim supaya jatah harian tidak habis.
// ---------------------------------------------------------------------
const { BREVO_API_KEY, EMAIL_PENGIRIM } = process.env;
async function kirimEmail(baris: { userId: number; judul: string; isi: string; tautan: string; kunci: string | null }[]) {
  const penting = baris.filter((n) => !n.kunci?.startsWith("pesan-"));
  if (!BREVO_API_KEY || !EMAIL_PENGIRIM || !penting.length) return;
  const situs = (process.env.FRONTEND_URL ?? "http://localhost:5173").split(",")[0];
  const users = await prisma.user.findMany({
    where: { id: { in: penting.map((n) => n.userId) }, ditutupPada: null, NOT: { email: { endsWith: "@komisio.test" } } },
    select: { id: true, nama: true, email: true },
  });
  await Promise.all(
    penting.map(async (n) => {
      const user = users.find((u) => u.id === n.userId);
      if (!user) return;
      const res = await fetch(process.env.BREVO_URL || "https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": BREVO_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: "Komisio", email: EMAIL_PENGIRIM },
          to: [{ email: user.email, name: user.nama }],
          subject: n.judul,
          textContent: `Halo ${user.nama},\n\n${n.isi || n.judul}\n\nBuka di Komisio: ${situs}${n.tautan}\n\nEmail ini dikirim karena kamu punya akun di Komisio.`,
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) throw new Error("Brevo " + res.status);
    }),
  ).catch((err: Error) => console.error("Email gagal:", err.message));
}

/** Kirim semua notifikasi yang belum diteruskan ke perangkat dan email. Aman dipanggil bersamaan. */
export async function kirimPush() {
  if (!(kunciPush || BREVO_API_KEY) || !adaBaru) return;
  const sekarang = new Date();
  const baris = await prisma.notifikasi.updateManyAndReturn({
    where: { dikirimPada: null, dibacaPada: null, createdAt: { gt: new Date(+sekarang - 24 * JAM) } },
    data: { dikirimPada: sekarang },
  });
  if (!baris.length) return; // tanda tetap menyala: transaksi yang membuatnya bisa saja belum selesai
  adaBaru = false;
  const langganan = kunciPush ? await prisma.langgananPush.findMany({ where: { userId: { in: baris.map((n) => n.userId) } } }) : [];
  await Promise.all([
    kirimEmail(baris),
    ...langganan.flatMap((l) =>
      baris
        .filter((n) => n.userId === l.userId)
        .map((n) =>
          webpush
            .sendNotification(
              { endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } },
              JSON.stringify({ judul: n.judul, isi: n.isi, tautan: n.tautan }),
              {
                TTL: 24 * 60 * 60,
                timeout: 4000,
                vapidDetails: {
                  subject: process.env.VAPID_SUBJECT || "https://komisio-its.web.app",
                  publicKey: kunciPush!,
                  privateKey: VAPID_PRIVATE_KEY!,
                },
              },
            )
            .catch(async (err: { statusCode?: number; message?: string }) => {
              // 404/410: izin dicabut atau browser dihapus.
              if (err.statusCode === 404 || err.statusCode === 410)
                await prisma.langgananPush.deleteMany({ where: { id: l.id } });
              else console.error("Push gagal:", err.statusCode ?? err.message);
            }),
        ),
    ),
  ]);
}
