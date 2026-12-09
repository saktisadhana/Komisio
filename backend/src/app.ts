import cors from "cors";
import express from "express";
import { errorHandler } from "./middlewares/error-handler";
import { router } from "./routes";

export const app = express();

app.use(cors({ origin: process.env.FRONTEND_URL ?? "http://localhost:5173" }));
app.use(express.json());
app.use("/uploads", express.static("uploads")); // hanya untuk preview; file final lewat endpoint khusus

app.use("/api", router);

// Route yang tidak terdaftar
app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Endpoint tidak ditemukan", details: null });
});

app.use(errorHandler);
