import { Router, type RequestHandler } from "express";
import { Role, StatusOrder, Tahap } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middlewares/auth";
import { parseId } from "../services/order.helpers";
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
      where: { role: Role.ARTIS },
      select: {
        ...artistFields,
        paket: { orderBy: { id: "asc" } },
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
    role: Object.values(Role),
  });
});
catalogRouter.get("/options/artists", async (_req, res) => {
  send(
    res,
    await prisma.user.findMany({
      where: { role: Role.ARTIS },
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
      where: { artisId: parseId(req.query.artisId, "ID artis") },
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

function packageData(body: Record<string, unknown>) {
  return {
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
  send(res, await prisma.paket.findMany({ orderBy: { id: "asc" } })),
);
catalogRouter.get("/packages/:id", async (req, res) =>
  send(
    res,
    await prisma.paket.findUniqueOrThrow({
      where: { id: parseId(req.params.id) },
    }),
  ),
);
catalogRouter.post("/packages", ...artistOnly, async (req, res) => {
  send(
    res,
    await prisma.paket.create({
      data: { ...packageData(req.body ?? {}), artisId: req.user!.id },
    }),
    201,
  );
});
catalogRouter.patch("/packages/:id", ...artistOnly, async (req, res) => {
  const where = { id: parseId(req.params.id), artisId: req.user!.id };
  const before = await prisma.paket.findUniqueOrThrow({ where });
  const data = packageData({
    ...before,
    harga: Number(before.harga),
    ...req.body,
  });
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
catalogRouter.patch("/categories/:id", ...artistOnly, async (req, res) => {
  send(
    res,
    await prisma.kategori.update({
      where: { id: parseId(req.params.id) },
      data: { nama: name(req.body?.nama) },
    }),
  );
});
catalogRouter.delete("/categories/:id", ...artistOnly, async (req, res) => {
  await remove(() =>
    prisma.kategori.delete({ where: { id: parseId(req.params.id) } }),
  );
  res.status(204).end();
});
