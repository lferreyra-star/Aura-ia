import { AIProviderError } from "../errors.js";
import { fetchJsonWithRetry, openSseStream, readSse } from "./http.js";
import type { AIProvider, AIMessage, GenerateOptions } from "./types.js";

export interface GeminiConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  maxRetries: number;
}

interface GeminiPart {
  text?: string;
}
interface GeminiCandidate {
  content?: { parts?: GeminiPart[] };
  finishReason?: string;
}
interface GeminiResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: { blockReason?: string };
}

interface GeminiPayload {
  systemText: string;
  contents: Array<{ role: "user" | "model"; parts: GeminiPart[] }>;
  generationConfig: { temperature: number; maxOutputTokens: number };
}

export class GeminiProvider implements AIProvider {
  readonly id = "gemini" as const;
  readonly model: string;
  private readonly config: GeminiConfig;

  constructor(config: GeminiConfig) {
    this.config = config;
    this.model = config.model;
  }

  private buildPayload(messages: AIMessage[], options: GenerateOptions): GeminiPayload {
    const systemText = messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");

    const contents: GeminiPayload["contents"] = [];
    for (const message of messages) {
      if (message.role === "system") continue;
      const role = message.role === "assistant" ? "model" : "user";
      const last = contents[contents.length - 1];
      if (last && last.role === role) {
        last.parts.push({ text: message.content });
      } else {
        contents.push({ role, parts: [{ text: message.content }] });
      }
    }

    if (contents.length === 0) {
      throw new AIProviderError("No hay mensajes para enviar al modelo.", 400, "AI_EMPTY_PROMPT");
    }

    return {
      systemText,
      contents,
      generationConfig: {
        temperature: options.temperature ?? 0.4,
        maxOutputTokens: options.maxTokens ?? 2048,
      },
    };
  }

  private endpoint(model: string, stream: boolean): string {
    const action = stream ? "streamGenerateContent?alt=sse" : "generateContent";
    return `${this.config.baseUrl.replace(/\/$/, "")}/models/${encodeURIComponent(model)}:${action}`;
  }

  private headers(): Record<string, string> {
    return { "content-type": "application/json", "x-goog-api-key": this.config.apiKey };
  }

  async generate(messages: AIMessage[], options: GenerateOptions = {}): Promise<string> {
    const { systemText, contents, generationConfig } = this.buildPayload(messages, options);
    const result = await fetchJsonWithRetry(
      this.endpoint(options.model ?? this.model, false),
      {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
          contents,
          generationConfig,
        }),
      },
      { maxRetries: this.config.maxRetries, timeoutMs: this.config.timeoutMs, signal: options.signal },
    );

    const data = result.body as GeminiResponse;
    if (data.promptFeedback?.blockReason) {
      throw new AIProviderError(
        `El modelo bloqueó la solicitud (${data.promptFeedback.blockReason}). Reformula la pregunta.`,
        422,
        "AI_BLOCKED",
      );
    }
    const candidate = data.candidates?.[0];
    const text = candidate?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    if (!text) {
      if (candidate?.finishReason === "MAX_TOKENS") {
        throw new AIProviderError(
          "La respuesta superó el límite de tokens. Aumenta max tokens o acorta la pregunta.",
          502,
          "AI_MAX_TOKENS",
        );
      }
      throw new AIProviderError("El modelo devolvió una respuesta vacía.", 502, "AI_EMPTY_RESPONSE");
    }
    return text;
  }

  async *stream(messages: AIMessage[], options: GenerateOptions = {}): AsyncGenerator<string, void, unknown> {
    const { systemText, contents, generationConfig } = this.buildPayload(messages, options);
    const response = await openSseStream(
      this.endpoint(options.model ?? this.model, true),
      {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
          contents,
          generationConfig,
        }),
      },
      { timeoutMs: this.config.timeoutMs, signal: options.signal },
    );

    let produced = false;
    for await (const raw of readSse(response)) {
      if (raw === "[DONE]") break;
      let chunk: GeminiResponse;
      try {
        chunk = JSON.parse(raw) as GeminiResponse;
      } catch {
        continue;
      }
      if (chunk.promptFeedback?.blockReason) {
        throw new AIProviderError(
          `El modelo bloqueó la solicitud (${chunk.promptFeedback.blockReason}). Reformula la pregunta.`,
          422,
          "AI_BLOCKED",
        );
      }
      const text = chunk.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      if (text) {
        produced = true;
        yield text;
      }
    }

    if (!produced) {
      throw new AIProviderError("El modelo devolvió una respuesta vacía.", 502, "AI_EMPTY_RESPONSE");
    }
  }
}
