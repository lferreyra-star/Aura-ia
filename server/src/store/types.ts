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

export interface CreateUserInput {
  email: string;
  passwordHash: string | null;
  displayName: string;
}

export interface CreateDocumentInput {
  userId: string;
  name: string;
  mimeType: string;
  size: number;
  textContent: string;
  storagePath: string | null;
  chunks: string[];
}

export interface ConversationPatch {
  title?: string;
  favorite?: boolean;
  summary?: string | null;
  summarizedMessageCount?: number;
}

export interface KnowledgeInput {
  title: string;
  content: string;
  tags: string[];
  category: string;
}

export interface SettingsInput {
  agentName: string;
  persona: string;
  model: string;
  temperature: number;
  maxTokens: number;
  extraInstructions: string;
}

export interface Store {
  init(): Promise<void>;
  close(): Promise<void>;

  createUser(input: CreateUserInput): Promise<User>;
  findUserByEmail(email: string): Promise<UserWithPassword | null>;
  findUserById(id: string): Promise<User | null>;
  upsertUserFromAuth(input: { id: string; email: string; displayName: string }): Promise<User>;
  updateUserProfile(id: string, displayName: string): Promise<User | null>;

  createPasswordReset(userId: string, tokenHash: string, expiresAt: string): Promise<void>;
  consumePasswordReset(tokenHash: string): Promise<string | null>;
  updateUserPassword(userId: string, passwordHash: string): Promise<void>;

  listConversations(userId: string): Promise<Conversation[]>;
  createConversation(userId: string, title: string): Promise<Conversation>;
  getConversation(id: string, userId: string): Promise<Conversation | null>;
  updateConversation(id: string, userId: string, patch: ConversationPatch): Promise<Conversation | null>;
  deleteConversation(id: string, userId: string): Promise<boolean>;

  listMessages(conversationId: string, userId: string): Promise<Message[]>;
  addExchange(input: {
    conversationId: string;
    userId: string;
    userContent: string;
    assistantContent: string;
    sources: SourceRef[];
  }): Promise<{ userMessage: Message; assistantMessage: Message }>;

  createDocument(input: CreateDocumentInput): Promise<DocumentRecord>;
  listDocuments(userId: string): Promise<DocumentRecord[]>;
  getDocument(id: string, userId: string): Promise<DocumentRecord | null>;
  deleteDocument(id: string, userId: string): Promise<boolean>;

  listKnowledge(userId: string): Promise<KnowledgeItem[]>;
  createKnowledge(userId: string, input: KnowledgeInput): Promise<KnowledgeItem>;
  updateKnowledge(id: string, userId: string, input: KnowledgeInput): Promise<KnowledgeItem | null>;
  deleteKnowledge(id: string, userId: string): Promise<boolean>;

  search(userId: string, query: string, limit: number): Promise<SearchResult[]>;

  getSettings(userId: string): Promise<AgentSettings>;
  saveSettings(userId: string, input: SettingsInput): Promise<AgentSettings>;

  recordUsage(input: UsageLogInput): Promise<void>;
  getStats(userId: string): Promise<UsageStats>;
}
