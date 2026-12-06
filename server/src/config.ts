import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import { logger } from "./logger.js";

export type DataBackend = "sqlite" | "supabase";
export type AIProviderName = "gemini" | "openai" | "none";

export interface AppConfig {
  env: "development" | "production" | "test";
  port: number;
  jwtSecret: string;
  dataBackend: DataBackend;
  sqlitePath: string;
  uploadDir: string;
  uploadMaxMb: number;
  corsOrigin: string;
  webDistPath: string;
  supabase: {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
    storageBucket: string;
  };
  ai: {
    provider: AIProviderName;
    apiKey: string;
    model: string;
    baseUrl: string;
    timeoutMs: number;
    maxRetries: number;
    contextMaxChars: number;
  };
}

function envString(name: string, fallback = ""): string {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const env =
    overrides.env ??
    ((envString("NODE_ENV", "development") as AppConfig["env"]) || "development");

  const supabaseUrl = envString("SUPABASE_URL");
  const supabaseServiceKey = envString("SUPABASE_SERVICE_ROLE_KEY");
  const explicitBackend = envString("DATA_BACKEND") as DataBackend | "";
  const dataBackend: DataBackend =
    explicitBackend === "sqlite" || explicitBackend === "supabase"
      ? explicitBackend
      : supabaseUrl && supabaseServiceKey
        ? "supabase"
        : "sqlite";

  let jwtSecret = envString("JWT_SECRET") || overrides.jwtSecret || "";
  if (!jwtSecret) {
    if (env === "production") {
      throw new Error(
        "JWT_SECRET es obligatorio en producción. Genera uno con: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
      );
    }
    jwtSecret = crypto.randomBytes(48).toString("hex");
    logger.warn("JWT_SECRET no definido: se generó un secreto efímero. Las sesiones se invalidarán al reiniciar.");
  }

  const providerRaw = envString("AI_PROVIDER", "none");
  const provider: AIProviderName =
    providerRaw === "gemini" || providerRaw === "openai" ? providerRaw : "none";

  const config: AppConfig = {
    env,
    port: envInt("PORT", 3000),
    jwtSecret,
    dataBackend,
    sqlitePath: path.resolve(envString("SQLITE_PATH", "./data/aura.db")),
    uploadDir: path.resolve(envString("UPLOAD_DIR", "./uploads")),
    uploadMaxMb: envInt("UPLOAD_MAX_MB", 10),
    corsOrigin: envString("CORS_ORIGIN"),
    webDistPath: path.resolve("web/dist"),
    supabase: {
      url: supabaseUrl,
      anonKey: envString("SUPABASE_ANON_KEY"),
      serviceRoleKey: supabaseServiceKey,
      storageBucket: envString("SUPABASE_STORAGE_BUCKET", "documents"),
    },
    ai: {
      provider,
      apiKey: envString("AI_API_KEY"),
      model: envString(
        "AI_MODEL",
        provider === "gemini" ? "gemini-2.5-flash" : provider === "openai" ? "openai/gpt-4o-mini" : "",
      ),
      baseUrl: envString("AI_BASE_URL", provider === "gemini" ? "https://generativelanguage.googleapis.com/v1beta" : "https://api.openai.com/v1"),
      timeoutMs: envInt("AI_TIMEOUT_MS", 60_000),
      maxRetries: envInt("AI_MAX_RETRIES", 2),
      contextMaxChars: envInt("AI_CONTEXT_MAX_CHARS", 48_000),
    },
  };

  return { ...config, ...overrides, supabase: { ...config.supabase, ...overrides.supabase }, ai: { ...config.ai, ...overrides.ai } };
}
