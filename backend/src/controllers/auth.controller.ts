import bcrypt from "bcryptjs";
import type { RequestHandler } from "express";
import { Role, type User } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { periksaIdToken } from "../services/firebase";
import { HttpError } from "../utils/http-error";
import { signToken } from "../utils/jwt";

const SLOT_DEFAULT = 3;
const SLOT_MAKS = 20;

// Kolom user yang aman dikirim ke frontend (tanpa password).
const userPublik = {
  id: true,
  nama: true,
  email: true,
  role: true,
  slotMaks: true,
  slotTerpakai: true,
  createdAt: true,
} as const;

function sesi(user: User) {
  if (user.ditutupPada)
    throw new HttpError(403, `Akun ini ditutup pengelola Komisio. Alasan: ${user.alasanTutup?.replace(/\.$/, "")}. Hubungi kami lewat halaman Kontak.`);
  const data = Object.fromEntries(Object.keys(userPublik).map((k) => [k, user[k as keyof User]]));
  return { token: signToken(user), user: data };
}

// POST /api/auth/sesi  body: { idToken, nama?, role?, slotMaks? }
//   Tukar login Firebase dengan sesi marketplace. Akun baru dibuat kalau nama dan role ikut dikirim;
//   tanpa itu jawabannya { perluProfil: true } dan halaman menampilkan form kelengkapan akun.
export const masukFirebase: RequestHandler = async (req, res) => {
  const { idToken, nama, role, slotMaks } = req.body ?? {};
  const akun = await periksaIdToken(idToken);
  // Email yang sudah terverifikasi adalah satu-satunya bukti kepemilikan. Ini juga yang menahan
  // pendaftaran massal: setiap akun butuh kotak masuk sungguhan.
  if (!akun.email || !akun.emailTerverifikasi)
    throw new HttpError(403, "Verifikasi emailmu dulu.", { email: "Belum terverifikasi" });

  const ada =
    (await prisma.user.findUnique({ where: { firebaseUid: akun.uid } })) ??
    (await prisma.user.findUnique({ where: { email: akun.email } }));
  if (ada) {
    // Baris yang dibuat dari email saja (admin) tersambung saat pertama masuk. Kata sandi lama dimatikan
    // supaya hanya ada satu cara masuk.
    const user =
      ada.firebaseUid === akun.uid && ada.email === akun.email
        ? ada
        : await prisma.user.update({ where: { id: ada.id }, data: { firebaseUid: akun.uid, email: akun.email, password: null } });
    res.json({ success: true, message: "Login berhasil", data: sesi(user) });
    return;
  }
  if (role === undefined) {
    res.json({ success: true, message: "Lengkapi akunmu", data: { perluProfil: true, nama: akun.nama, email: akun.email } });
    return;
  }

  const errors: Record<string, string> = {};
  if (typeof nama !== "string" || !nama.trim() || nama.trim().length > 80) errors.nama = "Isi nama, maksimal 80 karakter";
  if (role !== Role.ARTIS && role !== Role.BUYER) errors.role = "Pilih pembeli atau artis";
  // slotMaks hanya untuk artis: berapa pesanan yang boleh dikerjakan bersamaan.
  const slot = role === Role.ARTIS ? Number(slotMaks ?? SLOT_DEFAULT) : 0;
  if (role === Role.ARTIS && (!Number.isInteger(slot) || slot < 1 || slot > SLOT_MAKS))
    errors.slotMaks = `Slot harus bilangan bulat 1–${SLOT_MAKS}`;
  if (Object.keys(errors).length > 0) throw new HttpError(400, "Input tidak valid", errors);

  const user = await prisma.user.create({
    data: { nama: nama.trim(), email: akun.email, firebaseUid: akun.uid, role, slotMaks: slot },
  });
  res.status(201).json({ success: true, message: "Registrasi berhasil", data: sesi(user) });
};

// POST /api/auth/login  body: { email, password } — hanya untuk akun contoh dari seed
export const login: RequestHandler = async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    throw new HttpError(400, "Input tidak valid", {
      ...(typeof email !== "string" || !email ? { email: "Email wajib diisi" } : {}),
      ...(typeof password !== "string" || !password ? { password: "Password wajib diisi" } : {}),
    });
  }

  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });

  // Pesan sengaja disamakan agar tidak membocorkan email mana yang terdaftar.
  if (!user?.password || !(await bcrypt.compare(password, user.password))) {
    throw new HttpError(401, "Email atau password salah");
  }
  res.json({ success: true, message: "Login berhasil", data: sesi(user) });
};

// GET /api/auth/me  (wajib login)
export const me: RequestHandler = async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: userPublik });
  if (!user) throw new HttpError(401, "Akun tidak ditemukan, silakan login ulang");

  res.json({ success: true, message: "OK", data: user });
};
