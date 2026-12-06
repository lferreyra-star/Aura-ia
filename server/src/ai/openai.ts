import { AIProviderError } from "../errors.js";
import { fetchJsonWithRetry, openSseStream, readSse } from "./http.js";
import type { AIProvider, AIMessage, GenerateOptions } from "./types.js";

export interface OpenAICompatibleConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  maxRetries: number;
}

interface OpenAIResponse {
  choices?: Array<{ message?: { content?: string | null }; finish_reason?: string }>;
}

interface OpenAIStreamChunk {
  choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
}

export class OpenAICompatibleProvider implements AIProvider {
  readonly id = "openai" as const;
  readonly model: string;
  private readonly config: OpenAICompatibleConfig;

  constructor(config: OpenAICompatibleConfig) {
    this.config = config;
    this.model = config.model;
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (this.config.apiKey) headers.authorization = `Bearer ${this.config.apiKey}`;
    return headers;
  }

  private endpoint(): string {
    return `${this.config.baseUrl.replace(/\/$/, "")}/chat/completions`;
  }

  async generate(messages: AIMessage[], options: GenerateOptions = {}): Promise<string> {
    const result = await fetchJsonWithRetry(
      this.endpoint(),
      {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          model: options.model ?? this.model,
          messages,
          temperature: options.temperature ?? 0.4,
          max_tokens: options.maxTokens ?? 2048,
        }),
      },
      { maxRetries: this.config.maxRetries, timeoutMs: this.config.timeoutMs, signal: options.signal },
    );

    const data = result.body as OpenAIResponse;
    const choice = data.choices?.[0];
    const text = choice?.message?.content?.trim();
    if (!text) {
      if (choice?.finish_reason === "length") {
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
    const response = await openSseStream(
      this.endpoint(),
      {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          model: options.model ?? this.model,
          messages,
          temperature: options.temperature ?? 0.4,
          max_tokens: options.maxTokens ?? 2048,
          stream: true,
        }),
      },
      { timeoutMs: this.config.timeoutMs, signal: options.signal },
    );

    let produced = false;
    for await (const raw of readSse(response)) {
      if (raw === "[DONE]") break;
      let chunk: OpenAIStreamChunk;
      try {
        chunk = JSON.parse(raw) as OpenAIStreamChunk;
      } catch {
        continue;
      }
      const text = chunk.choices?.[0]?.delta?.content ?? "";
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
