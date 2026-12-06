import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Brain, Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { useToast } from "../context/ToastContext";
import { api, errorMessage } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { KnowledgeItem } from "../types";

interface FormState {
  title: string;
  category: string;
  tags: string;
  content: string;
}

const emptyForm: FormState = { title: "", category: "general", tags: "", content: "" };

export function KnowledgePage() {
  const { push } = useToast();
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("todas");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KnowledgeItem | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<KnowledgeItem | null>(null);

  useEffect(() => {
    let active = true;
    api<{ knowledge: KnowledgeItem[] }>("/knowledge")
      .then((data) => {
        if (active) setItems(data.knowledge);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => ["todas", ...new Set(items.map((item) => item.category))], [items]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCategory = category === "todas" || item.category === category;
      const matchesTerm =
        !term ||
        item.title.toLowerCase().includes(term) ||
        item.content.toLowerCase().includes(term) ||
        item.tags.some((tag) => tag.toLowerCase().includes(term));
      return matchesCategory && matchesTerm;
    });
  }, [items, query, category]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (item: KnowledgeItem) => {
    setEditing(item);
    setForm({ title: item.title, category: item.category, tags: item.tags.join(", "), content: item.content });
    setModalOpen(true);
  };

  const save = async () => {
    if (!form.title.trim() || !form.content.trim()) {
      setError("El título y el contenido son obligatorios.");
      return;
    }
    setSaving(true);
    setError(null);
    const body = {
      title: form.title.trim(),
      content: form.content.trim(),
      category: form.category.trim() || "general",
      tags: form.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };
    try {
      if (editing) {
        const data = await api<{ knowledge: KnowledgeItem }>(`/knowledge/${editing.id}`, { method: "PATCH", body });
        setItems((current) => current.map((item) => (item.id === data.knowledge.id ? data.knowledge : item)));
        push("Conocimiento actualizado.", "success");
      } else {
        const data = await api<{ knowledge: KnowledgeItem }>("/knowledge", { method: "POST", body });
        setItems((current) => [data.knowledge, ...current]);
        push("Guardado en tu memoria.", "success");
      }
      setModalOpen(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api(`/knowledge/${toDelete.id}`, { method: "DELETE" });
      setItems((current) => current.filter((item) => item.id !== toDelete.id));
      push("Conocimiento eliminado.", "success");
    } catch (err) {
      push(errorMessage(err), "error");
    }
  };

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Memoria persistente"
        title="Conocimiento"
        description="Guarda hechos, decisiones y análisis que AURA podrá recuperar en futuras conversaciones."
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Nuevo conocimiento
          </button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrar por título, contenido o etiqueta…"
            className="input pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`chip capitalize transition ${category === item ? "chip-active" : "hover:border-neon/30"}`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {error && !modalOpen && (
        <p role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="skeleton h-40" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Brain}
          title={items.length === 0 ? "Tu memoria está vacía" : "Sin coincidencias"}
          description={
            items.length === 0
              ? "Guarda información importante desde el chat o crea notas aquí. AURA las usará como contexto."
              : "Prueba con otro término o cambia de categoría."
          }
          action={
            items.length === 0 ? (
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Plus className="h-4 w-4" /> Crear conocimiento
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item, index) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              className="card flex flex-col p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="chip chip-active text-[10px] capitalize">{item.category}</span>
                <div className="flex items-center gap-0.5">
                  <button type="button" className="icon-btn h-7 w-7" onClick={() => openEdit(item)} title="Editar">
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn h-7 w-7 hover:text-danger"
                    onClick={() => setToDelete(item)}
                    title="Eliminar"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <h3 className="mt-2 text-sm font-semibold text-ink">{item.title}</h3>
              <p className="mt-1.5 max-h-28 overflow-hidden whitespace-pre-wrap text-xs leading-relaxed text-muted">
                {item.content}
              </p>
              {item.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {item.tags.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-panel-2/80 px-1.5 py-0.5 text-[10px] text-faint">
                      <Tag className="h-2.5 w-2.5" /> {tag}
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-auto pt-3 text-[10px] text-faint">Actualizado {formatDateTime(item.updatedAt)}</p>
            </motion.article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Editar conocimiento" : "Nuevo conocimiento"}
        description="Esta información se usará para responder con contexto en el chat."
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving}>
              {saving ? "Guardando…" : editing ? "Guardar cambios" : "Guardar"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="k-title">
              Título
            </label>
            <input
              id="k-title"
              className="input"
              maxLength={160}
              value={form.title}
              onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
              placeholder="Ej.: Decisión de arquitectura del proyecto"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="k-category">
                Categoría
              </label>
              <input
                id="k-category"
                className="input"
                maxLength={40}
                value={form.category}
                onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                placeholder="general"
              />
            </div>
            <div>
              <label className="label" htmlFor="k-tags">
                Etiquetas (separadas por comas)
              </label>
              <input
                id="k-tags"
                className="input"
                value={form.tags}
                onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))}
                placeholder="arquitectura, ia"
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="k-content">
              Contenido
            </label>
            <textarea
              id="k-content"
              className="textarea min-h-40"
              value={form.content}
              onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))}
              placeholder="Escribe el conocimiento que quieres conservar…"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
              {error}
            </p>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Eliminar conocimiento"
        message={`«${toDelete?.title ?? ""}» se borrará de tu memoria y dejará de usarse como contexto.`}
        onClose={() => setToDelete(null)}
        onConfirm={remove}
      />
    </div>
  );
}
