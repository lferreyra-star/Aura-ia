import crypto from "node:crypto";
import type { Request, Response } from "express";
import { z } from "zod";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { signToken } from "../auth/jwt.js";
import { getAuthUser } from "../auth/middleware.js";
import type { AppConfig } from "../config.js";
import { AppError } from "../errors.js";
import { logger } from "../logger.js";
import { asyncHandler, parseBody } from "../middleware/http.js";
import type { Store } from "../store/types.js";

const registerSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(200),
  displayName: z.string().min(1).max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

const forgotSchema = z.object({ email: z.string().email().max(200) });

const resetSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(200),
});

const profileSchema = z.object({ displayName: z.string().min(1).max(80) });

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export interface AuthControllerDeps {
  config: AppConfig;
  store: Store;
}

export function createAuthController({ config, store }: AuthControllerDeps) {
  const requireLocalAuth = () => {
    if (config.dataBackend === "supabase") {
      throw new AppError(
        400,
        "SUPABASE_AUTH",
        "Este servidor usa Supabase Auth. Regístrate e inicia sesión desde el cliente de Supabase.",
      );
    }
  };

  return {
    register: asyncHandler(async (req: Request, res: Response) => {
      requireLocalAuth();
      const body = parseBody(req, registerSchema);
      const existing = await store.findUserByEmail(body.email);
      if (existing) throw new AppError(409, "EMAIL_TAKEN", "Ya existe una cuenta con ese correo electrónico.");
      const user = await store.createUser({
        email: body.email,
        passwordHash: await hashPassword(body.password),
        displayName: body.displayName?.trim() || (body.email.split("@")[0] ?? "Usuario"),
      });
      const token = await signToken(user, config.jwtSecret);
      res.status(201).json({ token, user });
    }),

    login: asyncHandler(async (req: Request, res: Response) => {
      requireLocalAuth();
      const body = parseBody(req, loginSchema);
      const found = await store.findUserByEmail(body.email);
      const valid = found ? await verifyPassword(body.password, found.passwordHash) : false;
      if (!found || !valid) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos.");
      }
      const user = await store.findUserById(found.id);
      if (!user) throw new AppError(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos.");
      const token = await signToken(user, config.jwtSecret);
      res.json({ token, user });
    }),

    me: asyncHandler(async (req: Request, res: Response) => {
      res.json({ user: getAuthUser(req) });
    }),

    updateProfile: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const body = parseBody(req, profileSchema);
      const updated = await store.updateUserProfile(user.id, body.displayName.trim());
      if (!updated) throw new AppError(404, "USER_NOT_FOUND", "Usuario no encontrado.");
      res.json({ user: updated });
    }),

    forgotPassword: asyncHandler(async (req: Request, res: Response) => {
      const body = parseBody(req, forgotSchema);
      let devResetUrl: string | undefined;

      if (config.dataBackend === "sqlite") {
        const user = await store.findUserByEmail(body.email);
        if (user) {
          const rawToken = crypto.randomBytes(32).toString("hex");
          const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
          await store.createPasswordReset(user.id, sha256(rawToken), expiresAt);
          const origin = (req.headers.origin as string | undefined) ?? `http://localhost:${config.port}`;
          const url = `${origin}/reset-password?token=${rawToken}`;
          if (config.env !== "production") {
            devResetUrl = url;
            logger.info("Enlace de restablecimiento generado (desarrollo)", { url });
          } else {
            logger.warn(
              "Recuperación solicitada en producción sin servicio de correo configurado. Usa Supabase Auth o configura un proveedor de email.",
            );
          }
        }
      }

      // Respuesta uniforme para no revelar si el correo existe.
      res.json({ ok: true, ...(devResetUrl ? { devResetUrl } : {}) });
    }),

    resetPassword: asyncHandler(async (req: Request, res: Response) => {
      requireLocalAuth();
      const body = parseBody(req, resetSchema);
      const userId = await store.consumePasswordReset(sha256(body.token));
      if (!userId) {
        throw new AppError(400, "INVALID_RESET_TOKEN", "El enlace de restablecimiento es inválido o ha expirado.");
      }
      await store.updateUserPassword(userId, await hashPassword(body.password));
      res.json({ ok: true });
    }),
  };
}

export type AuthController = ReturnType<typeof createAuthController>;
