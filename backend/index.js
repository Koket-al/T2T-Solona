import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import fs from "fs";
import path from "path";

import { connectDB } from "./db/connectDB.js";
import { sanitizeInput } from "./middleware/sanitizeInput.js";
import { globalLimiter } from "./middleware/rateLimiters.js";
import authRoutes from "./routes/auth.route.js";
import scanRoutes from "./routes/scan.routes.js"; // Main rewards + safety + conversion
import marketplaceRoutes from "./routes/marketplace.routes.js";
import lotteryRoutes from "./routes/lottery.routes.js";
import walletRoutes from "./routes/wallet.routes.js";
import adminRoutes from "./routes/admin.routes.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const __dirname = path.resolve();

// Required behind Render / reverse proxies so rate limiters read real client IPs
app.set("trust proxy", 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

const normalizeOrigin = (url) => (url ? String(url).trim().replace(/\/+$/, "") : null);
const splitOrigins = (val) => (val ? String(val).split(",").map(normalizeOrigin).filter(Boolean) : []);
const allowedOrigins = Array.from(
  new Set([
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    ...splitOrigins(process.env.FRONTEND_URL),
    ...splitOrigins(process.env.CLIENT_URL),
  ])
);
const allowedVercelOriginPatterns = [
  /^https:\/\/frontend(?:-[a-z0-9-]+)*\.vercel\.app$/i,
  /^https:\/\/t2t-[a-z0-9-]+\.vercel\.app$/i,
];

function isOriginAllowed(origin) {
  if (!origin) return true;
  const clean = normalizeOrigin(origin);
  if (allowedOrigins.includes(clean)) return true;
  return allowedVercelOriginPatterns.some((pattern) => pattern.test(clean));
}

const corsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

// Apply CORS before body parsing & rate limiting so 400/429 responses always include CORS headers
app.use(cors(corsOptions));
app.options(/(.*)/, cors(corsOptions));

app.get("/", (_req, res) => res.json({ status: "T2T Server Online" }));
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

// 1mb allows admins to upload compressed images embedded as data URIs
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(sanitizeInput);
app.use(globalLimiter);

// --- 🚀 ROUTES ---
app.use("/api/auth", authRoutes);
app.use("/api/rewards", scanRoutes); // Rewards, safety check and points conversion
app.use("/api/marketplace", marketplaceRoutes);
app.use("/api/lottery", lotteryRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/admin", adminRoutes);

const frontendDistPath = path.join(__dirname, "frontend", "dist");
const frontendIndexPath = path.join(frontendDistPath, "index.html");
if (process.env.NODE_ENV === "production" && fs.existsSync(frontendIndexPath)) {
  app.use(express.static(frontendDistPath));
  app.get("/{*path}", (_req, res) => res.sendFile(frontendIndexPath));
}

app.use((err, _req, res, _next) => {
  console.error("Unhandled server error:", err?.message || err);
  res.status(err?.status || 500).json({
    success: false,
    message: err?.message || "Server error",
  });
});

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`T2T Server active on port ${PORT}`));
  })
  .catch((err) => console.error("DB connection failed:", err));
