import type { Request, Response } from "express";
import { z } from "zod";
import { getAuthUser } from "../auth/middleware.js";
import { AppError } from "../errors.js";
import { asyncHandler, parseBody } from "../middleware/http.js";
import type { ChatService } from "../services/chat.service.js";
import type { Store } from "../store/types.js";

const createSchema = z.object({ title: z.string().min(1).max(120).optional() });
const patchSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  favorite: z.boolean().optional(),
});
const messageSchema = z.object({ content: z.string().min(1, "El mensaje no puede estar vacío.").max(32_000) });
const idSchema = z.string().uuid();

export interface ConversationControllerDeps {
  store: Store;
  chatService: ChatService;
}

function conversationId(req: Request): string {
  const result = idSchema.safeParse(req.params.id);
  if (!result.success) throw new AppError(400, "VALIDATION_ERROR", "Identificador de conversación inválido.");
  return result.data;
}

export function createConversationController({ store, chatService }: ConversationControllerDeps) {
  return {
    list: asyncHandler(async (req: Request, res: Response) => {
      res.json({ conversations: await store.listConversations(getAuthUser(req).id) });
    }),

    create: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const body = parseBody(req, createSchema);
      const conversation = await store.createConversation(user.id, body.title?.trim() || "Nueva conversación");
      res.status(201).json({ conversation });
    }),

    get: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const id = conversationId(req);
      const conversation = await store.getConversation(id, user.id);
      if (!conversation) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversación no encontrada.");
      const messages = await store.listMessages(id, user.id);
      res.json({ conversation, messages });
    }),

    patch: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const id = conversationId(req);
      const body = parseBody(req, patchSchema);
      if (body.title === undefined && body.favorite === undefined) {
        throw new AppError(400, "VALIDATION_ERROR", "Nada que actualizar.");
      }
      const updated = await store.updateConversation(id, user.id, body);
      if (!updated) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversación no encontrada.");
      res.json({ conversation: updated });
    }),

    remove: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const deleted = await store.deleteConversation(conversationId(req), user.id);
      if (!deleted) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversación no encontrada.");
      res.json({ ok: true });
    }),

    sendMessage: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const body = parseBody(req, messageSchema);
      const result = await chatService.sendMessage(user, conversationId(req), body.content.trim());
      res.json(result);
    }),

    streamMessage: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const body = parseBody(req, messageSchema);
      const id = conversationId(req);

      res.status(200);
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();
      res.write(": connected\n\n");

      const controller = new AbortController();
      res.on("close", () => {
        if (!res.writableEnded) controller.abort();
      });

      const send = (payload: unknown) => {
        if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      try {
        for await (const event of chatService.streamMessage(user, id, body.content.trim(), controller.signal)) {
          if (event.type === "delta") {
            send({ type: "delta", content: event.content });
          } else {
            send({ type: "done", ...event.result });
          }
        }
      } catch (error) {
        const message = error instanceof AppError ? error.message : "No se pudo completar la respuesta de IA.";
        const code = error instanceof AppError ? error.code : "AI_ERROR";
        if (!controller.signal.aborted) send({ type: "error", message, code });
      } finally {
        res.end();
      }
    }),

    compact: asyncHandler(async (req: Request, res: Response) => {
      const user = getAuthUser(req);
      const conversation = await chatService.compact(user, conversationId(req));
      res.json({ conversation });
    }),
  };
}

export type ConversationController = ReturnType<typeof createConversationController>;
