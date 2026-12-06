import { buildContextMessages, toSummaryTranscript } from "../ai/context.js";
import { buildSummaryPrompt, buildSystemPrompt } from "../ai/prompts.js";
import type { AIMessage, AIProvider, GenerateOptions } from "../ai/types.js";
import type { AppConfig } from "../config.js";
import { AppError } from "../errors.js";
import { logger } from "../logger.js";
import type { Store } from "../store/types.js";
import type { AgentSettings, Conversation, Message, SourceRef, User } from "../types.js";
import { truncate } from "../utils.js";

const SUMMARY_THRESHOLD = 24;
const KEEP_RECENT = 8;

export interface ChatServiceDeps {
  store: Store;
  ai: AIProvider | null;
  config: AppConfig;
}

export interface SendMessageResult {
  userMessage: Message;
  assistantMessage: Message;
  conversation: Conversation;
  durationMs: number;
}

export type ChatStreamEvent = { type: "delta"; content: string } | { type: "done"; result: SendMessageResult };

interface PreparedChat {
  user: User;
  content: string;
  conversation: Conversation;
  settings: AgentSettings;
  history: Message[];
  messages: AIMessage[];
  sources: SourceRef[];
  startedAt: number;
}

function deriveTitle(content: string): string {
  const line = content.replace(/[#*`>\[\]]/g, "").replace(/\s+/g, " ").trim();
  const title = line.length > 64 ? `${line.slice(0, 63)}…` : line;
  return title ? title.charAt(0).toUpperCase() + title.slice(1) : "Nueva conversación";
}

function generationOptions(settings: AgentSettings, signal?: AbortSignal): GenerateOptions {
  return {
    temperature: settings.temperature,
    maxTokens: settings.maxTokens,
    model: settings.model || undefined,
    signal,
  };
}

export function createChatService({ store, ai, config }: ChatServiceDeps) {
  async function summarize(
    conversation: Conversation,
    history: Message[],
    settings: AgentSettings,
    force: boolean,
  ): Promise<Conversation> {
    if (!ai) return conversation;
    const pending = history.length - conversation.summarizedMessageCount;
    if (!force && pending < SUMMARY_THRESHOLD) return conversation;
    const end = force ? history.length : history.length - KEEP_RECENT;
    const toSummarize = history.slice(conversation.summarizedMessageCount, end);
    if (toSummarize.length === 0) return conversation;

    const transcript = toSummaryTranscript(toSummarize);
    const started = Date.now();
    try {
      const summary = await ai.generate(
        [
          { role: "system", content: buildSummaryPrompt() },
          {
            role: "user",
            content: conversation.summary
              ? `Resumen previo:\n${conversation.summary}\n\nConversación nueva:\n${transcript}`
              : transcript,
          },
        ],
        { temperature: 0.2, maxTokens: 800, model: settings.model || undefined },
      );
      const updated = await store.updateConversation(conversation.id, conversation.userId, {
        summary,
        summarizedMessageCount: conversation.summarizedMessageCount + toSummarize.length,
      });
      await store.recordUsage({
        userId: conversation.userId,
        kind: "summary",
        provider: ai.id,
        model: settings.model || ai.model,
        inputChars: transcript.length,
        outputChars: summary.length,
        durationMs: Date.now() - started,
      });
      return updated ?? conversation;
    } catch (error) {
      logger.warn("No se pudo resumir la conversación", {
        error: error instanceof Error ? error.message : String(error),
      });
      return conversation;
    }
  }

  async function prepare(user: User, conversationId: string, content: string): Promise<PreparedChat> {
    if (!ai) {
      throw new AppError(
        503,
        "AI_NOT_CONFIGURED",
        "No hay proveedor de IA configurado. Define AI_PROVIDER y AI_API_KEY en el archivo .env del servidor.",
      );
    }
    const conversation = await store.getConversation(conversationId, user.id);
    if (!conversation) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversación no encontrada.");

    const settings = await store.getSettings(user.id);
    const history = await store.listMessages(conversationId, user.id);
    const withMemory = await summarize(conversation, history, settings, false);

    const retrieved = await store.search(user.id, content, 5);
    const sources: SourceRef[] = retrieved.map((item) => ({
      kind: item.kind,
      refId: item.refId,
      title: item.title,
      snippet: item.snippet,
    }));
    const contextSources = retrieved.map((item, index) => ({
      index: index + 1,
      kind: item.kind,
      title: item.title,
      content: truncate(item.content, 1800),
    }));

    const messages = buildContextMessages({
      systemPrompt: buildSystemPrompt({
        agentName: settings.agentName,
        persona: settings.persona,
        extraInstructions: settings.extraInstructions,
      }),
      conversation: withMemory,
      history,
      userInput: content,
      sources: contextSources,
      maxChars: config.ai.contextMaxChars,
    });

    return {
      user,
      content,
      conversation: withMemory,
      settings,
      history,
      messages,
      sources,
      startedAt: Date.now(),
    };
  }

  async function finalize(prepared: PreparedChat, reply: string): Promise<SendMessageResult> {
    const exchange = await store.addExchange({
      conversationId: prepared.conversation.id,
      userId: prepared.user.id,
      userContent: prepared.content,
      assistantContent: reply,
      sources: prepared.sources,
    });

    const durationMs = Date.now() - prepared.startedAt;
    if (ai) {
      await store.recordUsage({
        userId: prepared.user.id,
        kind: "chat",
        provider: ai.id,
        model: prepared.settings.model || ai.model,
        inputChars: prepared.messages.reduce((sum, message) => sum + message.content.length, 0),
        outputChars: reply.length,
        durationMs,
      });
    }

    let conversation = prepared.conversation;
    if (prepared.history.length === 0) {
      conversation =
        (await store.updateConversation(prepared.conversation.id, prepared.user.id, {
          title: deriveTitle(prepared.content),
        })) ?? prepared.conversation;
    }

    return { ...exchange, conversation, durationMs };
  }

  async function sendMessage(user: User, conversationId: string, content: string): Promise<SendMessageResult> {
    const prepared = await prepare(user, conversationId, content);
    const reply = await ai!.generate(prepared.messages, generationOptions(prepared.settings));
    return finalize(prepared, reply);
  }

  async function* streamMessage(
    user: User,
    conversationId: string,
    content: string,
    signal?: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent, void, unknown> {
    const prepared = await prepare(user, conversationId, content);
    const options = generationOptions(prepared.settings, signal);
    let reply = "";

    if (ai!.stream) {
      for await (const delta of ai!.stream(prepared.messages, options)) {
        reply += delta;
        yield { type: "delta", content: delta };
      }
    } else {
      reply = await ai!.generate(prepared.messages, options);
      yield { type: "delta", content: reply };
    }

    yield { type: "done", result: await finalize(prepared, reply) };
  }

  async function compact(user: User, conversationId: string): Promise<Conversation> {
    if (!ai) throw new AppError(503, "AI_NOT_CONFIGURED", "No hay proveedor de IA configurado.");
    const conversation = await store.getConversation(conversationId, user.id);
    if (!conversation) throw new AppError(404, "CONVERSATION_NOT_FOUND", "Conversación no encontrada.");
    const settings = await store.getSettings(user.id);
    const history = await store.listMessages(conversationId, user.id);
    return summarize(conversation, history, settings, true);
  }

  return { sendMessage, streamMessage, compact };
}

export type ChatService = ReturnType<typeof createChatService>;
