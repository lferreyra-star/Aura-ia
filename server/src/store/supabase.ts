import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../errors.js";
import type {
  AgentSettings,
  Conversation,
  DocumentRecord,
  KnowledgeItem,
  Message,
  SearchResult,
  SourceRef,
  UsageLogInput,
  UsageStats,
  User,
  UserWithPassword,
} from "../types.js";
import { DEFAULT_AGENT_SETTINGS } from "../types.js";
import type {
  ConversationPatch,
  CreateDocumentInput,
  CreateUserInput,
  KnowledgeInput,
  SettingsInput,
  Store,
} from "./types.js";

type Row = Record<string, unknown>;
type DbResult<T> = { data: T | null; error: { message: string } | null };

function unwrap<T>(result: DbResult<T>): T {
  if (result.error) {
    throw new AppError(500, "DATABASE_ERROR", "Error en la base de datos Supabase.", result.error.message);
  }
  return result.data as T;
}

function mapUser(row: Row): User {
  return {
    id: String(row.id),
    email: String(row.email ?? ""),
    displayName: String(row.display_name ?? ""),
    createdAt: String(row.created_at),
  };
}

function mapConversation(row: Row): Conversation {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    summary: row.summary == null ? null : String(row.summary),
    summarizedMessageCount: Number(row.summarized_message_count ?? 0),
    favorite: Boolean(row.favorite),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapMessage(row: Row): Message {
  const rawSources = row.sources;
  const sources = (Array.isArray(rawSources) ? rawSources : []) as SourceRef[];
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    role: row.role as Message["role"],
    content: String(row.content),
    sources,
    createdAt: String(row.created_at),
  };
}

function mapDocument(row: Row): DocumentRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    mimeType: String(row.mime_type),
    size: Number(row.size),
    status: row.status as DocumentRecord["status"],
    textContent: String(row.text_content ?? ""),
    storagePath: row.storage_path == null ? null : String(row.storage_path),
    createdAt: String(row.created_at),
  };
}

function mapKnowledge(row: Row): KnowledgeItem {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    content: String(row.content),
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    category: String(row.category ?? "general"),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class SupabaseStore implements Store {
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient, _bucket: string) {
    this.client = client;
  }

  async init(): Promise<void> {
    const { error } = await this.client.from("profiles").select("id", { head: true, count: "exact" }).limit(1);
    if (error) {
      throw new Error(
        `No se pudo conectar con Supabase (${error.message}). Verifica SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY y ejecuta supabase/migrations/20260101000000_init.sql.`,
      );
    }
  }

  async close(): Promise<void> {
    // El cliente HTTP de Supabase no mantiene conexiones persistentes.
  }

  async createUser(_input: CreateUserInput): Promise<User> {
    // En Supabase el registro se realiza con Supabase Auth; el perfil lo crea un trigger.
    throw new AppError(400, "SUPABASE_AUTH", "El registro de usuarios lo gestiona Supabase Auth.");
  }

  async findUserByEmail(email: string): Promise<UserWithPassword | null> {
    const { data, error } = await this.client
      .from("profiles")
      .select("*")
      .eq("email", email.toLowerCase())
      .maybeSingle();
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error consultando el usuario.", error.message);
    if (!data) return null;
    return { ...mapUser(data as Row), passwordHash: null };
  }

  async findUserById(id: string): Promise<User | null> {
    const { data, error } = await this.client.from("profiles").select("*").eq("id", id).maybeSingle();
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error consultando el usuario.", error.message);
    return data ? mapUser(data as Row) : null;
  }

  async upsertUserFromAuth(input: { id: string; email: string; displayName: string }): Promise<User> {
    const existing = await this.findUserById(input.id);
    if (existing) return existing;
    const row = unwrap<Row>(
      await this.client
        .from("profiles")
        .upsert(
          { id: input.id, email: input.email.toLowerCase(), display_name: input.displayName },
          { onConflict: "id" },
        )
        .select()
        .single(),
    );
    return mapUser(row);
  }

  async updateUserProfile(id: string, displayName: string): Promise<User | null> {
    const { data, error } = await this.client
      .from("profiles")
      .update({ display_name: displayName })
      .eq("id", id)
      .select()
      .maybeSingle();
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error actualizando el perfil.", error.message);
    return data ? mapUser(data as Row) : null;
  }

  async createPasswordReset(): Promise<void> {
    throw new AppError(400, "SUPABASE_AUTH", "La recuperación de contraseña la gestiona Supabase Auth.");
  }

  async consumePasswordReset(): Promise<string | null> {
    return null;
  }

  async updateUserPassword(): Promise<void> {
    throw new AppError(400, "SUPABASE_AUTH", "La contraseña se actualiza desde Supabase Auth.");
  }

  async listConversations(userId: string): Promise<Conversation[]> {
    const rows = unwrap<Row[]>(
      await this.client.from("conversations").select("*").eq("user_id", userId).order("updated_at", { ascending: false }),
    );
    return rows.map(mapConversation);
  }

  async createConversation(userId: string, title: string): Promise<Conversation> {
    const row = unwrap<Row>(
      await this.client
        .from("conversations")
        .insert({ user_id: userId, title })
        .select()
        .single(),
    );
    return mapConversation(row);
  }

  async getConversation(id: string, userId: string): Promise<Conversation | null> {
    const { data, error } = await this.client
      .from("conversations")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error consultando la conversación.", error.message);
    return data ? mapConversation(data as Row) : null;
  }

  async updateConversation(id: string, userId: string, patch: ConversationPatch): Promise<Conversation | null> {
    const update: Row = { updated_at: new Date().toISOString() };
    if (patch.title !== undefined) update.title = patch.title;
    if (patch.favorite !== undefined) update.favorite = patch.favorite;
    if (patch.summary !== undefined) update.summary = patch.summary;
    if (patch.summarizedMessageCount !== undefined) update.summarized_message_count = patch.summarizedMessageCount;
    const { data, error } = await this.client
      .from("conversations")
      .update(update)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error actualizando la conversación.", error.message);
    return data ? mapConversation(data as Row) : null;
  }

  async deleteConversation(id: string, userId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("conversations")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("id");
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error eliminando la conversación.", error.message);
    return (data?.length ?? 0) > 0;
  }

  async listMessages(conversationId: string, userId: string): Promise<Message[]> {
    const conversation = await this.getConversation(conversationId, userId);
    if (!conversation) return [];
    const rows = unwrap<Row[]>(
      await this.client
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .eq("user_id", userId)
        .order("created_at", { ascending: true }),
    );
    return rows.map(mapMessage);
  }

  async addExchange(input: {
    conversationId: string;
    userId: string;
    userContent: string;
    assistantContent: string;
    sources: SourceRef[];
  }): Promise<{ userMessage: Message; assistantMessage: Message }> {
    const userRow = unwrap<Row>(
      await this.client
        .from("messages")
        .insert({
          conversation_id: input.conversationId,
          user_id: input.userId,
          role: "user",
          content: input.userContent,
        })
        .select()
        .single(),
    );
    const assistantRow = unwrap<Row>(
      await this.client
        .from("messages")
        .insert({
          conversation_id: input.conversationId,
          user_id: input.userId,
          role: "assistant",
          content: input.assistantContent,
          sources: input.sources,
        })
        .select()
        .single(),
    );
    await this.client
      .from("conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", input.conversationId)
      .eq("user_id", input.userId);
    return { userMessage: mapMessage(userRow), assistantMessage: mapMessage(assistantRow) };
  }

  async createDocument(input: CreateDocumentInput): Promise<DocumentRecord> {
    const documentRow = unwrap<Row>(
      await this.client
        .from("documents")
        .insert({
          user_id: input.userId,
          name: input.name,
          mime_type: input.mimeType,
          size: input.size,
          status: "ready",
          text_content: input.textContent,
          storage_path: input.storagePath,
        })
        .select()
        .single(),
    );
    const documentId = String(documentRow.id);
    if (input.chunks.length > 0) {
      const { error } = await this.client.from("document_chunks").insert(
        input.chunks.map((content, index) => ({
          document_id: documentId,
          user_id: input.userId,
          chunk_index: index,
          content,
        })),
      );
      if (error) {
        await this.client.from("documents").delete().eq("id", documentId);
        throw new AppError(500, "DATABASE_ERROR", "No se pudieron indexar los fragmentos del documento.", error.message);
      }
    }
    return mapDocument(documentRow);
  }

  async listDocuments(userId: string): Promise<DocumentRecord[]> {
    const rows = unwrap<Row[]>(
      await this.client.from("documents").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    );
    return rows.map(mapDocument);
  }

  async getDocument(id: string, userId: string): Promise<DocumentRecord | null> {
    const { data, error } = await this.client
      .from("documents")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error consultando el documento.", error.message);
    return data ? mapDocument(data as Row) : null;
  }

  async deleteDocument(id: string, userId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("documents")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("id");
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error eliminando el documento.", error.message);
    return (data?.length ?? 0) > 0;
  }

  async listKnowledge(userId: string): Promise<KnowledgeItem[]> {
    const rows = unwrap<Row[]>(
      await this.client
        .from("knowledge_items")
        .select("*")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false }),
    );
    return rows.map(mapKnowledge);
  }

  async createKnowledge(userId: string, input: KnowledgeInput): Promise<KnowledgeItem> {
    const row = unwrap<Row>(
      await this.client
        .from("knowledge_items")
        .insert({ user_id: userId, title: input.title, content: input.content, tags: input.tags, category: input.category })
        .select()
        .single(),
    );
    return mapKnowledge(row);
  }

  async updateKnowledge(id: string, userId: string, input: KnowledgeInput): Promise<KnowledgeItem | null> {
    const { data, error } = await this.client
      .from("knowledge_items")
      .update({
        title: input.title,
        content: input.content,
        tags: input.tags,
        category: input.category,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error actualizando el conocimiento.", error.message);
    return data ? mapKnowledge(data as Row) : null;
  }

  async deleteKnowledge(id: string, userId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("knowledge_items")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("id");
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error eliminando el conocimiento.", error.message);
    return (data?.length ?? 0) > 0;
  }

  async search(userId: string, query: string, limit: number): Promise<SearchResult[]> {
    const { data, error } = await this.client.rpc("search_all", {
      p_user_id: userId,
      p_query: query,
      p_limit: limit,
    });
    if (error) {
      console.warn("[aura] Error en búsqueda Supabase:", error.message);
      return [];
    }
    const rows = (data ?? []) as Row[];
    const seen = new Set<string>();
    const results: SearchResult[] = [];
    for (const row of rows) {
      const kind = row.kind as SearchResult["kind"];
      const refId = String(row.ref_id);
      const key = `${kind}:${refId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        kind,
        refId,
        title: String(row.title),
        snippet: String(row.snippet ?? ""),
        content: String(row.content ?? ""),
        rank: Number(row.rank ?? 0),
      });
      if (results.length >= limit) break;
    }
    return results;
  }

  async getSettings(userId: string): Promise<AgentSettings> {
    const { data, error } = await this.client.from("agent_settings").select("*").eq("user_id", userId).maybeSingle();
    if (error) throw new AppError(500, "DATABASE_ERROR", "Error consultando la configuración.", error.message);
    if (!data) return { ...DEFAULT_AGENT_SETTINGS, updatedAt: "" };
    const row = data as Row;
    return {
      agentName: String(row.agent_name),
      persona: String(row.persona ?? ""),
      model: String(row.model ?? ""),
      temperature: Number(row.temperature),
      maxTokens: Number(row.max_tokens),
      extraInstructions: String(row.extra_instructions ?? ""),
      updatedAt: String(row.updated_at),
    };
  }

  async saveSettings(userId: string, input: SettingsInput): Promise<AgentSettings> {
    const updatedAt = new Date().toISOString();
    const row = unwrap<Row>(
      await this.client
        .from("agent_settings")
        .upsert(
          {
            user_id: userId,
            agent_name: input.agentName,
            persona: input.persona,
            model: input.model,
            temperature: input.temperature,
            max_tokens: input.maxTokens,
            extra_instructions: input.extraInstructions,
            updated_at: updatedAt,
          },
          { onConflict: "user_id" },
        )
        .select()
        .single(),
    );
    return {
      agentName: String(row.agent_name),
      persona: String(row.persona ?? ""),
      model: String(row.model ?? ""),
      temperature: Number(row.temperature),
      maxTokens: Number(row.max_tokens),
      extraInstructions: String(row.extra_instructions ?? ""),
      updatedAt: String(row.updated_at),
    };
  }

  async recordUsage(input: UsageLogInput): Promise<void> {
    const { error } = await this.client.from("usage_logs").insert({
      user_id: input.userId,
      kind: input.kind,
      provider: input.provider,
      model: input.model,
      input_chars: input.inputChars,
      output_chars: input.outputChars,
      duration_ms: input.durationMs,
    });
    if (error) console.warn("[aura] No se pudo registrar el uso:", error.message);
  }

  async getStats(userId: string): Promise<UsageStats> {
    const countOf = async (table: string): Promise<number> => {
      const { count, error } = await this.client
        .from(table)
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId);
      if (error) throw new AppError(500, "DATABASE_ERROR", `Error contando ${table}.`, error.message);
      return count ?? 0;
    };

    const [conversations, messages, documents, knowledge] = await Promise.all([
      countOf("conversations"),
      countOf("messages"),
      countOf("documents"),
      countOf("knowledge_items"),
    ]);

    const since = new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10);
    const [usageRows, messageRows, conversationRows, documentRows, knowledgeRows] = await Promise.all([
      this.client.from("usage_logs").select("input_chars, output_chars, created_at").eq("user_id", userId),
      this.client.from("messages").select("created_at").eq("user_id", userId).gte("created_at", `${since}T00:00:00Z`),
      this.client.from("conversations").select("id, title, updated_at").eq("user_id", userId).order("updated_at", { ascending: false }).limit(8),
      this.client.from("documents").select("id, name, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(8),
      this.client.from("knowledge_items").select("id, title, updated_at").eq("user_id", userId).order("updated_at", { ascending: false }).limit(8),
    ]);
    for (const result of [usageRows, messageRows, conversationRows, documentRows, knowledgeRows]) {
      if (result.error) {
        throw new AppError(500, "DATABASE_ERROR", "Error calculando estadísticas.", result.error.message);
      }
    }

    const usage = (usageRows.data ?? []) as Row[];
    const totalChars = usage.reduce((sum, row) => sum + Number(row.input_chars ?? 0) + Number(row.output_chars ?? 0), 0);

    const messageMap = new Map<string, number>();
    for (const row of (messageRows.data ?? []) as Row[]) {
      const date = String(row.created_at).slice(0, 10);
      messageMap.set(date, (messageMap.get(date) ?? 0) + 1);
    }
    const tokenMap = new Map<string, number>();
    for (const row of usage) {
      const date = String(row.created_at).slice(0, 10);
      const chars = Number(row.input_chars ?? 0) + Number(row.output_chars ?? 0);
      tokenMap.set(date, (tokenMap.get(date) ?? 0) + chars);
    }
    const daily: UsageStats["daily"] = [];
    for (let i = 13; i >= 0; i -= 1) {
      const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      daily.push({ date, messages: messageMap.get(date) ?? 0, tokens: Math.ceil((tokenMap.get(date) ?? 0) / 4) });
    }

    const recent: UsageStats["recent"] = [
      ...((conversationRows.data ?? []) as Row[]).map((r) => ({
        type: "conversation" as const,
        id: String(r.id),
        title: String(r.title),
        createdAt: String(r.updated_at),
      })),
      ...((documentRows.data ?? []) as Row[]).map((r) => ({
        type: "document" as const,
        id: String(r.id),
        title: String(r.name),
        createdAt: String(r.created_at),
      })),
      ...((knowledgeRows.data ?? []) as Row[]).map((r) => ({
        type: "knowledge" as const,
        id: String(r.id),
        title: String(r.title),
        createdAt: String(r.updated_at),
      })),
    ]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 8);

    return {
      totals: { conversations, messages, documents, knowledge, tokens: Math.ceil(totalChars / 4) },
      daily,
      recent,
    };
  }
}
