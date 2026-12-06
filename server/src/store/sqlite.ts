import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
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
import { newId, nowIso, safeJson, toFtsQuery } from "../utils.js";
import { SQLITE_SCHEMA } from "./sqlite-schema.js";
import type {
  ConversationPatch,
  CreateDocumentInput,
  CreateUserInput,
  KnowledgeInput,
  SettingsInput,
  Store,
} from "./types.js";

type Row = Record<string, unknown>;

function mapUser(row: Row): User {
  return {
    id: String(row.id),
    email: String(row.email),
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
    favorite: Number(row.favorite ?? 0) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapMessage(row: Row): Message {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    role: row.role as Message["role"],
    content: String(row.content),
    sources: safeJson<SourceRef[]>(row.sources as string | null, []),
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
    tags: safeJson<string[]>(row.tags as string | null, []),
    category: String(row.category ?? "general"),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class SqliteStore implements Store {
  private readonly db: DatabaseSync;

  constructor(databasePath: string) {
    if (databasePath !== ":memory:") {
      fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    }
    this.db = new DatabaseSync(databasePath);
  }

  async init(): Promise<void> {
    this.db.exec(SQLITE_SCHEMA);
    // Migraciones incrementales para bases locales creadas con versiones anteriores.
    const ensureColumn = (table: string, column: string, ddl: string) => {
      const columns = this.db.prepare(`PRAGMA table_info(${table})`).all() as Row[];
      if (!columns.some((c) => String(c.name) === column)) {
        this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
      }
    };
    ensureColumn("conversations", "favorite", "favorite INTEGER NOT NULL DEFAULT 0");
    ensureColumn("knowledge_items", "category", "category TEXT NOT NULL DEFAULT 'general'");
  }

  async close(): Promise<void> {
    this.db.close();
  }

  private transaction<T>(fn: () => T): T {
    this.db.exec("BEGIN");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  async createUser(input: CreateUserInput): Promise<User> {
    const user: User = {
      id: newId(),
      email: input.email.toLowerCase(),
      displayName: input.displayName,
      createdAt: nowIso(),
    };
    this.db
      .prepare("INSERT INTO users (id, email, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(user.id, user.email, input.passwordHash, user.displayName, user.createdAt);
    return user;
  }

  async findUserByEmail(email: string): Promise<UserWithPassword | null> {
    const row = this.db.prepare("SELECT * FROM users WHERE email = ?").get(email.toLowerCase()) as Row | undefined;
    if (!row) return null;
    return { ...mapUser(row), passwordHash: row.password_hash == null ? null : String(row.password_hash) };
  }

  async findUserById(id: string): Promise<User | null> {
    const row = this.db.prepare("SELECT * FROM users WHERE id = ?").get(id) as Row | undefined;
    return row ? mapUser(row) : null;
  }

  async upsertUserFromAuth(input: { id: string; email: string; displayName: string }): Promise<User> {
    const existing = await this.findUserById(input.id);
    if (existing) return existing;
    const createdAt = nowIso();
    this.db
      .prepare("INSERT INTO users (id, email, password_hash, display_name, created_at) VALUES (?, ?, NULL, ?, ?)")
      .run(input.id, input.email.toLowerCase(), input.displayName, createdAt);
    return { id: input.id, email: input.email.toLowerCase(), displayName: input.displayName, createdAt };
  }

  async updateUserProfile(id: string, displayName: string): Promise<User | null> {
    const result = this.db.prepare("UPDATE users SET display_name = ? WHERE id = ?").run(displayName, id);
    if (Number(result.changes) === 0) return null;
    return this.findUserById(id);
  }

  async createPasswordReset(userId: string, tokenHash: string, expiresAt: string): Promise<void> {
    this.db
      .prepare("INSERT INTO password_resets (token_hash, user_id, expires_at, used_at, created_at) VALUES (?, ?, ?, NULL, ?)")
      .run(tokenHash, userId, expiresAt, nowIso());
  }

  async consumePasswordReset(tokenHash: string): Promise<string | null> {
    const row = this.db
      .prepare("SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?")
      .get(tokenHash, nowIso()) as Row | undefined;
    if (!row) return null;
    this.db.prepare("UPDATE password_resets SET used_at = ? WHERE token_hash = ?").run(nowIso(), tokenHash);
    return String(row.user_id);
  }

  async updateUserPassword(userId: string, passwordHash: string): Promise<void> {
    this.db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(passwordHash, userId);
    this.db.prepare("DELETE FROM password_resets WHERE user_id = ?").run(userId);
  }

  async listConversations(userId: string): Promise<Conversation[]> {
    const rows = this.db
      .prepare("SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC")
      .all(userId) as Row[];
    return rows.map(mapConversation);
  }

  async createConversation(userId: string, title: string): Promise<Conversation> {
    const now = nowIso();
    const conversation: Conversation = {
      id: newId(),
      userId,
      title,
      summary: null,
      summarizedMessageCount: 0,
      favorite: false,
      createdAt: now,
      updatedAt: now,
    };
    this.db
      .prepare("INSERT INTO conversations (id, user_id, title, summary, summarized_message_count, created_at, updated_at) VALUES (?, ?, ?, NULL, 0, ?, ?)")
      .run(conversation.id, userId, title, now, now);
    return conversation;
  }

  async getConversation(id: string, userId: string): Promise<Conversation | null> {
    const row = this.db
      .prepare("SELECT * FROM conversations WHERE id = ? AND user_id = ?")
      .get(id, userId) as Row | undefined;
    return row ? mapConversation(row) : null;
  }

  async updateConversation(id: string, userId: string, patch: ConversationPatch): Promise<Conversation | null> {
    const current = await this.getConversation(id, userId);
    if (!current) return null;
    const next: Conversation = {
      ...current,
      title: patch.title ?? current.title,
      favorite: patch.favorite ?? current.favorite,
      summary: patch.summary !== undefined ? patch.summary : current.summary,
      summarizedMessageCount: patch.summarizedMessageCount ?? current.summarizedMessageCount,
      updatedAt: nowIso(),
    };
    this.db
      .prepare("UPDATE conversations SET title = ?, favorite = ?, summary = ?, summarized_message_count = ?, updated_at = ? WHERE id = ? AND user_id = ?")
      .run(next.title, next.favorite ? 1 : 0, next.summary, next.summarizedMessageCount, next.updatedAt, id, userId);
    return next;
  }

  async deleteConversation(id: string, userId: string): Promise<boolean> {
    const result = this.db.prepare("DELETE FROM conversations WHERE id = ? AND user_id = ?").run(id, userId);
    return Number(result.changes) > 0;
  }

  async listMessages(conversationId: string, userId: string): Promise<Message[]> {
    const rows = this.db
      .prepare(
        "SELECT m.* FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE m.conversation_id = ? AND c.user_id = ? ORDER BY m.created_at ASC",
      )
      .all(conversationId, userId) as Row[];
    return rows.map(mapMessage);
  }

  async addExchange(input: {
    conversationId: string;
    userId: string;
    userContent: string;
    assistantContent: string;
    sources: SourceRef[];
  }): Promise<{ userMessage: Message; assistantMessage: Message }> {
    return this.transaction(() => {
      const insert = this.db.prepare(
        "INSERT INTO messages (id, conversation_id, user_id, role, content, sources, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      );
      const base = nowIso();
      const userMessage: Message = {
        id: newId(),
        conversationId: input.conversationId,
        role: "user",
        content: input.userContent,
        sources: [],
        createdAt: base,
      };
      const assistantMessage: Message = {
        id: newId(),
        conversationId: input.conversationId,
        role: "assistant",
        content: input.assistantContent,
        sources: input.sources,
        createdAt: new Date(Date.now() + 1000).toISOString(),
      };
      insert.run(userMessage.id, input.conversationId, input.userId, "user", userMessage.content, "[]", userMessage.createdAt);
      insert.run(
        assistantMessage.id,
        input.conversationId,
        input.userId,
        "assistant",
        assistantMessage.content,
        JSON.stringify(assistantMessage.sources),
        assistantMessage.createdAt,
      );
      this.db
        .prepare("UPDATE conversations SET updated_at = ? WHERE id = ? AND user_id = ?")
        .run(assistantMessage.createdAt, input.conversationId, input.userId);
      return { userMessage, assistantMessage };
    });
  }

  async createDocument(input: CreateDocumentInput): Promise<DocumentRecord> {
    return this.transaction(() => {
      const document: DocumentRecord = {
        id: newId(),
        userId: input.userId,
        name: input.name,
        mimeType: input.mimeType,
        size: input.size,
        status: "ready",
        textContent: input.textContent,
        storagePath: input.storagePath,
        createdAt: nowIso(),
      };
      this.db
        .prepare(
          "INSERT INTO documents (id, user_id, name, mime_type, size, status, text_content, storage_path, created_at) VALUES (?, ?, ?, ?, ?, 'ready', ?, ?, ?)",
        )
        .run(document.id, input.userId, document.name, document.mimeType, document.size, document.textContent, document.storagePath, document.createdAt);
      const insertChunk = this.db.prepare(
        "INSERT INTO document_chunks (id, document_id, user_id, chunk_index, content) VALUES (?, ?, ?, ?, ?)",
      );
      const insertIndex = this.db.prepare(
        "INSERT INTO search_index (kind, ref_id, user_id, title, content) VALUES ('document', ?, ?, ?, ?)",
      );
      input.chunks.forEach((chunk, index) => {
        insertChunk.run(newId(), document.id, input.userId, index, chunk);
        insertIndex.run(document.id, input.userId, document.name, chunk);
      });
      return document;
    });
  }

  async listDocuments(userId: string): Promise<DocumentRecord[]> {
    const rows = this.db
      .prepare("SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC")
      .all(userId) as Row[];
    return rows.map(mapDocument);
  }

  async getDocument(id: string, userId: string): Promise<DocumentRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM documents WHERE id = ? AND user_id = ?")
      .get(id, userId) as Row | undefined;
    return row ? mapDocument(row) : null;
  }

  async deleteDocument(id: string, userId: string): Promise<boolean> {
    return this.transaction(() => {
      const result = this.db.prepare("DELETE FROM documents WHERE id = ? AND user_id = ?").run(id, userId);
      if (Number(result.changes) === 0) return false;
      this.db.prepare("DELETE FROM search_index WHERE kind = 'document' AND ref_id = ? AND user_id = ?").run(id, userId);
      return true;
    });
  }

  async listKnowledge(userId: string): Promise<KnowledgeItem[]> {
    const rows = this.db
      .prepare("SELECT * FROM knowledge_items WHERE user_id = ? ORDER BY updated_at DESC")
      .all(userId) as Row[];
    return rows.map(mapKnowledge);
  }

  async createKnowledge(userId: string, input: KnowledgeInput): Promise<KnowledgeItem> {
    return this.transaction(() => {
      const now = nowIso();
      const item: KnowledgeItem = {
        id: newId(),
        userId,
        title: input.title,
        content: input.content,
        tags: input.tags,
        category: input.category,
        createdAt: now,
        updatedAt: now,
      };
      this.db
        .prepare("INSERT INTO knowledge_items (id, user_id, title, content, tags, category, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .run(item.id, userId, item.title, item.content, JSON.stringify(item.tags), item.category, now, now);
      this.db
        .prepare("INSERT INTO search_index (kind, ref_id, user_id, title, content) VALUES ('knowledge', ?, ?, ?, ?)")
        .run(item.id, userId, item.title, `${item.title}\n${item.category} ${item.tags.join(" ")}\n${item.content}`);
      return item;
    });
  }

  async updateKnowledge(id: string, userId: string, input: KnowledgeInput): Promise<KnowledgeItem | null> {
    return this.transaction(() => {
      const row = this.db
        .prepare("SELECT * FROM knowledge_items WHERE id = ? AND user_id = ?")
        .get(id, userId) as Row | undefined;
      if (!row) return null;
      const updated: KnowledgeItem = {
        ...mapKnowledge(row),
        title: input.title,
        content: input.content,
        tags: input.tags,
        category: input.category,
        updatedAt: nowIso(),
      };
      this.db
        .prepare("UPDATE knowledge_items SET title = ?, content = ?, tags = ?, category = ?, updated_at = ? WHERE id = ? AND user_id = ?")
        .run(updated.title, updated.content, JSON.stringify(updated.tags), updated.category, updated.updatedAt, id, userId);
      this.db.prepare("DELETE FROM search_index WHERE kind = 'knowledge' AND ref_id = ? AND user_id = ?").run(id, userId);
      this.db
        .prepare("INSERT INTO search_index (kind, ref_id, user_id, title, content) VALUES ('knowledge', ?, ?, ?, ?)")
        .run(id, userId, updated.title, `${updated.title}\n${updated.category} ${updated.tags.join(" ")}\n${updated.content}`);
      return updated;
    });
  }

  async deleteKnowledge(id: string, userId: string): Promise<boolean> {
    return this.transaction(() => {
      const result = this.db.prepare("DELETE FROM knowledge_items WHERE id = ? AND user_id = ?").run(id, userId);
      if (Number(result.changes) === 0) return false;
      this.db.prepare("DELETE FROM search_index WHERE kind = 'knowledge' AND ref_id = ? AND user_id = ?").run(id, userId);
      return true;
    });
  }

  async search(userId: string, query: string, limit: number): Promise<SearchResult[]> {
    const ftsQuery = toFtsQuery(query);
    if (!ftsQuery) return [];
    let rows: Row[];
    try {
      rows = this.db
        .prepare(
          `SELECT kind, ref_id, title, content, snippet(search_index, 4, '[', ']', '…', 18) AS snippet, bm25(search_index) AS rank
           FROM search_index WHERE search_index MATCH ? AND user_id = ? ORDER BY rank LIMIT ?`,
        )
        .all(ftsQuery, userId, limit * 3) as Row[];
    } catch {
      return [];
    }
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
    const row = this.db.prepare("SELECT * FROM agent_settings WHERE user_id = ?").get(userId) as Row | undefined;
    if (!row) return { ...DEFAULT_AGENT_SETTINGS, updatedAt: "" };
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
    const updatedAt = nowIso();
    this.db
      .prepare(
        `INSERT INTO agent_settings (user_id, agent_name, persona, model, temperature, max_tokens, extra_instructions, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           agent_name = excluded.agent_name,
           persona = excluded.persona,
           model = excluded.model,
           temperature = excluded.temperature,
           max_tokens = excluded.max_tokens,
           extra_instructions = excluded.extra_instructions,
           updated_at = excluded.updated_at`,
      )
      .run(userId, input.agentName, input.persona, input.model, input.temperature, input.maxTokens, input.extraInstructions, updatedAt);
    return { ...input, updatedAt };
  }

  async recordUsage(input: UsageLogInput): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO usage_logs (id, user_id, kind, provider, model, input_chars, output_chars, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(newId(), input.userId, input.kind, input.provider, input.model, input.inputChars, input.outputChars, input.durationMs, nowIso());
  }

  async getStats(userId: string): Promise<UsageStats> {
    const countOf = (table: "conversations" | "messages" | "documents" | "knowledge_items"): number => {
      const row = this.db.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE user_id = ?`).get(userId) as Row;
      return Number(row.c ?? 0);
    };
    const tokensRow = this.db
      .prepare("SELECT COALESCE(SUM(input_chars + output_chars), 0) AS chars FROM usage_logs WHERE user_id = ?")
      .get(userId) as Row;

    const sinceDate = new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10);
    const messageRows = this.db
      .prepare("SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS c FROM messages WHERE user_id = ? AND substr(created_at, 1, 10) >= ? GROUP BY 1")
      .all(userId, sinceDate) as Row[];
    const tokenRows = this.db
      .prepare("SELECT substr(created_at, 1, 10) AS date, SUM(input_chars + output_chars) AS chars FROM usage_logs WHERE user_id = ? AND substr(created_at, 1, 10) >= ? GROUP BY 1")
      .all(userId, sinceDate) as Row[];

    const messageMap = new Map(messageRows.map((r) => [String(r.date), Number(r.c)]));
    const tokenMap = new Map(tokenRows.map((r) => [String(r.date), Number(r.chars)]));
    const daily: UsageStats["daily"] = [];
    for (let i = 13; i >= 0; i -= 1) {
      const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      daily.push({
        date,
        messages: messageMap.get(date) ?? 0,
        tokens: Math.ceil((tokenMap.get(date) ?? 0) / 4),
      });
    }

    const recentRows = this.db
      .prepare(
        `SELECT 'conversation' AS type, id, title, updated_at AS created_at FROM conversations WHERE user_id = ?
         UNION ALL
         SELECT 'document' AS type, id, name AS title, created_at FROM documents WHERE user_id = ?
         UNION ALL
         SELECT 'knowledge' AS type, id, title, updated_at AS created_at FROM knowledge_items WHERE user_id = ?
         ORDER BY created_at DESC LIMIT 8`,
      )
      .all(userId, userId, userId) as Row[];

    return {
      totals: {
        conversations: countOf("conversations"),
        messages: countOf("messages"),
        documents: countOf("documents"),
        knowledge: countOf("knowledge_items"),
        tokens: Math.ceil(Number(tokensRow.chars ?? 0) / 4),
      },
      daily,
      recent: recentRows.map((r) => ({
        type: r.type as UsageStats["recent"][number]["type"],
        id: String(r.id),
        title: String(r.title),
        createdAt: String(r.created_at),
      })),
    };
  }
}
