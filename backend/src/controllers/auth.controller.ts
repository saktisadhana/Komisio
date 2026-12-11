import bcrypt from "bcryptjs";
import type { RequestHandler } from "express";
import { Role } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { HttpError } from "../utils/http-error";
import { signToken } from "../utils/jwt";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN = 8;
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

// POST /api/auth/register  body: { nama, email, password, role, slotMaks? }
export const register: RequestHandler = async (req, res) => {
  const { nama, email, password, role, slotMaks } = req.body ?? {};
  const errors: Record<string, string> = {};

  if (typeof nama !== "string" || nama.trim() === "") errors.nama = "Nama wajib diisi";
  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim()))
    errors.email = "Format email tidak valid";
  if (typeof password !== "string" || password.length < PASSWORD_MIN)
    errors.password = `Password minimal ${PASSWORD_MIN} karakter`;
  if (!Object.values(Role).includes(role)) errors.role = "Role harus ARTIS atau BUYER";

  // slotMaks hanya untuk artis: berapa pesanan yang boleh dikerjakan bersamaan.
  let slot = 0;
  if (role === Role.ARTIS) {
    slot = slotMaks === undefined ? SLOT_DEFAULT : Number(slotMaks);
    if (!Number.isInteger(slot) || slot < 1 || slot > SLOT_MAKS)
      errors.slotMaks = `Slot harus bilangan bulat 1–${SLOT_MAKS}`;
  }

  if (Object.keys(errors).length > 0) throw new HttpError(400, "Input tidak valid", errors);

  const emailBersih = email.trim().toLowerCase();
  const sudahAda = await prisma.user.findUnique({ where: { email: emailBersih } });
  if (sudahAda) throw new HttpError(409, "Email sudah terdaftar", { email: "Email sudah terdaftar" });

  const user = await prisma.user.create({
    data: {
      nama: nama.trim(),
      email: emailBersih,
      password: await bcrypt.hash(password, 10),
      role,
      slotMaks: slot,
    },
    select: userPublik,
  });

  res.status(201).json({
    success: true,
    message: "Registrasi berhasil",
    data: { token: signToken(user), user },
  });
};

// POST /api/auth/login  body: { email, password }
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
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new HttpError(401, "Email atau password salah");
  }

  const { password: _hash, ...data } = user;
  res.json({
    success: true,
    message: "Login berhasil",
    data: { token: signToken(user), user: data },
  });
};

// GET /api/auth/me  (wajib login)
export const me: RequestHandler = async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: userPublik });
  if (!user) throw new HttpError(401, "Akun tidak ditemukan, silakan login ulang");

  res.json({ success: true, message: "OK", data: user });
};
