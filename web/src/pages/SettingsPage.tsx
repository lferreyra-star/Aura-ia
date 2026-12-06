import { useEffect, useState } from "react";
import { Bot, Cpu, Database, Loader2, RotateCcw, Save, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { useToast } from "../context/ToastContext";
import { api, errorMessage } from "../lib/api";
import type { AgentSettings, HealthStatus } from "../types";

const defaults: AgentSettings = {
  agentName: "AURA",
  persona: "",
  model: "",
  temperature: 0.4,
  maxTokens: 2048,
  extraInstructions: "",
  updatedAt: "",
};

export function SettingsPage() {
  const { push } = useToast();
  const [form, setForm] = useState<AgentSettings>(defaults);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api<{ settings: AgentSettings }>("/settings"), api<HealthStatus>("/health")])
      .then(([settingsData, healthData]) => {
        if (!active) return;
        setForm(settingsData.settings);
        setHealth(healthData);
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

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const data = await api<{ settings: AgentSettings }>("/settings", {
        method: "PUT",
        body: {
          agentName: form.agentName,
          persona: form.persona,
          model: form.model,
          temperature: form.temperature,
          maxTokens: form.maxTokens,
          extraInstructions: form.extraInstructions,
        },
      });
      setForm(data.settings);
      push("Configuración del agente guardada.", "success");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Configuración"
        title="Ajusta tu agente"
        description="Personalidad, modelo y parámetros de generación. Los cambios se aplican a las siguientes respuestas."
        actions={
          <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving || loading}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Guardar cambios
          </button>
        }
      />

      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Bot className="h-4 w-4 text-neon" />
              <h2 className="text-sm font-semibold text-ink">Identidad del agente</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="agent-name">
                  Nombre del agente
                </label>
                <input
                  id="agent-name"
                  className="input"
                  maxLength={40}
                  value={form.agentName}
                  onChange={(event) => setForm((current) => ({ ...current, agentName: event.target.value }))}
                />
              </div>
              <div>
                <label className="label" htmlFor="persona">
                  Personalidad
                </label>
                <textarea
                  id="persona"
                  className="textarea min-h-24"
                  maxLength={4000}
                  placeholder="Ej.: Analista técnica concisa, con tono cercano y ejemplos concretos."
                  value={form.persona}
                  onChange={(event) => setForm((current) => ({ ...current, persona: event.target.value }))}
                />
                <p className="mt-1 text-[11px] text-faint">
                  Se añade al prompt base sin anular las reglas de veracidad y seguridad.
                </p>
              </div>
            </div>
          </section>

          <section className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-neon" />
              <h2 className="text-sm font-semibold text-ink">Parámetros del modelo</h2>
            </div>
            <div className="space-y-5">
              <div>
                <label className="label" htmlFor="model">
                  Modelo (opcional)
                </label>
                <input
                  id="model"
                  className="input"
                  maxLength={120}
                  placeholder="Ej.: gemini-2.5-flash · si lo dejas vacío se usa AI_MODEL del servidor"
                  value={form.model}
                  onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))}
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className="label" htmlFor="temperature">
                    Temperatura
                  </label>
                  <span className="text-xs font-semibold text-neon">{form.temperature.toFixed(1)}</span>
                </div>
                <input
                  id="temperature"
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.1}
                  value={form.temperature}
                  onChange={(event) => setForm((current) => ({ ...current, temperature: Number(event.target.value) }))}
                  className="w-full accent-[#3dffa0]"
                />
                <div className="flex justify-between text-[10px] text-faint">
                  <span>Preciso (0.0)</span>
                  <span>Creativo (1.5)</span>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="max-tokens">
                  Máximo de tokens de salida
                </label>
                <input
                  id="max-tokens"
                  type="number"
                  min={256}
                  max={8192}
                  step={256}
                  className="input max-w-48"
                  value={form.maxTokens}
                  onChange={(event) => setForm((current) => ({ ...current, maxTokens: Number(event.target.value) }))}
                />
              </div>
            </div>
          </section>

          <section className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-neon" />
              <h2 className="text-sm font-semibold text-ink">Instrucciones adicionales</h2>
            </div>
            <textarea
              className="textarea min-h-28"
              maxLength={4000}
              placeholder="Ej.: responde siempre con ejemplos de código en TypeScript; usa tablas para comparar."
              value={form.extraInstructions}
              onChange={(event) => setForm((current) => ({ ...current, extraInstructions: event.target.value }))}
            />
          </section>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" onClick={() => setForm(defaults)} disabled={saving}>
              <RotateCcw className="h-4 w-4" /> Restaurar valores por defecto
            </button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving || loading}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar configuración
            </button>
          </div>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-neon" />
              <h2 className="text-sm font-semibold text-ink">Estado del sistema</h2>
            </div>
            <dl className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-faint">Proveedor de IA</dt>
                <dd className="flex items-center gap-2 font-medium text-ink">
                  <span className={`h-1.5 w-1.5 rounded-full ${health?.ai.configured ? "bg-neon" : "bg-warning"}`} />
                  {health ? (health.ai.configured ? health.ai.provider : "no configurado") : "…"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-faint">Modelo por defecto</dt>
                <dd className="max-w-[60%] truncate text-right font-medium text-ink">{health?.ai.model ?? "…"}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-faint">Persistencia</dt>
                <dd className="flex items-center gap-1.5 font-medium text-ink">
                  <Database className="h-3 w-3 text-neon/70" />
                  {health?.dataBackend ?? "…"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-faint">Versión</dt>
                <dd className="font-medium text-ink">{health?.version ?? "…"}</dd>
              </div>
            </dl>
            {health && !health.ai.configured && (
              <p className="mt-4 rounded-lg border border-warning/25 bg-warning/5 px-3 py-2 text-[11px] leading-relaxed text-warning">
                No hay proveedor de IA configurado. Define AI_PROVIDER y AI_API_KEY en el archivo .env del servidor para
                activar el chat y el análisis de documentos.
              </p>
            )}
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-neon" />
              <h2 className="text-sm font-semibold text-ink">Seguridad</h2>
            </div>
            <ul className="space-y-2 text-[11px] leading-relaxed text-muted">
              <li>· La clave de la API de IA permanece solo en el backend.</li>
              <li>· Cada usuario accede únicamente a sus datos, con aislamiento por usuario.</li>
              <li>· En Supabase, las políticas RLS protegen todas las tablas.</li>
              <li>· Los documentos se guardan en almacenamiento privado por usuario.</li>
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-semibold text-ink">¿Cómo funciona el contexto?</h2>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              AURA recupera fragmentos relevantes de tus documentos y memoria, añade el resumen de la conversación y los
              mensajes recientes dentro de un presupuesto de contexto. Cuando la conversación crece, la memoria antigua
              se compacta automáticamente.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
