import type { Request, RequestHandler } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppConfig } from "../config.js";
import { AppError } from "../errors.js";
import type { Store } from "../store/types.js";
import type { User } from "../types.js";
import { verifyToken } from "./jwt.js";

declare module "express-serve-static-core" {
  interface Request {
    auraUser?: User;
  }
}

export function getAuthUser(req: Request): User {
  if (!req.auraUser) {
    throw new AppError(401, "UNAUTHORIZED", "Debes iniciar sesión para continuar.");
  }
  return req.auraUser;
}

export interface AuthDeps {
  config: AppConfig;
  store: Store;
  supabaseAuth?: SupabaseClient;
}

export function createAuthMiddleware({ config, store, supabaseAuth }: AuthDeps): RequestHandler {
  return async (req, _res, next) => {
    try {
      const header = req.headers.authorization;
      if (!header?.startsWith("Bearer ")) {
        throw new AppError(401, "UNAUTHORIZED", "Falta el token de autenticación.");
      }
      const token = header.slice("Bearer ".length).trim();

      if (config.dataBackend === "supabase") {
        if (!supabaseAuth) {
          throw new AppError(500, "AUTH_NOT_CONFIGURED", "La autenticación de Supabase no está configurada.");
        }
        const { data, error } = await supabaseAuth.auth.getUser(token);
        if (error || !data.user) {
          throw new AppError(401, "UNAUTHORIZED", "Sesión de Supabase inválida o expirada.");
        }
        const email = data.user.email ?? "";
        const displayName =
          (data.user.user_metadata?.full_name as string | undefined) ??
          (data.user.user_metadata?.name as string | undefined) ??
          email.split("@")[0] ??
          "Usuario";
        req.auraUser = await store.upsertUserFromAuth({
          id: data.user.id,
          email,
          displayName,
        });
      } else {
        let payload;
        try {
          payload = await verifyToken(token, config.jwtSecret);
        } catch {
          throw new AppError(401, "UNAUTHORIZED", "Token inválido o expirado.");
        }
        const user = await store.findUserById(payload.sub);
        if (!user) {
          throw new AppError(401, "UNAUTHORIZED", "El usuario del token ya no existe.");
        }
        req.auraUser = user;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
