import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { api, setTokenProvider } from "../lib/api";
import type { User } from "../types";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;
export const isSupabaseAuth = supabase !== null;

const LOCAL_TOKEN_KEY = "aura_token";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  supabaseMode: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<{ needsConfirmation: boolean }>;
  logout: () => Promise<void>;
  forgotPassword: (email: string) => Promise<{ devResetUrl?: string }>;
  resetPassword: (token: string | null, password: string) => Promise<void>;
  updateProfile: (displayName: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const tokenRef = useRef<string | null>(null);

  const applyToken = useCallback((token: string | null) => {
    tokenRef.current = token;
    if (token && !isSupabaseAuth) localStorage.setItem(LOCAL_TOKEN_KEY, token);
    if (!token) localStorage.removeItem(LOCAL_TOKEN_KEY);
  }, []);

  const loadMe = useCallback(async () => {
    const response = await api<{ user: User }>("/auth/me");
    setUser(response.user);
  }, []);

  useEffect(() => {
    setTokenProvider(() => tokenRef.current);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          if (data.session) {
            tokenRef.current = data.session.access_token;
            await loadMe();
          }
        } else {
          const stored = localStorage.getItem(LOCAL_TOKEN_KEY);
          if (stored) {
            tokenRef.current = stored;
            await loadMe();
          }
        }
      } catch {
        tokenRef.current = null;
        localStorage.removeItem(LOCAL_TOKEN_KEY);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void bootstrap();

    let unsubscribe: (() => void) | undefined;
    if (supabase) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        tokenRef.current = session?.access_token ?? null;
        if (session) {
          void loadMe().catch(() => setUser(null));
        } else {
          setUser(null);
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
    }

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [loadMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
        tokenRef.current = data.session?.access_token ?? null;
        await loadMe();
      } else {
        const data = await api<{ token: string; user: User }>("/auth/login", { body: { email, password } });
        applyToken(data.token);
        setUser(data.user);
      }
    },
    [applyToken, loadMe],
  );

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: displayName } },
        });
        if (error) throw new Error(error.message);
        if (data.session) {
          tokenRef.current = data.session.access_token;
          await loadMe();
          return { needsConfirmation: false };
        }
        return { needsConfirmation: true };
      }
      const data = await api<{ token: string; user: User }>("/auth/register", {
        body: { email, password, displayName },
      });
      applyToken(data.token);
      setUser(data.user);
      return { needsConfirmation: false };
    },
    [applyToken, loadMe],
  );

  const logout = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    applyToken(null);
    setUser(null);
  }, [applyToken]);

  const forgotPassword = useCallback(async (email: string) => {
    if (supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw new Error(error.message);
      return {};
    }
    const data = await api<{ ok: boolean; devResetUrl?: string }>("/auth/forgot-password", { body: { email } });
    return { devResetUrl: data.devResetUrl };
  }, []);

  const resetPassword = useCallback(async (token: string | null, password: string) => {
    if (supabase) {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw new Error(error.message);
      return;
    }
    if (!token) throw new Error("Falta el token de restablecimiento en el enlace.");
    await api("/auth/reset-password", { body: { token, password } });
  }, []);

  const updateProfile = useCallback(async (displayName: string) => {
    const data = await api<{ user: User }>("/profile", { method: "PATCH", body: { displayName } });
    setUser(data.user);
    if (supabase) await supabase.auth.updateUser({ data: { full_name: displayName } });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      supabaseMode: isSupabaseAuth,
      login,
      register,
      logout,
      forgotPassword,
      resetPassword,
      updateProfile,
    }),
    [user, loading, login, register, logout, forgotPassword, resetPassword, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return context;
}
