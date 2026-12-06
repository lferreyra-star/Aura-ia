import multer from "multer";
import type { RequestHandler } from "express";

export function createUploadMiddleware(maxMb: number): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxMb * 1024 * 1024, files: 1 },
  });
  return upload.single("file");
}
