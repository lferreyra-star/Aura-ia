export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

let tokenProvider: () => string | null = () => localStorage.getItem("aura_token");

export function setTokenProvider(provider: () => string | null): void {
  tokenProvider = provider;
}

export function currentToken(): string | null {
  return tokenProvider();
}

export interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenProvider();
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const response = await fetch(`/api${path}`, {
    method: options.method ?? (body ? "POST" : "GET"),
    headers,
    body,
    signal: options.signal,
  });

  const data = (await response.json().catch(() => null)) as
    | { error?: { message?: string; code?: string } }
    | null;

  if (!response.ok) {
    throw new ApiError(
      data?.error?.message ?? `Error ${response.status} al comunicarse con el servidor.`,
      response.status,
      data?.error?.code ?? null,
    );
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Ha ocurrido un error inesperado.";
}

/**
 * Consume una respuesta SSE de la API y devuelve el evento final `done`.
 * Los deltas de texto se entregan mediante `onDelta`.
 */
export async function apiStream<TDone>(
  path: string,
  body: unknown,
  onDelta: (text: string) => void,
): Promise<TDone> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = tokenProvider();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`/api${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null;
    throw new ApiError(
      data?.error?.message ?? `Error ${response.status} al comunicarse con el servidor.`,
      response.status,
      data?.error?.code ?? null,
    );
  }

  const reader = response.body?.getReader();
  if (!reader) throw new ApiError("El servidor no devolvió un flujo de datos.", 500);

  const decoder = new TextDecoder();
  let buffer = "";
  let done: TDone | null = null;

  try {
    while (true) {
      const { done: finished, value } = await reader.read();
      if (finished) break;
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
        if (data) {
          const event = JSON.parse(data) as { type: string; content?: string; message?: string; code?: string } & TDone;
          if (event.type === "delta" && event.content) onDelta(event.content);
          else if (event.type === "done") done = event;
          else if (event.type === "error") {
            throw new ApiError(event.message ?? "Error del proveedor de IA.", 502, event.code ?? null);
          }
        }
        index = buffer.indexOf("\n\n");
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!done) throw new ApiError("El flujo terminó sin una respuesta completa.", 502);
  return done;
}
