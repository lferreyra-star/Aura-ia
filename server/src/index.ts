import { createClient } from "@supabase/supabase-js";
import { createAIProvider } from "./ai/index.js";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { logger } from "./logger.js";
import { LocalFileStorage } from "./storage/local.js";
import { SupabaseFileStorage } from "./storage/supabase.js";
import { SqliteStore } from "./store/sqlite.js";
import { SupabaseStore } from "./store/supabase.js";
import type { Store } from "./store/types.js";
import type { FileStorage } from "./storage/types.js";

async function main(): Promise<void> {
  const config = loadConfig();

  let store: Store;
  let storage: FileStorage;
  let supabaseAuth;

  if (config.dataBackend === "supabase") {
    if (!config.supabase.url || !config.supabase.serviceRoleKey) {
      throw new Error("DATA_BACKEND=supabase requiere SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.");
    }
    const admin = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    store = new SupabaseStore(admin, config.supabase.storageBucket);
    storage = new SupabaseFileStorage(admin, config.supabase.storageBucket);
    supabaseAuth = createClient(config.supabase.url, config.supabase.anonKey || config.supabase.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } else {
    store = new SqliteStore(config.sqlitePath);
    storage = new LocalFileStorage(config.uploadDir);
  }

  await store.init();
  const ai = createAIProvider(config.ai);
  const app = createApp({ config, store, ai, storage, supabaseAuth });

  const server = app.listen(config.port, () => {
    logger.info(`Servidor escuchando en http://localhost:${config.port}`, {
      persistence: config.dataBackend,
      ai: ai ? `${ai.id}/${ai.model}` : "no configurada",
      env: config.env,
    });
  });

  const shutdown = () => {
    server.close(() => {
      void store.close().finally(() => process.exit(0));
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  logger.error("No se pudo iniciar el servidor", { error: error instanceof Error ? error.message : String(error) });
  process.exit(1);
});
