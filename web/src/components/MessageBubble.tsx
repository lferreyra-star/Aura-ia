import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Brain, Check, Copy, FileText, Sparkles, BookmarkPlus } from "lucide-react";
import { Markdown } from "./Markdown";
import { cn, initials } from "../lib/format";
import type { Message } from "../types";

export function MessageBubble({
  message,
  userName,
  meta,
  onSave,
}: {
  message: Message;
  userName: string;
  meta?: string;
  onSave?: (message: Message) => void;
}) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // El portapapeles puede no estar disponible; no rompemos la conversación.
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cn("flex gap-3", isUser && "flex-row-reverse")}
    >
      <div
        className={cn(
          "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border text-[10px] font-bold",
          isUser ? "border-line bg-panel-2 text-muted" : "border-neon/25 bg-neon/10 text-neon",
        )}
      >
        {isUser ? initials(userName) : <Sparkles className="h-4 w-4" />}
      </div>

      <div className={cn("min-w-0", isUser ? "max-w-[85%]" : "flex-1")}>
        {isUser ? (
          <div className="rounded-2xl rounded-tr-sm border border-neon/15 bg-neon/[0.07] px-4 py-2.5">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{message.content}</p>
          </div>
        ) : (
          <div className="rounded-2xl rounded-tl-sm border border-line/70 bg-panel/40 px-4 py-3">
            <Markdown>{message.content}</Markdown>
          </div>
        )}

        {message.sources.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {message.sources.map((source) => (
              <Link
                key={`${source.kind}-${source.refId}`}
                to={`/search?q=${encodeURIComponent(source.title)}`}
                className="chip max-w-full transition hover:border-neon/30 hover:text-neon"
                title={source.snippet}
              >
                {source.kind === "document" ? <FileText className="h-3 w-3 shrink-0" /> : <Brain className="h-3 w-3 shrink-0" />}
                <span className="truncate">{source.title}</span>
              </Link>
            ))}
          </div>
        )}

        {!isUser && (
          <div className="mt-1.5 flex items-center gap-1">
            <button type="button" className="icon-btn h-7 w-7" onClick={copy} title="Copiar respuesta">
              {copied ? <Check className="h-3.5 w-3.5 text-neon" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            {onSave && (
              <button
                type="button"
                className="icon-btn h-7 w-7"
                onClick={() => onSave(message)}
                title="Guardar en memoria"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
              </button>
            )}
            {meta && <span className="ml-1 text-[10px] text-faint">{meta}</span>}
          </div>
        )}
      </div>
    </motion.div>
  );
}
