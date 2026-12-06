import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { useAuth } from "./AuthContext";
import type { Conversation } from "../types";

interface ConversationsContextValue {
  conversations: Conversation[];
  loading: boolean;
  refresh: () => Promise<void>;
  upsert: (conversation: Conversation) => void;
  remove: (id: string) => Promise<void>;
  toggleFavorite: (conversation: Conversation) => Promise<void>;
}

const ConversationsContext = createContext<ConversationsContextValue | null>(null);

export function ConversationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) return;
    const data = await api<{ conversations: Conversation[] }>("/conversations");
    setConversations(data.conversations);
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    refresh()
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refresh]);

  const upsert = useCallback((conversation: Conversation) => {
    setConversations((current) =>
      [conversation, ...current.filter((item) => item.id !== conversation.id)].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    );
  }, []);

  const remove = useCallback(async (id: string) => {
    await api(`/conversations/${id}`, { method: "DELETE" });
    setConversations((current) => current.filter((item) => item.id !== id));
  }, []);

  const toggleFavorite = useCallback(async (conversation: Conversation) => {
    const data = await api<{ conversation: Conversation }>(`/conversations/${conversation.id}`, {
      method: "PATCH",
      body: { favorite: !conversation.favorite },
    });
    setConversations((current) => current.map((item) => (item.id === data.conversation.id ? data.conversation : item)));
  }, []);

  const value = useMemo(
    () => ({ conversations, loading, refresh, upsert, remove, toggleFavorite }),
    [conversations, loading, refresh, upsert, remove, toggleFavorite],
  );

  return <ConversationsContext.Provider value={value}>{children}</ConversationsContext.Provider>;
}

export function useConversations(): ConversationsContextValue {
  const context = useContext(ConversationsContext);
  if (!context) throw new Error("useConversations debe usarse dentro de ConversationsProvider");
  return context;
}
