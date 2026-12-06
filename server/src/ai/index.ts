import type { AppConfig } from "../config.js";
import { GeminiProvider } from "./gemini.js";
import { OpenAICompatibleProvider } from "./openai.js";
import type { AIProvider, AIStatus } from "./types.js";

export function createAIProvider(config: AppConfig["ai"]): AIProvider | null {
  if (config.provider === "none") return null;

  if (config.provider === "gemini") {
    if (!config.apiKey) return null;
    return new GeminiProvider({
      apiKey: config.apiKey,
      model: config.model,
      baseUrl: config.baseUrl || "https://generativelanguage.googleapis.com/v1beta",
      timeoutMs: config.timeoutMs,
      maxRetries: config.maxRetries,
    });
  }

  // openai-compatible: permite servidores locales (Ollama, LM Studio) sin clave.
  if (!config.apiKey && !config.baseUrl) return null;
  return new OpenAICompatibleProvider({
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl || "https://api.openai.com/v1",
    timeoutMs: config.timeoutMs,
    maxRetries: config.maxRetries,
  });
}

export function getAIStatus(config: AppConfig["ai"], provider: AIProvider | null): AIStatus {
  return {
    configured: provider !== null,
    provider: provider?.id ?? config.provider,
    model: provider?.model ?? config.model,
  };
}
