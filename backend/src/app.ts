import cors from "cors";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { errorHandler } from "./middlewares/error-handler";
import { router } from "./routes";

export const app = express();

app.get("/paint", (_req, res) => {
  res.sendFile(fileURLToPath(new URL("../../modern/Komisio.html", import.meta.url)));
});

app.use(cors({ origin: process.env.FRONTEND_URL ?? "http://localhost:5173" }));
app.use(express.json());
app.use("/api", router);

// Serve the built React app on the same origin as the API for the localhost demo.
const frontend = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
const index = path.join(frontend, "index.html");
app.use(express.static(frontend, { index: false }));
app.get(["/", "/masuk", "/daftar", "/artis/:id", "/orders", "/orders/:id", "/orders/:id/studio", "/studio", "/dashboard", "/katalog"], (_req, res, next) => {
  if (!existsSync(index)) return next();
  res.sendFile(index);
});

// Route yang tidak terdaftar
app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Endpoint tidak ditemukan", details: null });
});

app.use(errorHandler);
