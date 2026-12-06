import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAIStatus } from "./ai/index.js";
import type { AIProvider } from "./ai/types.js";
import type { AppConfig } from "./config.js";
import { errorHandler, notFoundHandler } from "./middleware/http.js";
import { createApiRouter } from "./routes/index.js";
import type { FileStorage } from "./storage/types.js";
import type { Store } from "./store/types.js";

export interface AppDeps {
  config: AppConfig;
  store: Store;
  ai: AIProvider | null;
  storage: FileStorage;
  supabaseAuth?: SupabaseClient;
}

export function createApp({ config, store, ai, storage, supabaseAuth }: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  const connectSources = ["'self'"];
  if (config.supabase.url) connectSources.push(config.supabase.url.replace(/\/$/, ""));

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          fontSrc: ["'self'", "data:"],
          connectSrc: connectSources,
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: "same-site" },
    }),
  );

  const allowedOrigins = config.corsOrigin
    ? config.corsOrigin.split(",").map((origin) => origin.trim()).filter(Boolean)
    : ["http://localhost:5173", "http://127.0.0.1:5173"];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || config.env === "development") {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: false,
      allowedHeaders: ["Authorization", "Content-Type"],
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    }),
  );

  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      version: "1.0.0",
      dataBackend: config.dataBackend,
      ai: getAIStatus(config.ai, ai),
      time: new Date().toISOString(),
    });
  });

  app.use("/api", createApiRouter({ config, store, ai, storage, supabaseAuth }));
  app.use("/api", notFoundHandler);

  // Frontend compilado (producción / Render)
  const indexHtml = path.join(config.webDistPath, "index.html");
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(config.webDistPath, { index: false, maxAge: "1h" }));
    app.use((req, res, next) => {
      if (req.method !== "GET" || !req.accepts("html")) {
        next();
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  app.use(errorHandler);
  return app;
}
