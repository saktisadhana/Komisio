import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

// Semua file unggahan lewat sini. `jalur` selalu sama dengan yang disimpan di database,
// misalnya "uploads/preview/u3-....png".
//   Ada AWS_ENDPOINT_URL_S3 → Neon Object Storage, bucket "uploads", kunci "preview/u3-....png"
//   Tidak ada               → folder uploads/ di komputer ini
const Bucket = "uploads";
// Kunci akses, alamat, dan region dibaca SDK dari variabel AWS_*. Neon mewajibkan path-style.
const s3 = process.env.AWS_ENDPOINT_URL_S3 ? new S3Client({ forcePathStyle: true }) : null;

function kunci(jalur: string) {
  if (!/^uploads\/[a-z]+\/[\w-][\w.-]*$/.test(jalur)) throw new Error("Jalur berkas tidak valid: " + jalur);
  return jalur.slice("uploads/".length);
}

export async function simpan(jalur: string, isi: Buffer) {
  const Key = kunci(jalur);
  if (s3) {
    await s3.send(new PutObjectCommand({ Bucket, Key, Body: isi }));
    return;
  }
  await mkdir(path.dirname(jalur), { recursive: true });
  await writeFile(jalur, isi);
}

/** Isi file, atau null kalau filenya tidak ada. */
export async function baca(jalur: string): Promise<Buffer | null> {
  const Key = kunci(jalur);
  try {
    if (!s3) return await readFile(jalur);
    const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key }));
    return Buffer.from(await Body!.transformToByteArray());
  } catch (error) {
    if (error instanceof NoSuchKey || (error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function hapus(jalur: string) {
  const Key = kunci(jalur);
  if (s3) await s3.send(new DeleteObjectCommand({ Bucket, Key }));
  else await unlink(jalur);
}
