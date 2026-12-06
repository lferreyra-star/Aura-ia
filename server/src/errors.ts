export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class AIProviderError extends AppError {
  constructor(message: string, status = 502, code = "AI_PROVIDER_ERROR", details?: unknown) {
    super(status, code, message, details);
    this.name = "AIProviderError";
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
