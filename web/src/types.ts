export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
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

export interface Source {
  kind: "document" | "knowledge";
  refId: string;
  title: string;
  snippet: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  sources: Source[];
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  size: number;
  status: "ready" | "processing" | "error";
  storagePath: string | null;
  createdAt: string;
  textLength: number;
  textContent?: string;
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
  rank: number;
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
  recent: Array<{
    type: "conversation" | "document" | "knowledge";
    id: string;
    title: string;
    createdAt: string;
  }>;
}

export interface HealthStatus {
  status: string;
  version: string;
  dataBackend: "sqlite" | "supabase";
  ai: { configured: boolean; provider: string; model: string };
  time: string;
}
