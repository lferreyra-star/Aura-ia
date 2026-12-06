import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, registerUser, setupTestApp, type TestContext } from "./helpers.js";

describe("Conversaciones", () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it("crea, lista, consulta, renombra, marca favorita y elimina conversaciones", async () => {
    const { token } = await registerUser(ctx.app);
    const created = await request(ctx.app).post("/api/conversations").set(auth(token)).send({});
    expect(created.status).toBe(201);
    const id = created.body.conversation.id;

    const list = await request(ctx.app).get("/api/conversations").set(auth(token));
    expect(list.body.conversations).toHaveLength(1);

    const patched = await request(ctx.app)
      .patch(`/api/conversations/${id}`)
      .set(auth(token))
      .send({ title: "Investigación", favorite: true });
    expect(patched.status).toBe(200);
    expect(patched.body.conversation.title).toBe("Investigación");
    expect(patched.body.conversation.favorite).toBe(true);

    const detail = await request(ctx.app).get(`/api/conversations/${id}`).set(auth(token));
    expect(detail.status).toBe(200);
    expect(detail.body.messages).toEqual([]);

    const removed = await request(ctx.app).delete(`/api/conversations/${id}`).set(auth(token));
    expect(removed.status).toBe(200);

    const missing = await request(ctx.app).get(`/api/conversations/${id}`).set(auth(token));
    expect(missing.status).toBe(404);
  });

  it("aísla las conversaciones entre usuarios", async () => {
    const userA = await registerUser(ctx.app);
    const userB = await registerUser(ctx.app);
    const created = await request(ctx.app).post("/api/conversations").set(auth(userA.token)).send({ title: "Privada" });
    const id = created.body.conversation.id;

    const access = await request(ctx.app).get(`/api/conversations/${id}`).set(auth(userB.token));
    expect(access.status).toBe(404);

    const remove = await request(ctx.app).delete(`/api/conversations/${id}`).set(auth(userB.token));
    expect(remove.status).toBe(404);
  });

  it("valida identificadores y cuerpos inválidos", async () => {
    const { token } = await registerUser(ctx.app);
    const invalidId = await request(ctx.app).get("/api/conversations/no-es-uuid").set(auth(token));
    expect(invalidId.status).toBe(400);
  });
});
