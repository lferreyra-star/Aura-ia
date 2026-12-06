import type { Request, Response } from "express";
import { z } from "zod";
import { getAuthUser } from "../auth/middleware.js";
import { AppError } from "../errors.js";
import { asyncHandler, parseBody } from "../middleware/http.js";
import type { DocumentService } from "../services/document.service.js";
import type { FileStorage } from "../storage/types.js";
import type { Store } from "../store/types.js";
import type { DocumentRecord } from "../types.js";

const askSchema = z.object({ question: z.string().min(3).max(4000) });
const idSchema = z.string().uuid();

function documentId(req: Request): string {
  const result = idSchema.safeParse(req.params.id);
  if (!result.success) throw new AppError(400, "VALIDATION_ERROR", "Identificador de documento inválido.");
  return result.data;
}

function toSummary(document: DocumentRecord) {
  const { textContent, ...rest } = document;
  return { ...rest, textLength: textContent.length };
}

export interface DocumentControllerDeps {
  store: Store;
  documentService: DocumentService;
  storage: FileStorage;
}

export function createDocumentController({ store, documentService, storage }: DocumentControllerDeps) {
  return {
    upload: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      if (!req.file) throw new AppError(400, "NO_FILE", "Adjunta un archivo en el campo «file».");
      const document = await documentService.ingest(user.id, req.file);
      res.status(201).json({ document: toSummary(document) });
    }),

    list: asyncHandler(async (req: Request, res: Response) => {
      const documents = await store.listDocuments(getAuthUser(req).id);
      res.json({ documents: documents.map(toSummary) });
    }),

    get: asyncHandler(async (req: Request, res: Response) => {
      const document = await store.getDocument(documentId(req), getAuthUser(req).id);
      if (!document) throw new AppError(404, "DOCUMENT_NOT_FOUND", "Documento no encontrado.");
      res.json({ document });
    }),

    download: asyncHandler(async (req: Request, res: Response) => {
      const document = await store.getDocument(documentId(req), getAuthUser(req).id);
      if (!document || !document.storagePath) {
        throw new AppError(404, "DOCUMENT_NOT_FOUND", "Documento no encontrado.");
      }
      const data = await storage.read(document.storagePath);
      res.setHeader("Content-Type", document.mimeType || "application/octet-stream");
      res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(document.name)}`);
      res.send(data);
    }),

    remove: asyncHandler(async (req: Request, res: Response) => {
      const deleted = await documentService.remove(getAuthUser(req).id, documentId(req));
      if (!deleted) throw new AppError(404, "DOCUMENT_NOT_FOUND", "Documento no encontrado.");
      res.json({ ok: true });
    }),

    summarize: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const result = await documentService.analyze(user.id, documentId(req), "summarize");
      res.json(result);
    }),

    ask: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const body = parseBody(req, askSchema);
      const result = await documentService.analyze(user.id, documentId(req), "ask", body.question.trim());
      res.json(result);
    }),
  };
}

export type DocumentController = ReturnType<typeof createDocumentController>;
