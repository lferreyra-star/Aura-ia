import type { Request, Response } from "express";
import { z } from "zod";
import { getAuthUser } from "../auth/middleware.js";
import { AppError } from "../errors.js";
import { asyncHandler, parseBody } from "../middleware/http.js";
import type { Store } from "../store/types.js";

const knowledgeSchema = z.object({
  title: z.string().min(1).max(160),
  content: z.string().min(1).max(100_000),
  tags: z.array(z.string().min(1).max(40)).max(20).default([]),
  category: z.string().min(1).max(40).default("general"),
});

const idSchema = z.string().uuid();

function knowledgeId(req: Request): string {
  const result = idSchema.safeParse(req.params.id);
  if (!result.success) throw new AppError(400, "VALIDATION_ERROR", "Identificador inválido.");
  return result.data;
}

export function createKnowledgeController(store: Store) {
  return {
    list: asyncHandler(async (req: Request, res: Response) => {
      res.json({ knowledge: await store.listKnowledge(getAuthUser(req).id) });
    }),

    create: asyncHandler(async (req: Request, res: Response) => {
      const body = parseBody(req, knowledgeSchema);
      const item = await store.createKnowledge(getAuthUser(req).id, {
        ...body,
        tags: body.tags.map((t) => t.trim()).filter(Boolean),
      });
      res.status(201).json({ knowledge: item });
    }),

    update: asyncHandler(async (req: Request, res: Response) => {
      const body = parseBody(req, knowledgeSchema);
      const item = await store.updateKnowledge(knowledgeId(req), getAuthUser(req).id, {
        ...body,
        tags: body.tags.map((t) => t.trim()).filter(Boolean),
      });
      if (!item) throw new AppError(404, "KNOWLEDGE_NOT_FOUND", "Conocimiento no encontrado.");
      res.json({ knowledge: item });
    }),

    remove: asyncHandler(async (req: Request, res: Response) => {
      const deleted = await store.deleteKnowledge(knowledgeId(req), getAuthUser(req).id);
      if (!deleted) throw new AppError(404, "KNOWLEDGE_NOT_FOUND", "Conocimiento no encontrado.");
      res.json({ ok: true });
    }),
  };
}

export type KnowledgeController = ReturnType<typeof createKnowledgeController>;
