import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { chunkText, selectRelevantChunks } from "../src/documents/parser.js";
import { auth, registerUser, setupTestApp, type TestContext } from "./helpers.js";

describe("Configuración del agente", () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it("devuelve valores por defecto y guarda la configuración", async () => {
    const { token } = await registerUser(ctx.app);
    const initial = await request(ctx.app).get("/api/settings").set(auth(token));
    expect(initial.status).toBe(200);
    expect(initial.body.settings.agentName).toBe("AURA");

    const saved = await request(ctx.app)
      .put("/api/settings")
      .set(auth(token))
      .send({
        agentName: "AURA Pro",
        persona: "Analista técnica concisa.",
        model: "gemini-2.5-flash",
        temperature: 0.7,
        maxTokens: 4096,
        extraInstructions: "Usa ejemplos de código.",
      });
    expect(saved.status).toBe(200);

    const reloaded = await request(ctx.app).get("/api/settings").set(auth(token));
    expect(reloaded.body.settings.agentName).toBe("AURA Pro");
    expect(reloaded.body.settings.temperature).toBe(0.7);
  });

  it("valida rangos de temperatura y tokens", async () => {
    const { token } = await registerUser(ctx.app);
    const invalid = await request(ctx.app)
      .put("/api/settings")
      .set(auth(token))
      .send({ agentName: "AURA", temperature: 5, maxTokens: 10 });
    expect(invalid.status).toBe(400);
  });
});

describe("Procesamiento de documentos (unitario)", () => {
  it("divide texto largo en fragmentos con tamaño máximo", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Párrafo ${i}: ${"contenido relevante ".repeat(20)}`).join("\n\n");
    const chunks = chunkText(text, 1000, 150);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(1000);
  });

  it("selecciona los fragmentos más relevantes para una pregunta", () => {
    const text = [
      "El gato duerme en el sofá durante horas.",
      "La fotosíntesis convierte la luz solar en energía química en los cloroplastos.",
      "El mercado abre los domingos por la mañana.",
    ].join("\n\n");
    const selected = selectRelevantChunks(text, "¿Cómo funciona la fotosíntesis?", 500);
    expect(selected).toContain("fotosíntesis");
  });
});
