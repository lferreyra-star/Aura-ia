export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface GenerateOptions {
  temperature?: number;
  maxTokens?: number;
  model?: string;
  signal?: AbortSignal;
}

export interface AIProvider {
  readonly id: "gemini" | "openai";
  readonly model: string;
  generate(messages: AIMessage[], options?: GenerateOptions): Promise<string>;
  stream?(messages: AIMessage[], options?: GenerateOptions): AsyncGenerator<string, void, unknown>;
}

export interface AIStatus {
  configured: boolean;
  provider: string;
  model: string;
}
