import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Brain, FileText, Search, SearchX } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { api, errorMessage } from "../lib/api";
import { splitHighlight } from "../lib/format";
import type { SearchResult } from "../types";

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [term, setTerm] = useState(params.get("q") ?? "");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const query = term.trim();
    setParams(query ? { q: query } : {}, { replace: true });
    if (query.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setTouched(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api<{ results: SearchResult[] }>(`/search?q=${encodeURIComponent(query)}&limit=12`, { signal: controller.signal })
        .then((data) => setResults(data.results))
        .catch((err) => {
          if (!controller.signal.aborted) setError(errorMessage(err));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // setParams es estable y no debe disparar el efecto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Búsqueda unificada"
        title="Encuentra en tu conocimiento"
        description="Busca simultáneamente en tus documentos indexados y en tu memoria guardada."
      />

      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <input
          autoFocus
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Busca una idea, una decisión, un documento…"
          className="input py-3.5 pl-11 text-base"
        />
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      <div className="mt-6">
        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((item) => (
              <div key={item} className="skeleton h-20" />
            ))}
          </div>
        ) : results.length > 0 ? (
          <div className="space-y-2">
            <p className="mb-2 text-xs text-faint">{results.length} resultado(s)</p>
            {results.map((result, index) => (
              <motion.div
                key={`${result.kind}-${result.refId}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
                className="card p-4 transition hover:border-neon/25"
              >
                <div className="flex items-center gap-2">
                  <span className="chip text-[10px]">
                    {result.kind === "document" ? <FileText className="h-3 w-3" /> : <Brain className="h-3 w-3" />}
                    {result.kind === "document" ? "Documento" : "Conocimiento"}
                  </span>
                  <Link
                    to={result.kind === "document" ? "/documents" : "/knowledge"}
                    className="truncate text-sm font-semibold text-ink hover:text-neon"
                  >
                    {result.title}
                  </Link>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {splitHighlight(result.snippet).map((part, partIndex) =>
                    part.highlight ? (
                      <mark
                        key={partIndex}
                        className="rounded-sm bg-neon/20 px-0.5 text-neon"
                      >
                        {part.text}
                      </mark>
                    ) : (
                      <span key={partIndex}>{part.text}</span>
                    ),
                  )}
                </p>
              </motion.div>
            ))}
          </div>
        ) : touched && term.trim().length >= 2 ? (
          <EmptyState
            icon={SearchX}
            title="Sin resultados"
            description="No hay coincidencias en tus documentos ni en tu memoria. Prueba con otras palabras."
          />
        ) : (
          <EmptyState
            icon={Search}
            title="Empieza a buscar"
            description="Escribe al menos dos caracteres. La búsqueda usa el índice de texto completo de tus documentos y conocimientos."
          />
        )}
      </div>
    </div>
  );
}
