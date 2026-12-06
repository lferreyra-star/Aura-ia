import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, registerUser, setupTestApp, type TestContext } from "./helpers.js";

describe("Documentos", () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it("sube, indexa, descarga, analiza y elimina un documento de texto", async () => {
    const { token } = await registerUser(ctx.app);
    const content = "AURA AI es un sistema de conocimiento.\n\nLa fotosíntesis convierte la luz solar en energía química.\n\nEl río Nilo atraviesa Egipto.";

    const upload = await request(ctx.app)
      .post("/api/documents")
      .set(auth(token))
      .attach("file", Buffer.from(content, "utf8"), "notas.txt");
    expect(upload.status).toBe(201);
    expect(upload.body.document.name).toBe("notas.txt");
    expect(upload.body.document.textLength).toBeGreaterThan(0);
    const id = upload.body.document.id;

    const list = await request(ctx.app).get("/api/documents").set(auth(token));
    expect(list.body.documents).toHaveLength(1);

    const detail = await request(ctx.app).get(`/api/documents/${id}`).set(auth(token));
    expect(detail.body.document.textContent).toContain("fotosíntesis");

    const download = await request(ctx.app).get(`/api/documents/${id}/file`).set(auth(token));
    expect(download.status).toBe(200);
    expect(download.text).toContain("Nilo");

    const search = await request(ctx.app).get("/api/search").query({ q: "fotosíntesis" }).set(auth(token));
    expect(search.status).toBe(200);
    expect(search.body.results[0].kind).toBe("document");
    expect(search.body.results[0].refId).toBe(id);

    const summary = await request(ctx.app).post(`/api/documents/${id}/summarize`).set(auth(token));
    expect(summary.status).toBe(200);
    expect(summary.body.answer).toContain("Respuesta de prueba");

    const ask = await request(ctx.app)
      .post(`/api/documents/${id}/ask`)
      .set(auth(token))
      .send({ question: "¿Qué convierte la fotosíntesis?" });
    expect(ask.status).toBe(200);
    expect(ask.body.document.name).toBe("notas.txt");

    const removed = await request(ctx.app).delete(`/api/documents/${id}`).set(auth(token));
    expect(removed.status).toBe(200);

    const afterDelete = await request(ctx.app).get(`/api/documents/${id}`).set(auth(token));
    expect(afterDelete.status).toBe(404);
  });

  it("rechaza formatos no soportados y archivos sin contenido", async () => {
    const { token } = await registerUser(ctx.app);

    const unsupported = await request(ctx.app)
      .post("/api/documents")
      .set(auth(token))
      .attach("file", Buffer.from("binario"), "malware.exe");
    expect(unsupported.status).toBe(415);

    const empty = await request(ctx.app)
      .post("/api/documents")
      .set(auth(token))
      .attach("file", Buffer.from("   \n  "), "vacio.txt");
    expect(empty.status).toBe(422);
  });

  it("aísla documentos entre usuarios", async () => {
    const userA = await registerUser(ctx.app);
    const userB = await registerUser(ctx.app);
    const upload = await request(ctx.app)
      .post("/api/documents")
      .set(auth(userA.token))
      .attach("file", Buffer.from("Contenido privado de A"), "privado.txt");
    const id = upload.body.document.id;

    const access = await request(ctx.app).get(`/api/documents/${id}`).set(auth(userB.token));
    expect(access.status).toBe(404);
    const remove = await request(ctx.app).delete(`/api/documents/${id}`).set(auth(userB.token));
    expect(remove.status).toBe(404);
  });
});
