import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Calendar, KeyRound, Loader2, LogOut, Mail, Save, ShieldCheck, UserRound } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { errorMessage } from "../lib/api";
import { formatDate, initials } from "../lib/format";

export function ProfilePage() {
  const { user, updateProfile, logout, forgotPassword, supabaseMode } = useAuth();
  const { push } = useToast();
  const [name, setName] = useState(user?.displayName ?? "");
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await updateProfile(name.trim());
      push("Perfil actualizado.", "success");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const sendReset = async () => {
    setSendingReset(true);
    try {
      const result = await forgotPassword(user.email);
      push(
        result.devResetUrl
          ? "Enlace generado. Revisa la consola del servidor o la página de recuperación."
          : "Si es posible, recibirás un correo con instrucciones.",
        "info",
      );
    } catch (err) {
      push(errorMessage(err), "error");
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="pb-10">
      <PageHeader eyebrow="Cuenta" title="Tu perfil" description="Gestiona tu identidad, tu sesión y la seguridad de tu cuenta." />

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="relative h-28 bg-gradient-to-r from-emerald-deep/50 via-neon/10 to-transparent">
              <div className="absolute inset-0 opacity-40 [background-image:radial-gradient(circle_at_20%_30%,rgba(61,255,160,0.35),transparent_45%)]" />
            </div>
            <div className="-mt-8 px-5 pb-5">
              <div className="grid h-16 w-16 place-items-center rounded-2xl border border-neon/30 bg-abyss text-lg font-bold text-neon shadow-glow">
                {initials(user.displayName)}
              </div>
              <h2 className="mt-3 text-lg font-semibold text-ink">{user.displayName}</h2>
              <p className="text-sm text-muted">{user.email}</p>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-faint">
                <Calendar className="h-3 w-3" /> Miembro desde {formatDate(user.createdAt)}
              </p>
            </div>
          </section>

          <form onSubmit={save} className="card p-5">
            <div className="mb-4 flex items-center gap-2">
              <UserRound className="h-4 w-4 text-neon" />
              <h2 className="text-sm font-semibold text-ink">Datos personales</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="display-name">
                  Nombre visible
                </label>
                <input
                  id="display-name"
                  className="input"
                  maxLength={80}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-email">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
                  <input id="profile-email" className="input pl-9 opacity-70" value={user.email} disabled />
                </div>
                <p className="mt-1 text-[11px] text-faint">
                  {supabaseMode
                    ? "El correo se gestiona desde Supabase Auth."
                    : "El correo identifica tu cuenta y no se puede cambiar desde aquí."}
                </p>
              </div>
              {error && (
                <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {error}
                </p>
              )}
              <button type="submit" className="btn-primary" disabled={saving || !name.trim()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Guardar perfil
              </button>
            </div>
          </form>
        </div>

        <div className="space-y-6">
          <section className="card p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-neon" />
              <h2 className="text-sm font-semibold text-ink">Seguridad</h2>
            </div>
            <p className="text-xs leading-relaxed text-muted">
              {supabaseMode
                ? "Tu sesión y contraseña las gestiona Supabase Auth. Puedes solicitar un enlace de restablecimiento."
                : "Puedes restablecer tu contraseña mediante un enlace seguro con caducidad."}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {supabaseMode ? (
                <button type="button" className="btn-ghost" onClick={() => void sendReset()} disabled={sendingReset}>
                  {sendingReset ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                  Enviar enlace de restablecimiento
                </button>
              ) : (
                <Link to="/forgot-password" className="btn-ghost">
                  <KeyRound className="h-4 w-4" /> Cambiar contraseña
                </Link>
              )}
              <button type="button" className="btn-danger" onClick={() => void logout()}>
                <LogOut className="h-4 w-4" /> Cerrar sesión
              </button>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-semibold text-ink">Privacidad</h2>
            <ul className="mt-3 space-y-2 text-[11px] leading-relaxed text-muted">
              <li>· Tus conversaciones, documentos y memoria son privados de tu cuenta.</li>
              <li>· El aislamiento por usuario se aplica en la API y en la base de datos.</li>
              <li>· Puedes eliminar cualquier conversación, documento o conocimiento cuando quieras.</li>
              <li>· Las claves de IA nunca llegan al navegador.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
