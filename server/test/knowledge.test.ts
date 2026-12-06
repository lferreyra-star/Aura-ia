import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, registerUser, setupTestApp, type TestContext } from "./helpers.js";

describe("Memoria y conocimiento", () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it("gestiona conocimientos con categorías, búsqueda y edición", async () => {
    const { token } = await registerUser(ctx.app);

    const created = await request(ctx.app)
      .post("/api/knowledge")
      .set(auth(token))
      .send({ title: "Reunión de arquitectura", content: "Se decidió usar PostgreSQL para producción.", tags: ["arquitectura"], category: "proyectos" });
    expect(created.status).toBe(201);
    expect(created.body.knowledge.category).toBe("proyectos");
    const id = created.body.knowledge.id;

    const search = await request(ctx.app).get("/api/search").query({ q: "PostgreSQL" }).set(auth(token));
    expect(search.body.results).toHaveLength(1);
    expect(search.body.results[0].kind).toBe("knowledge");

    const updated = await request(ctx.app)
      .patch(`/api/knowledge/${id}`)
      .set(auth(token))
      .send({ title: "Arquitectura final", content: "PostgreSQL en Supabase para producción.", tags: ["arquitectura", "db"], category: "decisiones" });
    expect(updated.status).toBe(200);
    expect(updated.body.knowledge.title).toBe("Arquitectura final");

    const list = await request(ctx.app).get("/api/knowledge").set(auth(token));
    expect(list.body.knowledge).toHaveLength(1);

    const removed = await request(ctx.app).delete(`/api/knowledge/${id}`).set(auth(token));
    expect(removed.status).toBe(200);
  });

  it("aísla la memoria entre usuarios", async () => {
    const userA = await registerUser(ctx.app);
    const userB = await registerUser(ctx.app);
    const created = await request(ctx.app)
      .post("/api/knowledge")
      .set(auth(userA.token))
      .send({ title: "Secreto A", content: "Solo visible para A" });
    const id = created.body.knowledge.id;

    const listB = await request(ctx.app).get("/api/knowledge").set(auth(userB.token));
    expect(listB.body.knowledge).toHaveLength(0);

    const searchB = await request(ctx.app).get("/api/search").query({ q: "Secreto" }).set(auth(userB.token));
    expect(searchB.body.results).toHaveLength(0);

    const removeB = await request(ctx.app).delete(`/api/knowledge/${id}`).set(auth(userB.token));
    expect(removeB.status).toBe(404);
  });

  it("calcula estadísticas de uso", async () => {
    const { token } = await registerUser(ctx.app);
    const conversation = await request(ctx.app).post("/api/conversations").set(auth(token)).send({});
    await request(ctx.app)
      .post(`/api/conversations/${conversation.body.conversation.id}/messages`)
      .set(auth(token))
      .send({ content: "Hola AURA" });

    const stats = await request(ctx.app).get("/api/stats").set(auth(token));
    expect(stats.status).toBe(200);
    expect(stats.body.stats.totals.conversations).toBe(1);
    expect(stats.body.stats.totals.messages).toBe(2);
    expect(stats.body.stats.totals.tokens).toBeGreaterThan(0);
    expect(stats.body.stats.daily).toHaveLength(14);
  });
});
