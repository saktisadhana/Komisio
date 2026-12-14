import {
  Bytes, collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, limit, query,
  runTransaction, serverTimestamp, setDoc,
} from "firebase/firestore/lite";
import { emulated, firebase } from "./firebase-client";

const db = getFirestore(firebase);
if (emulated) connectFirestoreEmulator(db, "127.0.0.1", 8080);

export const slots = 8;
export const maxBytes = 768 * 1024;
export const cooldownMs = 15000;
export const validSlot = (value) => /^[1-8]$/.test(String(value));
const profile = (uid) => doc(db, "users", uid);
const metadata = (uid, slot) => doc(db, "users", uid, "drawings", String(slot));
const archive = (uid, slot) => doc(db, "users", uid, "drawingData", String(slot));

export async function ensureProfile(user) {
  const ref = profile(user.uid);
  if ((await getDoc(ref)).exists()) return;
  const name = (user.displayName || user.email?.split("@")[0] || "Penggambar").trim().slice(0, 80) || "Penggambar";
  try {
    await setDoc(ref, { name, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } catch (error) {
    // Another device can finish creating the profile between the read and the write.
    if (error.code !== "permission-denied" || !(await getDoc(ref)).exists()) throw error;
  }
}

export async function listDrawings(uid) {
  const result = await getDocs(query(collection(db, "users", uid, "drawings"), limit(slots)));
  return result.docs.map((item) => ({ slot: item.id, ...item.data() }))
    .sort((a, b) => b.updatedAt.toMillis() - a.updatedAt.toMillis());
}

export async function openDrawing(uid, slot, expectedId, draft) {
  const [info, data] = await Promise.all([getDoc(metadata(uid, slot)), getDoc(archive(uid, slot))]);
  if (!info.exists() && !data.exists() && draft) return draft;
  if (!info.exists() || !data.exists()) throw new Error("Gambar ini sudah tidak ada di pustaka.");
  const meta = info.data();
  const pixels = data.data();
  if (meta.projectId !== pixels.projectId || meta.revision !== pixels.revision ||
      (expectedId && meta.projectId !== expectedId)) {
    throw new Error("Isi slot berubah di perangkat lain. Buka kembali dari pustaka.");
  }
  return { ...meta, slot, file: new Blob([pixels.archive.toUint8Array()]) };
}

export async function saveDrawing(uid, project, file) {
  if (file.size < 1 || file.size > maxBytes) {
    const size = Math.ceil(file.size / 1024);
    throw new Error("Ukuran proyek " + size + " KiB. Batas cloud 768 KiB. Simpan berkas .komisio lewat menu Perangkat & proyek, atau kurangi layer.");
  }
  const payload = Bytes.fromUint8Array(new Uint8Array(await file.arrayBuffer()));
  const ref = metadata(uid, project.slot);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    const old = snapshot.data();
    if ((old?.revision ?? 0) !== project.revision || (old && old.projectId !== project.projectId)) {
      throw new Error("Versi cloud berubah. Ekspor drafmu terlebih dahulu, lalu buka versi terbaru dari pustaka.");
    }
    if (old && Date.now() - old.updatedAt.toMillis() < cooldownMs) {
      throw new Error("Tunggu 15 detik setelah simpan terakhir sebelum menyimpan lagi.");
    }
    const revision = project.revision + 1;
    transaction.set(ref, {
      title: project.title, projectId: project.projectId, revision,
      byteSize: file.size, createdAt: old?.createdAt ?? serverTimestamp(), updatedAt: serverTimestamp(),
    });
    transaction.set(archive(uid, project.slot), {
      archive: payload, projectId: project.projectId, revision,
    });
    return revision;
  });
}

export function deleteDrawing(uid, entry) {
  const ref = metadata(uid, entry.slot);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    const old = snapshot.data();
    if (!old) return;
    if (old.projectId !== entry.projectId || old.revision !== entry.revision) {
      throw new Error("Gambar berubah di perangkat lain. Muat ulang pustaka.");
    }
    if (Date.now() - old.updatedAt.toMillis() < cooldownMs) {
      throw new Error("Tunggu 15 detik setelah simpan terakhir sebelum menghapus.");
    }
    transaction.delete(ref);
    transaction.delete(archive(uid, entry.slot));
  });
}
