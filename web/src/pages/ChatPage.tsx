import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Brain,
  Loader2,
  Pencil,
  Send,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Markdown } from "../components/Markdown";
import { MessageBubble } from "../components/MessageBubble";
import { Spinner } from "../components/Spinner";
import { useAuth } from "../context/AuthContext";
import { useConversations } from "../context/ConversationsContext";
import { useToast } from "../context/ToastContext";
import { api, apiStream, errorMessage } from "../lib/api";
import { cn } from "../lib/format";
import type { Conversation, Message } from "../types";

const suggestions = [
  "Resume los documentos que tengo guardados y extrae las conclusiones.",
  "¿Qué información tengo en mi memoria sobre este proyecto?",
  "Explícame un concepto complejo paso a paso, con un ejemplo.",
  "Ayúdame a planificar una investigación y las fuentes que necesito.",
];

interface StreamDone {
  userMessage: Message;
  assistantMessage: Message;
  conversation: Conversation;
  durationMs: number;
}

export function ChatPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { conversations, upsert, remove, toggleFavorite } = useConversations();
  const { push } = useToast();

  const conversation = conversations.find((item) => item.id === id) ?? null;
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState(searchParams.get("draft") ?? "");
  const [sending, setSending] = useState(false);
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [compacting, setCompacting] = useState(false);
  const [streamingReply, setStreamingReply] = useState("");
  const [lastDuration, setLastDuration] = useState<number | null>(null);

  const loadSeq = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!id) {
      setMessages([]);
      setError(null);
      setLastDuration(null);
      return;
    }
    const seq = ++loadSeq.current;
    let active = true;
    setLoading(true);
    setLastDuration(null);
    api<{ conversation: Conversation; messages: Message[] }>(`/conversations/${id}`)
      .then((data) => {
        if (!active || loadSeq.current !== seq) return;
        setMessages(data.messages);
        upsert(data.conversation);
      })
      .catch((err) => {
        if (active && loadSeq.current === seq) setError(errorMessage(err));
      })
      .finally(() => {
        if (active && loadSeq.current === seq) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, upsert]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, pendingUser, sending]);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 200)}px`;
  }, [input]);

  useEffect(() => {
    if (!id) textareaRef.current?.focus();
  }, [id]);

  const send = async () => {
    const content = input.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    setPendingUser(content);
    setInput("");
    setStreamingReply("");
    setLastDuration(null);
    loadSeq.current += 1;
    try {
      let conversationId = id;
      let created = false;
      if (!conversationId) {
        const data = await api<{ conversation: Conversation }>("/conversations", { method: "POST", body: {} });
        upsert(data.conversation);
        conversationId = data.conversation.id;
        created = true;
      }
      const done = await apiStream<StreamDone>(
        `/conversations/${conversationId}/messages/stream`,
        { content },
        (delta) => setStreamingReply((current) => current + delta),
      );
      upsert(done.conversation);
      setLastDuration(done.durationMs);
      if (created) {
        navigate(`/chat/${conversationId}`, { replace: true });
      } else {
        setMessages((current) => [...current, done.userMessage, done.assistantMessage]);
      }
    } catch (err) {
      setInput(content);
      setError(errorMessage(err));
    } finally {
      setPendingUser(null);
      setStreamingReply("");
      setSending(false);
    }
  };

  const saveToMemory = async (message: Message) => {
    try {
      const firstLine = message.content.split("\n").find((line) => line.trim()) ?? "Respuesta de AURA";
      const title = firstLine.replace(/^#+\s*/, "").slice(0, 100);
      await api("/knowledge", {
        method: "POST",
        body: { title, content: message.content, tags: ["chat"], category: "conversación" },
      });
      push("Respuesta guardada en tu memoria.", "success");
    } catch (err) {
      push(errorMessage(err), "error");
    }
  };

  const saveTitle = async () => {
    if (!conversation) return;
    const title = titleDraft.trim();
    setEditingTitle(false);
    if (!title || title === conversation.title) return;
    try {
      const data = await api<{ conversation: Conversation }>(`/conversations/${conversation.id}`, {
        method: "PATCH",
        body: { title },
      });
      upsert(data.conversation);
    } catch (err) {
      push(errorMessage(err), "error");
    }
  };

  const compact = async () => {
    if (!conversation || compacting) return;
    setCompacting(true);
    try {
      const data = await api<{ conversation: Conversation }>(`/conversations/${conversation.id}/compact`, {
        method: "POST",
      });
      upsert(data.conversation);
      push("Memoria de la conversación compactada.", "success");
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setCompacting(false);
    }
  };

  const deleteConversation = async () => {
    if (!conversation) return;
    await remove(conversation.id);
    navigate("/chat");
    push("Conversación eliminada.", "success");
  };

  const showWelcome = !id && messages.length === 0 && !pendingUser;
  const showEmptyConversation = id && messages.length === 0 && !loading && !pendingUser;

  return (
    <div className="flex h-[calc(100dvh-8rem)] flex-col lg:h-[calc(100dvh-4rem)]">
      <div className="flex items-center justify-between gap-3 border-b border-line/70 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-neon/25 bg-neon/10">
            <Sparkles className="h-4 w-4 text-neon" />
          </div>
          {conversation && editingTitle ? (
            <input
              autoFocus
              value={titleDraft}
              onChange={(event) => setTitleDraft(event.target.value)}
              onBlur={() => void saveTitle()}
              onKeyDown={(event) => {
                if (event.key === "Enter") void saveTitle();
                if (event.key === "Escape") setEditingTitle(false);
              }}
              className="input max-w-md py-1.5 text-sm"
            />
          ) : (
            <button
              type="button"
              className="group flex min-w-0 items-center gap-2 text-left"
              onClick={() => {
                if (!conversation) return;
                setTitleDraft(conversation.title);
                setEditingTitle(true);
              }}
              title={conversation ? "Renombrar conversación" : undefined}
            >
              <span className="truncate text-sm font-semibold text-ink">
                {conversation?.title ?? "Nuevo chat"}
              </span>
              {conversation && <Pencil className="h-3 w-3 shrink-0 text-faint opacity-0 transition group-hover:opacity-100" />}
            </button>
          )}
          {conversation?.summary && (
            <span className="chip hidden text-[10px] sm:inline-flex" title={conversation.summary}>
              <Brain className="h-3 w-3" /> Memoria
            </span>
          )}
        </div>

        {conversation && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={cn("icon-btn", conversation.favorite && "text-neon")}
              onClick={() => void toggleFavorite(conversation)}
              title={conversation.favorite ? "Quitar de favoritos" : "Marcar como favorita"}
            >
              <Star className={cn("h-4 w-4", conversation.favorite && "fill-neon")} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => void compact()}
              disabled={compacting || messages.length === 0}
              title="Compactar memoria de la conversación"
            >
              {compacting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
            </button>
            <button type="button" className="icon-btn hover:text-danger" onClick={() => setConfirmDelete(true)} title="Eliminar conversación">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-5 scrollbar-thin">
        {loading && messages.length === 0 && (
          <div className="flex items-center justify-center py-16">
            <Spinner />
          </div>
        )}

        {showWelcome && (
          <div className="flex h-full flex-col items-center justify-center px-2 text-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative grid h-16 w-16 place-items-center rounded-2xl border border-neon/25 bg-neon/10"
            >
              <div className="absolute inset-0 rounded-2xl bg-neon/20 blur-xl" />
              <Sparkles className="relative h-7 w-7 text-neon" />
            </motion.div>
            <h2 className="mt-5 text-xl font-semibold text-ink">Hola, {user?.displayName.split(" ")[0]}</h2>
            <p className="mt-1.5 max-w-md text-sm text-muted">
              Soy AURA. Puedo razonar con tus documentos y tu memoria guardada. ¿Por dónde empezamos?
            </p>
            <div className="mt-6 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setInput(suggestion);
                    textareaRef.current?.focus();
                  }}
                  className="rounded-xl border border-line bg-panel/40 px-3.5 py-3 text-left text-xs leading-relaxed text-muted transition hover:border-neon/25 hover:text-ink"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {showEmptyConversation && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Sparkles className="h-6 w-6 text-neon/60" />
            <p className="mt-3 text-sm text-muted">Escribe tu primera pregunta para comenzar.</p>
          </div>
        )}

        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
          {messages.map((message, index) => (
            <MessageBubble
              key={message.id}
              message={message}
              userName={user?.displayName ?? "Tú"}
              meta={
                lastDuration !== null && index === messages.length - 1 && message.role === "assistant"
                  ? `Respondido en ${(lastDuration / 1000).toFixed(1)} s`
                  : undefined
              }
              onSave={(item) => void saveToMemory(item)}
            />
          ))}

          {pendingUser && (
            <>
              <MessageBubble
                message={{
                  id: "pending-user",
                  conversationId: id ?? "",
                  role: "user",
                  content: pendingUser,
                  sources: [],
                  createdAt: new Date().toISOString(),
                }}
                userName={user?.displayName ?? "Tú"}
              />
              {streamingReply ? (
                <div className="flex gap-3">
                  <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-neon/25 bg-neon/10">
                    <Sparkles className="h-4 w-4 text-neon" />
                  </div>
                  <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-line/70 bg-panel/40 px-4 py-3">
                    <Markdown>{streamingReply}</Markdown>
                    <span className="mt-1 inline-block h-3.5 w-1.5 animate-pulse rounded-sm bg-neon/80" />
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-neon/25 bg-neon/10">
                    <Sparkles className="h-4 w-4 text-neon" />
                  </div>
                  <div className="flex items-center gap-1.5 rounded-full border border-line bg-panel/60 px-3 py-2">
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        className="h-1.5 w-1.5 rounded-full bg-neon/70"
                        animate={{ opacity: [0.25, 1, 0.25] }}
                        transition={{ duration: 1.2, repeat: Infinity, delay: dot * 0.18 }}
                      />
                    ))}
                    <span className="ml-1 text-[11px] text-muted">AURA está pensando…</span>
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={endRef} />
        </div>
      </div>

      <div className="border-t border-line/70 pt-3">
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-2 flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
            >
              <span className="flex-1">{error}</span>
              <button type="button" onClick={() => setError(null)} aria-label="Descartar error">
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="rounded-2xl border border-line bg-panel/50 p-2 transition focus-within:border-neon/30">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder="Pregunta, analiza o crea con AURA…"
            className="max-h-[200px] min-h-[44px] w-full resize-none bg-transparent px-2.5 py-2 text-sm text-ink outline-none placeholder:text-faint"
            disabled={sending}
          />
          <div className="flex items-center justify-between px-1.5 pb-1">
            <span className="text-[10px] text-faint">
              Enter envía · Shift+Enter salto de línea
            </span>
            <button
              type="button"
              className="btn-primary h-9 px-3.5"
              onClick={() => void send()}
              disabled={sending || !input.trim()}
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminar conversación"
        message="Se eliminarán esta conversación y todos sus mensajes. Esta acción no se puede deshacer."
        onClose={() => setConfirmDelete(false)}
        onConfirm={deleteConversation}
      />
    </div>
  );
}
