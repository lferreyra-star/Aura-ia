import { AIProviderError } from "../errors.js";

export interface RetryOptions {
  maxRetries: number;
  timeoutMs: number;
  signal?: AbortSignal;
  onRetry?: (attempt: number, delayMs: number, reason: string) => void;
}

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function combinedSignal(timeoutMs: number, caller?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return caller ? AbortSignal.any([caller, timeout]) : timeout;
}

export function httpErrorFor(status: number, message: string): AIProviderError {
  if (status === 429) {
    return new AIProviderError(
      "El proveedor de IA alcanzó su límite de uso. Inténtalo de nuevo más tarde o cambia de modelo.",
      429,
      "AI_RATE_LIMITED",
      message,
    );
  }
  if (status === 401 || status === 403) {
    return new AIProviderError(
      "La clave del proveedor de IA no es válida o no tiene permisos. Revisa AI_API_KEY.",
      502,
      "AI_AUTH_ERROR",
      message,
    );
  }
  if (status === 404) {
    return new AIProviderError(
      "El modelo de IA configurado no existe o no está disponible. Revisa AI_MODEL.",
      502,
      "AI_MODEL_NOT_FOUND",
      message,
    );
  }
  return new AIProviderError(`El proveedor de IA devolvió un error (${status}).`, 502, "AI_PROVIDER_ERROR", message);
}

/** Abre una conexión SSE con timeout y errores tipados. */
export async function openSseStream(
  url: string,
  init: RequestInit,
  options: { timeoutMs: number; signal?: AbortSignal },
): Promise<Response> {
  const response = await fetch(url, { ...init, signal: combinedSignal(options.timeoutMs, options.signal) });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let message = text.slice(0, 300);
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string }; message?: string };
      message = parsed.error?.message ?? parsed.message ?? message;
    } catch {
      // texto plano
    }
    throw httpErrorFor(response.status, message);
  }
  return response;
}

/** Lee un cuerpo SSE y produce el contenido de cada evento `data:`. */
export async function* readSse(response: Response): AsyncGenerator<string, void, unknown> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let index = buffer.indexOf("\n\n");
      while (index !== -1) {
        const raw = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        const data = raw
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim())
          .join("\n");
        if (data) yield data;
        index = buffer.indexOf("\n\n");
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 30_000);
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, Math.min(date - Date.now(), 30_000));
  return null;
}

export interface HttpJsonResult {
  status: number;
  body: unknown;
  retryAfterMs: number | null;
}

/**
 * Realiza una petición HTTP con reintentos exponenciales ante 429/5xx y timeouts.
 * Devuelve la primera respuesta no reintentable (incluidas las de error 4xx).
 */
export async function fetchJsonWithRetry(
  url: string,
  init: RequestInit,
  options: RetryOptions,
): Promise<HttpJsonResult> {
  let lastError: AIProviderError | null = null;

  for (let attempt = 0; attempt <= options.maxRetries; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...init,
        signal: combinedSignal(options.timeoutMs, options.signal),
      });

      const text = await response.text();
      let body: unknown = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = text;
      }

      if (response.ok) {
        return {
          status: response.status,
          body,
          retryAfterMs: parseRetryAfter(response.headers.get("retry-after")),
        };
      }

      const retryAfterMs = parseRetryAfter(response.headers.get("retry-after"));
      const message = extractApiMessage(body) ?? `HTTP ${response.status}`;

      if (RETRYABLE_STATUS.has(response.status) && attempt < options.maxRetries) {
        const delay = retryAfterMs ?? Math.min(1000 * 2 ** attempt, 8000);
        options.onRetry?.(attempt + 1, delay, message);
        lastError = new AIProviderError(
          response.status === 429
            ? "El proveedor de IA alcanzó su límite de uso. Inténtalo de nuevo en unos segundos."
            : "El proveedor de IA no está disponible temporalmente. Reintentando…",
          response.status === 429 ? 429 : 502,
          response.status === 429 ? "AI_RATE_LIMITED" : "AI_UNAVAILABLE",
          message,
        );
        await sleep(delay);
        continue;
      }

      if (response.status === 429) {
        throw new AIProviderError(
          "El proveedor de IA alcanzó su límite de uso. Inténtalo de nuevo más tarde o cambia de modelo.",
          429,
          "AI_RATE_LIMITED",
          message,
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new AIProviderError(
          "La clave del proveedor de IA no es válida o no tiene permisos. Revisa AI_API_KEY.",
          502,
          "AI_AUTH_ERROR",
          message,
        );
      }
      if (response.status === 404) {
        throw new AIProviderError(
          "El modelo de IA configurado no existe o no está disponible. Revisa AI_MODEL.",
          502,
          "AI_MODEL_NOT_FOUND",
          message,
        );
      }
      throw new AIProviderError(
        `El proveedor de IA devolvió un error (${response.status}).`,
        502,
        "AI_PROVIDER_ERROR",
        message,
      );
    } catch (error) {
      if (error instanceof AIProviderError) throw error;
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        if (options.signal?.aborted) {
          throw new AIProviderError("La solicitud de IA fue cancelada.", 499, "AI_ABORTED");
        }
        lastError = new AIProviderError(
          "El proveedor de IA tardó demasiado en responder.",
          504,
          "AI_TIMEOUT",
        );
        if (attempt < options.maxRetries) {
          options.onRetry?.(attempt + 1, 1000 * 2 ** attempt, "timeout");
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        throw lastError;
      }
      lastError = new AIProviderError(
        "No se pudo conectar con el proveedor de IA. Comprueba tu conexión o AI_BASE_URL.",
        502,
        "AI_CONNECTION_ERROR",
        error instanceof Error ? error.message : String(error),
      );
      if (attempt < options.maxRetries) {
        options.onRetry?.(attempt + 1, 1000 * 2 ** attempt, "conexión");
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      throw lastError;
    }
  }

  throw lastError ?? new AIProviderError("Error desconocido del proveedor de IA.");
}

function extractApiMessage(body: unknown): string | null {
  if (!body || typeof body !== "object") return typeof body === "string" ? body.slice(0, 300) : null;
  const record = body as Record<string, unknown>;
  const error = record.error;
  if (error && typeof error === "object") {
    const err = error as Record<string, unknown>;
    if (typeof err.message === "string") return err.message.slice(0, 300);
  }
  if (typeof error === "string") return error.slice(0, 300);
  if (typeof record.message === "string") return record.message.slice(0, 300);
  return null;
}
