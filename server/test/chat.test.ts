import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, registerUser, setupTestApp, type TestContext } from "./helpers.js";

async function createConversation(ctx: TestContext, token: string): Promise<string> {
  const response = await request(ctx.app).post("/api/conversations").set(auth(token)).send({});
  return response.body.conversation.id;
}

describe("Chat con IA", () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it("envía un mensaje, persiste el intercambio y titula la conversación", async () => {
    const { token } = await registerUser(ctx.app);
    const id = await createConversation(ctx, token);

    const response = await request(ctx.app)
      .post(`/api/conversations/${id}/messages`)
      .set(auth(token))
      .send({ content: "Explícame la fotosíntesis" });

    expect(response.status).toBe(200);
    expect(response.body.userMessage.content).toBe("Explícame la fotosíntesis");
    expect(response.body.assistantMessage.content).toContain("Respuesta de prueba");
    expect(response.body.conversation.title).toBe("Explícame la fotosíntesis");

    const detail = await request(ctx.app).get(`/api/conversations/${id}`).set(auth(token));
    expect(detail.body.messages).toHaveLength(2);
    expect(detail.body.messages[0].role).toBe("user");
    expect(detail.body.messages[1].role).toBe("assistant");
  });

  it("incluye el prompt del agente y recupera conocimiento como contexto", async () => {
    const { token } = await registerUser(ctx.app);
    await request(ctx.app)
      .post("/api/knowledge")
      .set(auth(token))
      .send({ title: "Capital de Francia", content: "La capital de Francia es París.", tags: ["geografía"], category: "datos" });

    const id = await createConversation(ctx, token);
    const response = await request(ctx.app)
      .post(`/api/conversations/${id}/messages`)
      .set(auth(token))
      .send({ content: "¿Cuál es la capital de Francia?" });

    expect(response.status).toBe(200);
    expect(response.body.assistantMessage.sources.length).toBeGreaterThan(0);
    expect(response.body.assistantMessage.sources[0].title).toBe("Capital de Francia");

    const lastCall = ctx.ai!.calls[ctx.ai!.calls.length - 1];
    const system = lastCall[0].content;
    expect(system).toContain("AURA");
    expect(system).toContain("París");
    expect(system).toContain("Prevención de respuestas inventadas");
  });

  it("devuelve 503 si no hay proveedor de IA configurado y no guarda mensajes", async () => {
    await ctx.cleanup();
    ctx = await setupTestApp({ withAI: false });
    const { token } = await registerUser(ctx.app);
    const id = await createConversation(ctx, token);

    const response = await request(ctx.app)
      .post(`/api/conversations/${id}/messages`)
      .set(auth(token))
      .send({ content: "Hola" });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("AI_NOT_CONFIGURED");

    const detail = await request(ctx.app).get(`/api/conversations/${id}`).set(auth(token));
    expect(detail.body.messages).toHaveLength(0);
  });

  it("valida mensajes vacíos y conversaciones inexistentes", async () => {
    const { token } = await registerUser(ctx.app);
    const id = await createConversation(ctx, token);

    const empty = await request(ctx.app).post(`/api/conversations/${id}/messages`).set(auth(token)).send({ content: "" });
    expect(empty.status).toBe(400);

    const missing = await request(ctx.app)
      .post("/api/conversations/00000000-0000-4000-8000-000000000000/messages")
      .set(auth(token))
      .send({ content: "Hola" });
    expect(missing.status).toBe(404);
  });

  it("compacta la memoria de la conversación", async () => {
    const { token } = await registerUser(ctx.app);
    const id = await createConversation(ctx, token);
    await request(ctx.app).post(`/api/conversations/${id}/messages`).set(auth(token)).send({ content: "Primera pregunta" });
    await request(ctx.app).post(`/api/conversations/${id}/messages`).set(auth(token)).send({ content: "Segunda pregunta" });

    const compact = await request(ctx.app).post(`/api/conversations/${id}/compact`).set(auth(token));
    expect(compact.status).toBe(200);
    expect(compact.body.conversation.summary).toBeTruthy();
    expect(compact.body.conversation.summarizedMessageCount).toBeGreaterThan(0);
  });

  it("transmite la respuesta por SSE y persiste el intercambio", async () => {
    const { token } = await registerUser(ctx.app);
    const id = await createConversation(ctx, token);

    const response = await request(ctx.app)
      .post(`/api/conversations/${id}/messages/stream`)
      .set(auth(token))
      .send({ content: "Hola en streaming" });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/event-stream");

    const events = response.text
      .split("\n\n")
      .map((block) => block.split("\n").find((line) => line.startsWith("data: ")))
      .filter((line): line is string => Boolean(line))
      .map((line) => JSON.parse(line.slice(6)) as { type: string; content?: string; assistantMessage?: { content: string } });

    expect(events.some((event) => event.type === "delta")).toBe(true);
    const done = events.find((event) => event.type === "done");
    expect(done?.assistantMessage?.content).toContain("Respuesta de prueba");

    const detail = await request(ctx.app).get(`/api/conversations/${id}`).set(auth(token));
    expect(detail.body.messages).toHaveLength(2);
  });
});
