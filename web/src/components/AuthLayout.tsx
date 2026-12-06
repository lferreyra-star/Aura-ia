import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Brain, FileSearch, ShieldCheck } from "lucide-react";
import { Logo } from "./Logo";

const highlights = [
  { icon: Brain, title: "Memoria persistente", text: "Conversaciones, notas y documentos conectados." },
  { icon: FileSearch, title: "Análisis de documentos", text: "PDF, DOCX, TXT, MD, CSV y JSON con búsqueda." },
  { icon: ShieldCheck, title: "Privado por diseño", text: "Tu conocimiento aislado por usuario y protegido." },
];

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="aura-bg flex min-h-screen items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-line/80 bg-abyss/60 shadow-panel backdrop-blur-xl lg:grid-cols-[1.05fr_1fr]"
      >
        <div className="relative hidden flex-col justify-between overflow-hidden border-r border-line/70 p-10 lg:flex">
          <div className="pointer-events-none absolute -right-24 top-1/3 h-72 w-72 rounded-full bg-neon/10 blur-3xl" />
          <Logo />

          <div className="relative">
            <h2 className="max-w-sm text-3xl font-semibold leading-tight text-ink">
              Tu conocimiento, <span className="text-neon glow-text">amplificado</span> por inteligencia.
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
              AURA AI unifica un asistente conversacional, tus documentos y una memoria persistente en una sola
              plataforma.
            </p>
            <ul className="mt-8 space-y-4">
              {highlights.map((item) => (
                <li key={item.title} className="flex gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-neon/20 bg-neon/5">
                    <item.icon className="h-4 w-4 text-neon" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-ink">{item.title}</p>
                    <p className="text-xs text-muted">{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="relative text-[10px] uppercase tracking-[0.3em] text-faint">Sistema de conocimiento inteligente</p>
        </div>

        <div className="p-6 sm:p-10">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          <p className="mt-2 text-sm text-muted">{subtitle}</p>
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-sm text-muted">{footer}</div>}
        </div>
      </motion.div>
    </div>
  );
}
