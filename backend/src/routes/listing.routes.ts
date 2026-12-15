import path from "node:path";
import { Router } from "express";
import { JenisMetode, type Prisma } from "../generated/prisma/client";
import { baca, hapus as hapusBerkas } from "../lib/berkas";
import { prisma } from "../lib/prisma";
import { pathDb, upload } from "../lib/upload";
import { requireAuth, requireRole } from "../middlewares/auth";
import { ACTIVE } from "../services/monitoring";
import { parseId } from "../services/order.helpers";
import { denganRating, ratingArtis } from "../services/ulasan";
import { HttpError } from "../utils/http-error";
import { ownImages } from "./catalog.routes";

// Halaman publik: pencarian listing, detail listing, profil artis.
// Pengaturan artis: gambar, profil, dan metode pembayaran.
export const listingRouter = Router();
const ARTIS = [requireAuth, requireRole("ARTIS")];

const ringkasArtis = {
  id: true,
  nama: true,
  slotMaks: true,
  slotTerpakai: true,
  profil: { select: { avatar: true } },
} satisfies Prisma.UserSelect;
const sertakan = { artis: { select: ringkasArtis }, kategori: true } satisfies Prisma.PaketInclude;

const URUT: Record<string, Prisma.PaketOrderByWithRelationInput> = {
  terbaru: { createdAt: "desc" },
  termurah: { harga: "asc" },
  termahal: { harga: "desc" },
  tercepat: { targetHariPerTahap: "asc" },
};

// GET /listings?search=&kategoriId=&hargaMaks=&tersedia=1&urut=&page=&limit=
listingRouter.get("/listings", async (req, res) => {
  const q = req.query;
  const where: Prisma.PaketWhereInput = { terbit: true };
  const search = typeof q.search === "string" ? q.search.trim().slice(0, 100) : "";
  if (search)
    where.OR = [
      { nama: { contains: search, mode: "insensitive" } },
      { deskripsi: { contains: search, mode: "insensitive" } },
      { artis: { nama: { contains: search, mode: "insensitive" } } },
      { kategori: { nama: { contains: search, mode: "insensitive" } } },
    ];
  if (q.kategoriId) where.kategoriId = parseId(q.kategoriId, "Gaya");
  if (q.hargaMaks) where.harga = { lte: parseId(q.hargaMaks, "Harga maksimal") };
  if (q.tersedia === "1") where.artis = { slotTerpakai: { lt: prisma.user.fields.slotMaks } };

  const page = Math.max(1, Number.parseInt(String(q.page ?? "1"), 10) || 1);
  const limit = Math.min(48, Math.max(1, Number.parseInt(String(q.limit ?? "12"), 10) || 12));
  const urut = typeof q.urut === "string" && Object.hasOwn(URUT, q.urut) ? URUT[q.urut] : URUT.terbaru;
  const [data, total] = await prisma.$transaction([
    prisma.paket.findMany({ where, include: sertakan, orderBy: [urut, { id: "asc" }], skip: (page - 1) * limit, take: limit }),
    prisma.paket.count({ where }),
  ]);
  res.json({ success: true, data: await denganRating(data), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
});

// Listing milik artis yang login, termasuk draf dan yang ditutup
listingRouter.get("/listings/saya", ...ARTIS, async (req, res) => {
  const data = await prisma.paket.findMany({
    where: { artisId: req.user!.id },
    include: { kategori: true, _count: { select: { orders: true } } },
    orderBy: { id: "asc" },
  });
  res.json({ success: true, data });
});
listingRouter.get("/listings/saya/:id", ...ARTIS, async (req, res) => {
  const data = await prisma.paket.findUniqueOrThrow({ where: { id: parseId(req.params.id), artisId: req.user!.id } });
  res.json({ success: true, data });
});

listingRouter.get("/listings/:id", async (req, res) => {
  const data = await prisma.paket.findUnique({
    where: { id: parseId(req.params.id), terbit: true },
    include: {
      kategori: true,
      artis: {
        select: {
          ...ringkasArtis,
          profil: { select: { avatar: true, bio: true, ketentuan: true } },
          addOns: { orderBy: { id: "asc" } },
        },
      },
    },
  });
  if (!data) throw new HttpError(404, "Listing tidak ditemukan atau sedang ditutup");
  const antrean = await prisma.order.count({ where: { artisId: data.artisId, status: { in: [...ACTIVE] } } });
  res.json({ success: true, data: { ...(await denganRating([data]))[0], antrean } });
});

// ---------------------------------------------------------------------
// Tautan bagikan. WhatsApp dan sejenisnya tidak menjalankan JavaScript, jadi judul dan gambar
// tiap listing harus sudah ada di HTML. Pengunjung biasa langsung dipindahkan ke situs.
// ---------------------------------------------------------------------
const aman = (teks: string) => teks.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
listingRouter.get("/bagikan/:jenis/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const situs = (process.env.FRONTEND_URL ?? "http://localhost:5173").split(",")[0];
  let judul = "Komisio: pesan gambar dari ilustrator";
  let isi = "Bandingkan harga, waktu, dan jatah revisi sebelum memesan.";
  let gambar: string | null | undefined;
  let tujuan = situs;
  if (req.params.jenis === "listing") {
    const l = await prisma.paket.findUnique({ where: { id, terbit: true }, include: { artis: { select: { nama: true } } } });
    tujuan += "/listing/" + id;
    if (l) {
      judul = `${l.nama} oleh ${l.artis.nama}`;
      isi = `Rp${Number(l.harga).toLocaleString("id-ID")}. ${l.deskripsi}`;
      gambar = (l.gambar as string[])[0];
    }
  } else if (req.params.jenis === "artis") {
    const a = await prisma.user.findUnique({ where: { id, role: "ARTIS", ditutupPada: null }, select: { nama: true, profil: { select: { bio: true, avatar: true, banner: true } } } });
    tujuan += "/artis/" + id;
    if (a) {
      judul = `${a.nama} di Komisio`;
      isi = a.profil?.bio || isi;
      gambar = a.profil?.banner ?? a.profil?.avatar;
    }
  } else throw new HttpError(404, "Tautan tidak ditemukan");
  isi = isi.replace(/\s+/g, " ").slice(0, 200);
  const asal = req.get("x-komisio-asal") ?? `${req.protocol}://${req.get("host")}`; // diisi function.ts di Neon
  const foto = gambar ? `${asal}/api/berkas/${gambar.split("/").pop()}` : situs + "/og.jpg";
  const meta = { "og:site_name": "Komisio", "og:type": "website", "og:locale": "id_ID", "og:title": judul, "og:description": isi, "og:image": foto, "og:image:alt": judul };
  res.set("Cache-Control", "public, max-age=300").type("html").send(`<!doctype html>
<html lang="id"><head><meta charset="utf-8"><title>${aman(judul)}</title>
<meta name="description" content="${aman(isi)}"><meta name="twitter:card" content="summary_large_image"><meta name="robots" content="noindex">
${Object.entries(meta).map(([k, v]) => `<meta property="${k}" content="${aman(v)}">`).join("\n")}
<script>location.replace(${JSON.stringify(tujuan)})</script></head>
<body><a href="${aman(tujuan)}">Buka di Komisio</a></body></html>`);
});

// ---------------------------------------------------------------------
// Gambar publik
// ---------------------------------------------------------------------
listingRouter.post("/gambar", ...ARTIS, upload.array("publik", 8), async (req, res) => {
  const files = (req.files as Express.Multer.File[]) ?? [];
  if (!files.length) throw new HttpError(400, "Pilih gambar terlebih dahulu.");
  res.status(201).json({ success: true, data: files.map(pathDb) });
});
listingRouter.get("/berkas/:nama", async (req, res) => {
  const { nama } = req.params;
  const isi = /^[\w-][\w.-]*\.(png|jpe?g|webp)$/.test(nama) ? await baca("uploads/publik/" + nama) : null;
  if (!isi) {
    res.set("Cache-Control", "no-store");
    throw new HttpError(404, "Gambar tidak ditemukan");
  }
  res.set({ "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
  res.type(path.extname(nama)).send(isi);
});

// ---------------------------------------------------------------------
// Profil artis
// ---------------------------------------------------------------------
listingRouter.get("/profil/:id", async (req, res) => {
  const data = await prisma.user.findUnique({
    where: { id: parseId(req.params.id), role: "ARTIS", ditutupPada: null },
    select: {
      ...ringkasArtis,
      profil: true,
      paket: { where: { terbit: true }, include: sertakan, orderBy: { id: "asc" } },
    },
  });
  if (!data) throw new HttpError(404, "Profil artis tidak ditemukan");
  const [rating, ulasan] = await Promise.all([
    ratingArtis([data.id]),
    prisma.ulasan.findMany({
      where: { artisId: data.id, disembunyikan: false },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { orderId: true, nilai: true, isi: true, createdAt: true, order: { select: { buyer: { select: { nama: true } }, paket: { select: { nama: true } } } } },
    }),
  ]);
  const paket = data.paket.map((p) => ({ ...p, artis: { ...p.artis, rating: rating.get(data.id) ?? null } }));
  res.json({
    success: true,
    data: {
      ...data,
      paket,
      rating: rating.get(data.id) ?? null,
      // Halaman publik hanya memuat nama depan pembeli.
      ulasan: ulasan.map(({ order, ...u }) => ({ ...u, nama: order.buyer.nama.split(" ")[0], listing: order.paket.nama })),
    },
  });
});

const MAKS_KODE = 30000;
listingRouter.put("/profil", ...ARTIS, async (req, res) => {
  const artisId = req.user!.id;
  const body = req.body ?? {};
  const errors: Record<string, string> = {};
  const teks = (key: string, maks: number) => {
    const value = body[key] ?? "";
    if (typeof value === "string" && value.length <= maks) return value;
    errors[key] = `Maksimal ${maks.toLocaleString("id-ID")} karakter`;
    return "";
  };
  const satuGambar = (key: string) => (body[key] ? ownImages([body[key]], artisId, key, 1)[0] : null);
  const data = {
    bio: teks("bio", 500).trim(),
    ketentuan: teks("ketentuan", 2000).trim(),
    html: teks("html", MAKS_KODE),
    css: teks("css", MAKS_KODE),
    js: teks("js", MAKS_KODE),
    warna: teks("warna", 7) || "#6041dc",
    avatar: satuGambar("avatar"),
    banner: satuGambar("banner"),
    galeri: [] as { file: string; judul: string }[],
  };
  if (!/^#[0-9a-f]{6}$/i.test(data.warna)) errors.warna = "Pilih warna yang valid";
  const galeri: unknown[] = Array.isArray(body.galeri) ? body.galeri : [];
  const files = ownImages(galeri.map((g) => (g as { file?: unknown })?.file), artisId, "galeri", 24);
  data.galeri = files.map((file, i) => ({ file, judul: String((galeri[i] as { judul?: unknown }).judul ?? "").trim().slice(0, 100) }));
  if (Object.keys(errors).length) throw new HttpError(400, "Periksa isian profil.", errors);

  const hasil = await prisma.profilArtis.upsert({ where: { artisId }, update: data, create: { artisId, ...data } });
  res.json({ success: true, message: "Profil disimpan.", data: hasil });
});

// ---------------------------------------------------------------------
// Metode pembayaran artis (transfer langsung)
// ---------------------------------------------------------------------
listingRouter.get("/metode-bayar", ...ARTIS, async (req, res) => {
  res.json({
    success: true,
    data: await prisma.metodeBayar.findMany({ where: { artisId: req.user!.id }, orderBy: { id: "asc" } }),
  });
});
listingRouter.post("/metode-bayar", ...ARTIS, upload.single("qris"), async (req, res) => {
  const artisId = req.user!.id;
  const { jenis } = req.body ?? {};
  const isi = (key: string) => (typeof req.body?.[key] === "string" ? req.body[key].trim().slice(0, 80) : "");
  const errors: Record<string, string> = {};
  if (!Object.values(JenisMetode).includes(jenis)) errors.jenis = "Pilih jenis metode";
  const atasNama = isi("atasNama");
  if (!atasNama) errors.atasNama = "Isi nama pemilik sesuai yang tampil di aplikasi pembayaran";
  const nomor = isi("nomor").replace(/[\s.-]/g, "");
  const penyedia = jenis === "QRIS" ? "QRIS" : isi("penyedia");
  if (jenis === "QRIS") {
    if (!req.file) errors.qris = "Unggah gambar QRIS";
  } else {
    if (!penyedia) errors.penyedia = "Isi nama bank atau e-wallet";
    if (!/^\d{6,20}$/.test(nomor)) errors.nomor = "Nomor berisi 6–20 angka";
    if (req.file) errors.qris = "Gambar hanya untuk QRIS";
  }
  if (Object.keys(errors).length) throw new HttpError(400, "Periksa metode pembayaran.", errors);
  if ((await prisma.metodeBayar.count({ where: { artisId } })) >= 6)
    throw new HttpError(409, "Maksimal 6 metode pembayaran. Hapus salah satu dulu.");
  const data = await prisma.metodeBayar.create({
    data: { artisId, jenis, penyedia, atasNama, nomor: jenis === "QRIS" ? null : nomor, qrisPath: req.file ? pathDb(req.file) : null },
  });
  res.status(201).json({ success: true, data });
});
listingRouter.delete("/metode-bayar/:id", ...ARTIS, async (req, res) => {
  const hapus = await prisma.metodeBayar.delete({ where: { id: parseId(req.params.id), artisId: req.user!.id } });
  if (hapus.qrisPath) await hapusBerkas(hapus.qrisPath).catch(() => {});
  res.status(204).end();
});
