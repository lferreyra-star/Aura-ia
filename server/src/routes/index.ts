import { Router } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AIProvider } from "../ai/types.js";
import { createAuthMiddleware } from "../auth/middleware.js";
import type { AppConfig } from "../config.js";
import { createAuthController } from "../controllers/auth.controller.js";
import { createConversationController } from "../controllers/conversation.controller.js";
import { createDocumentController } from "../controllers/document.controller.js";
import { createKnowledgeController } from "../controllers/knowledge.controller.js";
import { createSearchController } from "../controllers/search.controller.js";
import { createSettingsController } from "../controllers/settings.controller.js";
import { aiLimiter, authLimiter, uploadLimiter } from "../middleware/rate-limit.js";
import { createUploadMiddleware } from "../middleware/upload.js";
import { createChatService } from "../services/chat.service.js";
import { createDocumentService } from "../services/document.service.js";
import type { FileStorage } from "../storage/types.js";
import type { Store } from "../store/types.js";

export interface ApiDeps {
  config: AppConfig;
  store: Store;
  ai: AIProvider | null;
  storage: FileStorage;
  supabaseAuth?: SupabaseClient;
}

export function createApiRouter(deps: ApiDeps): Router {
  const { config, store, ai, storage, supabaseAuth } = deps;
  const router = Router();

  const auth = createAuthMiddleware({ config, store, supabaseAuth });
  const authController = createAuthController({ config, store });
  const chatService = createChatService({ store, ai, config });
  const conversationController = createConversationController({ store, chatService });
  const documentService = createDocumentService({ store, ai, storage, config });
  const documentController = createDocumentController({ store, documentService, storage });
  const knowledgeController = createKnowledgeController(store);
  const settingsController = createSettingsController(store);
  const searchController = createSearchController(store);
  const upload = createUploadMiddleware(config.uploadMaxMb);

  // --- Autenticación (público) ---
  router.post("/auth/register", authLimiter, authController.register);
  router.post("/auth/login", authLimiter, authController.login);
  router.post("/auth/forgot-password", authLimiter, authController.forgotPassword);
  router.post("/auth/reset-password", authLimiter, authController.resetPassword);

  // --- A partir de aquí todas las rutas requieren autenticación ---
  router.use(auth);

  router.get("/auth/me", authController.me);
  router.patch("/profile", authController.updateProfile);

  // Conversaciones
  router.get("/conversations", conversationController.list);
  router.post("/conversations", conversationController.create);
  router.get("/conversations/:id", conversationController.get);
  router.patch("/conversations/:id", conversationController.patch);
  router.delete("/conversations/:id", conversationController.remove);
  router.post("/conversations/:id/messages", aiLimiter, conversationController.sendMessage);
  router.post("/conversations/:id/messages/stream", aiLimiter, conversationController.streamMessage);
  router.post("/conversations/:id/compact", aiLimiter, conversationController.compact);

  // Documentos
  router.post("/documents", uploadLimiter, upload, documentController.upload);
  router.get("/documents", documentController.list);
  router.get("/documents/:id", documentController.get);
  router.get("/documents/:id/file", documentController.download);
  router.delete("/documents/:id", documentController.remove);
  router.post("/documents/:id/summarize", aiLimiter, documentController.summarize);
  router.post("/documents/:id/ask", aiLimiter, documentController.ask);

  // Memoria / conocimiento
  router.get("/knowledge", knowledgeController.list);
  router.post("/knowledge", knowledgeController.create);
  router.patch("/knowledge/:id", knowledgeController.update);
  router.delete("/knowledge/:id", knowledgeController.remove);

  // Búsqueda y estadísticas
  router.get("/search", searchController.search);
  router.get("/stats", searchController.stats);

  // Configuración del agente
  router.get("/settings", settingsController.get);
  router.put("/settings", settingsController.save);

  return router;
}
