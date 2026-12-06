import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Brain,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Star,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ConversationsProvider, useConversations } from "../context/ConversationsContext";
import { cn, initials } from "../lib/format";
import { Logo } from "./Logo";

const navigation = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/chat", label: "Asistente", icon: MessageSquare },
  { to: "/documents", label: "Documentos", icon: FileText },
  { to: "/knowledge", label: "Memoria", icon: Brain },
  { to: "/search", label: "Búsqueda", icon: Search },
  { to: "/settings", label: "Configuración", icon: Settings },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const { conversations } = useConversations();
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return conversations;
    return conversations.filter((conversation) => conversation.title.toLowerCase().includes(term));
  }, [conversations, query]);

  if (!user) return null;

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5">
        <Link to="/" onClick={onNavigate} aria-label="Ir al dashboard">
          <Logo />
        </Link>
      </div>

      <div className="px-4">
        <button
          type="button"
          className="btn-primary w-full"
          onClick={() => {
            navigate("/chat");
            onNavigate?.();
          }}
        >
          <Plus className="h-4 w-4" />
          Nueva conversación
        </button>
      </div>

      <nav className="mt-5 space-y-1 px-3">
        {navigation.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) => cn("nav-link", isActive && "nav-link-active")}
          >
            <item.icon className="h-[18px] w-[18px]" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-6 flex min-h-0 flex-1 flex-col px-3">
        <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-faint">Conversaciones</p>
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar conversación…"
            className="input py-2 pl-8 text-xs"
          />
        </div>
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-3 scrollbar-thin">
          {filtered.length === 0 && (
            <p className="px-2 py-3 text-xs text-faint">
              {conversations.length === 0 ? "Aún no hay conversaciones." : "Sin resultados."}
            </p>
          )}
          {filtered.map((conversation) => (
            <NavLink
              key={conversation.id}
              to={`/chat/${conversation.id}`}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  "group flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-muted transition hover:bg-panel-2/70 hover:text-ink",
                  isActive && "bg-panel-2/80 text-ink",
                )
              }
            >
              {conversation.favorite ? (
                <Star className="h-3.5 w-3.5 shrink-0 fill-neon text-neon" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5 shrink-0 text-faint" />
              )}
              <span className="truncate">{conversation.title}</span>
            </NavLink>
          ))}
        </div>
      </div>

      <div className="border-t border-line/80 p-3">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-panel/50 p-2.5">
          <Link
            to="/profile"
            onClick={onNavigate}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-neon/15 text-xs font-bold text-neon transition hover:bg-neon/25"
            aria-label="Ver perfil"
          >
            {initials(user.displayName)}
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink">{user.displayName}</p>
            <p className="truncate text-[11px] text-faint">{user.email}</p>
          </div>
          <button
            type="button"
            className="icon-btn h-8 w-8"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            onClick={() => void logout()}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function Shell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const close = () => setMobileOpen(false);
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, []);

  return (
    <div className="aura-bg min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 border-r border-line/80 bg-abyss/70 backdrop-blur-xl lg:block">
        <SidebarContent />
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line/70 bg-void/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <button type="button" className="icon-btn" onClick={() => setMobileOpen(true)} aria-label="Abrir menú">
          <Menu className="h-5 w-5" />
        </button>
        <Logo compact />
        <button type="button" className="icon-btn" onClick={() => navigate("/chat")} aria-label="Nueva conversación">
          <Plus className="h-5 w-5" />
        </button>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            className="fixed inset-0 z-50 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              type="button"
              aria-label="Cerrar menú"
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="relative h-full w-[19rem] max-w-[85vw] border-r border-line bg-abyss"
            >
              <button
                type="button"
                className="icon-btn absolute right-3 top-4 z-10"
                onClick={() => setMobileOpen(false)}
                aria-label="Cerrar menú"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="lg:pl-72">
        <div className="mx-auto min-h-[calc(100vh-57px)] w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:min-h-screen lg:px-10 lg:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export function AppShell() {
  return (
    <ConversationsProvider>
      <Shell />
    </ConversationsProvider>
  );
}
