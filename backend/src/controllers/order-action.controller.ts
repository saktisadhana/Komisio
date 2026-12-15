import path from "node:path";
import type { RequestHandler, Response } from "express";
import type { Order, StatusOrder } from "../generated/prisma/client";
import { baca } from "../lib/berkas";
import { prisma } from "../lib/prisma";
import { ambilFile, pathDb } from "../lib/upload";
import {
  BATAS_DP_HARI,
  BATAS_PELUNASAN_HARI,
  HARI,
  BATAS_REVIEW_HARI,
  URUTAN_TAHAP,
  ambilPesananMilik,
  catatLog,
  hariLagi,
  kembalikanSlot,
  labelStatus,
  pakaiSlot,
  parseId,
  pastikanStatus,
  ubahStatusBersyarat,
} from "../services/order.helpers";
import { segarkanPesanan } from "../services/pembayaran";
import { HttpError } from "../utils/http-error";

/** Kirim kondisi pesanan terbaru setelah aksi berhasil. */
async function kirimPesanan(res: Response, id: number, message: string) {
  const data = await prisma.order.findUnique({ where: { id } });
  res.json({ success: true, message, data });
}

// ---------------------------------------------------------------------
// POST /orders/:id/accept — ARTIS menerima pesanan [T1]
// ---------------------------------------------------------------------
export const terimaPesanan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["DIAJUKAN"], "menerima pesanan");

  await prisma.$transaction(async (tx) => {
    // (1) slot +1 hanya jika masih ada sisa → kalau penuh, 409 dan tidak ada yang berubah
    await pakaiSlot(tx, order.artisId);
    // (2) DIAJUKAN → MENUNGGU_DP, isi batas DP
    await ubahStatusBersyarat(tx, id, { status: "DIAJUKAN" }, { status: "MENUNGGU_DP", batasDP: hariLagi(BATAS_DP_HARI) });
    // (3) log
    await catatLog(tx, { orderId: id, userId: req.user!.id, aksi: "TERIMA_PESANAN", statusLama: "DIAJUKAN", statusBaru: "MENUNGGU_DP" });
  });

  await kirimPesanan(res, id, "Pesanan diterima. Menunggu pembeli membayar DP.");
};

// ---------------------------------------------------------------------
// POST /orders/:id/reject — ARTIS menolak pesanan
// ---------------------------------------------------------------------
export const tolakPesanan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["DIAJUKAN"], "menolak pesanan");

  await prisma.$transaction(async (tx) => {
    await ubahStatusBersyarat(tx, id, { status: "DIAJUKAN" }, { status: "DITOLAK" });
    await catatLog(tx, { orderId: id, userId: req.user!.id, aksi: "TOLAK_PESANAN", statusLama: "DIAJUKAN", statusBaru: "DITOLAK" });
  });

  await kirimPesanan(res, id, "Pesanan ditolak");
};

// ---------------------------------------------------------------------
// POST /orders/:id/cancel — pembatalan oleh pembeli atau artis
//   Pembeli : DIAJUKAN                    → slot tidak berubah
//   Pembeli : DIKERJAKAN & tahap SKETSA   → slot kembali, DP hangus
//   Artis   : DP atau pelunasan lewat tenggat tanpa pembayaran tertunda → slot kembali
// ---------------------------------------------------------------------
export const batalkanPesanan: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const user = req.user!;
  const order = await ambilPesananMilik(id, user);

  if (req.method === "DELETE") pastikanStatus(order, ["DIAJUKAN"], "menghapus pengajuan");

  let aksi: string;
  let syarat: Parameters<typeof ubahStatusBersyarat>[2];
  let pakaiSlotSebelumnya: boolean;

  if (user.role === "BUYER" && order.status === "DIAJUKAN") {
    aksi = "BATALKAN_PESANAN";
    syarat = { status: "DIAJUKAN" };
    pakaiSlotSebelumnya = false;
  } else if (user.role === "BUYER" && order.status === "DIKERJAKAN") {
    if (order.tahap !== "SKETSA") {
      throw new HttpError(409, "Pesanan hanya bisa dibatalkan pembeli selama tahap SKETSA");
    }
    aksi = "BATALKAN_DP_HANGUS";
    syarat = { status: "DIKERJAKAN", tahap: "SKETSA" };
    pakaiSlotSebelumnya = true;
  } else if (user.role === "ARTIS" && (order.status === "MENUNGGU_DP" || order.status === "MENUNGGU_PELUNASAN")) {
    const dp = order.status === "MENUNGGU_DP";
    const batas = dp ? order.batasDP : order.batasPelunasan;
    const sekarang = new Date();
    if (!batas || batas > sekarang) {
      throw new HttpError(409, dp
        ? "Pesanan baru bisa dibatalkan setelah batas pembayaran DP lewat"
        : "Pesanan baru bisa dibatalkan setelah batas pelunasan lewat");
    }
    await segarkanPesanan(id);
    aksi = dp ? "BATALKAN_DP_LEWAT" : "BATALKAN_PELUNASAN_LEWAT";
    syarat = dp
      ? { status: "MENUNGGU_DP", batasDP: { lte: sekarang } }
      : { status: "MENUNGGU_PELUNASAN", batasPelunasan: { lte: sekarang } };
    pakaiSlotSebelumnya = true;
  } else {
    throw new HttpError(
      409,
      `Pesanan berstatus ${labelStatus(order.status)} tidak bisa dibatalkan oleh ${user.role === "BUYER" ? "pembeli" : "artis"}`,
    );
  }

  await prisma.$transaction(async (tx) => {
    await ubahStatusBersyarat(tx, id, syarat, { status: "DIBATALKAN" });
    // Pembuatan pembayaran juga mengunci Order lebih dulu. Jika ada pembayaran
    // yang mendahului pembatalan, batalkan perubahan status dalam transaksi ini.
    if (user.role === "ARTIS" && await tx.pembayaran.findFirst({
      where: { orderId: id, jenis: order.status === "MENUNGGU_DP" ? "DP" : "PELUNASAN", status: "MENUNGGU" },
      select: { id: true },
    })) throw new HttpError(409, "Periksa bukti transfer atau tunggu tagihan aktif selesai sebelum membatalkan.");
    if (pakaiSlotSebelumnya) await kembalikanSlot(tx, order.artisId);
    await catatLog(tx, { orderId: id, userId: user.id, aksi, statusLama: order.status, statusBaru: "DIBATALKAN" });
  });

  await kirimPesanan(res, id, "Pesanan dibatalkan");
};

// ---------------------------------------------------------------------
// POST /orders/:id/progress — ARTIS mengunggah WIP tahap saat ini
//   multipart: gambar (wajib), catatanArtis (opsional), fileFinal (wajib di tahap FINAL)
// ---------------------------------------------------------------------
export const unggahProgress: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["DIKERJAKAN"], "mengunggah WIP");
  if (req.body?.tahap && req.body.tahap !== order.tahap)
    throw new HttpError(409, "Tahap sudah berubah. Buka ulang pesanan.");

  const gambar = ambilFile(req, "gambar");
  const fileFinal = ambilFile(req, "fileFinal");
  if (!gambar) throw new HttpError(400, "Input tidak valid", { gambar: "Gambar WIP wajib diunggah" });
  if (order.tahap === "FINAL" && !fileFinal)
    throw new HttpError(400, "Input tidak valid", { fileFinal: "Tahap FINAL wajib menyertakan file final" });
  if (order.tahap !== "FINAL" && fileFinal)
    throw new HttpError(400, "Input tidak valid", { fileFinal: "File final hanya diunggah pada tahap FINAL" });

  const catatan = typeof req.body?.catatanArtis === "string" ? req.body.catatanArtis.trim() || null : null;

  await prisma.$transaction(async (tx) => {
    if (req.body?.versi != null) {
      const latest = await tx.progressUpdate.findFirst({
        where: { orderId: id }, orderBy: { id: "desc" }, select: { id: true },
      });
      if (Number(req.body.versi) !== (latest?.id ?? 0))
        throw new HttpError(409, "Ada progres baru. Buka ulang pesanan.");
    }
    await tx.progressUpdate.create({
      data: { orderId: id, tahap: order.tahap, gambarPreviewPath: pathDb(gambar), catatanArtis: catatan },
    });
    await ubahStatusBersyarat(
      tx,
      id,
      { status: "DIKERJAKAN", tahap: order.tahap },
      {
        status: "MENUNGGU_REVIEW",
        batasReview: hariLagi(BATAS_REVIEW_HARI),
        ...(fileFinal ? { fileFinalPath: pathDb(fileFinal) } : {}),
      },
    );
    await catatLog(tx, {
      orderId: id,
      userId: req.user!.id,
      aksi: `UNGGAH_WIP_${order.tahap}`,
      statusLama: "DIKERJAKAN",
      statusBaru: "MENUNGGU_REVIEW",
    });
  });

  await kirimPesanan(res, id, `WIP ${order.tahap} diunggah. Menunggu review pembeli.`);
};

/** WIP terbaru pada tahap saat ini yang masih menunggu keputusan. */
async function wipMenunggu(order: Order) {
  const wip = await prisma.progressUpdate.findFirst({
    where: { orderId: order.id, tahap: order.tahap, keputusan: "MENUNGGU" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  if (!wip) throw new HttpError(409, "Tidak ada WIP yang menunggu keputusan");
  return wip;
}

/**
 * Inti T2, dipakai oleh "Setujui" (pembeli) dan "Setujui otomatis" (artis):
 * (1) WIP → SETUJU  (2) tahap naik, atau MENUNGGU_PELUNASAN jika FINAL  (3) log
 */
async function setujuiWip(order: Order, userId: number, prefixAksi: string, versi?: unknown) {
  const wip = await wipMenunggu(order);
  if (versi != null && Number(versi) !== wip.id)
    throw new HttpError(409, "Versi ini sudah berubah. Tinjau ulang gambar terbaru.");
  const terakhir = order.tahap === "FINAL";
  const statusBaru: StatusOrder = terakhir ? "MENUNGGU_PELUNASAN" : "DIKERJAKAN";
  const tahapBaru = terakhir ? order.tahap : URUTAN_TAHAP[URUTAN_TAHAP.indexOf(order.tahap) + 1];
  const sekarang = new Date();

  await prisma.$transaction(async (tx) => {
    // (1) hanya WIP yang masih MENUNGGU yang bisa disetujui → klik kedua gagal di sini
    const r = await tx.progressUpdate.updateMany({
      where: { id: wip.id, keputusan: "MENUNGGU" },
      data: { keputusan: "SETUJU", diputuskanPada: sekarang },
    });
    if (r.count === 0) throw new HttpError(409, "WIP ini sudah diputuskan sebelumnya");

    // (2) pindah tahap / status, dengan syarat status & tahap belum berubah
    await ubahStatusBersyarat(
      tx,
      order.id,
      { status: "MENUNGGU_REVIEW", tahap: order.tahap, batasReview: order.batasReview },
      terakhir
        ? { status: statusBaru, batasReview: null, batasPelunasan: new Date(+sekarang + BATAS_PELUNASAN_HARI * HARI) }
        : { status: statusBaru, tahap: tahapBaru, tahapDimulaiPada: sekarang, batasReview: null },
    );

    // (3) log
    await catatLog(tx, {
      orderId: order.id,
      userId,
      aksi: `${prefixAksi}_${order.tahap}`,
      statusLama: "MENUNGGU_REVIEW",
      statusBaru,
    });
  });

  return terakhir
    ? "Tahap FINAL disetujui. Menunggu pelunasan."
    : `Tahap ${order.tahap} disetujui. Lanjut ke tahap ${tahapBaru}.`;
}

// POST /orders/:id/approve — BUYER menyetujui WIP [T2]
export const setujuiProgress: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["MENUNGGU_REVIEW"], "menyetujui WIP");

  const pesan = await setujuiWip(order, req.user!.id, "SETUJUI_WIP", req.body?.versi);
  await kirimPesanan(res, id, pesan);
};

// POST /orders/:id/auto-approve — ARTIS menyetujui otomatis jika batasReview lewat [T2]
export const setujuiOtomatis: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["MENUNGGU_REVIEW"], "menyetujui otomatis");
  if (!order.batasReview || order.batasReview > new Date()) {
    throw new HttpError(409, "Setujui otomatis hanya bisa dilakukan setelah batas review pembeli lewat");
  }

  const pesan = await setujuiWip(order, req.user!.id, "SETUJUI_OTOMATIS", req.body?.versi);
  await kirimPesanan(res, id, pesan);
};

// POST /orders/:id/revise — BUYER meminta revisi (selama kuota tahap ini masih ada)
export const mintaRevisi: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  pastikanStatus(order, ["MENUNGGU_REVIEW"], "meminta revisi");

  const catatanBuyer = req.body?.catatanBuyer;
  if (typeof catatanBuyer !== "string" || catatanBuyer.trim() === "") {
    throw new HttpError(400, "Input tidak valid", { catatanBuyer: "Jelaskan bagian yang perlu direvisi" });
  }

  const sudahRevisi = await prisma.progressUpdate.count({ where: { orderId: id, tahap: order.tahap, keputusan: "REVISI" } });
  if (sudahRevisi >= order.kuotaRevisiSaatPesan) {
    throw new HttpError(
      409,
      `Kuota revisi tahap ${order.tahap} sudah habis (${sudahRevisi}/${order.kuotaRevisiSaatPesan})`,
    );
  }

  const wip = await wipMenunggu(order);
  const overlay = ambilFile(req, "gambar");
  if ((overlay || req.body?.versi != null) && Number(req.body?.versi) !== wip.id)
    throw new HttpError(409, "Versi ini sudah berubah. Tinjau ulang gambar terbaru.");
  if (overlay) {
    const png = overlay.buffer;
    if (!overlay.filename.endsWith(".png") || png.length < 24 ||
        png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
        png.readUInt32BE(16) > 2048 || png.readUInt32BE(20) > 2048)
      throw new HttpError(400, "Layer masukan harus berupa PNG maksimal 2048 × 2048.");
  }
  const sekarang = new Date();
  await prisma.$transaction(async (tx) => {
    const r = await tx.progressUpdate.updateMany({
      where: { id: wip.id, keputusan: "MENUNGGU" },
      data: { keputusan: "REVISI", catatanBuyer: catatanBuyer.trim(), gambarRevisiPath: overlay ? pathDb(overlay) : null, diputuskanPada: sekarang },
    });
    if (r.count === 0) throw new HttpError(409, "WIP ini sudah diputuskan sebelumnya");

    await ubahStatusBersyarat(
      tx,
      id,
      { status: "MENUNGGU_REVIEW", tahap: order.tahap, batasReview: order.batasReview },
      {
        status: "DIKERJAKAN",
        batasReview: null,
        // Selama WIP ditinjau, waktu artis tidak berjalan: awal tahap digeser sebanyak waktu tunggunya.
        tahapDimulaiPada: order.tahapDimulaiPada && new Date(+order.tahapDimulaiPada + (+sekarang - +wip.createdAt)),
      },
    );
    await catatLog(tx, {
      orderId: id,
      userId: req.user!.id,
      aksi: `MINTA_REVISI_${order.tahap}`,
      statusLama: "MENUNGGU_REVIEW",
      statusBaru: "DIKERJAKAN",
    });
  });

  await kirimPesanan(
    res,
    id,
    `Revisi diminta (${sudahRevisi + 1}/${order.kuotaRevisiSaatPesan} pada tahap ${order.tahap})`,
  );
};

// GET /orders/:id/final — BUYER mengunduh file resolusi penuh, hanya jika SELESAI
export const unduhFinal: RequestHandler = async (req, res) => {
  const id = parseId(req.params.id);
  const order = await ambilPesananMilik(id, req.user!);
  if (order.status !== "SELESAI") {
    throw new HttpError(403, "File final hanya bisa diunduh setelah pesanan Selesai (lunas)");
  }
  if (!order.fileFinalPath) throw new HttpError(404, "File final belum tersedia");

  const isi = order.fileFinalPath.startsWith("uploads/final/") ? await baca(order.fileFinalPath) : null;
  if (!isi) throw new HttpError(404, "File final tidak ditemukan di server");
  res.attachment(`komisio-${id}${path.extname(order.fileFinalPath)}`).send(isi);
};
