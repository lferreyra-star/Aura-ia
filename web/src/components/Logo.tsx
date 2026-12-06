import { Sparkles } from "lucide-react";
import { cn } from "../lib/format";

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-neon/30 bg-neon/10">
        <div className="absolute inset-0 rounded-xl bg-neon/20 blur-lg" />
        <Sparkles className="relative h-5 w-5 text-neon" />
      </div>
      {!compact && (
        <div className="leading-none">
          <p className="text-lg font-bold tracking-[0.2em] text-ink">
            AURA <span className="text-neon">AI</span>
          </p>
          <p className="mt-1.5 text-[9px] uppercase tracking-[0.28em] text-faint">Conocimiento inteligente</p>
        </div>
      )}
    </div>
  );
}
