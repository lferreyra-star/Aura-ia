import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Express } from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import type { AIMessage, AIProvider, GenerateOptions } from "../src/ai/types.js";
import { loadConfig, type AppConfig } from "../src/config.js";
import { LocalFileStorage } from "../src/storage/local.js";
import { SqliteStore } from "../src/store/sqlite.js";

export class FakeAI implements AIProvider {
  readonly id = "gemini" as const;
  readonly model = "fake-model";
  calls: AIMessage[][] = [];

  constructor(private readonly reply = "Respuesta de prueba fundamentada en el contexto.") {}

  async generate(messages: AIMessage[], _options?: GenerateOptions): Promise<string> {
    this.calls.push(messages);
    return this.reply;
  }
}

export interface TestContext {
  app: Express;
  store: SqliteStore;
  ai: FakeAI | null;
  config: AppConfig;
  cleanup: () => Promise<void>;
}

export async function setupTestApp(options: { withAI?: boolean } = {}): Promise<TestContext> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "aura-test-"));
  const config = loadConfig({
    env: "test",
    jwtSecret: "test-secret-aura-ai-0123456789",
    dataBackend: "sqlite",
    sqlitePath: path.join(dir, "test.db"),
    uploadDir: path.join(dir, "uploads"),
    webDistPath: path.join(dir, "web-dist"),
  });
  const store = new SqliteStore(config.sqlitePath);
  await store.init();
  const storage = new LocalFileStorage(config.uploadDir);
  const ai = options.withAI === false ? null : new FakeAI();
  const app = createApp({ config, store, ai, storage });
  return {
    app,
    store,
    ai,
    config,
    cleanup: async () => {
      await store.close();
      await fs.rm(dir, { recursive: true, force: true });
    },
  };
}

export interface TestUser {
  token: string;
  user: { id: string; email: string; displayName: string };
}

export async function registerUser(
  app: Express,
  email = `user-${Date.now()}-${Math.random().toString(16).slice(2)}@aura.dev`,
  password = "password123",
): Promise<TestUser> {
  const response = await request(app).post("/api/auth/register").send({ email, password, displayName: "Tester" });
  if (response.status !== 201) {
    throw new Error(`Registro falló: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return { token: response.body.token, user: response.body.user };
}

export function auth(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}
