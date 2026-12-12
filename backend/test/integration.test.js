// Optional: set TEST_DATABASE_URL to run against a real Postgres (creates/drops schema it_tasks).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import pg from "pg";
import { createApp } from "../src/app.js";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("integration (postgres)", () => {
  let boot, pool, app;
  beforeAll(async () => {
    boot = new pg.Pool({ connectionString: url });
    await boot.query("DROP SCHEMA IF EXISTS it_tasks CASCADE; CREATE SCHEMA it_tasks;");
    pool = new pg.Pool({ connectionString: url, options: "-c search_path=it_tasks" });
    await pool.query(`CREATE TABLE tasks (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
      done BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    app = createApp(pool);
  });
  afterAll(async () => {
    await boot.query("DROP SCHEMA IF EXISTS it_tasks CASCADE");
    await pool.end();
    await boot.end();
  });

  it("POST, list order, PUT, DELETE", async () => {
    const a = await request(app).post("/api/tasks").send({ title: "  hello  " });
    expect(a.status).toBe(201);
    expect(a.body).toMatchObject({ title: "hello", done: false });
    expect(typeof a.body.id).toBe("number");
    expect(Number.isNaN(Date.parse(a.body.createdAt))).toBe(false);
    const b = await request(app).post("/api/tasks").send({ title: "second" });
    const list = await request(app).get("/api/tasks");
    expect(list.body.map((t) => t.id)).toEqual([b.body.id, a.body.id]);

    const p1 = await request(app).put(`/api/tasks/${a.body.id}`).send({ done: true });
    expect(p1.body).toMatchObject({ done: true, title: "hello" });
    const p2 = await request(app).put(`/api/tasks/${a.body.id}`).send({ title: "x" });
    expect(p2.body).toMatchObject({ done: true, title: "x" });

    expect((await request(app).delete(`/api/tasks/${a.body.id}`)).status).toBe(204);
    expect((await request(app).get(`/api/tasks/${a.body.id}`)).status).toBe(404);
  });
  it("missing id -> 404", async () => {
    expect((await request(app).get("/api/tasks/999999")).status).toBe(404);
    expect((await request(app).put("/api/tasks/999999").send({ done: true })).status).toBe(404);
    expect((await request(app).delete("/api/tasks/999999")).status).toBe(404);
  });
  it("tab/newline title -> 400", async () => {
    expect((await request(app).post("/api/tasks").send({ title: "\t\n" })).status).toBe(400);
  });
  it("health", async () => {
    expect((await request(app).get("/api/health")).status).toBe(200);
  });
});
