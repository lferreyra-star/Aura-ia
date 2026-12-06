import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, registerUser, setupTestApp, type TestContext } from "./helpers.js";

describe("Autenticación", () => {
  let ctx: TestContext;

  beforeEach(async () => {
    ctx = await setupTestApp();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it("registra un usuario y devuelve un token utilizable", async () => {
    const response = await request(ctx.app)
      .post("/api/auth/register")
      .send({ email: "ana@aura.dev", password: "password123", displayName: "Ana" });

    expect(response.status).toBe(201);
    expect(response.body.token).toBeTruthy();
    expect(response.body.user.email).toBe("ana@aura.dev");

    const me = await request(ctx.app).get("/api/auth/me").set(auth(response.body.token));
    expect(me.status).toBe(200);
    expect(me.body.user.displayName).toBe("Ana");
  });

  it("rechaza correos duplicados y contraseñas débiles", async () => {
    await registerUser(ctx.app, "dup@aura.dev");
    const duplicate = await request(ctx.app)
      .post("/api/auth/register")
      .send({ email: "dup@aura.dev", password: "password123" });
    expect(duplicate.status).toBe(409);

    const weak = await request(ctx.app)
      .post("/api/auth/register")
      .send({ email: "otra@aura.dev", password: "123" });
    expect(weak.status).toBe(400);
  });

  it("inicia sesión con credenciales correctas y rechaza incorrectas", async () => {
    await registerUser(ctx.app, "login@aura.dev", "password123");

    const ok = await request(ctx.app).post("/api/auth/login").send({ email: "login@aura.dev", password: "password123" });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();

    const bad = await request(ctx.app).post("/api/auth/login").send({ email: "login@aura.dev", password: "incorrecta" });
    expect(bad.status).toBe(401);
  });

  it("protege las rutas privadas sin token", async () => {
    const response = await request(ctx.app).get("/api/conversations");
    expect(response.status).toBe(401);
  });

  it("flujo completo de recuperación de contraseña", async () => {
    await registerUser(ctx.app, "reset@aura.dev", "password123");

    const forgot = await request(ctx.app).post("/api/auth/forgot-password").send({ email: "reset@aura.dev" });
    expect(forgot.status).toBe(200);
    expect(forgot.body.devResetUrl).toContain("token=");
    const token = new URL(forgot.body.devResetUrl).searchParams.get("token");
    expect(token).toBeTruthy();

    const reset = await request(ctx.app)
      .post("/api/auth/reset-password")
      .send({ token, password: "nuevaPassword123" });
    expect(reset.status).toBe(200);

    const login = await request(ctx.app)
      .post("/api/auth/login")
      .send({ email: "reset@aura.dev", password: "nuevaPassword123" });
    expect(login.status).toBe(200);

    const reuse = await request(ctx.app)
      .post("/api/auth/reset-password")
      .send({ token, password: "otraPassword123" });
    expect(reuse.status).toBe(400);
  });

  it("actualiza el perfil del usuario", async () => {
    const { token } = await registerUser(ctx.app);
    const response = await request(ctx.app).patch("/api/profile").set(auth(token)).send({ displayName: "Nuevo Nombre" });
    expect(response.status).toBe(200);
    expect(response.body.user.displayName).toBe("Nuevo Nombre");
  });
});
