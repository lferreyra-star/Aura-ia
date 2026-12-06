export type MessageRole = "user" | "assistant" | "system";

export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface UserWithPassword extends User {
  passwordHash: string | null;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  summary: string | null;
  summarizedMessageCount: number;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SourceRef {
  kind: "document" | "knowledge";
  refId: string;
  title: string;
  snippet: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  sources: SourceRef[];
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  size: number;
  status: "ready" | "processing" | "error";
  textContent: string;
  storagePath: string | null;
  createdAt: string;
}

export interface KnowledgeItem {
  id: string;
  userId: string;
  title: string;
  content: string;
  tags: string[];
  category: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentSettings {
  agentName: string;
  persona: string;
  model: string;
  temperature: number;
  maxTokens: number;
  extraInstructions: string;
  updatedAt: string;
}

export interface SearchResult {
  kind: "document" | "knowledge";
  refId: string;
  title: string;
  snippet: string;
  content: string;
  rank: number;
}

export interface UsageLogInput {
  userId: string;
  kind: "chat" | "summary" | "document_analysis" | "document_ask";
  provider: string;
  model: string;
  inputChars: number;
  outputChars: number;
  durationMs: number;
}

export interface RecentActivity {
  type: "conversation" | "document" | "knowledge";
  id: string;
  title: string;
  createdAt: string;
}

export interface UsageStats {
  totals: {
    conversations: number;
    messages: number;
    documents: number;
    knowledge: number;
    tokens: number;
  };
  daily: Array<{ date: string; messages: number; tokens: number }>;
  recent: RecentActivity[];
}

export const DEFAULT_AGENT_SETTINGS: Omit<AgentSettings, "updatedAt"> = {
  agentName: "AURA",
  persona: "",
  model: "",
  temperature: 0.4,
  maxTokens: 2048,
  extraInstructions: "",
};
