import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { infer as ZodInfer, ZodTypeAny } from "zod";
import { AppError, isAppError } from "../errors.js";

export function parseWith<S extends ZodTypeAny>(schema: S, data: unknown): ZodInfer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError(400, "VALIDATION_ERROR", "Datos inválidos en la solicitud.", result.error.flatten());
  }
  return result.data;
}

export function parseBody<S extends ZodTypeAny>(req: Request, schema: S): ZodInfer<S> {
  return parseWith(schema, req.body);
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

import { logger } from "../logger.js";

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, "NOT_FOUND", `Ruta no encontrada: ${req.method} ${req.path}`));
}

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (isAppError(error)) {
    res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details ?? null },
    });
    return;
  }
  if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
    res.status(409).json({
      error: { code: "CONFLICT", message: "Ya existe un registro con esos datos.", details: null },
    });
    return;
  }
  if (error instanceof Error && error.name === "MulterError") {
    res.status(413).json({
      error: { code: "UPLOAD_ERROR", message: "El archivo supera el límite permitido o la subida no es válida.", details: null },
    });
    return;
  }
  logger.error("Error no controlado", {
    path: req.path,
    method: req.method,
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Error interno del servidor.", details: null },
  });
}
