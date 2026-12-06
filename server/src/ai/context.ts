import type { Conversation, Message } from "../types.js";
import { truncate } from "../utils.js";
import type { AIMessage } from "./types.js";
import { buildKnowledgeBlock, type ContextSource } from "./prompts.js";

export interface ContextInput {
  systemPrompt: string;
  conversation: Conversation;
  history: Message[];
  userInput: string;
  sources: ContextSource[];
  maxChars: number;
}

/**
 * Construye la ventana de contexto enviada al modelo:
 * system prompt + resumen de memoria + mensajes recientes dentro del presupuesto + turno actual.
 * Los mensajes más recientes tienen prioridad si se excede el presupuesto.
 */
export function buildContextMessages(input: ContextInput): AIMessage[] {
  const { systemPrompt, conversation, history, userInput, sources, maxChars } = input;

  const system = systemPrompt + buildKnowledgeBlock(sources);
  const messages: AIMessage[] = [{ role: "system", content: system }];

  let budget = Math.max(4000, maxChars - system.length - userInput.length - 2000);

  if (conversation.summary) {
    const summary = `Resumen de la conversación hasta ahora:\n${conversation.summary}`;
    budget -= summary.length;
    messages.push({ role: "system", content: summary });
  }

  const relevant = history.slice(conversation.summarizedMessageCount);
  const kept: AIMessage[] = [];
  let used = 0;
  for (let i = relevant.length - 1; i >= 0; i -= 1) {
    const message = relevant[i];
    if (!message || message.role === "system") continue;
    const content = truncate(message.content, 6000);
    if (used + content.length > budget) break;
    kept.unshift({ role: message.role, content });
    used += content.length;
  }

  messages.push(...kept);
  messages.push({ role: "user", content: userInput });
  return messages;
}

export function toSummaryTranscript(history: Message[], maxChars = 24_000): string {
  const lines = history.map((m) => `${m.role === "user" ? "Usuario" : "Asistente"}: ${m.content}`);
  const joined = lines.join("\n\n");
  return joined.length > maxChars ? joined.slice(joined.length - maxChars) : joined;
}
