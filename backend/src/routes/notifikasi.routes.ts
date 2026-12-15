import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middlewares/auth";
import { alamatPushSah, kunciPush } from "../services/notifikasi";
import { parseId } from "../services/order.helpers";
import { HttpError } from "../utils/http-error";

export const notifikasiRouter = Router();
notifikasiRouter.use(requireAuth);

notifikasiRouter.get("/", async (req, res) => {
  const userId = req.user!.id;
  const [data, belum] = await Promise.all([
    prisma.notifikasi.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: { id: true, judul: true, isi: true, tautan: true, dibacaPada: true, createdAt: true },
    }),
    prisma.notifikasi.count({ where: { userId, dibacaPada: null } }),
  ]);
  res.json({ success: true, data, meta: { belum, kunciPush } });
});

// Tandai satu ({ id }) atau semua ({}) sudah dibaca
notifikasiRouter.post("/baca", async (req, res) => {
  const id = req.body?.id === undefined ? undefined : parseId(req.body.id);
  await prisma.notifikasi.updateMany({ where: { userId: req.user!.id, id, dibacaPada: null }, data: { dibacaPada: new Date() } });
  res.json({ success: true });
});

// Nyalakan notifikasi di browser ini. Body = PushSubscription.toJSON()
notifikasiRouter.post("/push", async (req, res) => {
  const { endpoint, keys } = req.body ?? {};
  const kunci = (v: unknown) => typeof v === "string" && /^[\w-]{16,120}=*$/.test(v);
  if (!kunciPush) throw new HttpError(409, "Notifikasi perangkat belum tersedia.");
  if (!alamatPushSah(endpoint) || !kunci(keys?.p256dh) || !kunci(keys?.auth))
    throw new HttpError(400, "Browser ini tidak memberi alamat notifikasi yang dikenal.");
  const data = { userId: req.user!.id, p256dh: keys.p256dh, auth: keys.auth };
  await prisma.langgananPush.upsert({ where: { endpoint }, update: data, create: { ...data, endpoint } });
  res.status(201).json({ success: true });
});
notifikasiRouter.delete("/push", async (req, res) => {
  await prisma.langgananPush.deleteMany({ where: { userId: req.user!.id, endpoint: String(req.body?.endpoint) } });
  res.status(204).end();
});
