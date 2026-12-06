import rateLimit from "express-rate-limit";
import type { Request } from "express";

const jsonError = (code: string, message: string) => ({
  error: { code, message, details: null },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: jsonError("RATE_LIMITED", "Demasiados intentos de autenticación. Espera unos minutos."),
});

export const aiLimiter = rateLimit({
  windowMs: 5 * 60_000,
  limit: 40,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req: Request) => req.auraUser?.id ?? req.ip ?? "anonymous",
  message: jsonError("RATE_LIMITED", "Has alcanzado el límite de solicitudes de IA. Espera unos minutos."),
});

export const uploadLimiter = rateLimit({
  windowMs: 10 * 60_000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req: Request) => req.auraUser?.id ?? req.ip ?? "anonymous",
  message: jsonError("RATE_LIMITED", "Demasiadas subidas de archivos. Espera unos minutos."),
});
