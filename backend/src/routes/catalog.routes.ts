import { Router, type RequestHandler } from "express";
import { Role, StatusOrder, Tahap } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middlewares/auth";
import { parseId } from "../services/order.helpers";
import { bacaPertanyaan } from "../services/brief";
import { HttpError } from "../utils/http-error";

export const catalogRouter = Router();
const artistFields = {
  id: true,
  nama: true,
  slotMaks: true,
  slotTerpakai: true,
} as const;
const send = (
  res: Parameters<RequestHandler>[1],
  data: unknown,
  status = 200,
) => res.status(status).json({ success: true, data });

catalogRouter.get("/options", async (_req, res) => {
  const [artis, kategori] = await Promise.all([
    prisma.user.findMany({
      where: { role: Role.ARTIS, ditutupPada: null },
      select: {
        ...artistFields,
        profil: { select: { avatar: true, banner: true, warna: true, bio: true } },
        paket: { where: { terbit: true }, orderBy: { id: "asc" } },
        addOns: { orderBy: { id: "asc" } },
      },
      orderBy: { id: "asc" },
    }),
    prisma.kategori.findMany({ orderBy: { nama: "asc" } }),
  ]);
  send(res, {
    artis,
    kategori,
    status: Object.values(StatusOrder),
    tahap: Object.values(Tahap),
    role: [Role.ARTIS, Role.BUYER],
  });
});
catalogRouter.get("/options/artists", async (_req, res) => {
  send(
    res,
    await prisma.user.findMany({
      where: { role: Role.ARTIS, ditutupPada: null },
      select: artistFields,
      orderBy: { id: "asc" },
    }),
  );
});
catalogRouter.get("/options/statuses", (_req, res) =>
  send(res, Object.values(StatusOrder)),
);
catalogRouter.get("/options/stages", (_req, res) =>
  send(res, Object.values(Tahap)),
);
catalogRouter.get("/options/categories", async (_req, res) =>
  send(res, await prisma.kategori.findMany({ orderBy: { nama: "asc" } })),
);
catalogRouter.get("/options/packages", async (req, res) => {
  send(
    res,
    await prisma.paket.findMany({
      where: { artisId: parseId(req.query.artisId, "ID artis"), terbit: true },
      orderBy: { id: "asc" },
    }),
  );
});
catalogRouter.get("/options/addons", async (req, res) => {
  send(
    res,
    await prisma.addOn.findMany({
      where: { artisId: parseId(req.query.artisId, "ID artis") },
      orderBy: { id: "asc" },
    }),
  );
});

const artistOnly = [requireAuth, requireRole("ARTIS")];

function name(value: unknown) {
  if (
    typeof value !== "string" ||
    value.trim().length < 1 ||
    value.trim().length > 100
  )
    throw new HttpError(400, "Isi nama dengan 1–100 karakter.", {
      nama: "Nama wajib diisi (maksimal 100 karakter)",
    });
  return value.trim();
}

function integer(value: unknown, field: string, min: number, max: number) {
  const n = typeof value === "number" ? value : NaN;
  if (!Number.isInteger(n) || n < min || n > max)
    throw new HttpError(400, "Periksa isian angka.", {
      [field]: "Masukkan bilangan bulat " + min + "–" + max,
    });
  return n;
}

function price(value: unknown, min: number) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > 9999999999.99 ||
    !/^\d+(\.\d{1,2})?$/.test(String(value))
  )
    throw new HttpError(400, "Harga tidak valid.", {
      harga: "Masukkan harga dalam rupiah dengan maksimal dua desimal.",
    });
  return value;
}

function text(value: unknown, field: string, max: number) {
  if (value === undefined) return "";
  if (typeof value !== "string" || value.trim().length > max)
    throw new HttpError(400, "Teks terlalu panjang.", { [field]: "Maksimal " + max + " karakter" });
  return value.trim();
}

/** Gambar publik yang diunggah artis ini sendiri (awalan nama file = id pengunggah). */
export function ownImages(value: unknown, artisId: number, field: string, max: number): string[] {
  const own = new RegExp("^uploads/publik/u" + artisId + "-[\\w.-]+\\.(png|jpe?g|webp)$");
  if (!Array.isArray(value) || value.length > max || value.some((v) => typeof v !== "string" || !own.test(v)))
    throw new HttpError(400, "Periksa gambar.", { [field]: "Maksimal " + max + " gambar yang kamu unggah sendiri" });
  return value;
}

async function packageData(body: Record<string, unknown>, artisId: number) {
  const terbit = body.terbit !== false;
  const data = {
    terbit,
    deskripsi: text(body.deskripsi, "deskripsi", 2000),
    termasuk: text(body.termasuk, "termasuk", 1000),
    hakPakai: text(body.hakPakai, "hakPakai", 300),
    gambar: ownImages(body.gambar ?? [], artisId, "gambar", 8),
    pertanyaan: bacaPertanyaan(body.pertanyaan ?? []),
    kategoriId:
      body.kategoriId == null
        ? null
        : integer(body.kategoriId, "kategoriId", 1, 2147483647),
    nama: name(body.nama),
    harga: price(body.harga, 1),
    kuotaRevisiPerTahap: integer(
      body.kuotaRevisiPerTahap,
      "kuotaRevisiPerTahap",
      0,
      30,
    ),
    targetHariPerTahap: integer(
      body.targetHariPerTahap,
      "targetHariPerTahap",
      1,
      365,
    ),
    persenDP: integer(body.persenDP, "persenDP", 1, 99),
  };
  if (data.kategoriId && !(await prisma.kategori.count({ where: { id: data.kategoriId } })))
    throw new HttpError(400, "Pilih gaya gambar.", { kategoriId: "Gaya tidak ditemukan" });
  // Draf boleh belum lengkap. Listing yang tampil ke pembeli harus jelas.
  const kurang: Record<string, string> = {};
  if (!data.gambar.length) kurang.gambar = "Tambahkan minimal satu contoh karya.";
  if (!data.deskripsi) kurang.deskripsi = "Jelaskan apa yang akan kamu gambar.";
  if (!data.kategoriId) kurang.kategoriId = "Pilih gaya gambar.";
  if (terbit && Object.keys(kurang).length)
    throw new HttpError(400, "Lengkapi listing sebelum diterbitkan.", kurang);
  return data;
}

async function remove(action: () => Promise<unknown>) {
  try {
    await action();
  } catch (err) {
    if ((err as { code?: string }).code === "P2003")
      throw new HttpError(
        409,
        "Data ini masih terhubung ke pesanan dan tidak bisa dihapus.",
      );
    throw err;
  }
}

catalogRouter.get("/packages", async (_req, res) =>
  send(res, await prisma.paket.findMany({ where: { terbit: true }, orderBy: { id: "asc" } })),
);
catalogRouter.get("/packages/:id", async (req, res) =>
  send(
    res,
    await prisma.paket.findUniqueOrThrow({
      where: { id: parseId(req.params.id), terbit: true },
    }),
  ),
);
catalogRouter.post("/packages", ...artistOnly, async (req, res) => {
  send(
    res,
    await prisma.paket.create({
      data: {
        ...(await packageData(req.body ?? {}, req.user!.id)),
        artisId: req.user!.id,
      },
    }),
    201,
  );
});
catalogRouter.patch("/packages/:id", ...artistOnly, async (req, res) => {
  const where = { id: parseId(req.params.id), artisId: req.user!.id };
  const before = await prisma.paket.findUniqueOrThrow({ where });
  const data = await packageData(
    { ...before, harga: Number(before.harga), ...req.body },
    req.user!.id,
  );
  if (before.ditahan && data.terbit)
    throw new HttpError(409, "Listing ini diturunkan pengelola Komisio dan belum bisa diterbitkan. Alasan: " + before.ditahan);
  send(res, await prisma.paket.update({ where, data }));
});
catalogRouter.delete("/packages/:id", ...artistOnly, async (req, res) => {
  await remove(() =>
    prisma.paket.delete({
      where: { id: parseId(req.params.id), artisId: req.user!.id },
    }),
  );
  res.status(204).end();
});

catalogRouter.get("/addons", async (_req, res) =>
  send(res, await prisma.addOn.findMany({ orderBy: { id: "asc" } })),
);
catalogRouter.get("/addons/:id", async (req, res) =>
  send(
    res,
    await prisma.addOn.findUniqueOrThrow({
      where: { id: parseId(req.params.id) },
    }),
  ),
);
catalogRouter.post("/addons", ...artistOnly, async (req, res) => {
  send(
    res,
    await prisma.addOn.create({
      data: {
        nama: name(req.body?.nama),
        harga: price(req.body?.harga, 0),
        artisId: req.user!.id,
      },
    }),
    201,
  );
});
catalogRouter.patch("/addons/:id", ...artistOnly, async (req, res) => {
  const where = { id: parseId(req.params.id), artisId: req.user!.id };
  const before = await prisma.addOn.findUniqueOrThrow({ where });
  const body = { nama: before.nama, harga: Number(before.harga), ...req.body };
  send(
    res,
    await prisma.addOn.update({
      where,
      data: { nama: name(body.nama), harga: price(body.harga, 0) },
    }),
  );
});
catalogRouter.delete("/addons/:id", ...artistOnly, async (req, res) => {
  await remove(() =>
    prisma.addOn.delete({
      where: { id: parseId(req.params.id), artisId: req.user!.id },
    }),
  );
  res.status(204).end();
});

catalogRouter.get("/categories", async (_req, res) =>
  send(res, await prisma.kategori.findMany({ orderBy: { nama: "asc" } })),
);
catalogRouter.get("/categories/:id", async (req, res) =>
  send(
    res,
    await prisma.kategori.findUniqueOrThrow({
      where: { id: parseId(req.params.id) },
    }),
  ),
);
catalogRouter.post("/categories", ...artistOnly, async (req, res) => {
  send(
    res,
    await prisma.kategori.create({ data: { nama: name(req.body?.nama) } }),
    201,
  );
});
/** Gaya dipakai bersama. Artis hanya boleh mengubahnya selama tidak dipakai artis lain. */
const gayaBebas = (id: number, artisId: number) => {
  const artisLain = { none: { artisId: { not: artisId } } };
  return { id, paket: artisLain, orders: artisLain };
};
async function pastikanGaya(id: number, jumlah: number) {
  if (jumlah) return;
  await prisma.kategori.findUniqueOrThrow({ where: { id } });
  throw new HttpError(409, "Gaya ini dipakai artis lain dan tidak bisa diubah.");
}
catalogRouter.patch("/categories/:id", ...artistOnly, async (req, res) => {
  const id = parseId(req.params.id);
  const { count } = await prisma.kategori.updateMany({
    where: gayaBebas(id, req.user!.id),
    data: { nama: name(req.body?.nama) },
  });
  await pastikanGaya(id, count);
  send(res, await prisma.kategori.findUniqueOrThrow({ where: { id } }));
});
catalogRouter.delete("/categories/:id", ...artistOnly, async (req, res) => {
  const id = parseId(req.params.id);
  await remove(async () => {
    const { count } = await prisma.kategori.deleteMany({ where: gayaBebas(id, req.user!.id) });
    await pastikanGaya(id, count);
  });
  res.status(204).end();
});
