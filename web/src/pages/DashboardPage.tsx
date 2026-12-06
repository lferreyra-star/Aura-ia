import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Brain,
  FileText,
  MessageSquare,
  MessagesSquare,
  Search,
  Send,
  Sparkles,
  Zap,
} from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { useAuth } from "../context/AuthContext";
import { useConversations } from "../context/ConversationsContext";
import { api, errorMessage } from "../lib/api";
import { formatDateTime, greeting, relativeTime } from "../lib/format";
import type { Conversation, HealthStatus, UsageStats } from "../types";

const activityIcons = {
  conversation: MessageSquare,
  document: FileText,
  knowledge: Brain,
};

const tools = [
  { to: "/chat", title: "Asistente", text: "Pregunta, analiza y crea.", icon: MessageSquare },
  { to: "/documents", title: "Documentos", text: "Sube y analiza archivos.", icon: FileText },
  { to: "/knowledge", title: "Memoria", text: "Organiza lo que aprendes.", icon: Brain },
  { to: "/search", title: "Búsqueda", text: "Encuentra en todo tu conocimiento.", icon: Search },
];

export function DashboardPage() {
  const { user } = useAuth();
  const { conversations } = useConversations();
  const navigate = useNavigate();
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [quick, setQuick] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api<{ stats: UsageStats }>("/stats"), api<HealthStatus>("/health")])
      .then(([statsData, healthData]) => {
        if (!active) return;
        setStats(statsData.stats);
        setHealth(healthData);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      });
    return () => {
      active = false;
    };
  }, []);

  const startQuick = async (event: FormEvent) => {
    event.preventDefault();
    if (!quick.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const text = quick.trim();
      const created = await api<{ conversation: Conversation }>("/conversations", {
        method: "POST",
        body: { title: text.slice(0, 60) },
      });
      navigate(`/chat/${created.conversation.id}?draft=${encodeURIComponent(text)}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const totals = stats?.totals;
  const cards = [
    { label: "Conversaciones", value: totals?.conversations ?? 0, icon: MessageSquare },
    { label: "Mensajes", value: totals?.messages ?? 0, icon: MessagesSquare },
    { label: "Documentos", value: totals?.documents ?? 0, icon: FileText },
    { label: "Conocimientos", value: totals?.knowledge ?? 0, icon: Brain },
    { label: "Tokens usados", value: totals?.tokens ?? 0, icon: Zap },
  ];
  const maxDaily = Math.max(1, ...(stats?.daily.map((day) => day.messages) ?? [1]));

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Dashboard"
        title={`${greeting()}, ${user?.displayName.split(" ")[0] ?? "bienvenido"}`}
        description="Este es el estado de tu espacio de conocimiento. Pregunta, sube documentos y guarda lo importante."
        actions={
          <Link to="/chat" className="btn-primary">
            <Sparkles className="h-4 w-4" />
            Abrir asistente
          </Link>
        }
      />

      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="glass relative overflow-hidden rounded-2xl p-5 sm:p-7"
      >
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-neon/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${health?.ai.configured ? "bg-neon shadow-[0_0_10px_rgba(61,255,160,0.9)]" : "bg-warning"}`}
              />
              <span className="text-xs font-medium text-muted">
                {health
                  ? health.ai.configured
                    ? `Agente en línea · ${health.ai.provider}/${health.ai.model}`
                    : "Agente sin proveedor de IA configurado"
                  : "Comprobando estado del agente…"}
              </span>
              {health && <span className="chip ml-1 text-[10px] uppercase tracking-wider">{health.dataBackend}</span>}
            </div>
            <h2 className="mt-3 text-lg font-semibold text-ink">¿Qué quieres descubrir hoy?</h2>
            <p className="mt-1 text-sm text-muted">
              Lanza una pregunta rápida o explora tu memoria y documentos.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-faint">
            <Bot className="h-4 w-4 text-neon" />
            Contexto + memoria en cada respuesta
          </div>
        </div>

        <form onSubmit={startQuick} className="relative mt-5 flex gap-2">
          <input
            value={quick}
            onChange={(event) => setQuick(event.target.value)}
            placeholder="Escribe una pregunta y abre el asistente con ella…"
            className="input flex-1"
          />
          <button type="submit" className="btn-primary px-4" disabled={busy || !quick.trim()} aria-label="Abrir asistente">
            <Send className="h-4 w-4" />
          </button>
        </form>
      </motion.div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {cards.map((card, index) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
            className="card p-4"
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">{card.label}</p>
              <card.icon className="h-4 w-4 text-neon/70" />
            </div>
            <p className="mt-2 text-2xl font-semibold text-ink">
              {stats ? card.value.toLocaleString("es-ES") : <span className="skeleton inline-block h-7 w-12" />}
            </p>
          </motion.div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">Actividad de los últimos 14 días</h3>
              <span className="text-[10px] uppercase tracking-widest text-faint">mensajes / día</span>
            </div>
            <div className="mt-5 flex h-32 items-end gap-1.5">
              {(stats?.daily ?? Array.from({ length: 14 }, () => ({ date: "", messages: 0, tokens: 0 }))).map(
                (day, index) => (
                  <div key={`${day.date}-${index}`} className="group flex h-full flex-1 flex-col justify-end">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.max(4, (day.messages / maxDaily) * 100)}%` }}
                      transition={{ delay: index * 0.02, duration: 0.4 }}
                      title={`${day.date}: ${day.messages} mensajes`}
                      className={`w-full rounded-t-sm ${day.messages > 0 ? "bg-neon/60 group-hover:bg-neon" : "bg-line"} transition-colors`}
                    />
                  </div>
                ),
              )}
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-faint">
              <span>{stats?.daily[0]?.date.slice(5) ?? ""}</span>
              <span>hoy</span>
            </div>
          </section>

          <section className="card p-5">
            <h3 className="text-sm font-semibold text-ink">Actividad reciente</h3>
            <div className="mt-3 space-y-1">
              {stats?.recent.length === 0 && <p className="py-4 text-sm text-faint">Todavía no hay actividad.</p>}
              {stats?.recent.map((item) => {
                const Icon = activityIcons[item.type];
                const to = item.type === "conversation" ? `/chat/${item.id}` : item.type === "document" ? "/documents" : "/knowledge";
                return (
                  <Link
                    key={`${item.type}-${item.id}`}
                    to={to}
                    className="flex items-center gap-3 rounded-lg px-2 py-2.5 transition hover:bg-panel-2/60"
                  >
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-panel-2/60">
                      <Icon className="h-3.5 w-3.5 text-neon/80" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-ink">{item.title}</p>
                      <p className="text-[11px] capitalize text-faint">
                        {item.type === "conversation" ? "Conversación" : item.type === "document" ? "Documento" : "Conocimiento"} ·{" "}
                        {relativeTime(item.createdAt)}
                      </p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-faint" />
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">Conversaciones recientes</h3>
              <Link to="/chat" className="text-[11px] text-neon hover:underline">
                Ver todas
              </Link>
            </div>
            <div className="mt-3 space-y-1">
              {conversations.slice(0, 4).map((conversation) => (
                <Link
                  key={conversation.id}
                  to={`/chat/${conversation.id}`}
                  className="block rounded-lg px-2 py-2.5 transition hover:bg-panel-2/60"
                >
                  <p className="truncate text-sm text-ink">{conversation.title}</p>
                  <p className="text-[11px] text-faint">{formatDateTime(conversation.updatedAt)}</p>
                </Link>
              ))}
              {conversations.length === 0 && (
                <p className="py-4 text-sm text-faint">
                  Sin conversaciones todavía.{" "}
                  <Link to="/chat" className="text-neon hover:underline">
                    Empieza una
                  </Link>
                  .
                </p>
              )}
            </div>
          </section>

          <section className="card p-5">
            <h3 className="text-sm font-semibold text-ink">Herramientas</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {tools.map((tool) => (
                <Link
                  key={tool.to}
                  to={tool.to}
                  className="group rounded-xl border border-line bg-panel/40 p-3 transition hover:border-neon/30 hover:bg-panel-2/60"
                >
                  <tool.icon className="h-4 w-4 text-neon/80" />
                  <p className="mt-2 text-xs font-semibold text-ink">{tool.title}</p>
                  <p className="mt-0.5 text-[10px] leading-snug text-faint">{tool.text}</p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
