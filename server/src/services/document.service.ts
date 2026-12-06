import path from "node:path";
import { buildSystemPrompt } from "../ai/prompts.js";
import type { AIProvider } from "../ai/types.js";
import type { AppConfig } from "../config.js";
import { chunkText, extractDocumentText, selectRelevantChunks, validateUpload, type UploadedFileLike } from "../documents/parser.js";
import { AppError } from "../errors.js";
import type { FileStorage } from "../storage/types.js";
import type { Store } from "../store/types.js";
import type { DocumentRecord } from "../types.js";
import { newId, truncate } from "../utils.js";

export interface DocumentServiceDeps {
  store: Store;
  ai: AIProvider | null;
  storage: FileStorage;
  config: AppConfig;
}

export type DocumentAnalysisMode = "summarize" | "ask";

export function createDocumentService({ store, ai, storage, config }: DocumentServiceDeps) {
  async function ingest(userId: string, file: UploadedFileLike): Promise<DocumentRecord> {
    validateUpload(file, config.uploadMaxMb);
    const text = await extractDocumentText(file);
    if (!text.trim()) {
      throw new AppError(422, "EMPTY_DOCUMENT", "El documento no contiene texto extraíble.");
    }
    const chunks = chunkText(text);
    const ext = path.extname(file.originalname).toLowerCase();
    const storagePath = `${userId}/${newId()}${ext}`;
    await storage.save(storagePath, file.buffer, file.mimetype);
    return store.createDocument({
      userId,
      name: file.originalname,
      mimeType: file.mimetype || "application/octet-stream",
      size: file.size,
      textContent: text,
      storagePath,
      chunks,
    });
  }

  async function remove(userId: string, documentId: string): Promise<boolean> {
    const document = await store.getDocument(documentId, userId);
    if (!document) return false;
    if (document.storagePath) await storage.delete(document.storagePath);
    return store.deleteDocument(documentId, userId);
  }

  async function analyze(
    userId: string,
    documentId: string,
    mode: DocumentAnalysisMode,
    question?: string,
  ): Promise<{ answer: string; document: { id: string; name: string } }> {
    if (!ai) {
      throw new AppError(
        503,
        "AI_NOT_CONFIGURED",
        "No hay proveedor de IA configurado. Define AI_PROVIDER y AI_API_KEY en el archivo .env del servidor.",
      );
    }
    const document = await store.getDocument(documentId, userId);
    if (!document) throw new AppError(404, "DOCUMENT_NOT_FOUND", "Documento no encontrado.");
    if (mode === "ask" && (!question || question.trim().length < 3)) {
      throw new AppError(400, "VALIDATION_ERROR", "Escribe una pregunta sobre el documento.");
    }

    const settings = await store.getSettings(userId);
    const budget = Math.max(8000, config.ai.contextMaxChars - 8000);
    const excerpt =
      mode === "ask"
        ? selectRelevantChunks(document.textContent, question ?? "", budget)
        : truncate(document.textContent, budget);

    const system = buildSystemPrompt({
      agentName: settings.agentName,
      persona: settings.persona,
      extraInstructions: settings.extraInstructions,
    });
    const prompt =
      mode === "summarize"
        ? `Resume el siguiente documento titulado «${document.name}». Estructura: objetivo, ideas clave, datos relevantes, conclusiones y preguntas abiertas.\n\n---\n${excerpt}`
        : `Responde a la pregunta usando el documento «${document.name}» como fuente principal. Si la respuesta no está en el documento, dilo claramente.\n\nPregunta: ${question}\n\n---\n${excerpt}`;

    const started = Date.now();
    const answer = await ai.generate(
      [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      { temperature: settings.temperature, maxTokens: settings.maxTokens, model: settings.model || undefined },
    );
    await store.recordUsage({
      userId,
      kind: mode === "summarize" ? "document_analysis" : "document_ask",
      provider: ai.id,
      model: settings.model || ai.model,
      inputChars: prompt.length,
      outputChars: answer.length,
      durationMs: Date.now() - started,
    });
    return { answer, document: { id: document.id, name: document.name } };
  }

  return { ingest, remove, analyze };
}

export type DocumentService = ReturnType<typeof createDocumentService>;
