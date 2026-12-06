import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Download,
  Eye,
  FileText,
  Loader2,
  MessageCircleQuestion,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { Markdown } from "../components/Markdown";
import { Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { useToast } from "../context/ToastContext";
import { api, currentToken, errorMessage } from "../lib/api";
import { formatBytes, formatDate } from "../lib/format";
import type { DocumentRecord } from "../types";

type AnalysisMode = "summarize" | "ask";

export function DocumentsPage() {
  const { push } = useToast();
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ open: boolean; document: DocumentRecord | null; text: string; loading: boolean }>({
    open: false,
    document: null,
    text: "",
    loading: false,
  });
  const [analysis, setAnalysis] = useState<{
    open: boolean;
    mode: AnalysisMode;
    document: DocumentRecord | null;
    question: string;
    answer: string;
    loading: boolean;
  }>({ open: false, mode: "summarize", document: null, question: "", answer: "", loading: false });
  const [toDelete, setToDelete] = useState<DocumentRecord | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const data = await api<{ documents: DocumentRecord[] }>("/documents");
      setDocuments(data.documents);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const data = await api<{ document: DocumentRecord }>("/documents", { formData: form });
      setDocuments((current) => [data.document, ...current]);
      push(`«${data.document.name}» indexado correctamente.`, "success");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const openViewer = async (document: DocumentRecord) => {
    setViewer({ open: true, document, text: "", loading: true });
    try {
      const data = await api<{ document: DocumentRecord }>(`/documents/${document.id}`);
      setViewer({ open: true, document, text: data.document.textContent ?? "", loading: false });
    } catch (err) {
      setViewer({ open: true, document, text: errorMessage(err), loading: false });
    }
  };

  const openAnalysis = (document: DocumentRecord, mode: AnalysisMode) => {
    setAnalysis({ open: true, mode, document, question: "", answer: "", loading: false });
  };

  const runAnalysis = async () => {
    if (!analysis.document) return;
    setAnalysis((current) => ({ ...current, loading: true, answer: "" }));
    try {
      const data = await api<{ answer: string }>(
        analysis.mode === "summarize" ? `/documents/${analysis.document.id}/summarize` : `/documents/${analysis.document.id}/ask`,
        analysis.mode === "ask"
          ? { method: "POST", body: { question: analysis.question.trim() } }
          : { method: "POST" },
      );
      setAnalysis((current) => ({ ...current, answer: data.answer, loading: false }));
    } catch (err) {
      setAnalysis((current) => ({ ...current, answer: errorMessage(err), loading: false }));
    }
  };

  const saveAnalysisToMemory = async () => {
    if (!analysis.document || !analysis.answer) return;
    try {
      await api("/knowledge", {
        method: "POST",
        body: {
          title: `${analysis.mode === "summarize" ? "Resumen" : "Análisis"}: ${analysis.document.name}`.slice(0, 100),
          content: analysis.answer,
          tags: ["documento"],
          category: "documentos",
        },
      });
      push("Análisis guardado en tu memoria.", "success");
    } catch (err) {
      push(errorMessage(err), "error");
    }
  };

  const download = async (document: DocumentRecord) => {
    try {
      const response = await fetch(`/api/documents/${document.id}/file`, {
        headers: currentToken() ? { Authorization: `Bearer ${currentToken()}` } : {},
      });
      if (!response.ok) throw new Error("No se pudo descargar el archivo.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = document.name;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      push(errorMessage(err), "error");
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api(`/documents/${toDelete.id}`, { method: "DELETE" });
      setDocuments((current) => current.filter((item) => item.id !== toDelete.id));
      push("Documento eliminado.", "success");
    } catch (err) {
      push(errorMessage(err), "error");
    }
  };

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Centro de conocimiento"
        title="Documentos"
        description="Sube archivos para extraer su texto, indexarlos y poder consultarlos con el asistente."
        actions={
          <button type="button" className="btn-primary" onClick={() => inputRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
            Subir documento
          </button>
        }
      />

      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept=".txt,.md,.markdown,.csv,.json,.pdf,.docx"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />

      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files?.[0];
          if (file && !uploading) void upload(file);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
        }}
        className={`mb-6 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition ${
          dragging ? "border-neon/60 bg-neon/5" : "border-line hover:border-neon/30 hover:bg-panel/40"
        }`}
      >
        {uploading ? (
          <Loader2 className="h-6 w-6 animate-spin text-neon" />
        ) : (
          <UploadCloud className={`h-6 w-6 ${dragging ? "text-neon" : "text-muted"}`} />
        )}
        <p className="mt-3 text-sm font-medium text-ink">
          {uploading ? "Procesando documento…" : "Arrastra un archivo aquí o haz clic para seleccionarlo"}
        </p>
        <p className="mt-1 text-xs text-faint">PDF, DOCX, TXT, MD, CSV o JSON · Máximo configurable (10 MB por defecto)</p>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="skeleton h-28" />
          ))}
        </div>
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Todavía no hay documentos"
          description="Sube tu primer archivo para que AURA pueda analizarlo, resumirlo y responder preguntas sobre él."
          action={
            <button type="button" className="btn-primary" onClick={() => inputRef.current?.click()}>
              <UploadCloud className="h-4 w-4" /> Subir documento
            </button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {documents.map((document, index) => (
            <motion.div
              key={document.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              className="card group flex flex-col p-4"
            >
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-panel-2/60">
                  <FileText className="h-4 w-4 text-neon/80" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink" title={document.name}>
                    {document.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-faint">
                    {formatBytes(document.size)} · {formatDate(document.createdAt)} ·{" "}
                    {document.textLength.toLocaleString("es-ES")} caracteres
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-1 border-t border-line/60 pt-2">
                <button type="button" className="icon-btn" title="Ver texto extraído" onClick={() => void openViewer(document)}>
                  <Eye className="h-4 w-4" />
                </button>
                <button type="button" className="icon-btn" title="Resumir con IA" onClick={() => openAnalysis(document, "summarize")}>
                  <Sparkles className="h-4 w-4" />
                </button>
                <button type="button" className="icon-btn" title="Preguntar sobre el documento" onClick={() => openAnalysis(document, "ask")}>
                  <MessageCircleQuestion className="h-4 w-4" />
                </button>
                <button type="button" className="icon-btn" title="Descargar original" onClick={() => void download(document)}>
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="icon-btn ml-auto hover:text-danger"
                  title="Eliminar documento"
                  onClick={() => setToDelete(document)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <Modal
        open={viewer.open}
        onClose={() => setViewer((current) => ({ ...current, open: false }))}
        title={viewer.document?.name}
        description="Texto extraído e indexado"
        size="xl"
      >
        {viewer.loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-neon" />
          </div>
        ) : (
          <pre className="max-h-[60vh] whitespace-pre-wrap font-sans text-sm leading-relaxed text-muted">{viewer.text}</pre>
        )}
      </Modal>

      <Modal
        open={analysis.open}
        onClose={() => setAnalysis((current) => ({ ...current, open: false }))}
        title={analysis.mode === "summarize" ? "Resumen del documento" : "Preguntar al documento"}
        description={analysis.document?.name}
        size="lg"
        footer={
          analysis.answer ? (
            <button type="button" className="btn-ghost" onClick={() => void saveAnalysisToMemory()}>
              <Sparkles className="h-4 w-4" /> Guardar en memoria
            </button>
          ) : undefined
        }
      >
        <div className="space-y-4">
          {analysis.mode === "ask" && (
            <div>
              <label className="label" htmlFor="doc-question">
                Tu pregunta
              </label>
              <div className="flex gap-2">
                <input
                  id="doc-question"
                  value={analysis.question}
                  onChange={(event) => setAnalysis((current) => ({ ...current, question: event.target.value }))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void runAnalysis();
                  }}
                  placeholder="¿Qué conclusiones extrae el documento?"
                  className="input"
                />
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => void runAnalysis()}
                  disabled={analysis.loading || analysis.question.trim().length < 3}
                >
                  {analysis.loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircleQuestion className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {analysis.mode === "summarize" && !analysis.answer && (
            <button type="button" className="btn-primary" onClick={() => void runAnalysis()} disabled={analysis.loading}>
              {analysis.loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Generar resumen
            </button>
          )}

          {analysis.loading && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-neon" /> Analizando el documento…
            </div>
          )}

          {analysis.answer && (
            <div className="rounded-xl border border-line bg-abyss/60 p-4">
              <Markdown>{analysis.answer}</Markdown>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Eliminar documento"
        message={`Se eliminará «${toDelete?.name ?? ""}» y sus fragmentos indexados. El asistente dejará de poder consultarlo.`}
        onClose={() => setToDelete(null)}
        onConfirm={remove}
      />
    </div>
  );
}
