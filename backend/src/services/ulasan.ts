import { prisma } from "../lib/prisma";

export type Rating = { rata: number; jumlah: number };

/** Rata-rata ulasan yang tampil, per artis. */
export async function ratingArtis(ids: number[]) {
  const baris = await prisma.ulasan.groupBy({
    by: ["artisId"],
    where: { artisId: { in: ids }, disembunyikan: false },
    _avg: { nilai: true },
    _count: { _all: true },
  });
  return new Map<number, Rating>(
    baris.map((b) => [b.artisId, { rata: Math.round((b._avg.nilai ?? 0) * 10) / 10, jumlah: b._count._all }]),
  );
}

/** Tambahkan `rating` ke artis di setiap listing. */
export async function denganRating<T extends { artis: { id: number } }>(listing: T[]) {
  const rating = await ratingArtis([...new Set(listing.map((l) => l.artis.id))]);
  return listing.map((l) => ({ ...l, artis: { ...l.artis, rating: rating.get(l.artis.id) ?? null } }));
}
