import { Loader2 } from "lucide-react";
import { cn } from "../lib/format";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin text-neon", className)} />;
}

export function FullScreenLoader({ label = "Preparando AURA…" }: { label?: string }) {
  return (
    <div className="aura-bg flex min-h-screen flex-col items-center justify-center gap-4">
      <div className="relative grid h-16 w-16 place-items-center rounded-2xl border border-neon/30 bg-neon/10">
        <div className="absolute inset-0 animate-pulse rounded-2xl bg-neon/20 blur-xl" />
        <Loader2 className="relative h-7 w-7 animate-spin text-neon" />
      </div>
      <p className="text-xs uppercase tracking-[0.3em] text-muted">{label}</p>
    </div>
  );
}
