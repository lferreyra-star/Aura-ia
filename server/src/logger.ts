type Level = "debug" | "info" | "warn" | "error";

export interface LogContext {
  [key: string]: unknown;
}

const isProduction = process.env.NODE_ENV === "production";

function emit(level: Level, message: string, context?: LogContext): void {
  if (isProduction) {
    const entry = { level, service: "aura-ai", message, time: new Date().toISOString(), ...context };
    const line = JSON.stringify(entry);
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
    return;
  }
  const suffix = context && Object.keys(context).length > 0 ? ` ${JSON.stringify(context)}` : "";
  const line = `[aura] ${message}${suffix}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (message: string, context?: LogContext) => emit("debug", message, context),
  info: (message: string, context?: LogContext) => emit("info", message, context),
  warn: (message: string, context?: LogContext) => emit("warn", message, context),
  error: (message: string, context?: LogContext) => emit("error", message, context),
};
