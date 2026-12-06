import crypto from "node:crypto";

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

/** Escapa los términos del usuario para una consulta FTS5 segura (nunca lanza por sintaxis). */
export function toFtsQuery(query: string): string {
  const terms = query
    .replace(/["'()*:^\-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1)
    .slice(0, 12);
  if (terms.length === 0) return "";
  return terms.map((t) => `"${t}"*`).join(" OR ");
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
