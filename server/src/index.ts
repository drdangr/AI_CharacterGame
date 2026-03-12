import fs from "fs";
import path from "path";
import dotenv from "dotenv";

const envPath = path.resolve(__dirname, "../../.env");
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

import express from "express";
import cors from "cors";
import { authMiddleware } from "./middleware/auth";
import aiRouter from "./routes/ai";
import gamesRouter from "./routes/games";

// Проверяем обязательные env-переменные при старте
const required = ["ANTHROPIC_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const missing = required.filter((k) => !process.env[k]);
if (missing.length > 0) {
  console.error("❌ Отсутствуют обязательные переменные окружения:");
  console.error(missing.map((k) => `   ${k}`).join("\n"));
  console.error("\nСкопируй .env.example → .env в корне проекта и заполни значения");
  process.exit(1);
}

console.log("✅ ANTHROPIC_API_KEY загружен");
console.log("✅ Supabase подключён к:", process.env.SUPABASE_URL);

const app = express();

const allowedOrigins = (process.env.CLIENT_URL ?? "http://localhost:5173")
  .split(",")
  .map((o) => o.trim());

app.use(
  cors({
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json());

// Healthcheck (без авторизации)
app.get("/health", (_req, res) => {
  res.json({ status: "ok", model: "claude-sonnet-4-20250514" });
});

// Все остальные маршруты требуют Supabase JWT
app.use(authMiddleware);
app.use("/api/ai", aiRouter);
app.use("/api/games", gamesRouter);

const PORT = parseInt(process.env.PORT ?? "3001", 10);
app.listen(PORT, () => {
  console.log(`\n🚀 Text Quest сервер запущен на http://localhost:${PORT}`);
  console.log(`   Клиент: ${process.env.CLIENT_URL ?? "http://localhost:5173"}`);
  console.log(`   Healthcheck: http://localhost:${PORT}/health\n`);
});

export default app;
