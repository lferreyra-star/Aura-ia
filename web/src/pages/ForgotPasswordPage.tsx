import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { KeyRound, Loader2, MailCheck } from "lucide-react";
import { AuthLayout } from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";
import { errorMessage } from "../lib/api";

export function ForgotPasswordPage() {
  const { forgotPassword, supabaseMode } = useAuth();
  const [email, setEmail] = useState("");
  const [devResetUrl, setDevResetUrl] = useState<string | undefined>();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await forgotPassword(email.trim());
      setDevResetUrl(result.devResetUrl);
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Recupera tu acceso"
      subtitle="Te indicaremos cómo restablecer tu contraseña de forma segura."
      footer={
        <Link to="/login" className="font-medium text-neon hover:underline">
          Volver a iniciar sesión
        </Link>
      }
    >
      {sent ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-neon/25 bg-neon/5 p-4">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-neon" />
            <div className="text-sm text-muted">
              {supabaseMode ? (
                <>Si el correo existe, recibirás un enlace de restablecimiento. Revisa también la carpeta de spam.</>
              ) : (
                <>
                  Solicitud registrada. En desarrollo el enlace se muestra aquí y en la consola del servidor:
                  {devResetUrl ? (
                    <a href={devResetUrl} className="mt-2 block break-all text-xs font-medium text-neon hover:underline">
                      {devResetUrl}
                    </a>
                  ) : (
                    <p className="mt-2 text-xs text-faint">
                      Si el correo existe, el enlace se ha generado en la consola del servidor.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label" htmlFor="email">
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              className="input"
              placeholder="tu@correo.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
              {error}
            </p>
          )}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Enviar enlace
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
