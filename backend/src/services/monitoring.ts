import { type Prisma } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";

export const STAGES = ["SKETSA", "LINEART", "PEWARNAAN", "FINAL"] as const;
export const ACTIVE = ["MENUNGGU_DP", "DIKERJAKAN", "MENUNGGU_REVIEW"] as const;
export const DAY = 86400000;

export function averageStageDays(
  logs: { statusLama: string | null; aksi: string; waktu: Date }[],
) {
  const samples: Record<string, number[]> = {};
  let started: number | undefined;
  for (const log of logs) {
    if (log.aksi.startsWith("VERIFIKASI_DP")) started = log.waktu.getTime();
    if (
      log.statusLama === "MENUNGGU_REVIEW" &&
      /^(SETUJUI_WIP|SETUJUI_OTOMATIS)_/.test(log.aksi)
    ) {
      const stage = STAGES.find((value) => log.aksi.endsWith("_" + value));
      if (stage && started !== undefined && +log.waktu >= started) {
        (samples[stage] ??= []).push((+log.waktu - started) / DAY);
        started = +log.waktu;
      }
    }
  }
  return samples;
}

export async function monitor(
  where: Prisma.OrderWhereInput,
  userId: number,
  artist: boolean,
) {
  const byStatus = prisma.order.groupBy({
    by: ["status"],
    orderBy: { status: "asc" },
    where,
    _count: { _all: true },
  });
  const byStage = prisma.order.groupBy({
    by: ["tahap"],
    orderBy: { tahap: "asc" },
    where,
    _count: { _all: true },
  });
  const byCategory = prisma.order.groupBy({
    by: ["kategoriId"],
    orderBy: { kategoriId: "asc" },
    where,
    _count: { _all: true },
  });
  const [statuses, stages, categories, earnings, refunds, artistSlot, rows] =
    await prisma.$transaction(
      [
        byStatus,
        byStage,
        byCategory,
        prisma.pembayaran.aggregate({
          where: { status: "TERVERIFIKASI", order: where },
          _sum: { nominal: true },
        }),
        prisma.pengembalian.aggregate({ where: { order: where }, _sum: { nominal: true } }),
        prisma.user.findUnique({
          where: { id: userId },
          select: { slotMaks: true, slotTerpakai: true },
        }),
        prisma.order.findMany({
          where,
          select: {
            status: true,
            tahapDimulaiPada: true,
            targetHariSaatPesan: true,
            logs: {
              select: { aksi: true, waktu: true, statusLama: true },
              orderBy: [{ waktu: "asc" }, { id: "asc" }],
            },
          },
        }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
  const now = Date.now();
  const samples = rows.map((order) => averageStageDays(order.logs));
  return {
    total: rows.length,
    status: Object.fromEntries(
      statuses.map((row) => [row.status, row._count._all]),
    ),
    tahap: Object.fromEntries(
      stages.map((row) => [row.tahap, row._count._all]),
    ),
    kategori: Object.fromEntries(
      categories.map((row) => [row.kategoriId, row._count._all]),
    ),
    terverifikasi: Number(earnings._sum.nominal ?? 0) - Number(refunds._sum.nominal ?? 0),
    slot: artist ? artistSlot : null,
    // MENUNGGU_REVIEW tidak dihitung: yang ditunggu pembeli, bukan artis. Label di order.jsx memakai aturan yang sama.
    terlambat: rows.filter(
      (order) =>
        order.status === "DIKERJAKAN" &&
        order.tahapDimulaiPada &&
        now - +order.tahapDimulaiPada > order.targetHariSaatPesan * DAY,
    ).length,
    durasi: Object.fromEntries(
      STAGES.map((stage) => {
        const values = samples.flatMap((order) => order[stage] ?? []);
        return [
          stage,
          values.length
            ? values.reduce((sum, n) => sum + n, 0) / values.length
            : null,
        ];
      }),
    ),
  };
}

export async function estimate(order: {
  id: number;
  artisId: number;
  createdAt: Date;
  tahap: string;
  status: string;
  targetHariSaatPesan: number;
}) {
  if (
    !(ACTIVE as readonly string[]).includes(order.status) &&
    order.status !== "DIAJUKAN"
  )
    return null;
  const [ahead, history] = await Promise.all([
    prisma.order.count({
      where: {
        artisId: order.artisId,
        status: { in: [...ACTIVE] },
        OR: [
          { createdAt: { lt: order.createdAt } },
          { createdAt: order.createdAt, id: { lt: order.id } },
        ],
      },
    }),
    prisma.order.findMany({
      where: { artisId: order.artisId },
      select: {
        logs: {
          select: { aksi: true, waktu: true, statusLama: true },
          orderBy: [{ waktu: "asc" }, { id: "asc" }],
        },
      },
    }),
  ]);
  const remaining = STAGES.slice(
    Math.max(
      0,
      STAGES.findIndex((stage) => stage === order.tahap),
    ),
  );
  const samples = history.map((item) => averageStageDays(item.logs));
  const days = remaining.reduce((total, stage) => {
    const values = samples.flatMap((item) => item[stage] ?? []);
    const avgDays = values.length
      ? values.reduce((sum, n) => sum + n, 0) / values.length
      : order.targetHariSaatPesan;
    return total + avgDays;
  }, 0);
  return {
    posisi: ahead + 1,
    estimasiSelesai: new Date(
      Date.now() + Math.max(1, Math.ceil((ahead + 1) * days)) * DAY,
    ),
  };
}
